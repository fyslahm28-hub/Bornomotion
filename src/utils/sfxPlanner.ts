// src/utils/sfxPlanner.ts — sound effects that land ON the spoken word.
// Before: the model guessed `at` (0.1–0.6 s) and beatSync snapped it to a MUSIC grid, so SFX never
// matched what was being said. Now each cue is locked to a real word start, transitions get a short
// lead-in whoosh, density is capped and the same sound never repeats back-to-back.
// Pure (no DOM / Node). Run it after scene durations are final (and again after voice sync).
import { wordTimeline, splitPhrases } from './speechTiming.ts';

export interface SfxCue { type: string; at: number; volume?: number }
/** A cue as stored on a scene: `at` may be missing (the planner assigns it). Matches SceneSfxItem, where `at` is optional. */
export interface SfxCueInput { type: string; at?: number; volume?: number }
export interface SfxSceneLike {
  narration?: string; subtitleText?: string; durationSec?: number; transition?: string; recipe?: string;
  highlightedKeyword?: string; onScreenText?: string; sfx?: SfxCueInput[];
}
export interface PlanSfxOptions {
  /** sounds that must never be used (calm / Islamic content) */
  forbidden?: ReadonlySet<string>;
  /** transition whoosh volume (0–1). 0 turns transition sounds off */
  transitionVolume?: number;
  /** minimum seconds between two one-shot sounds (default 0.8) */
  minGap?: number;
}

const BEDS = new Set(['water', 'wind', 'birds', 'rain', 'heartbeat', 'fire', 'stream', 'ocean_waves', 'crickets', 'crowd_murmur', 'wind_chime', 'heartbeat_fast', 'rumble']);
const SOFT_SAFE = new Set(['chime', 'wind_chime', 'singing_bowl', 'whoosh_soft', 'air', 'hush', 'bell', 'ding', 'sparkle', 'leaf', 'wood']);

// word → sound (matched on the spoken word itself)
const KEYWORD_SFX: Array<[RegExp, string]> = [
  [/(টাকা|দাম|ডলার|টাকার|লাভ|বেতন|ধনী|ক্যাশ|money|price|dollar|profit)/i, 'ka_ching'],
  [/(বিস্ফোরণ|ধাক্কা|আঘাত|ভেঙে|ভাঙ|পড়ে গেল|বিপদ|crash|boom|explod)/i, 'impact'],
  [/(আগুন|জ্বল|পুড়ে|fire|burn)/i, 'fire'],
  [/(হাসি|হেসে|মজা|কৌতুক|funny|laugh)/i, 'rimshot'],
  [/(হঠাৎ|অবাক|চমক|আশ্চর্য|বিস্ময়|suddenly|shock|surpris)/i, 'stinger'],
  [/(দৌড়|ছুটে|দ্রুত|পালা|run|rush|fast)/i, 'whoosh_fast'],
  [/(ঘড়ি|সময়|মিনিট|সেকেন্ড|clock|time)/i, 'clock_tick'],
  [/(ফোন|মেসেজ|নোটিফিকেশন|কল|phone|message|notification)/i, 'notification'],
  [/(সফল|জিত|বিজয়|পুরস্কার|win|success)/i, 'success'],
  [/(ব্যর্থ|হার|ভুল|fail|wrong|lose)/i, 'fail_womp'],
  [/(বৃষ্টি|rain)/i, 'water_drip'],
  [/(প্রশ্ন|কেন|কীভাবে|কি করে|why|how)/i, 'tick'],
];
const ALT: Record<string, string[]> = {
  stinger: ['impact', 'dramatic_hit', 'suspense_sting'], impact: ['punch_hit', 'dramatic_hit', 'stinger'], ka_ching: ['coin', 'success', 'ui_pop'],
  rimshot: ['boing', 'cartoon_bonk', 'ui_pop'], whoosh_fast: ['whoosh', 'zip_zoom', 'swoosh_up'], ui_pop: ['pop', 'click', 'tick'], tick: ['click', 'clock_tick', 'pop'],
  notification: ['ding', 'chime', 'ui_pop'], success: ['level_up', 'chime', 'sparkle'], fail_womp: ['error_buzz', 'sad_trombone', 'tick'], clock_tick: ['tick', 'click', 'pop'],
  chime: ['bell', 'ding', 'sparkle'], water_drip: ['drop', 'bubble', 'pop'], fire: ['rumble', 'whoosh_soft', 'tick'],
};
const DIGIT = /[0-9০-৯]/;
const TRANSITION_SFX: Array<[RegExp, string, number]> = [
  [/(cut|glitch|flash|whip|zoom|punch|shake)/i, 'whoosh_fast', 1],
  [/(slide|swipe|push|wipe|slice|roll)/i, 'ui_swipe', 1],
  [/(page|flip|fold|curl)/i, 'page_flip', 1],
  [/(spin|rotate|swirl|twirl)/i, 'swoosh_up', 1],
];

function emphasisScore(w: string, kw: string): { score: number; type?: string } {
  const bare = w.replace(/[\p{P}\p{S}]+$/gu, '');
  let score = 0, type: string | undefined;
  if (kw && bare && kw.includes(bare)) score += 4;
  for (const [re, t] of KEYWORD_SFX) if (re.test(bare)) { score += 3; type = t; break; }
  if (DIGIT.test(bare)) { score += 3; type = type || 'ui_pop'; }
  if (/[!]$/.test(w)) score += 3;
  if (/[?]$/.test(w)) score += 2;
  return { score, type };
}

