// src/utils/importEnrich.ts — makes PASTED / IMPORTED scene JSON look like agent-made video.
// Why: the paste/"code → video" path only normalizes the JSON. It never ran the agent's variety steps, and
// every missing field fell back to the same defaults (camera zoom-in, transition fade, same colours, no picture,
// SFX all at 0.08 s). So every imported video had the same camera, the same transition and the same frame.
// Rule: a field the author really chose is never touched. A field is "unchosen" only when most scenes share the
// same value (the default) — then those scenes get a rotating, non-repeating choice. Safe to run many times.
import { CAMERAS, TRANSITIONS, TEXT_ANIMS, normalizeImportedBornoSceneProject } from './bornoCatalog.ts';
import { BG_STYLES } from './backgrounds.ts';
import { planSfx } from './sfxPlanner.ts';
import { assignSceneVisuals } from '../../server/subjectVisuals.ts';
import { planPhrasePictures } from '../../server/beatPlanner.ts';

type Sc = Record<string, any>;
const CAM_HOOK = ['crash_zoom', 'push_in_fast', 'punch_in', 'whip_zoom'];
const CAM_BODY = ['ken_burns', 'pan_left_to_right', 'parallax', 'drift', 'tilt_up', 'orbit_slow', 'pan_right_to_left', 'slow_mo_push', 'floating_3d', 'tilt_down', 'handheld', 'bounce_zoom_beat', 'rack_focus', 'zoom_in'];
const CAM_END = ['zoom_out', 'slow_mo_push', 'drift'];
const TR_BODY = ['dissolve', 'slide_left', 'zoom', 'wipe', 'whip_pan', 'light_sweep', 'push', 'zoom_blur', 'circle_wipe_out', 'swipe_blur', 'slide_up', 'iris', 'split_horizontal', 'slide_right', 'luma_fade', 'zoom_through', 'elastic_push'];
const TA_BODY = ['fade_up', 'pop', 'blur_in', 'word_by_word', 'slide_up', 'mask_reveal', 'rise_letters', 'zoom_in', 'split_reveal', 'highlight_sweep', 'fade_scale', 'bounce'];
const PALETTES: Array<[string, string]> = [
  ['#062018', '#34D399'], ['#0B1736', '#60A5FA'], ['#2A0F1E', '#F472B6'], ['#2B1A06', '#FBBF24'], ['#15072B', '#A78BFA'],
  ['#06222B', '#22D3EE'], ['#2B0A0A', '#FB7185'], ['#10230A', '#A3E635'], ['#1D1B0A', '#FDE047'], ['#0A1F2B', '#38BDF8'],
];
const ok = (list: readonly string[], v: string) => list.includes(v);
const norm = (v: unknown) => String(v ?? '').trim().toLowerCase().replace(/-/g, '_');

/** share of the most common value among `vals` */
function dominant(vals: string[]): { v: string; share: number } {
  const m = new Map<string, number>(); vals.forEach((x) => m.set(x, (m.get(x) || 0) + 1));
  let best = ''; let c = 0; m.forEach((n, k) => { if (n > c) { best = k; c = n; } });
  return { v: best, share: vals.length ? c / vals.length : 0 };
}

/** replace the scenes whose value equals the dominant (default) one, rotating through `pool`, never repeating the neighbour */
function diversify(scenes: Sc[], key: string, pool: string[], valid: readonly string[], opts: { first?: string[]; last?: string[]; minScenes?: number; share?: number; defaults?: string[] } = {}) {
  const n = scenes.length;
  if (n < (opts.minScenes ?? 3)) return;
  const vals = scenes.map((s) => norm(s[key]));
  const d = dominant(vals);
  // monotone = the app's default value on most scenes, or ANY single value on nearly all of them; a mix the author wrote stays
  const isDefault = (opts.defaults || []).includes(d.v) || d.v === '';
  if (!((isDefault && d.share >= (opts.share ?? 0.5)) || d.share >= 0.8)) return;
  const legal = pool.filter((p) => ok(valid, p));
  let k = 0;
  for (let i = 0; i < n; i++) {
    if (vals[i] !== d.v) continue;                             // an explicit different choice stays
    const prev = norm(scenes[i - 1]?.[key]);
    const lane = i === 0 && opts.first ? opts.first.filter((p) => ok(valid, p)) : i === n - 1 && opts.last ? opts.last.filter((p) => ok(valid, p)) : legal;
    const src = lane.length ? lane : legal;
    let pick = src[(k + i) % src.length];
    for (let t = 0; t < src.length && (pick === prev || pick === norm(scenes[i + 1]?.[key])); t++) pick = src[(k + i + t + 1) % src.length];
    scenes[i][key] = pick; k += 2;
  }
}

