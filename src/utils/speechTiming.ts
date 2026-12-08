// src/utils/speechTiming.ts — how long a spoken line really takes, word by word.
//
// WHY: captions used `dur / wordCount` for every word (a 1-syllable "সে" got as long as
// "প্রতিক্রিয়া"), ignored commas/dandas (people pause there), and spread the words over the
// WHOLE scene including the silent tail. This module models normal speech:
//   * time per word ∝ syllables (Bengali conjunct-aware), * pause after , ; : । ! ? …
//   * natural conversational pace ≈ 5 syllables/sec (≈ 2.4 Bengali words/sec).
export const SYLLABLES_PER_SEC = 5.8;
const LEAD = 0.12;

/** Syllables in one word. Bengali: each vowel (independent or matra) = 1; a consonant cluster without a vowel sign = 1 (inherent vowel). */
export function syllables(word: string): number {
  const w = word.normalize('NFC').replace(/[^\p{L}\p{N}\p{M}]/gu, '');
  if (!w) return 0;
  if (/[ঀ-৿]/.test(w)) {
    let n = 0;
    const ch = Array.from(w);
    for (let i = 0; i < ch.length; i++) {
      const c = ch[i];
      if (/[অ-ঔ]/.test(c)) n++;                       // independent vowel
      else if (/[া-ৌৗ]/.test(c)) n++;           // vowel sign (matra)
      else if (/[ক-হড়-য়]/.test(c)) {        // consonant
        const next = ch[i + 1];
        const joins = next === '্';                        // hasanta -> joins next consonant, no vowel here
        const hasSign = !!next && /[া-ৌৗ]/.test(next);
        const isLast = i === ch.length - 1 || (ch[i + 1] && /[ঁংঃ]/.test(ch[i + 1]));
        if (!joins && !hasSign && !(isLast && n > 0)) n++;      // inherent vowel (final one is usually dropped)
      } else if (/[0-9০-৯]/.test(c)) n += 1;           // digits: ~1 syllable each (rough)
    }
    return Math.max(1, n);
  }
  if (/\d/.test(w)) return Math.max(1, w.length);
  const groups = w.toLowerCase().match(/[aeiouy]+/g);
  return Math.max(1, groups ? groups.length : Math.ceil(w.length / 3));
}

