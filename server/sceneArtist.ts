// server/sceneArtist.ts — stage 2 of generation: one SMALL focused model call per scene draws a picture of what the line says.
// Keyword templates (subjectVisuals) stay as the guaranteed fallback. Every SVG is sanitized and validated before use.
import { sanitizeSvg } from '../src/utils/sceneImages.ts';

export type TextCall = (p: { system: string; prompt: string }) => Promise<string>;
export interface ArtScene { id?: string; narration?: string; onScreenText?: string; illustrationSvg?: string; artSource?: string; accentColor?: string; backgroundColor?: string; visualConcept?: string; }

const SYSTEM = `You are an illustrator for short videos. Draw ONE flat-vector SVG picture of the subject of the given line.
Output ONLY the <svg>…</svg> (no markdown, no words).
Rules: viewBox="0 0 100 100"; 6–18 simple shapes (rect, circle, ellipse, path, polygon, line); flat fills only; 3–5 colours that contrast with a dark background;
subject centred, recognisable, large (fills ~70% of the box); transparent background (no full-size rect); no <text>, no gradients, no filters, no images, no scripts.`;

const SHAPE = /<(rect|circle|ellipse|path|polygon|polyline|line)\b/gi;
function lum(hex: string) { const h = hex.replace('#', ''); const f = h.length === 3 ? h.split('').map((c) => c + c).join('') : h; const n = parseInt(f.slice(0, 6), 16); if (Number.isNaN(n)) return 0.5; return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255; }

/** Returns the sanitized SVG, or '' if it is not good enough to use. */
export function validateIllustration(raw: string): string {
  const svg = sanitizeSvg(raw);
  if (!svg || svg.length < 200 || svg.length > 6000) return '';
  if (/<text\b/i.test(svg)) return '';
  const shapes = (svg.match(SHAPE) || []).length;
  if (shapes < 4 || shapes > 30) return '';
  if (/<rect[^>]*width="(100|100%)"[^>]*height="(100|100%)"/i.test(svg)) return ''; // full-size background rect
  const fills = [...svg.matchAll(/fill="(#[0-9a-f]{3,6})"/gi)].map((m) => m[1].toLowerCase());
  if (new Set(fills).size < 2) return '';
  if (!fills.some((f) => lum(f) >= 0.28)) return ''; // would vanish on the dark scene background
  return svg;
}

export async function paintScenes<S extends ArtScene>(scenes: S[], o: { call: TextCall; concurrency?: number; maxScenes?: number; log?: (m: string) => void }): Promise<S[]> {
  const out = scenes.map((s) => ({ ...s }));
  const todo = out.map((_, i) => i).filter((i) => out[i].artSource !== 'ai' && (out[i].narration || out[i].onScreenText)).slice(0, o.maxScenes ?? 8);
  let next = 0;
  const worker = async () => {
    while (next < todo.length) {
      const i = todo[next++], s = out[i];
      try {
        const raw = await o.call({ system: SYSTEM, prompt: `Line: ${s.narration || s.onScreenText}\n${s.visualConcept ? `Subject hint: ${s.visualConcept}\n` : ''}Accent colour: ${s.accentColor || '#34D399'}` });
        const svg = validateIllustration(raw);
        if (svg) { s.illustrationSvg = svg; s.artSource = 'ai'; } else { s.artSource = s.artSource || 'template'; o.log?.(`[sceneArtist] scene ${i + 1}: unusable SVG, kept template`); }
      } catch (e) { s.artSource = s.artSource || 'template'; o.log?.(`[sceneArtist] scene ${i + 1}: ${(e as Error).message}`); }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(o.concurrency ?? 2, 4)) }, worker));
  return out;
}