export function enrichImportedScenes<S extends Sc>(input: S[], opts: { calm?: boolean; forbiddenSfx?: ReadonlySet<string> } = {}): S[] {
  if (!Array.isArray(input) || input.length === 0) return input;
  let scenes: Sc[] = input.map((s) => ({ ...s }));

  // 1) camera / transition / text animation
  if (!opts.calm) {
    diversify(scenes, 'camera', CAM_BODY, CAMERAS, { first: CAM_HOOK, last: CAM_END, defaults: ['zoom_in'] });
    diversify(scenes, 'transition', TR_BODY, TRANSITIONS, { share: 0.5, defaults: ['fade'] });
    diversify(scenes, 'textAnimation', TA_BODY, TEXT_ANIMS, { share: 0.6, defaults: ['title_in_out'] });
  } else {
    diversify(scenes, 'camera', ['ken_burns', 'drift', 'slow_mo_push', 'pan_left_to_right', 'zoom_out', 'zoom_in', 'parallax'], CAMERAS, { first: ['slow_mo_push'], defaults: ['zoom_in'] });
    diversify(scenes, 'transition', ['dissolve', 'slow_crossfade', 'fade', 'luma_fade', 'fade_to_black'], TRANSITIONS, { share: 0.5, defaults: ['fade'] });
  }
  // the last scene always closes softly
  const last = scenes[scenes.length - 1];
  if (scenes.length > 2 && ['cut', 'flash', 'glitch', 'strobe_flash'].includes(norm(last.transition))) last.transition = 'fade';

  // 2) colours — one default colour for every scene = the "same frame" complaint
  const bgs = scenes.map((s) => String(s.backgroundColor || '').toLowerCase());
  if (scenes.length >= 3 && dominant(bgs).share >= 0.6 && (dominant(bgs).v === '#062018' || dominant(bgs).share >= 0.8)) {
    const dv = dominant(bgs).v;
    scenes.forEach((s, i) => {
      if (String(s.backgroundColor || '').toLowerCase() !== dv) return;
      const [bg, ac] = PALETTES[(i * 3 + 1) % PALETTES.length];
      s.backgroundColor = bg; s.accentColor = ac;
    });
  }

  // 3) pictures — only scenes without any picture of their own; user elements are kept
  const needPic = (s: Sc) => !(s.illustrationSvg || s.imageDataUrl || s.mediaDataUrl);
  const keepEls = scenes.map((s) => s.elements);
  const withPics = assignSceneVisuals(scenes.map((s, i) => (needPic(s) ? s : { ...s, __skip: true, _i: i })) as Sc[]);
  scenes = withPics.map((s, i) => {
    if (!needPic(input[i])) { const { __skip, _i, ...rest } = s; return { ...rest, illustrationSvg: input[i].illustrationSvg, backgroundStyle: input[i].backgroundStyle, elements: keepEls[i] }; }
    const r = { ...s };
    if (Array.isArray(keepEls[i]) && keepEls[i].length > 0) r.elements = keepEls[i];
    if (!r.backgroundStyle) r.backgroundStyle = BG_STYLES[i % BG_STYLES.length];
    return r;
  }).map((s) => { Object.keys(s).forEach((k) => s[k] === undefined && delete s[k]); return s; });

  // 4) one picture per spoken phrase + sound effects locked to real words (only where the author gave none)
  scenes = planPhrasePictures(scenes);
  const planned = planSfx(scenes as any, { forbidden: opts.forbiddenSfx });
  scenes = scenes.map((s, i) => {
    const mine = Array.isArray(s.sfx) ? s.sfx : [];
    const authored = mine.some((x: any) => typeof x?.at === 'number' && Math.abs(x.at - 0.08) > 0.001);
    if (authored) return s;
    const p = (planned[i] as Sc).sfx || [];
    return p.length ? { ...s, sfx: p, audioCue: p[0].type, soundEffect: p[0].type } : s;
  });
  return scenes as S[];
}

/** enrich a project produced by normalizeImportedBornoSceneProject (or a hydrated one) */
export function enrichImportedProject<P extends { scenes?: any[] }>(project: P, opts: { calm?: boolean; forbiddenSfx?: ReadonlySet<string> } = {}): P {
  if (!project || !Array.isArray(project.scenes) || project.scenes.length === 0) return project;
  return { ...project, scenes: enrichImportedScenes(project.scenes, opts) };
}

/** the one call every import entry point should use: normalize, then make it look like agent-made video */
export function normalizeAndEnrichProject(
  rawObj: Record<string, any>,
  options?: Parameters<typeof normalizeImportedBornoSceneProject>[1],
): ReturnType<typeof normalizeImportedBornoSceneProject> {
  return enrichImportedProject(normalizeImportedBornoSceneProject(rawObj, options));
}