/** Pause (seconds) a speaker takes after this token. */
export function pauseAfter(token: string): number {
  const t = token.trim();
  if (/[।.!?]["'”’)]*$/.test(t)) return /\.{2,}$|…$/.test(t) ? 0.45 : 0.32;
  if (/…$/.test(t)) return 0.45;
  if (/[,;:،]["'”’)]*$/.test(t)) return 0.14;
  if (/[—–-]$/.test(t)) return 0.15;
  return 0;
}

export interface WordSlot { start: number; end: number; }

/** Natural (unscaled) speaking time of a text, seconds. */
export function naturalSpeechSec(text: string): number {
  const toks = (text || '').replace(/\[[^\]]*\]/g, ' ').trim().split(/\s+/).filter(Boolean);
  let t = 0;
  toks.forEach((w, i) => { t += syllables(w) / SYLLABLES_PER_SEC + (i < toks.length - 1 ? pauseAfter(w) : 0); });
  return t;
}

/**
 * Per-word start/end for captions inside a scene of `dur` seconds.
 * Speech starts after a short lead-in; if the scene is longer than natural speech the words are
 * paced at natural speed (not stretched) and the last word stays lit; if shorter, they are compressed
 * (never below 55% of natural speed so it still reads).
 */
export function wordTimeline(words: string[], dur: number, opts: { tail?: number } = {}): WordSlot[] {
  const n = words.length;
  if (n === 0) return [];
  const tail = opts.tail ?? 0.3;
  const weights = words.map((w) => Math.max(0.12, syllables(w) / SYLLABLES_PER_SEC));
  const pauses = words.map((w, i) => (i < n - 1 ? pauseAfter(w) : 0));
  const natural = weights.reduce((a, b) => a + b, 0) + pauses.reduce((a, b) => a + b, 0);
  const room = Math.max(0.5, dur - LEAD - tail);
  // shorter scene than natural speech => compress to fit (a synced voice always fits); longer => keep natural pace
  const useScale = natural > room ? Math.max(room / natural, 0.3) : Math.min(1.15, Math.max(1, room / natural * 0.0 + 1));
  const out: WordSlot[] = [];
  let t = LEAD;
  for (let i = 0; i < n; i++) {
    const d = weights[i] * useScale;
    out.push({ start: t, end: t + d });
    t += d + pauses[i] * useScale;
  }
  return out;
}

/** Index of the word being spoken at localTime (last word stays lit; -1 before speech starts). */
export function currentWord(slots: WordSlot[], localTime: number): number {
  if (!slots.length || localTime < slots[0].start) return -1;
  for (let i = slots.length - 1; i >= 0; i--) if (localTime >= slots[i].start) return i;
  return -1;
}

// ───────────────────────── caption pages (phrases) ─────────────────────────
// A pro-style caption shows ONE short phrase at a time (≈ 2–5 words) that changes with the speech,
// not the whole sentence at once. The same pages drive: captions, per-phrase picture changes,
// camera kicks (beats) — so everything changes on the same spoken words.
export interface CaptionPage {
  index: number;
  text: string;
  words: string[];
  /** seconds from scene start: the page is on screen in [start, end) */
  start: number;
  end: number;
  /** per-word slots RELATIVE to page.start */
  slots: WordSlot[];
}

const STRIP_TAGS = (s: string) => String(s ?? '').replace(/\[[^\]\n]{0,60}\]/g, ' ').replace(/\s+/g, ' ').trim();
const STRONG = /[।.!?…]+["'”’)]*$/u;
const SOFT = /[,;:،—–]+["'”’)]*$/u;

/** Splits a line into phrases: sentence ends first, then balanced chunks (soft punctuation preferred). */
export function splitPhrases(text: string, maxWords = 5): string[][] {
  const words = STRIP_TAGS(text).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const sentences: string[][] = [];
  let cur: string[] = [];
  for (const w of words) { cur.push(w); if (STRONG.test(w)) { sentences.push(cur); cur = []; } }
  if (cur.length) sentences.push(cur);
  const pages: string[][] = [];
  for (const sent of sentences) {
    if (sent.length <= maxWords) { pages.push(sent); continue; }
    const parts = Math.ceil(sent.length / maxWords);
    const target = sent.length / parts;
    let i = 0;
    while (i < sent.length) {
      const remainingParts = Math.max(1, Math.round((sent.length - i) / target));
      if (remainingParts <= 1) { pages.push(sent.slice(i)); break; }
      const ideal = Math.round((sent.length - i) / remainingParts);
      let cut = Math.min(sent.length - i, Math.max(1, ideal));
      for (const d of [0, -1, 1, -2, 2]) {          // prefer a break right after a comma near the ideal cut
        const c = cut + d;
        if (c >= 2 && c <= maxWords && i + c < sent.length && SOFT.test(sent[i + c - 1])) { cut = c; break; }
      }
      pages.push(sent.slice(i, i + cut)); i += cut;
    }
  }
  // no one-word orphans
  for (let k = pages.length - 1; k > 0; k--) {
    if (pages[k].length === 1 && pages[k - 1].length < maxWords + 1 && !STRONG.test(pages[k - 1][pages[k - 1].length - 1])) { pages[k - 1] = pages[k - 1].concat(pages[k]); pages.splice(k, 1); }
  }
  return pages;
}

/** Pages with real start/end times inside a scene of `dur` seconds. Deterministic: same text => same pages. */
export function captionPages(text: string, dur: number, opts: { maxWords?: number; tail?: number } = {}): CaptionPage[] {
  const groups = splitPhrases(text, opts.maxWords ?? 5);
  if (!groups.length) return [];
  const all = groups.flat();
  const d = Math.max(0.4, Number(dur) || 0.4);
  const slots = wordTimeline(all, d, { tail: opts.tail });
  const pages: CaptionPage[] = [];
  let k = 0;
  groups.forEach((g, index) => {
    const first = slots[k], last = slots[k + g.length - 1];
    const start = index === 0 ? 0 : Math.max(0, first.start - 0.05);
    pages.push({ index, text: g.join(' '), words: g, start, end: d, slots: g.map((_, j) => ({ start: slots[k + j].start - start, end: slots[k + j].end - start })) });
    void last; k += g.length;
  });
  for (let i = 0; i < pages.length - 1; i++) pages[i].end = pages[i + 1].start;
  return pages;
}

export function activePage(pages: CaptionPage[], t: number): CaptionPage | null {
  if (!pages.length) return null;
  let hit = pages[0];
  for (const p of pages) if (t >= p.start) hit = p; else break;
  return hit;
}
