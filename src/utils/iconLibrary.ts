// src/utils/iconLibrary.ts — real vector drawings for catalog element types that previously fell back to a generic badge.
// Called from drawSceneElements. ctx is already translated to the element centre; fillStyle/strokeStyle = colour,
// lineWidth/lineCap/lineJoin set. r = half size in px. e = seconds since the element started.
const TAU = Math.PI * 2;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (x: number) => { const c = clamp(x); return c * c * (3 - 2 * c); };

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rad: number) {
  const r = Math.min(rad, w / 2, h / 2);
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function poly(ctx: CanvasRenderingContext2D, pts: number[][], close = true) {
  ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); if (close) ctx.closePath();
}
function star(ctx: CanvasRenderingContext2D, x: number, y: number, R: number, n = 5, inner = 0.45) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + (i * Math.PI) / n, rad = i % 2 ? R * inner : R; ctx[i ? 'lineTo' : 'moveTo'](x + rad * Math.cos(a), y + rad * Math.sin(a)); }
  ctx.closePath();
}
/** Cut-out colour: icons use a hole drawn with the dark scene tone so they read as solid shapes. */
const HOLE = 'rgba(6,20,15,0.92)';

type Painter = (ctx: CanvasRenderingContext2D, r: number, e: number, label: string) => void;

