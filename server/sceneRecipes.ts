// server/sceneRecipes.ts — the agent picks a RECIPE + fills SLOTS; layout/motion/sound come from here (reliable quality).
import { snapToBeat } from '../src/utils/motionKit.ts';

export type Energy = 'high' | 'mid' | 'low';
export interface RecipeSlots { headline?: string; sub?: string; value?: number; suffix?: string; label?: string; items?: string[]; quote?: string; source?: string; left?: string; right?: string; keyword?: string; }
interface El { type: string; animation?: string; x?: number; y?: number; size?: number; from?: number; to?: number; suffix?: string; label?: string; color?: string; }
interface Sfx { type: string; at: number; volume?: number; }
export interface RecipeOut { onScreenText?: string; referenceText?: string; highlightedKeyword?: string; textAnimation: string; camera: string; transition: string; fx: string; look?: string; elements: El[]; sfx: Sfx[]; }
export interface Recipe { id: string; label: string; use: string; energy: Energy; slots: string[]; build: (s: RecipeSlots, durSec: number) => RecipeOut; }

const clip = (t = '', n = 70) => (t.length > n ? t.slice(0, n - 1) + '…' : t);
const spread = (n: number, from: number, to: number) => Array.from({ length: n }, (_, i) => +(from + (n === 1 ? 0 : (i * (to - from)) / (n - 1))).toFixed(2));

