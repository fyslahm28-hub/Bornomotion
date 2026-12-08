// src/utils/captionEngine.ts
// ---------------------------------------------------------------------------
// BornoMotion Caption Engine — ONE source of truth for captions, shared by
//   • the in-app / MediaRecorder canvas renderer  (src/utils/videoExporter.ts)
//   • the server FFmpeg + ASS renderer            (server/renderService.ts)
//
// Fixes three long-standing problems:
//   1. Every scene got the same caption style  -> resolveCaptionStyles()
//   2. Word highlight used equal time per word  -> wordTimings() (grapheme +
//      punctuation-pause weighted, Bengali-safe)
//   3. The server render ignored captionStyle   -> buildCaptionAssDialogue()
//
// Pure TypeScript. No DOM, no Node APIs, no side effects — safe on both sides.
// ---------------------------------------------------------------------------
import { normalizeCaptionStyleId, type CaptionStyleCatalogId } from './bornoCatalog.ts';
import { wordTimeline, captionPages, activePage, type CaptionPage } from './speechTiming.ts';
export { captionPages, activePage };
export type { CaptionPage };

export type CaptionStyleId = CaptionStyleCatalogId;
export type CaptionMood = 'energetic' | 'calm' | 'neutral';

export interface CaptionSceneLike {
  narration?: string;
  subtitleText?: string;
  onScreenText?: string;
  captionAnimation?: string;
  /** 0–1: vertical centre of the caption. Undefined = default bottom position. */
  captionY?: number;
}

export interface CaptionVisualLike {
  captionStyle?: string;
  /** false = use one fixed style for the whole video. Default: true (auto variety). */
  captionAutoVariety?: boolean;
}

export interface WordTiming {
  word: string;
  /** seconds from the start of the scene */
  start: number;
  end: number;
}

// ───────────────────────── text helpers ─────────────────────────

/** Removes [voice tags] such as [laugh] / [whisper] and collapses whitespace. */
export function cleanCaptionText(raw: string | undefined | null): string {
  return String(raw ?? '')
    .replace(/\[[^\]\n]{0,60}\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

let segmenter: { segment(s: string): Iterable<unknown> } | null | undefined;

/** User-perceived length. Bengali conjuncts/matras are NOT over-counted. */
export function graphemeLength(word: string): number {
  if (segmenter === undefined) {
    try {
      const Seg = (Intl as unknown as { Segmenter?: new (l: string, o: object) => { segment(s: string): Iterable<unknown> } })
        .Segmenter;
      segmenter = Seg ? new Seg('bn', { granularity: 'grapheme' }) : null;
    } catch {
      segmenter = null;
    }
  }
  if (segmenter) {
    let n = 0;
    for (const _g of segmenter.segment(word)) {
      void _g;
      n++;
    }
    return n;
  }
  return Array.from(word).length;
}

const STRONG_PAUSE = /[।.!?…]+["'”’)]*$/u;
const SOFT_PAUSE = /[,;:،—–]+["'”’)]*$/u;
const TRAILING_PUNCT = /[\p{P}\p{S}]+$/u;

// ───────────────────────── word timing ─────────────────────────

/**
 * Splits a scene's duration across its words, weighted by how long each word is
 * to SAY (grapheme count) plus a natural pause after commas / dari (।).
 * Far closer to real narration than dur / wordCount.
 */
export function wordTimings(
  input: string | string[],
  durSec: number,
  opts: { lead?: number; tail?: number } = {},
): WordTiming[] {
  const words = (Array.isArray(input) ? input : String(input || '').split(/\s+/)).filter(Boolean);
  if (!words.length) return [];
  const dur = Math.max(0.4, Number(durSec) || 0.4);
  // Syllable-weighted natural speaking pace + pauses at , । ! ? (see speechTiming.ts) — NOT stretched over silence.
  const slots = wordTimeline(words, dur, { tail: opts.tail ?? 0.28 });
  // highlight stays on a word through the pause that follows it (contiguous, no flicker)
  return words.map((word, i) => {
    const start = slots[i].start;
    const end = i + 1 < words.length ? slots[i + 1].start : Math.max(slots[i].end, start + 0.05);
    return { word, start, end: Math.max(end, start + 0.02) };
  });
}

/** Index of the word being spoken at time t (the first word is active from t = 0). */
export function activeWordIndex(timings: WordTiming[], t: number): number {
  let idx = 0;
  for (let i = 0; i < timings.length; i++) {
    if (t >= timings[i].start) idx = i;
    else break;
  }
  return idx;
}

// ───────────────────────── mood & style rotation ─────────────────────────

const TAG_HIGH = /\[[^\]]*(laugh|joy|happy|excit|cheer|shout|proud|energet|wow)[^\]]*\]/i;
const TAG_LOW = /\[[^\]]*(sad|tear|cry|sorrow|whisper|calm|soft|gentle|reverent|slow)[^\]]*\]/i;

