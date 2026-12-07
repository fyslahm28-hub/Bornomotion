// server/screenText.ts — keeps the big on-screen text and the scene title from
// repeating the caption or each other. Deterministic, no model calls.
//
// Why this exists (live report on PR #18, 2026-12-07):
//   * title AND onScreenText are both built as the first 6 words of the spoken
//     line (scriptMapping.ts shortHook), so the same words showed twice on
//     screen: once big, once as the caption.
//   * the same big text could repeat 3+ scenes apart (end card on scenes 18-21);
//     diversifyAdjacentScenes only looks back 2 scenes and
//     enforceGlobalTitleUniqueness only compared `title`, never `onScreenText`.

const norm = (s: unknown = ''): string =>
  String(s ?? '').toLowerCase().replace(/[\s\p{P}]+/gu, ' ').trim();

/** Count user-perceived characters so Bengali conjuncts/matras are not over-counted. */
function graphemeLength(w: string): number {
  try {
    const Seg = (Intl as any).Segmenter;
    if (Seg) return [...new Seg('bn', { granularity: 'grapheme' }).segment(w)].length;
  } catch {
    // fall through
  }
  return [...w].length;
}

// Very common Bengali + English function words. Not exhaustive on purpose.
const STOP = new Set(
  (
    'এবং ও আর কিন্তু তবে যে যা যেন এই সেই ওই এটা সেটা তার তাদের আমার আমাদের তোমার আপনার ' +
    'করে করা করি করলাম করলে হয় হয়ে হলো হলে হবে হচ্ছে ছিল আছে আছি থাকে থেকে জন্য সাথে দিয়ে ' +
    'না কি কী কেন কোন খুব অনেক একটু একটি একটা এখন তখন সব সবাই সবসময় আরও ওপর নিয়ে পর আগে ' +
    'the a an and or but of to in on for with is are was were this that it'
  ).split(' '),
);

/**
 * A short, natural "key phrase": a CONTIGUOUS window of `size` words (default 2)
 * centred on the most meaningful content word of the sentence. Contiguous so it
 * always reads like real Bengali ("আল্লাহর নাম"), never a word salad.
 * `skip` asks for the next-best window (used when the first one is already taken).
 */
export function keyPhrase(text: string, size = 2, skip = 0): string {
  const toks = String(text || '')
    .replace(/[\p{P}]+/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (toks.length === 0) return '';
  if (toks.length <= size) return toks.join(' ');
  const weight = (w: string) => (STOP.has(w.toLowerCase()) ? 0 : graphemeLength(w));
  const cands: { text: string; score: number; i: number }[] = [];
  for (let i = 0; i + size <= toks.length; i++) {
    const win = toks.slice(i, i + size);
    const score =
      win.reduce((a, w) => a + weight(w), 0) -
      (STOP.has(win[0].toLowerCase()) ? 3 : 0) -
      (STOP.has(win[win.length - 1].toLowerCase()) ? 3 : 0);
    cands.push({ text: win.join(' '), score, i });
  }
  cands.sort((a, b) => b.score - a.score || a.i - b.i);
  const seen = new Set<string>();
  const uniqueC = cands.filter((c) => (seen.has(norm(c.text)) ? false : (seen.add(norm(c.text)), true)));
  return (uniqueC[Math.min(skip, uniqueC.length - 1)] || uniqueC[0]).text;
}

/**
 * True when `text` is just a copy of a run of the caption: a contiguous slice of
 * it (3+ words), or the caption is a slice of it. A 1-2 word emphasis or a
 * non-contiguous key phrase is NOT an echo.
 */
export function echoesCaption(text: unknown, caption: unknown): boolean {
  const a = norm(text);
  const b = norm(caption);
  if (!a || !b) return false;
  if (a === b) return true;
  const wa = a.split(' ').length;
  if (wa >= 3 && (b.startsWith(a) || b.includes(` ${a} `) || b.endsWith(` ${a}`) || b.includes(a))) return true;
  const wb = b.split(' ').length;
  if (wb >= 3 && wa >= wb && a.includes(b)) return true;
  return false;
}

type SceneLike = Record<string, any>;

const captionOf = (s: SceneLike): string => String(s.subtitleText || s.narration || '');

/**
 * 1) Big on-screen text that merely copies the caption becomes a key phrase.
 * 2) The same on-screen text anywhere earlier in the video is rewritten to the
 *    next-best key phrase of THIS scene's own line.
 * 3) The title is made distinct from the caption and from every earlier title.
 * Scenes whose onScreenText is empty are left alone.
 */
export function uniquifyScreenText<S extends SceneLike>(scenes: S[]): S[] {
  const out = scenes.map((s) => ({ ...s }) as SceneLike);
  const seenScreen = new Set<string>();
  const seenTitle = new Set<string>();

  for (const s of out) {
    const caption = captionOf(s);
    const base = String(s.narration || s.subtitleText || '');

    // --- big on-screen text ---
    if (s.onScreenText && String(s.onScreenText).trim()) {
      let text = String(s.onScreenText);
      if (caption && echoesCaption(text, caption)) {
        const kp = keyPhrase(base || caption);
        if (kp) text = kp;
      }
      let key = norm(text);
      for (let skip = 1; key && seenScreen.has(key) && skip <= 4; skip++) {
        const alt = keyPhrase(base || caption, 2, skip);
        if (!alt || norm(alt) === key) break;
        text = alt;
        key = norm(text);
      }
      if (key && seenScreen.has(key)) {
        // last resort: a different slice of this scene's own line (tail words)
        const tail = base.trim().split(/\s+/).slice(-3).join(' ');
        if (tail && !seenScreen.has(norm(tail))) {
          text = tail;
          key = norm(tail);
        }
      }
      s.onScreenText = text;
      if (key) seenScreen.add(key);
    }

    // --- title ---
    let title = String(s.title || '').trim();
    const mustChange = !title || (caption && echoesCaption(title, caption)) || seenTitle.has(norm(title));
    if (mustChange) {
      const first = String(s.onScreenText || '').split('\n')[0].trim();
      const cands = [
        first,
        keyPhrase(base || caption, 2, 0),
        keyPhrase(base || caption, 2, 1),
        keyPhrase(base || caption, 2, 2),
        keyPhrase(base || caption, 2, 3),
      ];
      const pick = cands.find((c) => c && !seenTitle.has(norm(c)) && !(caption && echoesCaption(c, caption)));
      if (pick) title = pick;
    }
    s.title = title;
    if (norm(title)) seenTitle.add(norm(title));
  }
  return out as S[];
}
