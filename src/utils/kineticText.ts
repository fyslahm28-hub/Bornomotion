// src/utils/kineticText.ts — implements text animations the catalog lists but the renderer ignored.
import { clamp01, easeOutBack, easeOutCubic, graphemes, needsComplexShaping, spring, stagger } from './motionKit.ts';

export const KINETIC_ANIMS = new Set([
  'word_by_word', 'hormozi_pop', 'word_slam_stack', 'karaoke',
  'rise_letters', 'wave', 'letter_spacing_expand', 'text_scramble',
  'stagger_lines', 'typewriter', 'caret_type',
  'mask_reveal', 'split_reveal', 'redact_reveal', 'blur_in',
]);
export const isKineticAnim = (a: string) => KINETIC_ANIMS.has(a);

export interface KineticOpts {
  anim: string; t: number;          // t = seconds since scene start
  fontSize: number; lineH: number;
  lineIndex: number; lineCount: number;
  y: number;                        // baseline offset of this line (ctx already translated to centre)
  fill: string; accent: string; keyword?: string;
  u: number;                        // min(W,H)/1080
}
const START = 0.15;

/** Draws ONE wrapped line centred at x=0. Assumes ctx font/fill/textAlign are already set; restores state. */
export function drawKineticLine(ctx: CanvasRenderingContext2D, line: string, o: KineticOpts): void {
  const { anim, t, fontSize, y, u } = o;
  const complex = needsComplexShaping(line);
  const charMode = ['rise_letters', 'wave', 'letter_spacing_expand', 'text_scramble'].includes(anim);
  ctx.save();
  ctx.textAlign = 'left';

  // ---- line-level effects ----
  if (anim === 'stagger_lines') {
    const p = stagger(o.lineIndex, t, START, 0.28, 0.5);
    const w = ctx.measureText(line).width;
    ctx.globalAlpha *= easeOutCubic(p);
    ctx.fillText(line, -w / 2, y + (1 - easeOutCubic(p)) * 40 * u);
    ctx.restore(); return;
  }
  if (anim === 'mask_reveal' || anim === 'split_reveal' || anim === 'redact_reveal') {
    const p = easeOutCubic((t - START - o.lineIndex * 0.15) / 0.6);
    const w = ctx.measureText(line).width;
    ctx.beginPath();
    if (anim === 'split_reveal') { ctx.rect(-w / 2 - 8, y - fontSize, (w + 16) * p, fontSize * 2); } // left->right wipe
    else { ctx.rect(-w / 2 - 8, y - fontSize * 0.62, w + 16, fontSize * 1.24); }
    ctx.clip();
    ctx.fillText(line, -w / 2, y + (anim === 'split_reveal' ? 0 : (1 - p) * fontSize * 0.9));
    if (anim === 'redact_reveal' && p < 1) { ctx.fillStyle = o.accent; ctx.globalAlpha = 1 - p; ctx.fillRect(-w / 2 - 8, y - fontSize * 0.62, w + 16, fontSize * 1.24); }
    ctx.restore(); return;
  }
  if (anim === 'blur_in') {
    const p = easeOutCubic((t - START) / 0.7);
    const w = ctx.measureText(line).width;
    ctx.globalAlpha *= p; ctx.filter = `blur(${((1 - p) * 14 * u).toFixed(1)}px)`;
    ctx.fillText(line, -w / 2, y);
    ctx.restore(); return;
  }
  if (anim === 'typewriter' || anim === 'caret_type') {
    const g = graphemes(line);
    const perLine = Math.max(0.5, g.length * 0.045);
    const startAt = START + o.lineIndex * perLine;
    const n = Math.floor(clamp01((t - startAt) / perLine) * g.length);
    const shown = g.slice(0, n).join('');
    const w = ctx.measureText(line).width; // keep centred on the FULL line so text doesn't jitter
    ctx.fillText(shown, -w / 2, y);
    if (anim === 'caret_type' && n < g.length && Math.floor(t * 3) % 2 === 0) ctx.fillRect(-w / 2 + ctx.measureText(shown).width + 3 * u, y - fontSize * 0.45, 3 * u, fontSize * 0.9);
    ctx.restore(); return;
  }

  // ---- unit-level effects (words or characters) ----
  const useChars = charMode && !complex;     // Bengali/Arabic: fall back to words (shaping safety)
  const units: string[] = useChars ? graphemes(line) : line.split(/(\s+)/).filter((s) => s.length);
  const widths = units.map((s) => ctx.measureText(s).width);
  const total = widths.reduce((a, b) => a + b, 0) + (anim === 'letter_spacing_expand' ? 0 : 0);
  const spreadT = anim === 'letter_spacing_expand' ? easeOutCubic((t - START) / 0.9) : 1;
  const extra = anim === 'letter_spacing_expand' ? (1 - spreadT) * -0.35 * fontSize : 0; // starts tight, opens up
  let x = -(total + extra * Math.max(0, units.length - 1)) / 2;
  const wordsOnly = units.filter((s) => s.trim());
  let wi = 0;
  const each = anim === 'word_slam_stack' ? 0.32 : anim === 'hormozi_pop' ? 0.22 : useChars ? 0.035 : 0.14;
  const dur = anim === 'word_slam_stack' || anim === 'hormozi_pop' ? 0.35 : 0.5;

  units.forEach((s, i) => {
    const isSpace = !s.trim();
    const idx = useChars ? i : isSpace ? wi : wi;
    const p = isSpace ? 1 : stagger(idx, t, START + o.lineIndex * 0.2, each, dur);
    if (!isSpace && !useChars) wi++;
    let a = clamp01(p), dy = 0, sc = 1, dx = 0;
    if (anim === 'rise_letters') { dy = (1 - easeOutCubic(p)) * fontSize * 0.7; }
    else if (anim === 'wave') { a = clamp01(p * 3); dy = Math.sin(t * 5 + i * 0.6) * fontSize * 0.09; }
    else if (anim === 'word_by_word') { dy = (1 - easeOutCubic(p)) * fontSize * 0.35; }
    else if (anim === 'hormozi_pop' || anim === 'word_slam_stack') { sc = 0.4 + 0.6 * easeOutBack(p, anim === 'word_slam_stack' ? 2.6 : 1.9); }
    else if (anim === 'karaoke') { a = 1; }
    else if (anim === 'text_scramble' && p < 1 && !isSpace) { /* swap to look-alike glyph while resolving */ }
    const key = !isSpace && o.keyword && s.trim() === o.keyword.trim();
    const wUnit = widths[i];
    ctx.save();
    ctx.globalAlpha *= a;
    ctx.translate(x + wUnit / 2 + dx, y + dy);
    if (sc !== 1) ctx.scale(sc, sc);
    ctx.fillStyle = anim === 'karaoke' && !isSpace ? (t >= START + idx * 0.3 ? o.accent : o.fill) : key ? o.accent : o.fill;
    ctx.textAlign = 'center';
    let out = s;
    if (anim === 'text_scramble' && p < 1 && !isSpace) out = graphemes(s).map((c, k) => (k / Math.max(1, graphemes(s).length) < p ? c : '▒')).join('');
    ctx.fillText(out, 0, 0);
    ctx.restore();
    x += wUnit + extra;
  });
  ctx.restore();
}

export { spring }; // re-export for callers that want spring-based variants