/** Cheap, deterministic mood detector: voice tags first, then punctuation & length. */
export function captionMood(raw: string | undefined | null): CaptionMood {
  const src = String(raw ?? '');
  if (TAG_HIGH.test(src)) return 'energetic';
  if (TAG_LOW.test(src)) return 'calm';
  const text = cleanCaptionText(src);
  const words = text ? text.split(' ').length : 0;
  const bangs = (text.match(/[!?]/g) || []).length;
  if (bangs >= 2 || (bangs >= 1 && words <= 8)) return 'energetic';
  if (words >= 22) return 'calm';
  return 'neutral';
}

const POOL_ENERGETIC: CaptionStyleId[] = ['word_pop', 'zoom_punch', 'elastic', 'word_grow'];
const POOL_CALM: CaptionStyleId[] = ['soft_slide_up', 'word_highlight', 'highlight_sweep'];
const POOL_NEUTRAL_REST: CaptionStyleId[] = ['caption_box', 'highlight_sweep', 'word_grow'];

const resolveCache = new WeakMap<object, { key: string; out: CaptionStyleId[] }>();

/**
 * One caption style per scene.
 *  • A scene's own captionAnimation wins (unless the AI simply stamped the same
 *    style on 3+ scenes — then it is treated as the project default).
 *  • Otherwise styles rotate by scene mood, never repeating back-to-back.
 *  • visual.captionAutoVariety === false  → the chosen style everywhere.
 * Result is cached per scenes-array identity (React state is immutable).
 */
export function resolveCaptionStyles(
  scenes: CaptionSceneLike[] | undefined | null,
  visual: CaptionVisualLike | undefined | null,
): CaptionStyleId[] {
  const list = Array.isArray(scenes) ? scenes : [];
  const base = normalizeCaptionStyleId(visual?.captionStyle);
  const auto = visual?.captionAutoVariety !== false;
  const key = `${base}|${auto}|${list.length}`;
  const hit = resolveCache.get(list);
  if (hit && hit.key === key) return hit.out;

  const explicit = list.map((s) => (s?.captionAnimation ? normalizeCaptionStyleId(s.captionAnimation) : null));
  const explicitSet = new Set(explicit.filter(Boolean) as string[]);
  const explicitCount = explicit.filter(Boolean).length;
  const stamped = auto && explicitCount >= 3 && explicitSet.size === 1; // same style on every scene = default, not intent

  const neutralPool = Array.from(new Set<CaptionStyleId>([base, ...POOL_NEUTRAL_REST]));
  const out: CaptionStyleId[] = [];

  list.forEach((scene, i) => {
    const pinned = explicit[i];
    if (pinned && !stamped) {
      out.push(pinned);
      return;
    }
    if (!auto) {
      out.push(base);
      return;
    }
    const mood = captionMood(scene?.narration || scene?.subtitleText);
    const pool = mood === 'energetic' ? POOL_ENERGETIC : mood === 'calm' ? POOL_CALM : neutralPool;
    const prev = out[i - 1];
    const prev2 = out[i - 2];
    const noRepeat = pool.filter((s) => s !== prev);
    const fresh = noRepeat.filter((s) => s !== prev2);
    const choices = fresh.length ? fresh : noRepeat.length ? noRepeat : pool;
    out.push(choices[i % choices.length]);
  });

  resolveCache.set(list, { key, out });
  return out;
}