export const RECIPES: Recipe[] = [
  { id: 'hook_question', label: 'প্রশ্নের হুক', use: 'scene 1: a sharp question or claim that grabs attention', energy: 'high', slots: ['headline'],
    build: (s) => ({ onScreenText: clip(s.headline, 50), textAnimation: 'text_slam', camera: 'punch_in', transition: 'whip_pan', fx: 'speed_lines',
      elements: [{ type: 'question_mark', animation: 'overshoot_pop', x: 0.5, y: 0.15, size: 0.2 }],
      sfx: [{ type: 'impact', at: 0.12, volume: 0.65 }, { type: 'whoosh_fast', at: 0, volume: 0.45 }] }) },
  { id: 'kinetic_title', label: 'কাইনেটিক শিরোনাম', use: 'a statement or chapter title, words land one by one', energy: 'mid', slots: ['headline', 'keyword'],
    build: (s) => ({ onScreenText: clip(s.headline, 60), highlightedKeyword: s.keyword, textAnimation: 'word_by_word', camera: 'zoom_in', transition: 'light_sweep', fx: 'light_leak',
      elements: [{ type: 'ornament_divider', animation: 'draw', x: 0.5, y: 0.73, size: 0.1 }],
      sfx: [{ type: 'whoosh_soft', at: 0.05, volume: 0.45 }] }) },
  { id: 'stat_reveal', label: 'সংখ্যা প্রকাশ', use: 'one important number or percentage', energy: 'high', slots: ['value', 'suffix', 'label'],
    build: (s) => ({ onScreenText: clip(s.label || s.headline, 60), textAnimation: 'fade_up', camera: 'push_in_fast', transition: 'zoom', fx: 'particles_burst',
      elements: [{ type: 'counter', animation: 'pop', x: 0.5, y: 0.2, size: 0.28, from: 0, to: s.value ?? 100, suffix: s.suffix ?? '' , label: '' }],
      sfx: [{ type: 'riser', at: 0, volume: 0.4 }, { type: 'tick', at: 0.3, volume: 0.35 }, { type: 'impact', at: 1.1, volume: 0.6 }] }) },
  { id: 'list_stagger', label: 'তালিকা', use: '2–4 short points that appear one after another', energy: 'mid', slots: ['headline', 'items'],
    build: (s, d) => { const items = (s.items || []).slice(0, 4).map((x) => clip(x, 38)); const at = spread(items.length || 1, 0.5, Math.max(0.9, d * 0.6));
      return { onScreenText: items.join('\n'), textAnimation: 'stagger_lines', camera: 'drift', transition: 'slide_left', fx: 'dust',
        elements: [{ type: 'checklist', animation: 'cascade_in', x: 0.5, y: 0.12, size: 0.1 }],
        sfx: at.map((a) => ({ type: 'ui_pop', at: a, volume: 0.4 })) }; } },
  { id: 'quote_card', label: 'উদ্ধৃতি', use: 'a quote, saying or reference text (never invent quotes)', energy: 'low', slots: ['quote', 'source'],
    build: (s) => ({ onScreenText: clip(s.quote, 110), referenceText: s.source, textAnimation: 'mask_reveal', camera: 'ken_burns', transition: 'dissolve', fx: 'bokeh', look: 'golden_hour',
      elements: [{ type: 'quote_mark', animation: 'fade', x: 0.5, y: 0.13, size: 0.11 }],
      sfx: [{ type: 'chime', at: 0.3, volume: 0.35 }] }) },
  { id: 'versus', label: 'তুলনা', use: 'two things compared', energy: 'high', slots: ['left', 'right'],
    build: (s) => ({ onScreenText: `${clip(s.left, 24)}\nVS\n${clip(s.right, 24)}`, textAnimation: 'split_reveal', camera: 'bounce_zoom_beat', transition: 'split_vertical', fx: 'color_pulse',
      elements: [{ type: 'vs_split', animation: 'slam_down', x: 0.5, y: 0.75, size: 0.13 }],
      sfx: [{ type: 'whoosh', at: 0, volume: 0.5 }, { type: 'impact', at: 0.5, volume: 0.6 }] }) },
  { id: 'timeline_step', label: 'ধাপ/সময়রেখা', use: 'a step or a point in time', energy: 'mid', slots: ['headline', 'sub'],
    build: (s) => ({ onScreenText: clip([s.headline, s.sub].filter(Boolean).join('\n'), 80), textAnimation: 'stagger_lines', camera: 'pan_left_to_right', transition: 'push', fx: 'floating_geometry',
      elements: [{ type: 'timeline', animation: 'draw', x: 0.5, y: 0.75, size: 0.14 }],
      sfx: [{ type: 'page_flip', at: 0.1, volume: 0.4 }] }) },
  { id: 'calm_reflect', label: 'শান্ত চিন্তা', use: 'a slow reflective line, emotional or spiritual beat', energy: 'low', slots: ['headline'],
    build: (s) => ({ onScreenText: clip(s.headline, 80), textAnimation: 'blur_in', camera: 'slow_mo_push', transition: 'fade', fx: 'dust', look: 'moonlight',
      elements: [], sfx: [{ type: 'wind_chime', at: 0.4, volume: 0.3 }] }) },
  { id: 'twist_punch', label: 'টুইস্ট/পাঞ্চলাইন', use: 'the surprising turn or punchline', energy: 'high', slots: ['headline', 'keyword'],
    build: (s) => ({ onScreenText: clip(s.headline, 50), highlightedKeyword: s.keyword, textAnimation: 'word_slam_stack', camera: 'crash_zoom', transition: 'camera_flash', fx: 'particles_burst',
      elements: [{ type: 'exclamation_mark', animation: 'stomp_in', x: 0.5, y: 0.15, size: 0.2 }],
      sfx: [{ type: 'vine_boom', at: 0.1, volume: 0.6 }] }) },
  { id: 'end_card', label: 'সমাপনী', use: 'last scene: closing line / call to action', energy: 'low', slots: ['headline', 'sub'],
    build: (s) => ({ onScreenText: clip([s.headline, s.sub].filter(Boolean).join('\n'), 80), textAnimation: 'fade_scale', camera: 'slow_mo_push', transition: 'fade_to_black', fx: 'sparkles',
      elements: [{ type: 'bell_icon', animation: 'swing', x: 0.5, y: 0.76, size: 0.1 }],
      sfx: [{ type: 'chime', at: 0.2, volume: 0.45 }] }) },
];

const BY_ID = new Map(RECIPES.map((r) => [r.id, r]));

/** Prompt block for the orchestrator. */
/** Compact `use` blurbs for the orchestrator prompt (TPM-ceilinged
 * providers): same meaning, fewer words. stat_reveal keeps its full
 * blurb — "one important number or percentage" is how the model knows
 * to use it for numbers (the counter rule). */
const SHORT_USE: Record<string, string> = {
  hook_question: 'scene 1: sharp question or claim',
  kinetic_title: 'statement / chapter title',
  list_stagger: '2–4 short points, staggered',
  quote_card: 'quote / saying / reference (never invent)',
  calm_reflect: 'slow reflective / emotional beat',
};