const P: Record<string, Painter> = {
  question_mark(ctx, r, e) {
    ctx.beginPath(); ctx.arc(0, -r * 0.2, r * 0.42, Math.PI * 1.05, Math.PI * 2.35); ctx.quadraticCurveTo(r * 0.2, r * 0.25, 0, r * 0.38); ctx.lineTo(0, r * 0.52); ctx.lineWidth = r * 0.24; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, r * 0.82, r * 0.14, 0, TAU); ctx.fill();
  },
  exclamation_mark(ctx, r) {
    rr(ctx, -r * 0.14, -r * 0.85, r * 0.28, r * 1.15, r * 0.14); ctx.fill();
    ctx.beginPath(); ctx.arc(0, r * 0.68, r * 0.16, 0, TAU); ctx.fill();
  },
  checklist(ctx, r, e) {
    for (let i = 0; i < 3; i++) {
      const y = -r * 0.6 + i * r * 0.6, p = ease((e - i * 0.25) / 0.35);
      rr(ctx, -r * 0.85, y - r * 0.18, r * 0.36, r * 0.36, r * 0.07); ctx.stroke();
      if (p > 0) { ctx.beginPath(); ctx.moveTo(-r * 0.8, y); ctx.lineTo(-r * (0.8 - 0.1 * p), y + r * 0.12 * p); ctx.lineTo(-r * (0.8 - 0.4 * p), y - r * 0.2 * p); ctx.stroke(); }
      ctx.globalAlpha *= 1; rr(ctx, -r * 0.3, y - r * 0.07, r * 1.1 * clamp(p + 0.3), r * 0.14, r * 0.07); ctx.fill();
    }
  },
  bell_icon(ctx, r, e) {
    ctx.save(); ctx.rotate(Math.sin(e * 7) * 0.18 * Math.exp(-e * 0.5)); ctx.translate(0, -r * 0.1);
    ctx.beginPath(); ctx.moveTo(-r * 0.7, r * 0.45); ctx.quadraticCurveTo(-r * 0.62, -r * 0.1, -r * 0.4, -r * 0.45); ctx.quadraticCurveTo(0, -r * 0.95, r * 0.4, -r * 0.45);
    ctx.quadraticCurveTo(r * 0.62, -r * 0.1, r * 0.7, r * 0.45); ctx.closePath(); ctx.fill();
    rr(ctx, -r * 0.82, r * 0.4, r * 1.64, r * 0.16, r * 0.08); ctx.fill();
    ctx.beginPath(); ctx.arc(0, r * 0.72, r * 0.15, 0, TAU); ctx.fill(); ctx.restore();
  },
  quote_mark(ctx, r) {
    for (const dx of [-r * 0.5, r * 0.15]) {
      ctx.beginPath(); ctx.arc(dx + r * 0.2, -r * 0.1, r * 0.3, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(dx + r * 0.5, -r * 0.1); ctx.quadraticCurveTo(dx + r * 0.5, r * 0.55, dx - r * 0.1, r * 0.75); ctx.lineTo(dx - r * 0.02, r * 0.5); ctx.quadraticCurveTo(dx + r * 0.2, r * 0.35, dx + r * 0.22, r * 0.1); ctx.fill();
    }
  },
  timeline(ctx, r, e) {
    const p = ease(e / 1.2);
    ctx.beginPath(); ctx.moveTo(-r * 1.2, 0); ctx.lineTo(-r * 1.2 + r * 2.4 * p, 0); ctx.stroke();
    for (let i = 0; i < 4; i++) { const x = -r * 1.2 + i * r * 0.8, on = p > i / 3 - 0.01; ctx.beginPath(); ctx.arc(x, 0, r * (on ? 0.2 : 0.1), 0, TAU); ctx.fill(); if (on) { ctx.beginPath(); ctx.moveTo(x, -r * 0.25); ctx.lineTo(x, -r * (0.5 + (i % 2) * 0.25)); ctx.stroke(); } }
  },
  vs_split(ctx, r, e) {
    const p = ease(e / 0.4);
    ctx.beginPath(); ctx.arc(0, 0, r * 0.62 * p, 0, TAU); ctx.fill();
    ctx.fillStyle = HOLE; ctx.font = `800 ${Math.round(r * 0.62)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('VS', 0, r * 0.03);
    ctx.beginPath(); ctx.moveTo(-r * 1.2, 0); ctx.lineTo(-r * 0.75, 0); ctx.moveTo(r * 0.75, 0); ctx.lineTo(r * 1.2, 0); ctx.stroke();
  },
  ornament_divider(ctx, r) {
    ctx.beginPath(); ctx.moveTo(-r * 1.4, 0); ctx.lineTo(-r * 0.3, 0); ctx.moveTo(r * 0.3, 0); ctx.lineTo(r * 1.4, 0); ctx.stroke();
    star(ctx, 0, 0, r * 0.26, 4, 0.35); ctx.fill();
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * r * 0.5, 0, r * 0.06, 0, TAU); ctx.fill(); }
  },
  lightbulb(ctx, r, e) {
    ctx.beginPath(); ctx.arc(0, -r * 0.2, r * 0.55, Math.PI * 0.8, Math.PI * 0.2); ctx.quadraticCurveTo(r * 0.3, r * 0.45, r * 0.25, r * 0.55); ctx.lineTo(-r * 0.25, r * 0.55); ctx.quadraticCurveTo(-r * 0.3, r * 0.45, -r * 0.45, r * 0.12); ctx.closePath(); ctx.fill();
    rr(ctx, -r * 0.27, r * 0.62, r * 0.54, r * 0.13, r * 0.06); ctx.fill(); rr(ctx, -r * 0.18, r * 0.82, r * 0.36, r * 0.12, r * 0.06); ctx.fill();
    ctx.globalAlpha *= 0.5 + 0.5 * Math.abs(Math.sin(e * 3));
    for (let i = 0; i < 5; i++) { const a = -Math.PI * 0.9 + i * Math.PI * 0.2; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.8, -r * 0.2 + Math.sin(a) * r * 0.8); ctx.lineTo(Math.cos(a) * r * 1.0, -r * 0.2 + Math.sin(a) * r * 1.0); ctx.stroke(); }
  },
  clock(ctx, r, e) {
    ctx.beginPath(); ctx.arc(0, 0, r * 0.85, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.sin(e * 2) * r * 0.55, -Math.cos(e * 2) * r * 0.55); ctx.moveTo(0, 0); ctx.lineTo(Math.sin(e * 0.17) * r * 0.35, -Math.cos(e * 0.17) * r * 0.35); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, r * 0.07, 0, TAU); ctx.fill();
    for (let i = 0; i < 12; i++) { const a = (i * TAU) / 12; ctx.beginPath(); ctx.moveTo(Math.sin(a) * r * 0.72, -Math.cos(a) * r * 0.72); ctx.lineTo(Math.sin(a) * r * 0.8, -Math.cos(a) * r * 0.8); ctx.stroke(); }
  },
  hourglass(ctx, r, e) {
    ctx.beginPath(); ctx.moveTo(-r * 0.55, -r * 0.8); ctx.lineTo(r * 0.55, -r * 0.8); ctx.lineTo(r * 0.06, 0); ctx.lineTo(r * 0.55, r * 0.8); ctx.lineTo(-r * 0.55, r * 0.8); ctx.lineTo(-r * 0.06, 0); ctx.closePath(); ctx.stroke();
    const p = clamp(e / 4); poly(ctx, [[-r * 0.4 * (1 - p) , -r * 0.72 + p * r * 0.5], [r * 0.4 * (1 - p), -r * 0.72 + p * r * 0.5], [0, -r * 0.05]]); ctx.fill();
    poly(ctx, [[-r * 0.42 * p, r * 0.74], [r * 0.42 * p, r * 0.74], [0, r * (0.74 - 0.6 * p)]]); ctx.fill();
  },
  globe(ctx, r, e) {
    ctx.beginPath(); ctx.arc(0, 0, r * 0.85, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, 0, r * 0.85 * Math.abs(Math.cos(e * 0.8)), r * 0.85, 0, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-r * 0.85, 0); ctx.lineTo(r * 0.85, 0); ctx.moveTo(-r * 0.7, -r * 0.42); ctx.lineTo(r * 0.7, -r * 0.42); ctx.moveTo(-r * 0.7, r * 0.42); ctx.lineTo(r * 0.7, r * 0.42); ctx.stroke();
  },
  target(ctx, r, e) {
    for (const k of [0.85, 0.55, 0.25]) { ctx.beginPath(); ctx.arc(0, 0, r * k, 0, TAU); k === 0.25 ? ctx.fill() : ctx.stroke(); }
    const p = ease((e - 0.2) / 0.4); ctx.beginPath(); ctx.moveTo(r * (1.1 - 0.9 * p), -r * (1.1 - 0.9 * p)); ctx.lineTo(0, 0); ctx.stroke();
  },
  trophy(ctx, r) {
    ctx.beginPath(); ctx.moveTo(-r * 0.5, -r * 0.7); ctx.lineTo(r * 0.5, -r * 0.7); ctx.lineTo(r * 0.42, -r * 0.1); ctx.quadraticCurveTo(r * 0.3, r * 0.3, 0, r * 0.32); ctx.quadraticCurveTo(-r * 0.3, r * 0.3, -r * 0.42, -r * 0.1); ctx.closePath(); ctx.fill();
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * r * 0.55, -r * 0.4, r * 0.22, s > 0 ? -Math.PI / 2 : Math.PI / 2, s > 0 ? Math.PI / 2 : -Math.PI / 2, s < 0); ctx.stroke(); }
    rr(ctx, -r * 0.1, r * 0.3, r * 0.2, r * 0.3, 2); ctx.fill(); rr(ctx, -r * 0.4, r * 0.58, r * 0.8, r * 0.18, r * 0.06); ctx.fill();
  },
  rocket(ctx, r, e) {
    ctx.save(); ctx.rotate(Math.PI / 4); ctx.translate(0, -Math.min(e, 1) * 0); 
    ctx.beginPath(); ctx.moveTo(0, -r * 0.95); ctx.quadraticCurveTo(r * 0.45, -r * 0.4, r * 0.3, r * 0.5); ctx.lineTo(-r * 0.3, r * 0.5); ctx.quadraticCurveTo(-r * 0.45, -r * 0.4, 0, -r * 0.95); ctx.fill();
    poly(ctx, [[-r * 0.3, r * 0.1], [-r * 0.6, r * 0.6], [-r * 0.3, r * 0.45]]); ctx.fill(); poly(ctx, [[r * 0.3, r * 0.1], [r * 0.6, r * 0.6], [r * 0.3, r * 0.45]]); ctx.fill();
    ctx.fillStyle = HOLE; ctx.beginPath(); ctx.arc(0, -r * 0.3, r * 0.16, 0, TAU); ctx.fill();
    ctx.fillStyle = '#FFB020'; const f = 0.25 + 0.15 * Math.sin(e * 30); poly(ctx, [[-r * 0.18, r * 0.52], [r * 0.18, r * 0.52], [0, r * (0.8 + f)]]); ctx.fill(); ctx.restore();
  },
  lightning_bolt(ctx, r) { poly(ctx, [[r * 0.15, -r * 0.95], [-r * 0.5, r * 0.1], [-r * 0.05, r * 0.1], [-r * 0.2, r * 0.95], [r * 0.5, -r * 0.2], [r * 0.05, -r * 0.2]]); ctx.fill(); },
  magnifier(ctx, r, e) {
    const dx = Math.sin(e * 1.5) * r * 0.12; ctx.beginPath(); ctx.arc(-r * 0.12 + dx, -r * 0.12, r * 0.52, 0, TAU); ctx.lineWidth = r * 0.16; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(r * 0.27 + dx, r * 0.27); ctx.lineTo(r * 0.85 + dx, r * 0.85); ctx.stroke();
  },
  warning_triangle(ctx, r) {
    poly(ctx, [[0, -r * 0.85], [r * 0.9, r * 0.7], [-r * 0.9, r * 0.7]]); ctx.fill();
    ctx.fillStyle = HOLE; rr(ctx, -r * 0.07, -r * 0.3, r * 0.14, r * 0.55, r * 0.07); ctx.fill(); ctx.beginPath(); ctx.arc(0, r * 0.45, r * 0.08, 0, TAU); ctx.fill();
  },
  red_x(ctx, r, e) { const p = ease(e / 0.3); ctx.strokeStyle = '#EF4444'; ctx.lineWidth = r * 0.22; ctx.beginPath(); ctx.moveTo(-r * 0.6, -r * 0.6); ctx.lineTo(-r * 0.6 + r * 1.2 * p, -r * 0.6 + r * 1.2 * p); ctx.moveTo(r * 0.6, -r * 0.6); ctx.lineTo(r * 0.6 - r * 1.2 * clamp(p * 1.3 - 0.3), -r * 0.6 + r * 1.2 * clamp(p * 1.3 - 0.3)); ctx.stroke(); },
  green_tick_badge(ctx, r, e) { const p = ease(e / 0.4); ctx.fillStyle = '#22C55E'; ctx.beginPath(); ctx.arc(0, 0, r * 0.8 * p, 0, TAU); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = r * 0.18; ctx.beginPath(); ctx.moveTo(-r * 0.35, 0); ctx.lineTo(-r * 0.08, r * 0.3 * p); ctx.lineTo(r * 0.38, -r * 0.28 * p); ctx.stroke(); },
  arrow(ctx, r, e) { const x = Math.sin(e * 4) * r * 0.08; ctx.beginPath(); ctx.moveTo(-r * 0.8 + x, 0); ctx.lineTo(r * 0.6 + x, 0); ctx.stroke(); poly(ctx, [[r * 0.35 + x, -r * 0.4], [r * 0.9 + x, 0], [r * 0.35 + x, r * 0.4]], false); ctx.stroke(); },
  lock(ctx, r) { rr(ctx, -r * 0.6, -r * 0.1, r * 1.2, r * 0.9, r * 0.14); ctx.fill(); ctx.beginPath(); ctx.arc(0, -r * 0.1, r * 0.38, Math.PI, 0); ctx.stroke(); ctx.fillStyle = HOLE; ctx.beginPath(); ctx.arc(0, r * 0.3, r * 0.1, 0, TAU); ctx.fill(); },
  key(ctx, r) { ctx.beginPath(); ctx.arc(-r * 0.45, 0, r * 0.32, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-r * 0.13, 0); ctx.lineTo(r * 0.85, 0); ctx.moveTo(r * 0.55, 0); ctx.lineTo(r * 0.55, r * 0.28); ctx.moveTo(r * 0.8, 0); ctx.lineTo(r * 0.8, r * 0.22); ctx.stroke(); },
  gear(ctx, r, e) { ctx.save(); ctx.rotate(e * 0.8); ctx.beginPath(); for (let i = 0; i < 16; i++) { const a = (i * TAU) / 16, rad = i % 2 ? r * 0.68 : r * 0.9; const a2 = a + Math.PI / 16; ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); ctx.lineTo(Math.cos(a2) * rad, Math.sin(a2) * rad); } ctx.closePath(); ctx.fill(); ctx.fillStyle = HOLE; ctx.beginPath(); ctx.arc(0, 0, r * 0.28, 0, TAU); ctx.fill(); ctx.restore(); },
  shield(ctx, r) { ctx.beginPath(); ctx.moveTo(0, -r * 0.9); ctx.lineTo(r * 0.75, -r * 0.55); ctx.quadraticCurveTo(r * 0.75, r * 0.5, 0, r * 0.95); ctx.quadraticCurveTo(-r * 0.75, r * 0.5, -r * 0.75, -r * 0.55); ctx.closePath(); ctx.fill(); ctx.strokeStyle = HOLE; ctx.lineWidth = r * 0.14; ctx.beginPath(); ctx.moveTo(-r * 0.28, 0); ctx.lineTo(-r * 0.05, r * 0.25); ctx.lineTo(r * 0.32, -r * 0.2); ctx.stroke(); },
  bar_chart(ctx, r, e) { const h = [0.4, 0.7, 0.55, 1]; h.forEach((v, i) => { const p = ease((e - i * 0.15) / 0.5); rr(ctx, -r * 0.85 + i * r * 0.45, r * 0.8 - r * 1.6 * v * p, r * 0.32, r * 1.6 * v * p, r * 0.05); ctx.fill(); }); ctx.beginPath(); ctx.moveTo(-r, r * 0.85); ctx.lineTo(r, r * 0.85); ctx.stroke(); },
  line_chart(ctx, r, e) { const pts = [[-0.9, 0.5], [-0.4, 0.1], [0, 0.3], [0.45, -0.3], [0.9, -0.75]]; const p = ease(e / 1.2) * (pts.length - 1); ctx.beginPath(); pts.forEach(([x, y], i) => { if (i <= p) ctx[i ? 'lineTo' : 'moveTo'](x * r, y * r); else if (i - 1 < p) { const q = p - (i - 1), [px, py] = pts[i - 1]; ctx.lineTo((px + (x - px) * q) * r, (py + (y - py) * q) * r); } }); ctx.stroke(); pts.forEach(([x, y], i) => { if (i <= p) { ctx.beginPath(); ctx.arc(x * r, y * r, r * 0.08, 0, TAU); ctx.fill(); } }); },
  pie_chart(ctx, r, e) { const p = ease(e / 0.8) * TAU, parts = [0.45, 0.3, 0.25]; let a = -Math.PI / 2; parts.forEach((v, i) => { const sweep = Math.min(Math.max(p - (a + Math.PI / 2), 0), v * TAU); ctx.globalAlpha *= i === 0 ? 1 : 0.65 - i * 0.15 + 0.2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(i === 0 ? r * 0.06 : 0, i === 0 ? -r * 0.06 : 0, r * 0.85, a, a + sweep); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1; a += v * TAU; }); },
  speech_bubble(ctx, r) { rr(ctx, -r * 0.9, -r * 0.7, r * 1.8, r * 1.2, r * 0.3); ctx.fill(); poly(ctx, [[-r * 0.35, r * 0.45], [-r * 0.5, r * 0.9], [r * 0.05, r * 0.45]]); ctx.fill(); ctx.fillStyle = HOLE; for (const x of [-0.4, 0, 0.4]) { ctx.beginPath(); ctx.arc(x * r, -r * 0.1, r * 0.09, 0, TAU); ctx.fill(); } },
  play_button(ctx, r, e) { ctx.beginPath(); ctx.arc(0, 0, r * 0.85, 0, TAU); ctx.fill(); ctx.fillStyle = HOLE; poly(ctx, [[-r * 0.2, -r * 0.4], [r * 0.5, 0], [-r * 0.2, r * 0.4]]); ctx.fill(); },
  subscribe_button(ctx, r, e) { const p = ease(e / 0.4); rr(ctx, -r * 1.1, -r * 0.35 * p, r * 2.2, r * 0.7 * p, r * 0.2); ctx.fillStyle = '#E11D48'; ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = `800 ${Math.round(r * 0.34)}px "Hind Siliguri", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; if (p > 0.8) ctx.fillText('SUBSCRIBE', 0, 0); },
  sun(ctx, r, e) { ctx.beginPath(); ctx.arc(0, 0, r * 0.4, 0, TAU); ctx.fill(); for (let i = 0; i < 12; i++) { const a = (i * TAU) / 12 + e * 0.3; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55); ctx.lineTo(Math.cos(a) * r * (i % 2 ? 0.75 : 0.9), Math.sin(a) * r * (i % 2 ? 0.75 : 0.9)); ctx.stroke(); } },
  cloud(ctx, r, e) { const x = Math.sin(e) * r * 0.06; ctx.beginPath(); ctx.arc(-r * 0.35 + x, r * 0.1, r * 0.32, 0, TAU); ctx.arc(0 + x, -r * 0.15, r * 0.42, 0, TAU); ctx.arc(r * 0.4 + x, r * 0.1, r * 0.32, 0, TAU); ctx.fill(); rr(ctx, -r * 0.65 + x, r * 0.1, r * 1.35, r * 0.32, r * 0.16); ctx.fill(); },
  mountain(ctx, r) { poly(ctx, [[-r * 1, r * 0.7], [-r * 0.3, -r * 0.55], [r * 0.15, r * 0.2], [r * 0.45, -r * 0.2], [r * 1, r * 0.7]]); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.85)'; poly(ctx, [[-r * 0.3, -r * 0.55], [-r * 0.5, -r * 0.2], [-r * 0.3, -r * 0.3], [-r * 0.12, -r * 0.18]]); ctx.fill(); },
  tree(ctx, r) { rr(ctx, -r * 0.1, r * 0.2, r * 0.2, r * 0.65, 2); ctx.fill(); for (let i = 0; i < 3; i++) poly(ctx, [[0, -r * 0.9 + i * r * 0.4], [r * (0.55 + i * 0.15), -r * 0.1 + i * r * 0.4], [-r * (0.55 + i * 0.15), -r * 0.1 + i * r * 0.4]]), ctx.fill(); },
  flower(ctx, r, e) { ctx.beginPath(); ctx.moveTo(0, r * 0.2); ctx.lineTo(0, r * 0.9); ctx.stroke(); for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6 + e * 0.2; ctx.beginPath(); ctx.ellipse(Math.cos(a) * r * 0.38, -r * 0.2 + Math.sin(a) * r * 0.38, r * 0.26, r * 0.14, a, 0, TAU); ctx.fill(); } ctx.fillStyle = '#FFD166'; ctx.beginPath(); ctx.arc(0, -r * 0.2, r * 0.18, 0, TAU); ctx.fill(); },
  fire_icon(ctx, r, e) { const w = Math.sin(e * 9) * r * 0.05; ctx.fillStyle = '#F97316'; ctx.beginPath(); ctx.moveTo(0, -r * 0.95); ctx.quadraticCurveTo(r * 0.2 + w, -r * 0.4, r * 0.55, 0); ctx.quadraticCurveTo(r * 0.75, r * 0.6, 0, r * 0.85); ctx.quadraticCurveTo(-r * 0.75, r * 0.6, -r * 0.5, -r * 0.05); ctx.quadraticCurveTo(-r * 0.4, -r * 0.3, -r * 0.1 + w, -r * 0.5); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#FDE047'; ctx.beginPath(); ctx.moveTo(0, -r * 0.1); ctx.quadraticCurveTo(r * 0.3, r * 0.3, 0, r * 0.7); ctx.quadraticCurveTo(-r * 0.3, r * 0.3, 0, -r * 0.1); ctx.fill(); },
  crown(ctx, r) { poly(ctx, [[-r * 0.85, r * 0.55], [-r * 0.95, -r * 0.5], [-r * 0.4, 0], [0, -r * 0.7], [r * 0.4, 0], [r * 0.95, -r * 0.5], [r * 0.85, r * 0.55]]); ctx.fill(); ctx.fillStyle = HOLE; for (const x of [-0.45, 0, 0.45]) { ctx.beginPath(); ctx.arc(x * r, r * 0.3, r * 0.08, 0, TAU); ctx.fill(); } },
  medal(ctx, r) { poly(ctx, [[-r * 0.45, -r * 0.9], [-r * 0.1, -r * 0.2], [-r * 0.5, -r * 0.2]]); ctx.fill(); poly(ctx, [[r * 0.45, -r * 0.9], [r * 0.1, -r * 0.2], [r * 0.5, -r * 0.2]]); ctx.fill(); ctx.beginPath(); ctx.arc(0, r * 0.3, r * 0.55, 0, TAU); ctx.fill(); ctx.fillStyle = HOLE; star(ctx, 0, r * 0.3, r * 0.32); ctx.fill(); },
  compass(ctx, r, e) { ctx.beginPath(); ctx.arc(0, 0, r * 0.85, 0, TAU); ctx.stroke(); ctx.save(); ctx.rotate(Math.sin(e * 1.4) * 0.6 + 0.7); poly(ctx, [[0, -r * 0.6], [r * 0.16, 0], [-r * 0.16, 0]]); ctx.fill(); ctx.globalAlpha *= 0.5; poly(ctx, [[0, r * 0.6], [r * 0.16, 0], [-r * 0.16, 0]]); ctx.fill(); ctx.restore(); },
  candle(ctx, r, e) { rr(ctx, -r * 0.22, -r * 0.1, r * 0.44, r * 0.95, r * 0.05); ctx.fill(); ctx.fillStyle = '#FDE047'; const f = Math.sin(e * 11) * r * 0.04; ctx.beginPath(); ctx.moveTo(f, -r * 0.8); ctx.quadraticCurveTo(r * 0.2, -r * 0.4, 0, -r * 0.2); ctx.quadraticCurveTo(-r * 0.2, -r * 0.4, f, -r * 0.8); ctx.fill(); },
  lantern(ctx, r, e) { ctx.save(); ctx.rotate(Math.sin(e * 1.6) * 0.07); ctx.translate(0, -r * 0.08); ctx.beginPath(); ctx.moveTo(0, -r * 0.95); ctx.lineTo(0, -r * 0.7); ctx.stroke(); rr(ctx, -r * 0.3, -r * 0.7, r * 0.6, r * 0.14, r * 0.05); ctx.fill(); ctx.beginPath(); ctx.moveTo(-r * 0.3, -r * 0.56); ctx.quadraticCurveTo(-r * 0.62, 0, -r * 0.3, r * 0.5); ctx.lineTo(r * 0.3, r * 0.5); ctx.quadraticCurveTo(r * 0.62, 0, r * 0.3, -r * 0.56); ctx.closePath(); ctx.globalAlpha *= 0.75; ctx.fill(); ctx.globalAlpha = 1; rr(ctx, -r * 0.3, r * 0.5, r * 0.6, r * 0.14, r * 0.05); ctx.fill(); ctx.restore(); },
  thumbs_up(ctx, r) { rr(ctx, -r * 0.8, -r * 0.1, r * 0.4, r * 0.85, r * 0.08); ctx.fill(); ctx.beginPath(); ctx.moveTo(-r * 0.3, -r * 0.05); ctx.lineTo(-r * 0.05, -r * 0.8); ctx.quadraticCurveTo(r * 0.3, -r * 0.85, r * 0.25, -r * 0.2); ctx.lineTo(r * 0.8, -r * 0.2); ctx.quadraticCurveTo(r * 0.95, 0, r * 0.82, r * 0.25); ctx.lineTo(r * 0.7, r * 0.6); ctx.quadraticCurveTo(r * 0.6, r * 0.8, r * 0.35, r * 0.8); ctx.lineTo(-r * 0.3, r * 0.8); ctx.closePath(); ctx.fill(); },
  loading_spinner(ctx, r, e) { for (let i = 0; i < 10; i++) { const a = (i * TAU) / 10 + e * 5; ctx.globalAlpha = 0.15 + 0.85 * (i / 10); ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45); ctx.lineTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8); ctx.stroke(); } },
  icon_grid(ctx, r, e) { for (let i = 0; i < 9; i++) { const x = (i % 3 - 1) * r * 0.62, y = (Math.floor(i / 3) - 1) * r * 0.62, p = ease((e - i * 0.06) / 0.3); rr(ctx, x - r * 0.24 * p, y - r * 0.24 * p, r * 0.48 * p, r * 0.48 * p, r * 0.1); ctx.fill(); } },
  step_circles(ctx, r, e) { for (let i = 0; i < 3; i++) { const x = (i - 1) * r * 0.85, p = ease((e - i * 0.3) / 0.35); ctx.beginPath(); ctx.arc(x, 0, r * 0.32 * p, 0, TAU); ctx.fill(); if (i < 2) { ctx.beginPath(); ctx.moveTo(x + r * 0.36, 0); ctx.lineTo(x + r * 0.5, 0); ctx.stroke(); } } },
  callout_circle(ctx, r, e) { const p = ease(e / 0.5); ctx.beginPath(); ctx.arc(0, 0, r * 0.85, -Math.PI / 2, -Math.PI / 2 + TAU * p); ctx.stroke(); },
  news_ticker(ctx, r, e) { rr(ctx, -r * 1.3, -r * 0.22, r * 2.6, r * 0.44, r * 0.08); ctx.fill(); },
};
// aliases
P.sticker_label = P.callout_circle; P.thought_bubble = P.speech_bubble;

export const LIBRARY_ICON_IDS = Object.keys(P);

/** Returns true when the element type has a real drawing here. */
export function drawLibraryIcon(ctx: CanvasRenderingContext2D, type: string, r: number, e: number, label = ''): boolean {
  const fn = P[type];
  if (!fn) return false;
  fn(ctx, r, e, label);
  return true;
}