/** Vertical caption centre, 0–1 of the frame height. */
export function captionAnchorY(scene: CaptionSceneLike | undefined | null, fallback = 0.84): number {
  const y = Number(scene?.captionY);
  return Number.isFinite(y) && y > 0 ? Math.min(0.92, Math.max(0.12, y)) : fallback;
}

// ───────────────────────── duplicate guard ─────────────────────────

// \p{M} (combining marks) must be kept: Bengali vowel signs / matras
// (ি, ু, ো, ্, …) are marks, not letters — stripping them shatters every
// Bengali word into single consonants and the ≥80% overlap test below
// then wrongly hides captions that share only one real word with the title.
export const captionWords = (t: string) =>
  t
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);

/** True when the big on-screen text and the caption would show (almost) the same words. */
export function captionDuplicatesOnScreen(onScreenText: string | undefined, caption: string): boolean {
  const onWords = captionWords(onScreenText || '');
  const capWords = captionWords(caption || '');
  if (!onWords.length || !capWords.length) return false;
  const on = new Set(onWords);
  const cap = new Set(capWords);
  const capInTitle = capWords.filter((w) => on.has(w)).length / capWords.length >= 0.8;
  const titleInCap = onWords.filter((w) => cap.has(w)).length / onWords.length >= 0.8;
  return capInTitle || titleInCap;
}

// ───────────────────────── ASS (FFmpeg / libass) ─────────────────────────

export interface CaptionAssStyleParams {
  fontName: string;
  fontSize: number;
  /** ASS colours, e.g. "&H00FFFFFF" */
  mainColor: string;
  accentColor: string;
  outlineColor: string;
  backColor: string;
  marginH: number;
  marginV: number;
}

/** Extra `Style:` lines. The existing CaptionBar style is reused for `caption_box`. */
export function buildCaptionAssStyleLines(p: CaptionAssStyleParams): string[] {
  const tail = `1,0,0,0,100,100,0,0,1,3,2,2,${p.marginH},${p.marginH},${p.marginV},1`;
  const f = `${p.fontName},${p.fontSize}`;
  return [
    // soft_slide_up: clean white text with dark outline
    `Style: CapSoft,${f},${p.mainColor},${p.accentColor},${p.outlineColor},${p.backColor},${tail}`,
    // karaoke styles: Primary = already-spoken colour, Secondary = not-yet-spoken colour
    `Style: CapKaraoke,${f},${p.accentColor},${p.mainColor},${p.outlineColor},${p.backColor},${tail}`,
    // pop styles: words appear one by one
    `Style: CapPop,${f},${p.mainColor},${p.accentColor},${p.outlineColor},${p.backColor},${tail}`,
  ];
}

export function assStyleNameFor(style: CaptionStyleId): 'CaptionBar' | 'CapSoft' | 'CapKaraoke' | 'CapPop' {
  switch (style) {
    case 'caption_box':
      return 'CaptionBar';
    case 'soft_slide_up':
      return 'CapSoft';
    case 'word_highlight':
    case 'highlight_sweep':
    case 'word_grow':
      return 'CapKaraoke';
    default:
      return 'CapPop';
  }
}

const assWord = (w: string) => w.replace(/\\/g, '/').replace(/\{/g, '(').replace(/\}/g, ')');
const cs = (sec: number) => Math.max(0, Math.round(sec * 100));
const ms = (sec: number) => Math.max(0, Math.round(sec * 1000));

export interface CaptionAssArgs {
  /** formatted ASS times, e.g. 0:00:03.20 */
  start: string;
  end: string;
  style: CaptionStyleId;
  /** raw caption text (voice tags are stripped here) */
  text: string;
  durSec: number;
  width: number;
  height: number;
  /** MarginV of the CaptionBar style, used as the default bottom position */
  marginV: number;
  /** 0–1 explicit vertical centre; omit for the default bottom position */
  anchorY?: number;
  mood?: CaptionMood;
  layer?: number;
  /** explicit per-word timings relative to the dialogue start (used for caption pages) */
  timings?: WordTiming[];
}