export function planSfx<S extends SfxSceneLike>(scenes: S[], opts: PlanSfxOptions = {}): S[] {
  const forbid = opts.forbidden ?? new Set<string>();
  const soft = forbid.size > 0;
  const minGap = opts.minGap ?? 0.8;
  const tv = opts.transitionVolume ?? 0.3;
  const ok = (t: string) => !!t && t !== 'none' && t !== 'custom' && !forbid.has(t) && (!soft || SOFT_SAFE.has(t) || !forbid.has(t));
  const out = scenes.map((s) => ({ ...s, sfx: [] as SfxCue[] })) as Array<Omit<S, 'sfx'> & { sfx: SfxCue[] }>;
  const starts: number[] = []; let acc = 0;
  scenes.forEach((s) => { starts.push(acc); acc += Math.max(1, Number(s.durationSec) || 4); });

  // 1) keep ambience beds exactly where they were (they are not word-locked)
  scenes.forEach((s, i) => (s.sfx || []).forEach((c) => { if (BEDS.has(String(c.type)) && ok(String(c.type))) out[i].sfx.push({ ...c, at: Math.max(0, c.at || 0) }); }));

  // 2) word-locked hits
  const abs: Array<{ t: number; i: number; cue: SfxCue; prio: number }> = [];
  scenes.forEach((s, i) => {
    const dur = Math.max(1, Number(s.durationSec) || 4);
    const text = String(s.subtitleText || s.narration || '');
    const words = splitPhrases(text, 99).flat();
    if (!words.length || dur < 1.6) return;
    const slots = wordTimeline(words, dur);
    const kw = String(s.highlightedKeyword || '').trim();
    const ranked = words.map((w, k) => ({ k, ...emphasisScore(w, kw) })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score || a.k - b.k);
    const original = (s.sfx || []).filter((c) => !BEDS.has(String(c.type)) && ok(String(c.type)));
    const picks: Array<{ k: number; type: string; vol: number; prio: number }> = [];
    const take = Math.min(3, Math.max(original.length, ranked.length ? 1 : 0), 3);
    const used = new Set<number>();
    for (const r of ranked) {
      if (picks.length >= Math.min(2, take || 1)) break;
      if ([...used].some((u) => Math.abs(u - r.k) < 2)) continue; // not on neighbouring words
      const type = (r.type && ok(r.type) ? r.type : original[picks.length]?.type) || (soft ? 'chime' : 'ui_pop');
      picks.push({ k: r.k, type: ok(type) ? type : 'chime', vol: original[picks.length]?.volume ?? 0.5, prio: r.score });
      used.add(r.k);
    }
    // model/recipe sounds with no matching word: lock to the first word of a later phrase (spread over the line)
    original.forEach((c, n) => {
      if (picks.length >= 3 || picks.some((p) => p.type === c.type)) return;
      const k = Math.min(words.length - 1, Math.round(((n + 1) / (original.length + 1)) * (words.length - 1)));
      if ([...used].some((u) => Math.abs(u - k) < 2)) return;
      picks.push({ k, type: String(c.type), vol: c.volume ?? 0.45, prio: 1 }); used.add(k);
    });
    for (const p of picks) {
      const at = Math.max(0, Math.min(dur - 0.15, slots[p.k].start - 0.03)); // a hair BEFORE the word, like an editor would
      abs.push({ t: starts[i] + at, i, cue: { type: p.type, at: +at.toFixed(3), volume: +Math.min(0.8, Math.max(0.2, p.vol)).toFixed(2) }, prio: p.prio });
    }
  });

  // 3) transition whooshes: start slightly BEFORE the cut (end of previous scene)
  if (tv > 0) {
    scenes.forEach((s, i) => {
      if (i === 0) return;
      const tr = String(s.transition || 'fade');
      const hit = TRANSITION_SFX.find(([re]) => re.test(tr));
      if (!hit || !ok(hit[1])) return;
      const prevDur = Math.max(1, Number(scenes[i - 1].durationSec) || 4);
      const at = Math.max(0, prevDur - 0.16);
      abs.push({ t: starts[i - 1] + at, i: i - 1, cue: { type: hit[1], at: +at.toFixed(3), volume: tv }, prio: 0.5 });
    });
  }

  // 4) density + variety: highest priority wins; ≥ minGap apart; no identical neighbours within 6 s
  abs.sort((a, b) => b.prio - a.prio || a.t - b.t);
  const kept: typeof abs = [];
  for (const c of abs) {
    if (kept.some((k) => Math.abs(k.t - c.t) < minGap)) continue;
    if (kept.some((k) => k.cue.type === c.cue.type && Math.abs(k.t - c.t) < 6)) {
      // same sound twice within 6 s sounds like a bug: use a sibling sound instead (or drop weak ones)
      const alt = (ALT[c.cue.type] || []).find((a) => ok(a) && !kept.some((k) => k.cue.type === a && Math.abs(k.t - c.t) < 6));
      if (!alt) continue;
      c.cue = { ...c.cue, type: alt };
    }
    if (out[c.i].sfx.filter((x) => !BEDS.has(x.type)).length >= 3) continue;
    kept.push(c); out[c.i].sfx.push(c.cue);
  }
  out.forEach((s) => s.sfx.sort((a, b) => a.at - b.at));
  return out as unknown as S[];
}
