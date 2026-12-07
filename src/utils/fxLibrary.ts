// src/utils/fxLibrary.ts — distinct looks for FX ids that previously all fell back to generic dots.
// Called at the top of drawProceduralFx. Returns true when it drew the effect.
function rng(seed: number) { let s = seed | 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rgba = (hex: string, a: number) => { const h = (hex || '#ffffff').replace('#', ''); const n = parseInt((h.length === 3 ? h.split('').map((c) => c + c).join('') : h).padEnd(6, '0').slice(0, 6), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
const TAU = Math.PI * 2;
function starPath(ctx: CanvasRenderingContext2D, x: number, y: number, R: number, n = 8, inner = 0.5) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + (i * Math.PI) / n, rad = i % 2 ? R * inner : R; ctx[i ? 'lineTo' : 'moveTo'](x + rad * Math.cos(a), y + rad * Math.sin(a)); }
  ctx.closePath();
}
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
  geometric(ctx, W, H, t, accent, k, rnd) {
    ctx.strokeStyle = accent; ctx.globalAlpha = 0.35 * k; ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) { const x = rnd() * W, y = rnd() * H, s = 30 + rnd() * 70, a = t * 0.3 + i; ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(-s / 2, s / 2); ctx.lineTo(0, -s / 2); ctx.lineTo(s / 2, s / 2); ctx.closePath(); ctx.stroke(); ctx.restore(); }
  },
  dust(ctx, W, H, t, _accent, k, rnd) {
    ctx.fillStyle = 'rgba(255,245,220,0.5)';
    for (let i = 0; i < 60 * k; i++) { const x = (rnd() * W + Math.sin(t * 0.3 + i) * 20) % W, y = (rnd() * H + t * (10 + rnd() * 20)) % H, s = 1 + rnd() * 2.5; ctx.fillRect(x, y, s, s); }
  },
  sparkles(ctx, W, H, t, _accent, k, rnd, u) {
    ctx.fillStyle = '#FFF7CC';
    for (let i = 0; i < 40 * k; i++) { const x = rnd() * W, y = rnd() * H, s = (3 + rnd() * 6) * u * (0.5 + 0.5 * Math.abs(Math.sin(t * 3 + i))); ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.fillRect(-s / 2, -s / 8, s, s / 4); ctx.fillRect(-s / 8, -s / 2, s / 4, s); ctx.restore(); }
  },
  fireflies(ctx, W, H, t, _accent, k, rnd, u) {
    for (let i = 0; i < 30 * k; i++) { const x = (rnd() * W + Math.sin(t * 0.5 + i * 1.7) * 40) % W, y = (rnd() * H + Math.cos(t * 0.4 + i) * 25) % H, g = 0.4 + 0.6 * Math.abs(Math.sin(t * 2 + i * 2)); ctx.fillStyle = `rgba(190,255,140,${g.toFixed(2)})`; ctx.beginPath(); ctx.arc(x, y, 2.5 * u, 0, TAU); ctx.fill(); }
  },
  glow(ctx, W, H, t, accent, k, rnd, u) {
    for (let i = 0; i < 5; i++) { const x = rnd() * W, y = rnd() * H, R = (80 + rnd() * 160) * u * (0.8 + 0.2 * Math.sin(t + i)); const g = ctx.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, accent + '55'); g.addColorStop(1, accent + '00'); ctx.fillStyle = g; ctx.fillRect(x - R, y - R, R * 2, R * 2); }
  },
  grain(ctx, W, H, _t, _accent, k, rnd) {
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    for (let i = 0; i < 300 * k; i++) ctx.fillRect(rnd() * W, rnd() * H, 1.5, 1.5);
  },
  bubbles(ctx, W, H, t, _accent, k, rnd, u) {
    ctx.strokeStyle = 'rgba(200,230,255,0.7)'; ctx.lineWidth = 1.2 * u;
    for (let i = 0; i < 22 * k; i++) { const x = rnd() * W, y = H - ((t * (20 + rnd() * 40) + rnd() * H) % H), R = (5 + rnd() * 16) * u; ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.arc(x - R * 0.3, y - R * 0.3, R * 0.2, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fill(); }
  },
  lightning(ctx, W, H, t, _accent, k, rnd) {
    if (Math.floor(t * 2) % 4 !== 0) return;
    ctx.strokeStyle = 'rgba(255,255,200,0.95)'; ctx.lineWidth = 3 * k; ctx.beginPath();
    let x = rnd() * W, y = 0; ctx.moveTo(x, y);
    while (y < H * 0.7) { x += (rnd() - 0.5) * 90; y += 40 + rnd() * 60; ctx.lineTo(x, y); }
    ctx.stroke();
  },
  clouds(ctx, W, H, t, _accent, k, rnd, u) {
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    for (let i = 0; i < 6 * k; i++) { const x = ((rnd() * W + t * (10 + i * 4)) % (W + 300)) - 150, y = rnd() * H * 0.5, s = (60 + rnd() * 100) * u; ctx.beginPath(); ctx.ellipse(x, y, s, s * 0.4, 0, 0, TAU); ctx.ellipse(x + s * 0.6, y + s * 0.1, s * 0.7, s * 0.35, 0, 0, TAU); ctx.fill(); }
  },
  lanterns(ctx, W, H, t, _accent, k, rnd, u) {
    for (let i = 0; i < 10 * k; i++) { const x = rnd() * W, y = H - ((t * (15 + rnd() * 25) + rnd() * H) % H), s = (8 + rnd() * 14) * u; const bob = Math.sin(t * 2 + i) * 4 * u; ctx.fillStyle = '#FFC94D'; ctx.beginPath(); ctx.ellipse(x + bob, y, s * 0.5, s * 0.7, 0, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,200,80,0.35)'; ctx.beginPath(); ctx.arc(x + bob, y, s * 1.2, 0, TAU); ctx.fill(); }
  },
  mist(ctx, W, H, t, _accent, k, rnd) {
    for (let i = 0; i < 6; i++) { const y = H * (0.7 + rnd() * 0.25), x = ((rnd() * W + t * 30 * (i % 2 ? 1 : -1)) % (W + 400)) - 200; const g = ctx.createLinearGradient(x, y - 40, x, y + 40); g.addColorStop(0, 'rgba(230,235,255,0)'); g.addColorStop(0.5, `rgba(230,235,255,${(0.10 * k).toFixed(2)})`); g.addColorStop(1, 'rgba(230,235,255,0)'); ctx.fillStyle = g; ctx.fillRect(x - 200, y - 40, 400, 80); }
  },
  light_leak(ctx, W, H, t, _accent, k, rnd, u) {
    const x = ((rnd() * W + t * 60) % (W + 400)) - 200; const g = ctx.createLinearGradient(x, 0, x + 200 * u, 0); g.addColorStop(0, 'rgba(255,180,90,0)'); g.addColorStop(0.5, `rgba(255,180,90,${(0.22 * k).toFixed(2)})`); g.addColorStop(1, 'rgba(255,180,90,0)'); ctx.fillStyle = g; ctx.fillRect(x, 0, 200 * u, H);
  },
  embers(ctx, W, H, t, _accent, k, rnd, u) {
    for (let i = 0; i < 40 * k; i++) { const x = (rnd() * W + Math.sin(t * 2 + i) * 15) % W, y = H - ((t * (30 + rnd() * 70) + rnd() * H) % H); const a = 0.3 + 0.7 * (y / H); ctx.fillStyle = `rgba(255,${120 + Math.floor(rnd() * 60)},30,${a.toFixed(2)})`; ctx.beginPath(); ctx.arc(x, y, (1.5 + rnd() * 2.5) * u, 0, TAU); ctx.fill(); }
  },
  vignette_pulse(ctx, W, H, t, _accent, k, _rnd, u) {
    const R = Math.hypot(W, H) * (0.55 + 0.08 * Math.sin(t * 2)); const g = ctx.createRadialGradient(W / 2, H / 2, R * 0.4, W / 2, H / 2, R); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${(0.35 * k).toFixed(2)})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  },
  nebula(ctx, W, H, t, _accent, k, rnd, u) {
    const cols = ['rgba(150,90,255,', 'rgba(60,140,255,', 'rgba(255,90,180,'];
    for (let i = 0; i < 8; i++) { const x = rnd() * W, y = rnd() * H, R = (120 + rnd() * 200) * u * (1 + 0.1 * Math.sin(t * 0.5 + i)); const g = ctx.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, cols[i % 3] + (0.18 * k).toFixed(2) + ')'); g.addColorStop(1, cols[i % 3] + '0)'); ctx.fillStyle = g; ctx.fillRect(x - R, y - R, R * 2, R * 2); }
  },
  galaxy_spiral(ctx, W, H, t, _accent, k, rnd, u) {
    const cx = W / 2, cy = H / 2, rot = t * 0.2;
    for (let i = 0; i < 100 * k; i++) { const a = rnd() * TAU + rot, d = Math.pow(rnd(), 0.5) * Math.min(W, H) * 0.42; const x = cx + Math.cos(a + d * 0.008) * d, y = cy + Math.sin(a + d * 0.008) * d * 0.6; ctx.fillStyle = `rgba(255,255,255,${(0.4 + 0.6 * rnd()).toFixed(2)})`; ctx.fillRect(x, y, 1.5 * u, 1.5 * u); }
  },
  starfield_warp(ctx, W, H, t, _accent, k, rnd, u) {
    const cx = W / 2, cy = H / 2;
    for (let i = 0; i < 60 * k; i++) { const a = rnd() * TAU, d0 = rnd(), d = d0 * (0.5 + (t % 2) * 0.4); const x = cx + Math.cos(a) * d * W * 0.5, y = cy + Math.sin(a) * d * H * 0.5; ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.5 * u; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * d0 * W * 0.4, cy + Math.sin(a) * d0 * H * 0.4); ctx.lineTo(x, y); ctx.stroke(); }
  },
  meteor_shower(ctx, W, H, t, _accent, k, rnd, u) {
    for (let i = 0; i < 6 * k; i++) { const x = ((rnd() * W + t * (300 + rnd() * 300)) % (W + 300)) - 150, y = rnd() * H * 0.5 + (t * 120) % (H * 0.5); const g = ctx.createLinearGradient(x, y, x - 90 * u, y + 45 * u); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.strokeStyle = g; ctx.lineWidth = 2 * u; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 90 * u, y + 45 * u); ctx.stroke(); }
  },
  fireworks(ctx, W, H, t, _accent, k, rnd, u) {
    const cols = ['#FFD166', '#EF476F', '#06D6A0', '#118AB2', '#B5179E'];
    for (let b = 0; b < 3; b++) { const cx = W * (0.25 + b * 0.25 + rnd() * 0.1), cy = H * (0.2 + rnd() * 0.25), ph = (t * 0.5 + b * 0.33) % 1, R = ph * 90 * u; if (ph <= 0.02) continue; for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; ctx.fillStyle = cols[(b + i) % cols.length]; ctx.globalAlpha = (1 - ph) * 0.9 * k; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * R, cy + Math.sin(a) * R + ph * ph * 40 * u, 2.5 * u, 0, TAU); ctx.fill(); } ctx.globalAlpha = 1; }
  },
  smoke(ctx, W, H, t, _accent, k, rnd, u) {
    for (let i = 0; i < 10; i++) { const x = rnd() * W, y = H - ((t * (12 + rnd() * 20) + rnd() * H) % H), R = (30 + rnd() * 60) * u * (1 + (1 - y / H) * 0.8); const g = ctx.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, `rgba(200,200,200,${(0.10 * k).toFixed(2)})`); g.addColorStop(1, 'rgba(200,200,200,0)'); ctx.fillStyle = g; ctx.fillRect(x - R, y - R, R * 2, R * 2); }
  },
  fog_ground(ctx, W, H, t, _accent, k, rnd) {
    for (let i = 0; i < 8; i++) { const y = H * (0.78 + rnd() * 0.15), x = ((rnd() * W + t * (15 + i * 5)) % (W + 600)) - 300; const g = ctx.createLinearGradient(x, y - 30, x, y + 30); g.addColorStop(0, 'rgba(210,220,240,0)'); g.addColorStop(0.5, `rgba(210,220,240,${(0.14 * k).toFixed(2)})`); g.addColorStop(1, 'rgba(210,220,240,0)'); ctx.fillStyle = g; ctx.fillRect(x - 300, y - 30, 600, 60); }
  },
  sand_wind(ctx, W, H, t, _accent, k, rnd, u) {
    ctx.fillStyle = 'rgba(220,190,130,0.55)';
    for (let i = 0; i < 90 * k; i++) { const x = ((rnd() * W + t * (200 + rnd() * 250)) % (W + 100)) - 50, y = rnd() * H; ctx.fillRect(x, y, (1 + rnd() * 2) * u, (1 + rnd() * 1.5) * u); }
  },
  heat_haze(ctx, W, H, t, _accent, k, rnd, u) {
    ctx.strokeStyle = `rgba(255,255,255,${(0.12 * k).toFixed(2)})`; ctx.lineWidth = 2 * u;
    for (let i = 0; i < 12; i++) { const x = rnd() * W, y0 = H * (0.55 + rnd() * 0.4); ctx.beginPath(); ctx.moveTo(x, y0); for (let s = 0; s <= 4; s++) ctx.lineTo(x + Math.sin(t * 4 + s + i) * 6 * u, y0 - s * 18 * u); ctx.stroke(); }
  },
  sun_glints(ctx, W, H, t, _accent, k, rnd, u) {
    for (let i = 0; i < 8; i++) { const x = rnd() * W, y = rnd() * H * 0.6, s = (10 + rnd() * 22) * u * (0.6 + 0.4 * Math.abs(Math.sin(t * 2 + i * 1.3))); ctx.fillStyle = `rgba(255,240,180,${(0.7 * k).toFixed(2)})`; ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.fillRect(-s / 2, -s / 10, s, s / 5); ctx.fillRect(-s / 10, -s / 2, s / 5, s); ctx.restore(); }
  },
  water_caustics(ctx, W, H, t, accent, k, rnd, u) {
    ctx.strokeStyle = rgba(accent, 0.25 * k); ctx.lineWidth = 2 * u;
    for (let i = 0; i < 7; i++) { const y = H * (0.15 + i * 0.1); ctx.beginPath(); for (let x = 0; x <= W; x += W / 20) ctx.lineTo(x, y + Math.sin(x * 0.02 + t * 2 + i) * 8 * u); ctx.stroke(); }
  },
  birds_flying(ctx, W, H, t, _accent, k, rnd, u) {
    ctx.strokeStyle = 'rgba(20,20,30,0.7)'; ctx.lineWidth = 2 * u;
    for (let i = 0; i < 6 * k; i++) { const x = ((rnd() * W + t * (40 + rnd() * 60)) % (W + 100)) - 50, y = H * (0.1 + rnd() * 0.3), f = Math.sin(t * 8 + i * 2) * 8 * u; ctx.beginPath(); ctx.moveTo(x - 14 * u, y - f); ctx.quadraticCurveTo(x, y + 4 * u, x + 14 * u, y - f); ctx.stroke(); }
  },
  moon_glow(ctx, W, H, t, _accent, k, _rnd, u) {
    const x = W * 0.82, y = H * 0.16, R = 70 * u * (1 + 0.03 * Math.sin(t));
    const g = ctx.createRadialGradient(x, y, R * 0.3, x, y, R * 2.2); g.addColorStop(0, `rgba(240,245,255,${(0.5 * k).toFixed(2)})`); g.addColorStop(1, 'rgba(240,245,255,0)'); ctx.fillStyle = g; ctx.fillRect(x - R * 2.2, y - R * 2.2, R * 4.4, R * 4.4);
    ctx.fillStyle = `rgba(245,248,255,${(0.9 * k).toFixed(2)})`; ctx.beginPath(); ctx.arc(x, y, R * 0.55, 0, TAU); ctx.fill();
  },
  candle_flames(ctx, W, H, t, _accent, k, rnd, u) {
    for (let i = 0; i < 5 * k; i++) { const x = W * (0.15 + i * 0.17 + rnd() * 0.03), y = H * 0.75, s = (14 + rnd() * 10) * u; const sway = Math.sin(t * 5 + i) * 3 * u; const g = ctx.createRadialGradient(x + sway, y - s * 0.5, 0, x + sway, y - s * 0.5, s); g.addColorStop(0, 'rgba(255,240,150,0.9)'); g.addColorStop(0.5, 'rgba(255,150,40,0.6)'); g.addColorStop(1, 'rgba(255,120,20,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x + sway, y - s * 0.5, s * 0.45, s, 0, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(240,230,200,0.9)'; ctx.fillRect(x - 2 * u, y, 4 * u, 22 * u); }
  },
  fireflies_trail(ctx, W, H, t, _accent, k, rnd, u) {
    for (let i = 0; i < 12; i++) { const cx = (rnd() * W + Math.sin(t * 0.6 + i) * 60) % W, cy = (rnd() * H + Math.cos(t * 0.5 + i * 2) * 40) % H; for (let s = 0; s < 6; s++) { const a = 0.7 * (1 - s / 6) * k; ctx.fillStyle = `rgba(190,255,140,${a.toFixed(2)})`; ctx.beginPath(); ctx.arc(cx - s * 6 * u, cy + Math.sin(t * 3 + s) * 3 * u, (2.5 - s * 0.3) * u, 0, TAU); ctx.fill(); } }
  },
  arabesque_flow(ctx, W, H, t, accent, k, rnd, u) {
    ctx.strokeStyle = rgba(accent, 0.35 * k); ctx.lineWidth = 2 * u;
    for (let i = 0; i < 5; i++) { const y = H * (0.15 + i * 0.17); ctx.beginPath(); for (let x = 0; x <= W; x += W / 30) ctx.lineTo(x, y + Math.sin(x * 0.012 + t + i * 1.5) * 14 * u); ctx.stroke(); ctx.beginPath(); ctx.arc(W * (0.1 + rnd() * 0.8), y, 6 * u, 0, TAU); ctx.stroke(); }
  },
  muqarnas_pattern(ctx, W, H, t, _accent, k, rnd, u) {
    ctx.strokeStyle = `rgba(212,175,55,${(0.3 * k).toFixed(2)})`; ctx.lineWidth = 1.5 * u;
    const s = 46 * u;
    for (let row = 0; row * s < H * 0.5; row++) for (let col = -1; col * s < W + s; col++) { const x = col * s + (row % 2 ? s / 2 : 0), y = row * s * 0.7 + Math.sin(t + row) * 3 * u; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + s / 2, y + s * 0.5); ctx.lineTo(x + s, y); ctx.stroke(); }
  },
  paper_texture(ctx, W, H, t, _accent, k, rnd, u) {
    ctx.strokeStyle = `rgba(120,90,40,${(0.10 * k).toFixed(2)})`; ctx.lineWidth = 1 * u;
    for (let i = 0; i < 40; i++) { const x = rnd() * W, y = rnd() * H, len = 20 + rnd() * 60; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y + (rnd() - 0.5) * 8); ctx.stroke(); }
    ctx.fillStyle = `rgba(255,250,230,${(0.03 * k).toFixed(2)})`; ctx.fillRect(0, 0, W, H);
  },
  film_flicker(ctx, W, H, t, _accent, k, _rnd) {
    const a = 0.05 + 0.04 * Math.abs(Math.sin(t * 23));
    ctx.fillStyle = `rgba(255,255,255,${(a * k).toFixed(3)})`; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = `rgba(0,0,0,${(0.03 * k).toFixed(2)})`; ctx.fillRect(0, Math.floor((t * 7) % 3) * H / 3, W, 2);
  },
  chromatic_aberration(ctx, W, H, t, _accent, k, _rnd) {
    const off = (3 + 2 * Math.sin(t * 2)) * k;
    ctx.strokeStyle = 'rgba(255,0,80,0.35)'; ctx.lineWidth = 3; ctx.strokeRect(off, 0, W, H);
    ctx.strokeStyle = 'rgba(0,200,255,0.35)'; ctx.strokeRect(-off, 0, W, H);
    ctx.fillStyle = `rgba(255,255,255,${(0.05 * k).toFixed(2)})`; ctx.fillRect(0, 0, W, H);
  },
  color_pulse(ctx, W, H, t, accent, k, _rnd) {
    const a = (0.10 + 0.08 * Math.sin(t * 3)) * k;
    ctx.fillStyle = rgba(accent, Math.max(0.02, a)); ctx.fillRect(0, 0, W, H);
  },
  gradient_shift(ctx, W, H, t, accent, k, _rnd, u) {
    const hue = (t * 20) % 360;
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, `hsla(${hue},70%,50%,${(0.14 * k).toFixed(2)})`);
    g.addColorStop(0.5, rgba(accent, 0.10 * k));
    g.addColorStop(1, `hsla(${(hue + 120) % 360},70%,50%,${(0.14 * k).toFixed(2)})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  },
  tilt_blur(ctx, W, H, t, _accent, k, _rnd) {
    const a = (0.18 + 0.06 * Math.sin(t)) * k;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, `rgba(0,0,0,${a.toFixed(2)})`); g.addColorStop(0.3, 'rgba(0,0,0,0)');
    g.addColorStop(0.7, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${a.toFixed(2)})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  },
  gradient_mesh(ctx, W, H, t, accent, k, rnd, u) {
    const cols = [accent, '#FF6B9D', '#4ECDC4', '#FFD166'];
    for (let i = 0; i < 4; i++) { const x = (0.2 + 0.2 * i) * W + Math.sin(t * 0.4 + i * 2) * 40 * u, y = (0.25 + 0.15 * i) * H + Math.cos(t * 0.3 + i) * 30 * u, R = 200 * u; const g = ctx.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, rgba(cols[i], 0.16 * k)); g.addColorStop(1, rgba(cols[i], 0)); ctx.fillStyle = g; ctx.fillRect(x - R, y - R, R * 2, R * 2); }
  },
  liquid_blobs(ctx, W, H, t, accent, k, rnd, u) {
    for (let i = 0; i < 5; i++) { const x = rnd() * W, y = rnd() * H, R = (50 + rnd() * 80) * u; const g = ctx.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, rgba(i % 2 ? accent : '#FF8FA3', 0.22 * k)); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y + Math.sin(t + i) * 12 * u, R, R * (0.8 + 0.2 * Math.cos(t * 0.7 + i)), 0, 0, TAU); ctx.fill(); }
  },
  glass_panels(ctx, W, H, t, _accent, k, rnd, u) {
    for (let i = 0; i < 3; i++) { const x = rnd() * W, y = rnd() * H, w = (140 + rnd() * 160) * u, h = (90 + rnd() * 120) * u; ctx.fillStyle = `rgba(255,255,255,${(0.07 * k).toFixed(2)})`; ctx.fillRect(x, y, w, h); ctx.strokeStyle = `rgba(255,255,255,${(0.25 * k).toFixed(2)})`; ctx.lineWidth = 1.5 * u; ctx.strokeRect(x, y, w, h); ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x + w, y); ctx.strokeStyle = `rgba(255,255,255,${(0.12 * k).toFixed(2)})`; ctx.stroke(); }
  },
  anamorphic_streaks(ctx, W, H, t, _accent, k, rnd, u) {
    for (let i = 0; i < 4; i++) { const y = H * (0.2 + rnd() * 0.6), x = W * (0.3 + rnd() * 0.4), w = (200 + rnd() * 300) * u, h = (3 + rnd() * 5) * u; const g = ctx.createLinearGradient(x - w / 2, y, x + w / 2, y); g.addColorStop(0, 'rgba(140,200,255,0)'); g.addColorStop(0.5, `rgba(140,200,255,${(0.35 * k).toFixed(2)})`); g.addColorStop(1, 'rgba(140,200,255,0)'); ctx.fillStyle = g; ctx.fillRect(x - w / 2, y - h / 2, w, h); }
  },
  lens_dirt(ctx, W, H, t, _accent, k, rnd, u) {
    for (let i = 0; i < 26; i++) { const x = rnd() * W, y = rnd() * H, R = (2 + rnd() * 14) * u; ctx.fillStyle = `rgba(255,255,255,${(0.08 + rnd() * 0.08 * k).toFixed(2)})`; ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fill(); }
    ctx.fillStyle = `rgba(255,255,255,${(0.03 * k).toFixed(2)})`; ctx.fillRect(0, 0, W, H);
  },
  bloom_pulse(ctx, W, H, t, accent, k, _rnd, u) {
    const R = Math.min(W, H) * (0.3 + 0.1 * Math.sin(t * 2));
    const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, R);
    g.addColorStop(0, rgba(accent, 0.18 * k)); g.addColorStop(1, rgba(accent, 0));
    ctx.fillStyle = g; ctx.fillRect(W / 2 - R, H / 2 - R, R * 2, R * 2);
  },
  rgb_split_pulse(ctx, W, H, t, _accent, k, _rnd) {
    const off = (4 + 3 * Math.abs(Math.sin(t * 3))) * k;
    ctx.strokeStyle = 'rgba(255,0,60,0.3)'; ctx.lineWidth = 2; ctx.strokeRect(off, 0, W - 2 * off, H);
    ctx.strokeStyle = 'rgba(0,255,220,0.3)'; ctx.strokeRect(-off, 0, W - 2 * off, H);
  },
  vhs_noise(ctx, W, H, t, _accent, k, rnd, u) {
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    for (let i = 0; i < 200 * k; i++) ctx.fillRect(rnd() * W, rnd() * H, 2, 2);
    const y = ((t * 0.6) % 1) * H;
    ctx.fillStyle = `rgba(255,255,255,${(0.10 * k).toFixed(2)})`; ctx.fillRect(0, y, W, 3 * u);
    ctx.fillStyle = `rgba(0,255,255,${(0.06 * k).toFixed(2)})`; ctx.fillRect(0, y + 3 * u, W, 2 * u);
  },
  crt_curve(ctx, W, H, t, _accent, k, _rnd) {
    const R = Math.hypot(W, H) * 0.62;
    const g = ctx.createRadialGradient(W / 2, H / 2, R * 0.55, W / 2, H / 2, R);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${(0.4 * k).toFixed(2)})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = `rgba(0,0,0,${(0.10 * k).toFixed(2)})`;
    for (let y = 0; y < H; y += 6) ctx.fillRect(0, y, W, 1);
  },
  film_burn(ctx, W, H, t, _accent, k, _rnd, u) {
    const x = W * (0.1 + 0.8 * ((t * 0.15) % 1));
    const g = ctx.createRadialGradient(x, H * 0.2, 0, x, H * 0.2, 260 * u);
    g.addColorStop(0, `rgba(255,170,60,${(0.35 * k).toFixed(2)})`); g.addColorStop(0.5, `rgba(255,90,30,${(0.12 * k).toFixed(2)})`); g.addColorStop(1, 'rgba(255,90,30,0)');
    ctx.fillStyle = g; ctx.fillRect(x - 260 * u, 0, 520 * u, H * 0.6);
  },
  dust_scratches(ctx, W, H, t, _accent, k, rnd, u) {
    ctx.strokeStyle = `rgba(255,255,255,${(0.18 * k).toFixed(2)})`; ctx.lineWidth = 1 * u;
    for (let i = 0; i < 8; i++) { const x = rnd() * W, y = rnd() * H, len = (30 + rnd() * 90) * u; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (rnd() - 0.5) * 20, y + len); ctx.stroke(); }
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    for (let i = 0; i < 80 * k; i++) ctx.fillRect(rnd() * W, rnd() * H, 1.5, 1.5);
  },
  strobe(ctx, W, H, t, _accent, k, _rnd) {
    const on = Math.floor(t * 6) % 2 === 0;
    if (on) { ctx.fillStyle = `rgba(255,255,255,${(0.14 * k).toFixed(2)})`; ctx.fillRect(0, 0, W, H); }
  },
  double_exposure(ctx, W, H, t, accent, k, rnd, u) {
    ctx.save(); ctx.globalAlpha = 0.25 * k;
    const cx = W * 0.7 + Math.sin(t * 0.5) * 30 * u, cy = H * 0.35;
    ctx.strokeStyle = accent; ctx.lineWidth = 2 * u;
    ctx.beginPath(); ctx.arc(cx, cy, 90 * u, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx - 60 * u, cy + 20 * u, 60 * u, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx + 60 * u, cy + 20 * u, 60 * u, 0, TAU); ctx.stroke();
    ctx.restore();
  },
  kaleidoscope(ctx, W, H, t, accent, k, rnd, u) {
    const cx = W / 2, cy = H / 2;
    ctx.save(); ctx.globalAlpha = 0.3 * k; ctx.strokeStyle = accent; ctx.lineWidth = 2 * u;
    for (let s = 0; s < 6; s++) { const a = (s / 6) * TAU + t * 0.2; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * 300 * u, cy + Math.sin(a) * 300 * u); ctx.stroke(); ctx.beginPath(); ctx.arc(cx + Math.cos(a) * 160 * u, cy + Math.sin(a) * 160 * u, 30 * u, 0, TAU); ctx.stroke(); }
    ctx.restore();
  },
  mirror_tile(ctx, W, H, t, _accent, k, _rnd, u) {
    ctx.strokeStyle = `rgba(255,255,255,${(0.18 * k).toFixed(2)})`; ctx.lineWidth = 1.5 * u;
    for (let x = W / 4; x < W; x += W / 4) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = H / 3; y < H; y += H / 3) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    const g = ctx.createLinearGradient(0, 0, W, 0); g.addColorStop(0, 'rgba(255,255,255,0.06)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,0.06)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  },
  focus_spotlight(ctx, W, H, t, _accent, k, _rnd, u) {
    const cx = W / 2 + Math.sin(t * 0.6) * W * 0.1, cy = H * 0.42, R = Math.min(W, H) * 0.42;
    const g = ctx.createRadialGradient(cx, cy, R * 0.25, cx, cy, R * 1.6);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.7, `rgba(0,0,0,${(0.25 * k).toFixed(2)})`); g.addColorStop(1, `rgba(0,0,0,${(0.55 * k).toFixed(2)})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = `rgba(255,255,255,${(0.25 * k).toFixed(2)})`; ctx.lineWidth = 1.5 * u; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke();
  },
  reflection_floor(ctx, W, H, t, _accent, k, _rnd) {
    const g = ctx.createLinearGradient(0, H * 0.6, 0, H);
    g.addColorStop(0, `rgba(255,255,255,${(0.10 * k).toFixed(2)})`); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, H * 0.6, W, H * 0.4);
    ctx.fillStyle = `rgba(255,255,255,${(0.15 * k).toFixed(2)})`; ctx.fillRect(0, H * 0.6, W, 2);
  },
  comic_halftone_pop(ctx, W, H, t, accent, k, rnd, u) {
    ctx.save(); ctx.globalAlpha = 0.5 * k; ctx.fillStyle = accent;
    starPath(ctx, W * 0.85, H * 0.18, 46 * u, 8, 0.45); ctx.fill();
    starPath(ctx, W * 0.12, H * 0.82, 34 * u, 8, 0.45); ctx.fill();
    ctx.restore();
    const step = 26 * u;
    for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) { const d = Math.hypot(x - W * 0.85, y - H * 0.18) / Math.max(W, H); if (d < 0.35) { ctx.fillStyle = rgba('#000000', 0.25 * k); ctx.beginPath(); ctx.arc(x, y, Math.max(0.5, (1 - d / 0.35) * 5 * u), 0, TAU); ctx.fill(); } }
  },
  ink_splatter(ctx, W, H, t, _accent, k, rnd, u) {
    for (let i = 0; i < 14; i++) { const x = rnd() * W, y = rnd() * H, R = (6 + rnd() * 26) * u * (0.7 + 0.3 * Math.sin(t * 2 + i)); ctx.fillStyle = `rgba(10,10,20,${(0.35 * k).toFixed(2)})`; ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(x + R * 0.9, y + R * 0.4, R * 0.3, 0, TAU); ctx.fill(); }
  },
  paper_cut_layers(ctx, W, H, t, _accent, k, rnd, u) {
    const cols = ['rgba(255,255,255,0.10)', 'rgba(255,220,140,0.10)', 'rgba(140,220,255,0.10)'];
    for (let i = 0; i < 3; i++) { const y = H * (0.25 + i * 0.25) + Math.sin(t + i) * 6 * u; ctx.fillStyle = cols[i]; ctx.beginPath(); ctx.moveTo(0, y); for (let x = 0; x <= W; x += W / 12) ctx.lineTo(x, y + Math.sin(x * 0.01 + i * 3) * 16 * u); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1.5 * u; ctx.beginPath(); ctx.moveTo(0, y); for (let x = 0; x <= W; x += W / 12) ctx.lineTo(x, y + Math.sin(x * 0.01 + i * 3) * 16 * u); ctx.stroke(); }
  },
  torn_paper_edge(ctx, W, H, t, _accent, k, rnd, u) {
    ctx.fillStyle = `rgba(245,240,225,${(0.85 * k).toFixed(2)})`;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W, 0);
    for (let x = W; x >= 0; x -= W / 16) ctx.lineTo(x, (14 + rnd() * 18) * u);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(W, H);
    for (let x = W; x >= 0; x -= W / 16) ctx.lineTo(x, H - (14 + rnd() * 18) * u);
    ctx.closePath(); ctx.fill();
  },
  tape_strips(ctx, W, H, t, _accent, k, rnd, u) {
    for (let i = 0; i < 4; i++) { const x = rnd() * W, y = rnd() * H, w = (90 + rnd() * 60) * u; ctx.save(); ctx.translate(x, y); ctx.rotate((rnd() - 0.5) * 0.5); ctx.fillStyle = `rgba(255,240,170,${(0.35 * k).toFixed(2)})`; ctx.fillRect(-w / 2, -12 * u, w, 24 * u); ctx.strokeStyle = `rgba(200,180,100,${(0.4 * k).toFixed(2)})`; ctx.strokeRect(-w / 2, -12 * u, w, 24 * u); ctx.restore(); }
  },
  orbit_dots(ctx, W, H, t, accent, k, rnd, u) {
    const cx = W / 2, cy = H / 2;
    for (let o = 0; o < 3; o++) { const R = (60 + o * 60) * u; ctx.strokeStyle = rgba(accent, 0.25 * k); ctx.lineWidth = 1.5 * u; ctx.beginPath(); ctx.ellipse(cx, cy, R, R * 0.6, 0, 0, TAU); ctx.stroke(); for (let d = 0; d < 3; d++) { const a = t * (0.8 - o * 0.2) + d * (TAU / 3); ctx.fillStyle = rgba(d % 2 ? '#ffffff' : accent, 0.8 * k); ctx.beginPath(); ctx.arc(cx + Math.cos(a) * R, cy + Math.sin(a) * R * 0.6, 4 * u, 0, TAU); ctx.fill(); } }
  },
  zoom_punch(ctx, W, H, t, _accent, k, _rnd) {
    const cyc = t % 1.6, a = cyc < 0.2 ? (0.2 - cyc) / 0.2 * 0.12 * k : 0;
    if (a <= 0) return;
    const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) / 2);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${a.toFixed(2)})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  },
  screen_shake_hit(ctx, W, H, t, _accent, k, _rnd) {
    const cyc = t % 1.2, a = cyc < 0.15 ? (1 - cyc / 0.15) * 0.10 * k : 0;
    if (a <= 0) return;
    ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = `rgba(255,255,255,${(a * 2).toFixed(2)})`; ctx.lineWidth = 4; ctx.strokeRect(4, 4, W - 8, H - 8);
  },
  freeze_flash(ctx, W, H, t, _accent, k, _rnd) {
    const cyc = t % 2.5, a = cyc < 0.08 ? (1 - cyc / 0.08) * 0.5 * k : 0;
    if (a <= 0) return;
    ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`; ctx.fillRect(0, 0, W, H);
  },
  time_ramp(ctx, W, H, t, _accent, k, _rnd) {
    const ph = (t % 3) / 3;
    const g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, `rgba(255,255,255,${(0.08 * k).toFixed(2)})`); g.addColorStop(ph, `rgba(255,255,255,${(0.02 * k).toFixed(2)})`); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = `rgba(255,255,255,${(0.5 * k).toFixed(2)})`; ctx.fillRect(ph * W - 2, 0, 4, H);
  },
  bokeh(ctx, W, H, t, accent, k, rnd, u) {
    for (let i = 0; i < 26 * k; i++) { const x = (rnd() * W + Math.sin(t * 0.4 + i) * 14) % W, y = (rnd() * H + t * (6 + rnd() * 12)) % H, R = (8 + rnd() * 30) * u; const g = ctx.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, rgba(i % 3 ? accent : '#ffffff', 0.22 * k)); g.addColorStop(0.7, rgba(i % 3 ? accent : '#ffffff', 0.08 * k)); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fill(); ctx.strokeStyle = rgba('#ffffff', 0.18 * k); ctx.lineWidth = 1.2 * u; ctx.beginPath(); ctx.arc(x, y, R * 0.85, 0, TAU); ctx.stroke(); }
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
