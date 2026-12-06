// src/utils/depthLayers.ts — cheap parallax depth + vignette + grain. Deterministic per scene seed.
function rng(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rgba = (hex: string, a: number) => { const h = hex.replace('#', ''); const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0'), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };

/** 3 layers of soft shapes moving at different speeds. Call right after the background orb. */
export function drawDepthLayers(ctx: CanvasRenderingContext2D, W: number, H: number, t: number, accent: string, seed: number) {
  const r = rng(seed);
  const layers = [{ n: 3, speed: 6, size: 0.20, a: 0.05 }, { n: 3, speed: 14, size: 0.12, a: 0.07 }, { n: 2, speed: 28, size: 0.07, a: 0.09 }];
  ctx.save();
  for (const L of layers) {
    for (let i = 0; i < L.n; i++) {
      const bx = r() * W, by = r() * H, rad = (L.size * (0.6 + r() * 0.8)) * Math.min(W, H);
      const x = (((bx + t * L.speed * (W / 1080)) % (W + rad * 2)) + (W + rad * 2)) % (W + rad * 2) - rad;
      const y = by + Math.sin(t * 0.5 + i) * 12 * (W / 1080);
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, rgba(accent, L.a)); g.addColorStop(1, rgba(accent, 0));
      ctx.fillStyle = g; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  }
  ctx.restore();
}

/** The vignette never changes per frame, so render it once per size into an
 *  offscreen canvas and blit it 1:1 (a full-frame radial gradient every
 *  frame costs ~30ms at 1080x1920; a scaled blit is just as slow in
 *  software rasterizers, so the cache is kept at FULL resolution).
 *  Falls back to a direct gradient fill where `document` is unavailable
 *  (Node/tests). */
let vignetteCache: { key: string; canvas: HTMLCanvasElement } | null = null;
function getVignetteCanvas(W: number, H: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const key = `${W}x${H}`;
  if (vignetteCache && vignetteCache.key === key) return vignetteCache.canvas;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const cctx = c.getContext('2d');
  if (!cctx) return null;
  const v = cctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.38)');
  cctx.fillStyle = v; cctx.fillRect(0, 0, W, H);
  vignetteCache = { key, canvas: c };
  return c;
}

/** Vignette + light film grain. Call after applySceneLook, before foreground text. */
export function drawVignetteGrain(ctx: CanvasRenderingContext2D, W: number, H: number, t: number, grain = 0.05) {
  ctx.save();
  const cached = getVignetteCanvas(W, H);
  if (cached) {
    ctx.drawImage(cached, 0, 0);
  } else {
    const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.38)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  }
  const r = rng(Math.floor(t * 24) + 17); // new grain pattern ~24 times per second
  ctx.fillStyle = `rgba(255,255,255,${grain})`;
  const step = Math.max(3, Math.round(W / 270));
  for (let i = 0; i < 160; i++) ctx.fillRect(r() * W, r() * H, step, step);
  ctx.restore();
}