export function recipePromptBlock(opts?: { compact?: boolean }): string {
  const line = (r: Recipe) =>
    `- ${r.id} [${r.energy}] slots(${r.slots.join(', ')}): ${opts?.compact ? (SHORT_USE[r.id] ?? r.use) : r.use}`;
  return `SCENE RECIPES (preferred). For each scene set "recipe" and "slots"; the engine adds layout, camera, text animation, FX and SFX itself.
${RECIPES.map(line).join('\n')}
Rules: scene 1 = hook_question (or the genre's hook). Last scene = end_card. ONE hero idea per scene. Alternate energy (high -> low -> mid …); never 3 scenes of the same energy in a row; never use the same recipe 3 times in a row.
Slots must contain REAL content from this script (no placeholders). Keep narration/subtitleText as written; slots are only the on-screen copy.
Example shape: "recipe":"stat_reveal","slots":{"value":90,"suffix":"%","label":"লেখার"}`;
}

/** Merge recipe output into scenes. Recipe-controlled fields override model guesses; text slots fill gaps. */
export function applyRecipes<S extends Record<string, any>>(scenes: S[]): S[] {
  const n = scenes.length;
  return scenes.map((sc, i) => {
    let id = String(sc.recipe || '');
    if (!BY_ID.has(id)) { // model gave none/unknown: infer sane default by position
      id = i === 0 ? 'hook_question' : i === n - 1 ? 'end_card' : '';
    }
    const r = BY_ID.get(id);
    if (!r) return sc;
    const slots: RecipeSlots = { headline: sc.onScreenText || sc.title, ...(sc.slots || {}) };
    const out = r.build(slots, Number(sc.durationSec) || 5);
    const merged: any = { ...sc, ...out, recipe: id };
    if (!out.onScreenText && sc.onScreenText) merged.onScreenText = sc.onScreenText;
    // Recipe motion/sound may override, but NEVER the picture: a scene that
    // already has elements keeps them. The old code replaced them with the
    // recipe's — scene 1 always became a lone question_mark.
    if (Array.isArray(sc.elements) && sc.elements.length > 0) merged.elements = sc.elements;
    return merged as S;
  });
}

/** Enforce rhythm: no 3 same-energy or same-recipe scenes in a row (swap the middle one to a neighbour-opposite recipe). */
export function enforceRhythm<S extends Record<string, any>>(scenes: S[]): S[] {
  const out = scenes.map((s) => ({ ...s }));
  const energy = (s: any) => BY_ID.get(s.recipe)?.energy;
  for (let i = 2; i < out.length - 1; i++) {
    const a = out[i - 2], b = out[i - 1], c = out[i];
    if (a.recipe && a.recipe === b.recipe && b.recipe === c.recipe || (energy(a) && energy(a) === energy(b) && energy(b) === energy(c))) {
      const want: Energy = energy(c) === 'low' ? 'high' : 'low';
      const alt = RECIPES.find((r) => r.energy === want && r.id !== 'end_card' && r.id !== 'hook_question' && r.id !== c.recipe && r.slots.every((k) => (c.slots || {})[k] || k === 'headline'));
      if (alt) out[i] = { ...c, recipe: alt.id, slots: { headline: c.onScreenText || c.title, ...(c.slots || {}) } };
    }
  }
  return applyRecipes(out) as S[];
}

/** Snap SFX times to a tempo grid and nudge scene durations to whole beats, keeping total length. */
export function beatSync<S extends { durationSec?: number; sfx?: Array<{ at?: number }> }>(scenes: S[], bpm = 100): S[] {
  const total = scenes.reduce((a, s) => a + (s.durationSec || 0), 0);
  let acc = 0;
  const out = scenes.map((s, i) => {
    const raw = s.durationSec || 4;
    const dur = i === scenes.length - 1 ? Math.max(2, +(total - acc).toFixed(3)) : Math.max(2, +snapToBeat(raw, bpm, 1).toFixed(3));
    acc += dur;
    // SFX are NOT snapped to the music grid any more: planSfx() locks them to the spoken words afterwards.
    const sfx = (s.sfx || []).map((x) => ({ ...x, at: +Math.min(dur - 0.1, Math.max(0, x.at ?? 0)).toFixed(3) }));
    return { ...s, durationSec: dur, sfx } as S;
  });
  return out;
}
