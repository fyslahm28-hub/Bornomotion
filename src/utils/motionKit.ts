// src/utils/motionKit.ts — shared motion maths (pure, no DOM). Used by kineticText.ts and the renderer.
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export const easeOutCubic = (p: number) => 1 - Math.pow(1 - clamp01(p), 3);
export const easeInOutCubic = (p: number) => { const c = clamp01(p); return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2; };
export const easeOutExpo = (p: number) => { const c = clamp01(p); return c === 1 ? 1 : 1 - Math.pow(2, -10 * c); };
export const easeOutBack = (p: number, s = 1.70158) => { const c = clamp01(p); return 1 + (s + 1) * Math.pow(c - 1, 3) + s * Math.pow(c - 1, 2); };

/** Damped spring 0->1. stiffness≈170, damping≈14 feels snappy; t in seconds. */
export function spring(t: number, stiffness = 170, damping = 14): number {
  if (t <= 0) return 0;
  const w = Math.sqrt(stiffness);
  const z = damping / (2 * w);
  if (z >= 1) return 1 - Math.exp(-w * t) * (1 + w * t);
  const wd = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + (z * w / wd) * Math.sin(wd * t));
}

/** Progress of item i of n inside a stagger. `each` = delay between items, `dur` = each item's length. */
export function stagger(i: number, t: number, start: number, each: number, dur: number): number {
  return clamp01((t - start - i * each) / dur);
}

/** Split into user-perceived characters. Falls back to code points when Intl.Segmenter is missing. */
export function graphemes(text: string): string[] {
  const S = (Intl as any).Segmenter;
  if (S) return Array.from(new S(undefined, { granularity: 'grapheme' }).segment(text), (x: any) => x.segment as string);
  return Array.from(text);
}

/** Bengali / Arabic / Indic conjunct shaping breaks if glyph clusters are drawn separately: use words there. */
export const needsComplexShaping = (text: string) => /[ঀ-৿؀-ۿऀ-ॿ]/.test(text);

/** Deterministic smooth 1-D noise in [-1,1]. */
export function noise1D(x: number, seed = 1): number {
  const h = (n: number) => { const s = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return s - Math.floor(s); };
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return (h(i) * (1 - u) + h(i + 1) * u) * 2 - 1;
}

/** Handheld-style shake. amp in fraction of frame (0.004 ≈ subtle, 0.012 ≈ strong). */
export function shake(t: number, amp: number, speed = 9, seed = 3) {
  return { dx: noise1D(t * speed, seed) * amp, dy: noise1D(t * speed, seed + 7) * amp, rot: noise1D(t * speed, seed + 13) * amp * 0.5 };
}

/** Barely-there camera life so no scene is ever frozen. Fractions of frame; scale is multiplicative. */
export function idleDrift(t: number, progress: number) {
  return { dx: noise1D(t * 0.35, 5) * 0.004, dy: noise1D(t * 0.3, 9) * 0.003, scale: 1.012 + 0.012 * progress }; // base 1.012 keeps edges covered
}

/** Beat grid helpers (tempo grid for cuts and SFX; independent of the ambient music bed). */
export const beatLen = (bpm: number) => 60 / bpm;
export function snapToBeat(t: number, bpm: number, subdivision = 1): number {
  const g = beatLen(bpm) / subdivision;
  return Math.round(t / g) * g;
}

/**
 * Motion blur by sub-frame accumulation. Only worth using in frame-by-frame (offline) export.
 * draw(tSub) must render the whole frame at time tSub onto `target`.
 */
export function renderWithMotionBlur(
  target: CanvasRenderingContext2D, scratch: CanvasRenderingContext2D,
  W: number, H: number, t: number, frameDur: number, samples: number,
  draw: (ctx: CanvasRenderingContext2D, tSub: number) => void,
) {
  if (samples <= 1) { draw(target, t); return; }
  target.save(); target.clearRect(0, 0, W, H);
  for (let k = 0; k < samples; k++) {
    const ts = t - frameDur * 0.5 + (frameDur * (k + 0.5)) / samples; // 180° shutter
    scratch.clearRect(0, 0, W, H);
    draw(scratch, ts);
    target.globalAlpha = 1 / (k + 1); // running average
    target.drawImage(scratch.canvas, 0, 0);
  }
  target.restore();
}
