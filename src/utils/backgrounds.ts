// src/utils/backgrounds.ts — scene backgrounds with real variety (not one gradient for every scene).
const TAU = Math.PI * 2;
function hexToHsl(hex: string): [number, number, number] {
  const h = (hex || '#062018').replace('#', ''); const n = parseInt((h.length === 3 ? h.split('').map((c) => c + c).join('') : h).padEnd(6, '0').slice(0, 6), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l]; const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const hh = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [hh * 60, s, l];
}
export const hsl = (h: number, s: number, l: number, a = 1) => `hsla(${((h % 360) + 360) % 360},${Math.round(s * 100)}%,${Math.round(l * 100)}%,${a})`;
export type BgStyle = 'orbs' | 'grid' | 'rays' | 'diagonal' | 'rings' | 'dots' | 'spotlight' | 'waves';
export const BG_STYLES: BgStyle[] = ['orbs', 'spotlight', 'grid', 'diagonal', 'rays', 'rings', 'dots', 'waves'];

/** Picks a style: explicit scene.backgroundStyle wins, otherwise rotates by scene index so neighbours differ. */
export function pickBgStyle(explicit: string | undefined, sceneIdx: number, seed: number): BgStyle {
  if (explicit && (BG_STYLES as string[]).includes(explicit)) return explicit as BgStyle;
  return BG_STYLES[(sceneIdx * 3 + seed) % BG_STYLES.length];
}

/** Colours shift per scene (hue/lightness) so scenes of one video share a family but are not identical. */
export function scenePalette(bg: string, accent: string, sceneIdx: number) {
  const [h, s, l] = hexToHsl(bg), [ah, as, al] = hexToHsl(accent), hs = ((sceneIdx % 5) - 2) * 9;
  return { top: hsl(h + hs, Math.min(0.75, s + 0.05), Math.min(0.2, l + 0.035)), bottom: hsl(h + hs + 10, s, Math.max(0.025, l * 0.45)), glow: hsl(ah + hs * 0.6, Math.max(0.5, as), Math.max(0.5, Math.min(0.62, al)), 1), hue: h + hs, ahue: ah + hs * 0.6 };
}

export function drawSceneBackground(ctx: CanvasRenderingContext2D, W: number, H: number, t: number, bg: string, accent: string, style: BgStyle, sceneIdx: number) {
  const pal = scenePalette(bg, accent, sceneIdx), u = Math.min(W, H) / 1080;
  const g = ctx.createLinearGradient(0, 0, W * 0.4, H); g.addColorStop(0, pal.top); g.addColorStop(1, pal.bottom); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const glow = (x: number, y: number, r: number, a: number) => { const rg = ctx.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, hsl(pal.ahue, 0.75, 0.55, a)); rg.addColorStop(1, hsl(pal.ahue, 0.75, 0.55, 0)); ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H); };
  ctx.save();
  if (style === 'orbs') { glow(W * (0.3 + 0.2 * Math.sin(t * 0.3)), H * 0.35, W * 0.55, 0.28); glow(W * 0.8, H * (0.7 + 0.05 * Math.sin(t * 0.4)), W * 0.4, 0.16); }
  else if (style === 'spotlight') { glow(W / 2, H * 0.42, Math.max(W, H) * 0.55, 0.34); }
  else if (style === 'grid') { glow(W / 2, H * 0.4, W * 0.7, 0.18); ctx.strokeStyle = hsl(pal.ahue, 0.6, 0.6, 0.12); ctx.lineWidth = 1.5 * u; const step = 90 * u, off = (t * 12 * u) % step; for (let x = -step; x < W + step; x += step) { ctx.beginPath(); ctx.moveTo(x + off, 0); ctx.lineTo(x + off, H); ctx.stroke(); } for (let y = -step; y < H + step; y += step) { ctx.beginPath(); ctx.moveTo(0, y + off); ctx.lineTo(W, y + off); ctx.stroke(); } }
  else if (style === 'diagonal') { ctx.fillStyle = hsl(pal.ahue, 0.6, 0.5, 0.08); for (let i = -3; i < 8; i++) { const x = i * W * 0.28 + ((t * 18 * u) % (W * 0.28)); ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + W * 0.14, 0); ctx.lineTo(x - W * 0.3 + W * 0.14, H); ctx.lineTo(x - W * 0.3, H); ctx.closePath(); ctx.fill(); } glow(W * 0.15, H * 0.2, W * 0.5, 0.2); }
  else if (style === 'rays') { glow(W / 2, H * 0.4, W * 0.5, 0.25); ctx.translate(W / 2, H * 0.4); ctx.rotate(t * 0.06); for (let i = 0; i < 14; i++) { ctx.rotate(TAU / 14); ctx.fillStyle = hsl(pal.ahue, 0.6, 0.6, 0.06); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.max(W, H), -Math.max(W, H) * 0.07); ctx.lineTo(Math.max(W, H), Math.max(W, H) * 0.07); ctx.closePath(); ctx.fill(); } }
  else if (style === 'rings') { ctx.strokeStyle = hsl(pal.ahue, 0.65, 0.6, 0.16); ctx.lineWidth = 2 * u; for (let i = 0; i < 6; i++) { const p = (i / 6 + t * 0.06) % 1; ctx.globalAlpha = 1 - p; ctx.beginPath(); ctx.arc(W / 2, H * 0.42, p * Math.max(W, H) * 0.7, 0, TAU); ctx.stroke(); } ctx.globalAlpha = 1; glow(W / 2, H * 0.42, W * 0.3, 0.2); }
  else if (style === 'dots') { glow(W * 0.7, H * 0.25, W * 0.6, 0.18); const step = 54 * u; ctx.fillStyle = hsl(pal.ahue, 0.6, 0.6, 0.14); for (let y = step / 2; y < H; y += step) for (let x = step / 2; x < W; x += step) { const d = Math.hypot(x - W / 2, y - H * 0.42) / Math.max(W, H); ctx.beginPath(); ctx.arc(x, y, (1.5 + 3.5 * Math.max(0, 0.6 - d)) * u * (0.8 + 0.2 * Math.sin(t * 2 + x * 0.02 + y * 0.02)), 0, TAU); ctx.fill(); } }
  else if (style === 'waves') { for (let b = 0; b < 4; b++) { ctx.fillStyle = hsl(pal.ahue + b * 8, 0.6, 0.5, 0.07 + b * 0.02); ctx.beginPath(); ctx.moveTo(0, H); for (let x = 0; x <= W; x += W / 30) ctx.lineTo(x, H * (0.62 + b * 0.07) + Math.sin(x * 0.007 + t * (0.6 + b * 0.2) + b) * 34 * u); ctx.lineTo(W, H); ctx.closePath(); ctx.fill(); } glow(W * 0.5, H * 0.25, W * 0.55, 0.2); }
  ctx.restore();
}
