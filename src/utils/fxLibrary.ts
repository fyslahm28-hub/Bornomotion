// src/utils/fxLibrary.ts — distinct looks for FX ids that previously all fell back to generic dots.
// Called at the top of drawProceduralFx. Returns true when it drew the effect.
function rng(seed: number) { let s = seed | 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rgba = (hex: string, a: number) => { const h = (hex || '#ffffff').replace('#', ''); const n = parseInt((h.length === 3 ? h.split('').map((c) => c + c).join('') : h).padEnd(6, '0').slice(0, 6), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
const TAU = Math.PI * 2;
type Fx = (ctx: CanvasRenderingContext2D, W: number, H: number, t: number, accent: string, k: number, rnd: () => number, u: number) => void;

const FX: Record<string, Fx> = {
  speed_lines(ctx, W, H, t, accent, k, rnd) {
    const cx = W / 2, cy = H * 0.46, n = 46;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rnd() * 0.05, len = (0.25 + rnd() * 0.5) * Math.max(W, H), off = ((t * (1.8 + rnd() * 2.2) + rnd()) % 1);
      const r0 = Math.max(W, H) * (0.16 + off * 0.5), r1 = r0 + len * 0.22;
      ctx.strokeStyle = rgba('#ffffff', 0.10 * k * (1 - off)); ctx.lineWidth = 1.5 + rnd() * 3;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.stroke();
    }
  },
  particles_burst(ctx, W, H, t, accent, k, rnd, u) {
    const cx = W / 2, cy = H * 0.42, n = 70, cyc = (t % 2.4) / 2.4;
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU, sp = (0.15 + rnd() * 0.6) * Math.min(W, H), p = 1 - Math.pow(1 - cyc, 2.2), d = sp * p, g = 90 * u * cyc * cyc;
      ctx.fillStyle = rgba(i % 3 ? accent : '#ffffff', (1 - cyc) * 0.85 * k); ctx.beginPath(); ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d + g, (2 + rnd() * 5) * u * (1 - cyc * 0.5), 0, TAU); ctx.fill();
    }
  },
  confetti(ctx, W, H, t, accent, k, rnd, u) {
    const cols = [accent, '#FFD166', '#EF476F', '#06D6A0', '#118AB2', '#ffffff'];
    for (let i = 0; i < 90; i++) {
      const x0 = rnd() * W, sp = 0.12 + rnd() * 0.25, ph = rnd(), y = ((t * sp + ph) % 1) * (H + 80 * u) - 40 * u, x = x0 + Math.sin(t * 2 + i) * 22 * u;
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * (1 + rnd() * 4) + i); ctx.fillStyle = rgba(cols[i % cols.length], 0.9 * k); ctx.fillRect(-7 * u, -3.5 * u, 14 * u, 7 * u * (0.4 + Math.abs(Math.sin(t * 5 + i)))); ctx.restore();
    }
  },
  snow(ctx, W, H, t, accent, k, rnd, u) { for (let i = 0; i < 110; i++) { const sp = 0.05 + rnd() * 0.12, x = (rnd() * W + Math.sin(t + i) * 24 * u + W) % W, y = ((t * sp + rnd()) % 1) * H; ctx.fillStyle = rgba('#ffffff', (0.35 + rnd() * 0.5) * k); ctx.beginPath(); ctx.arc(x, y, (2 + rnd() * 5) * u, 0, TAU); ctx.fill(); } },
  rain(ctx, W, H, t, accent, k, rnd, u) { ctx.lineCap = 'round'; for (let i = 0; i < 120; i++) { const sp = 0.9 + rnd() * 0.8, x = rnd() * W, y = ((t * sp + rnd()) % 1) * (H + 120 * u) - 60 * u; ctx.strokeStyle = rgba('#cfe8ff', 0.42 * k); ctx.lineWidth = 2.2 * u; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 7 * u, y + 28 * u); ctx.stroke(); } },
  lens_flare(ctx, W, H, t, accent, k, rnd, u) {
    const x = W * (0.2 + 0.6 * ((t * 0.08) % 1)), y = H * 0.22, R = Math.min(W, H) * 0.35;
    const g = ctx.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, rgba('#ffffff', 0.55 * k)); g.addColorStop(0.2, rgba(accent, 0.3 * k)); g.addColorStop(1, rgba(accent, 0)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    for (let i = 1; i <= 4; i++) { const fx = x + (W / 2 - x) * i * 0.45, fy = y + (H / 2 - y) * i * 0.45; ctx.fillStyle = rgba(i % 2 ? accent : '#ffffff', 0.12 * k); ctx.beginPath(); ctx.arc(fx, fy, (14 + i * 9) * u, 0, TAU); ctx.fill(); }
  },
  scanlines(ctx, W, H, t, accent, k, rnd, u) { ctx.fillStyle = `rgba(0,0,0,${0.16 * k})`; for (let y = 0; y < H; y += 4 * u + 1) ctx.fillRect(0, y, W, 1.6 * u); const by = ((t * 0.18) % 1.2 - 0.1) * H; const g = ctx.createLinearGradient(0, by - 60 * u, 0, by + 60 * u); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, `rgba(255,255,255,${0.06 * k})`); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, by - 60 * u, W, 120 * u); },
  halftone(ctx, W, H, t, accent, k, rnd, u) { const step = 34 * u; for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) { const d = Math.hypot(x - W * 0.8, y - H * 0.2) / Math.max(W, H), r = Math.max(0, (1 - d) * 11 * u) * (0.8 + 0.2 * Math.sin(t * 2 + x * 0.01)); if (r > 0.4) { ctx.fillStyle = rgba(accent, 0.22 * k); ctx.beginPath(); ctx.arc(x + ((y / step) % 2) * step * 0.5, y, r, 0, TAU); ctx.fill(); } } },
  floating_geometry(ctx, W, H, t, accent, k, rnd, u) {
    for (let i = 0; i < 14; i++) { const x = (rnd() * W + t * (6 + rnd() * 14) * u) % W, y = H * (0.08 + rnd() * 0.84) + Math.sin(t * 0.6 + i) * 16 * u, s = (14 + rnd() * 40) * u, kind = i % 3; ctx.save(); ctx.translate(x, y); ctx.rotate(t * (0.2 + rnd() * 0.5) * (i % 2 ? 1 : -1)); ctx.strokeStyle = rgba(i % 4 ? accent : '#ffffff', 0.35 * k); ctx.lineWidth = 2 * u; ctx.beginPath(); if (kind === 0) ctx.rect(-s / 2, -s / 2, s, s); else if (kind === 1) { ctx.moveTo(0, -s / 2); ctx.lineTo(s / 2, s / 2); ctx.lineTo(-s / 2, s / 2); ctx.closePath(); } else ctx.arc(0, 0, s / 2, 0, TAU); ctx.stroke(); ctx.restore(); }
  },
  aurora(ctx, W, H, t, accent, k, rnd, u) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let b = 0; b < 3; b++) { const base = H * (0.18 + b * 0.09), col = ['#34D399', accent, '#60A5FA'][b]; ctx.beginPath(); ctx.moveTo(0, 0); for (let x = 0; x <= W; x += W / 24) ctx.lineTo(x, base + Math.sin(x * 0.006 + t * (0.5 + b * 0.2) + b) * 60 * u + Math.sin(x * 0.015 - t) * 20 * u); ctx.lineTo(W, 0); ctx.closePath(); const g = ctx.createLinearGradient(0, 0, 0, base + 90 * u); g.addColorStop(0, rgba(col, 0)); g.addColorStop(1, rgba(col, 0.11 * k)); ctx.fillStyle = g; ctx.fill(); }
    ctx.restore();
  },
  god_rays(ctx, W, H, t, accent, k) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; const ox = W * 0.78, oy = -H * 0.05;
    for (let i = 0; i < 9; i++) { const a = Math.PI * (0.52 + i * 0.045) + Math.sin(t * 0.3 + i) * 0.015, w = 0.03 + (i % 3) * 0.015, L = Math.max(W, H) * 1.5; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox + Math.cos(a - w) * L, oy + Math.sin(a - w) * L); ctx.lineTo(ox + Math.cos(a + w) * L, oy + Math.sin(a + w) * L); ctx.closePath(); const g = ctx.createLinearGradient(ox, oy, ox + Math.cos(a) * L, oy + Math.sin(a) * L); g.addColorStop(0, rgba('#fff3c4', 0.22 * k)); g.addColorStop(1, rgba(accent, 0)); ctx.fillStyle = g; ctx.fill(); }
    ctx.restore();
  },
  shooting_stars(ctx, W, H, t, accent, k, rnd, u) {
    for (let i = 0; i < 4; i++) { const ph = ((t * 0.35 + i * 0.27) % 1.4), x = W * (0.1 + rnd() * 0.8) - ph * W * 0.3, y = H * (0.05 + rnd() * 0.35) + ph * H * 0.25, a = 1 - Math.abs(ph - 0.35) * 2.5; if (a <= 0) continue; const g = ctx.createLinearGradient(x, y, x + 150 * u, y - 70 * u); g.addColorStop(0, rgba('#ffffff', a * k)); g.addColorStop(1, rgba('#ffffff', 0)); ctx.strokeStyle = g; ctx.lineWidth = 2.5 * u; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 150 * u, y - 70 * u); ctx.stroke(); }
  },
};
export const LIBRARY_FX_IDS = Object.keys(FX);

export function drawLibraryFx(ctx: CanvasRenderingContext2D, id: string, W: number, H: number, t: number, accent: string, intensity: number, seed: number): boolean {
  const fn = FX[id];
  if (!fn) return false;
  ctx.save();
  fn(ctx, W, H, t, accent, Math.max(0.2, Math.min(2, intensity)), rng(seed), Math.min(W, H) / 1080);
  ctx.restore();
  return true;
}