/** One ready-to-append `Dialogue:` line for the chosen caption style, or null if empty. */
export function buildCaptionAssDialogue(a: CaptionAssArgs): string | null {
  const clean = cleanCaptionText(a.text);
  if (!clean) return null;
  const layer = a.layer ?? 5;
  const styleName = assStyleNameFor(a.style);
  const timings = a.timings && a.timings.length ? a.timings : wordTimings(clean, a.durSec);
  const cx = Math.round(a.width / 2);
  const mood = a.mood ?? 'neutral';
  const hasAnchor = typeof a.anchorY === 'number';
  const yAnchor = Math.round(a.height * (a.anchorY ?? 0.84));
  const fade = '\\fad(160,160)';

  let tags = fade;
  let body: string;

  if (a.style === 'caption_box') {
    tags = `${hasAnchor ? `\\an5\\pos(${cx},${yAnchor})` : ''}\\fad(180,180)`;
    body = assWord(clean);
  } else if (a.style === 'soft_slide_up') {
    const yb = hasAnchor ? yAnchor : Math.round(a.height - a.marginV);
    tags = `\\an${hasAnchor ? 5 : 2}\\move(${cx},${yb + 26},${cx},${yb},0,320)\\fad(220,200)`;
    body = assWord(clean);
  } else if (a.style === 'word_highlight' || a.style === 'highlight_sweep' || a.style === 'word_grow') {
    // \k = instant switch, \kf = smooth left-to-right sweep. Whole words only (Bengali safe).
    const op = a.style === 'highlight_sweep' ? '\\kf' : '\\k';
    tags = `${hasAnchor ? `\\an5\\pos(${cx},${yAnchor})` : ''}${fade}`;
    const startCs = cs(timings[0].start);
    const parts: string[] = [];
    timings.forEach((t, i) => {
      const nextStart = i + 1 < timings.length ? timings[i + 1].start : t.end;
      const dCs = Math.max(1, cs(nextStart) - cs(t.start));
      parts.push(`{${op}${dCs}}${assWord(t.word)}`);
    });
    body = (startCs > 0 ? `{\\k${startCs}}` : '') + parts.join(' ');
  } else {
    // word_pop / zoom_punch / elastic — each word pops in at its own time.
    tags = `${hasAnchor ? `\\an5\\pos(${cx},${yAnchor})` : ''}${fade}`;
    const over = mood === 'calm' ? 106 : a.style === 'zoom_punch' ? 130 : 116;
    const from = a.style === 'zoom_punch' ? 60 : 50;
    const parts = timings.map((t) => {
      const t0 = ms(t.start);
      let anim: string;
      if (a.style === 'elastic') {
        anim =
          `\\t(${t0},${t0 + 120},\\fscx${over + 10}\\fscy${over + 10})` +
          `\\t(${t0 + 120},${t0 + 220},\\fscx92\\fscy92)` +
          `\\t(${t0 + 220},${t0 + 320},\\fscx100\\fscy100)`;
      } else if (a.style === 'zoom_punch') {
        anim = `\\t(${t0},${t0 + 90},\\fscx${over}\\fscy${over})\\t(${t0 + 90},${t0 + 240},\\fscx100\\fscy100)`;
      } else {
        anim = `\\t(${t0},${t0 + 130},\\fscx${over}\\fscy${over})\\t(${t0 + 130},${t0 + 220},\\fscx100\\fscy100)`;
      }
      // \r clears transforms left over from the previous word (libass keeps them otherwise)
      return `{\\r\\alpha&HFF&\\fscx${from}\\fscy${from}\\t(${t0},${t0 + 1},\\alpha&H00&)${anim}}${assWord(t.word)}`;
    });
    body = parts.join(' ');
  }

  return `Dialogue: ${layer},${a.start},${a.end},${styleName},,0,0,0,,{${tags}}${body}`;
}
