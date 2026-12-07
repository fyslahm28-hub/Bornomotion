// Shared by server (orchestrator) and app (bornoCatalog import normalize).
// Keeps decorative elements OUT of the middle text band and dedupes the
// on-screen text against the subtitle so they never repeat the same line.

const INFO_TYPES = new Set([
  'counter',
  'progress_bar',
  'text',
  'banner',
  'speech_bubble',
  'prayer_beads_counter',
]);

const SLOTS = [
  { x: 0.5, y: 0.13 },
  { x: 0.18, y: 0.14 },
  { x: 0.82, y: 0.14 },
  { x: 0.2, y: 0.73 },
  { x: 0.8, y: 0.73 },
  { x: 0.5, y: 0.73 },
];

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export interface LayoutElement {
  type: string;
  x?: number;
  y?: number;
  size?: number;
  [key: string]: unknown;
}

/** লেখার ব্যান্ডে (y 0.26–0.68) কোনো সাজসজ্জা বসবে না; সর্বোচ্চ ২টি; ছোট সাইজ; একই জায়গায় দুটি নয়। */
export function layoutElements(
  elements: LayoutElement[] | undefined | null,
  opts: { seed?: number; hasArabic?: boolean; hasRef?: boolean } = {},
): LayoutElement[] {
  if (!Array.isArray(elements) || elements.length === 0) return elements ?? [];
  const seed = Number(opts.seed) || 0;
  const hasArabic = !!opts.hasArabic,
    hasRef = !!opts.hasRef;
  const topY = hasArabic ? 0.09 : 0.13; // আরবি লেখা থাকলে ওপরের ব্যান্ড আরও ওপরে
  const botY = hasRef ? 0.76 : 0.73;
  const seen = new Set<string>(),
    picked: LayoutElement[] = [];
  const ordered = [...elements].sort(
    (a, b) =>
      (a && /^(ring|circle)$/.test(a.type) ? 1 : 0) -
      (b && /^(ring|circle)$/.test(b.type) ? 1 : 0),
  );
  for (const el of ordered) {
    if (!el || !el.type || seen.has(el.type)) continue; // একই ধরন দু'বার নয়
    seen.add(el.type);
    picked.push(el);
  }
  // ring + star/… ঠিক একই কেন্দ্রে থাকলে একটি রাখো
  const filtered = picked.filter(
    (el, i) =>
      !picked.some(
        (o, j) =>
          j < i &&
          Math.abs((o.x ?? 0.5) - (el.x ?? 0.5)) < 0.04 &&
          Math.abs((o.y ?? 0.5) - (el.y ?? 0.5)) < 0.04,
      ),
  );
  const limited = filtered.slice(0, 2);
  const n = limited.length;
  return limited.map((el, i) => {
    const info = INFO_TYPES.has(el.type);
    let slot: { x: number; y: number };
    if (info) slot = { x: 0.5, y: botY };
    else if (n === 1) slot = { x: SLOTS[seed % 3].x, y: topY };
    else
      slot =
        i === 0
          ? { x: 0.2 + (seed % 2) * 0.6, y: topY }
          : { x: 0.8 - (seed % 2) * 0.6, y: botY };
    const size = clamp(Number(el.size) || 0.12, 0.07, info ? 0.3 : 0.24);
    return { ...el, x: slot.x, y: slot.y, size };
  });
}

const norm = (t: unknown) =>
  String(t || '')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[।,.!?:;"'“”‘’\-–—()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function overlap(a: string, b: string): number {
  const A = new Set(norm(a).split(' ').filter(Boolean)),
    B = new Set(norm(b).split(' ').filter(Boolean));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  A.forEach((w) => {
    if (B.has(w)) inter++;
  });
  // Use the LONGER text as the denominator: a 1–2 word hook that appears
  // inside a long subtitle is fine; only a near-full repeat is a problem.
  return inter / Math.max(A.size, B.size);
}

export interface DedupeScene {
  onScreenText?: string;
  subtitleText?: string;
  narration?: string;
  highlightedKeyword?: string;
  referenceText?: string;
  [key: string]: unknown;
}

/** স্ক্রিনের লেখা আর সাবটাইটেল প্রায় একই হলে স্ক্রিনের লেখা ছোট "হুক"-এ বদলায়। */
export function dedupeScreenText<T extends DedupeScene>(scene: T): T {
  const on = scene.onScreenText || '',
    sub = scene.subtitleText || scene.narration || '';
  // Already a short hook (≤2 words) — leave it alone.
  if (!on || !sub || norm(on).split(' ').filter(Boolean).length <= 2) return scene;
  if (overlap(on, sub) < 0.7) return scene;
  const kw = (scene.highlightedKeyword || '').trim();
  const words = norm(sub).split(' ').filter(Boolean);
  let hook = '';
  if (scene.referenceText && !overlap(scene.referenceText, sub)) hook = scene.referenceText;
  else if (kw && words.includes(kw)) {
    const i = words.indexOf(kw);
    hook = words.slice(Math.max(0, i - 1), i + 2).join(' ');
  } else
    hook = words
      .filter((w) => w.length > 2)
      .sort((x, y) => y.length - x.length)
      .slice(0, 2)
      .join(' ');
  return hook && hook !== norm(on)
    ? {
        ...scene,
        onScreenText: hook,
        highlightedKeyword: scene.highlightedKeyword || kw || hook.split(' ')[0],
      }
    : scene;
}
