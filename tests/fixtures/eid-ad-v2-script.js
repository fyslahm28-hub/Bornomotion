// Fixture: exact copy of the Eid ad v2 script.js from
// ~/workspace/bornomotion-ad-eid-sale-v2.json (proj-ad-eid-sale-001).
// Keep in sync — the headless verification diffs this file against the
// real v2 JSON. Tests below run it in a fake-DOM sandbox (capture mode).
// Deterministic timeline: everything is a pure function of time t (seconds).
// The Bornomotion renderer calls window.__bornoSeek(t) once per frame (no setTimeout / rAF / Math.random).
const DUR = 12, SCENES = { hook: [0, 3], offer: [3, 8], cta: [8, 12] };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const prog = (t, a, b) => clamp((t - a) / (b - a));
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const back = (x) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const bn = (n) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
const rng = (s) => () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;   // seeded -> same every render
const $ = (q) => document.querySelector(q);
const COLORS = ['#E5B84B', '#EF4444', '#10B981', '#FFF7E6'];
const confetti = (() => { const r = rng(7); return Array.from({ length: 70 }, () => ({ x: r(), y: r(), v: 0.25 + r() * 0.4, z: 8 + r() * 14, c: COLORS[(r() * 4) | 0] })); })();

function show(el, o, tr) { if (!el) return; el.style.opacity = o; if (tr !== undefined) el.style.transform = tr; }
function seek(t) {
  t = clamp(t, 0, DUR);
  const fade = (k) => clamp(Math.min((t - SCENES[k][0]) / 0.25, (SCENES[k][1] - t) / 0.25));
  for (const k of Object.keys(SCENES)) { const el = $('.scene-' + k); if (el) el.style.opacity = fade(k); }
  // HOOK
  show($('.moon'), prog(t, 0.2, 0.9), `translateX(${(1 - easeOut(prog(t, 0.2, 1.0))) * -320}px) scale(${0.6 + 0.4 * easeOut(prog(t, 0.2, 1.0))})`);
  const h = back(prog(t, 0.5, 1.1)); show($('.hook-text'), prog(t, 0.5, 0.8), `scale(${0.6 + 0.4 * h})`);
  show($('.hook-sub'), prog(t, 1.1, 1.7));
  // OFFER
  show($('.price-old'), prog(t, 3.2, 3.7)); show($('.price-new'), prog(t, 3.6, 4.1), `translateX(${(1 - easeOut(prog(t, 3.6, 4.1))) * -40}px)`);
  const oldEl = $('.price-old'); if (oldEl) oldEl.style.setProperty('--strike', prog(t, 3.7, 4.1));
  const b = back(prog(t, 4.2, 4.8)); show($('.discount-badge'), prog(t, 4.2, 4.5), `scale(${0.7 + 0.3 * b})`);
  const pct = $('#percent'); if (pct) pct.textContent = bn(Math.round(50 * easeOut(prog(t, 4.2, 5.2))));
  show($('.offer-sub'), prog(t, 4.8, 5.3));
  drawConfetti(t);
  // CTA
  const c = back(prog(t, 8.2, 8.8)), pulse = t > 9 ? Math.abs(Math.sin(((t - 9) / 1.2) * Math.PI)) : 0;
  const btn = $('.cta-btn'); show(btn, prog(t, 8.2, 8.5), `scale(${0.8 + 0.2 * c})`);
  if (btn) btn.style.boxShadow = `0 0 0 ${pulse * 28}px rgba(16,185,129,${0.55 * (1 - pulse)})`;
  show($('.cta-brand'), prog(t, 8.8, 9.3));
  show($('.cta-urgency'), prog(t, 9.2, 9.7) * (t > 10 ? 0.7 + 0.3 * Math.cos((t - 10) * Math.PI * 2) : 1));
}
function drawConfetti(t) {
  const cv = $('#confetti'); if (!cv) return;
  const W = cv.width = 1080, H = cv.height = 1920, g = cv.getContext('2d');
  if (!g) return;
  g.clearRect(0, 0, W, H);
  if (t < 3 || t > 8) return;
  for (const p of confetti) { g.fillStyle = p.c; g.fillRect(p.x * W, ((p.y + (t - 3) * p.v) % 1) * H, p.z, p.z * 0.6); }
}
window.__bornoDuration = DUR; window.__bornoSeek = seek;
if (!window.__bornoCapture) {
  let t0 = performance.now();
  window.addEventListener('message', (ev) => {
    if (!ev.data || ev.data.source !== 'bornomotion-host') return;
    if (ev.data.type === 'restart') t0 = performance.now();
    if (ev.data.type === 'seek') t0 = performance.now() - Number(ev.data.timeSec || 0) * 1000;
  });
  (function loop() { seek(((performance.now() - t0) / 1000) % DUR); requestAnimationFrame(loop); })();
} else seek(0);