// src/utils/sceneImages.ts — pictures inside scenes. Works with: scene.illustrationSvg (AI-written SVG, works with ANY text model)
// and scene.imageDataUrl (generated/uploaded picture). The renderer is synchronous, so images are decoded into a cache first.
export interface SceneImageFields { id: string; illustrationSvg?: string; imageDataUrl?: string; phrasePics?: Array<string | null>; }

const cache = new Map<string, HTMLImageElement | 'loading' | 'error'>();
const keyOf = (s: SceneImageFields) => `${s.id}:${(s.illustrationSvg || s.imageDataUrl || '').length}:${(s.illustrationSvg || s.imageDataUrl || '').slice(-24)}`;

export function sceneImageSrc(s: SceneImageFields): string | null {
  if (s.imageDataUrl && /^data:image\/(png|jpe?g|webp);base64,/i.test(s.imageDataUrl)) return s.imageDataUrl;
  if (s.illustrationSvg) {
    const svg = sanitizeSvg(s.illustrationSvg);
    if (!svg) return null;
    const bytes = new TextEncoder().encode(svg); let bin = ''; bytes.forEach((b) => (bin += String.fromCharCode(b)));
    return `data:image/svg+xml;base64,${btoa(bin)}`;
  }
  return null;
}

/** Strict allow-list sanitizer (also used on the server). Returns '' if unusable. */
export function sanitizeSvg(raw: string): string {
  let s = String(raw || '').trim();
  const m = s.match(/<svg[\s\S]*<\/svg>/i); if (!m) return ''; s = m[0];
  if (s.length > 14000) return '';
  s = s.replace(/<!--[\s\S]*?-->/g, '').replace(/<\s*(script|foreignObject|iframe|image|use|style|animate|set|a)\b[\s\S]*?(<\/\s*\1\s*>|\/>)/gi, '')
       .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '').replace(/\s(xlink:)?href\s*=\s*("[^"]*"|'[^']*')/gi, '')
       .replace(/javascript:/gi, '').replace(/url\(\s*(?!#)[^)]*\)/gi, 'none');
  if (!/viewBox\s*=/i.test(s)) s = s.replace(/<svg/i, '<svg viewBox="0 0 100 100"');
  if (!/xmlns\s*=/i.test(s)) s = s.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  // Square intrinsic size: without width/height a browser decodes a
  // viewBox-only SVG as 300x150, and the hero picture then renders
  // stretched 2x tall in the square hero box. Always pin 100x100.
  if (!/\swidth\s*=/i.test(s)) s = s.replace(/<svg/i, '<svg width="100" height="100"');
  return s;
}

/** Call before preview/export. Resolves when every scene picture is decoded (or failed). */
export function preloadSceneImages(input: SceneImageFields[]): Promise<void> {
  // phrase pictures (one per spoken phrase) are decoded up-front too, under id `${scene.id}:p${k}`
  const scenes: SceneImageFields[] = [];
  for (const s of input) {
    scenes.push(s);
    (s.phrasePics || []).forEach((svg, k) => { if (svg) scenes.push({ id: `${s.id}:p${k}`, illustrationSvg: svg }); });
  }
  const jobs = scenes.map((s) => new Promise<void>((resolve) => {
    const src = sceneImageSrc(s); if (!src) return resolve();
    const k = keyOf(s); if (cache.has(k) && cache.get(k) !== 'loading') return resolve();
    cache.set(k, 'loading');
    const img = new Image(); img.onload = () => { cache.set(k, img); resolve(); }; img.onerror = () => { cache.set(k, 'error'); resolve(); }; img.src = src;
  }));
  return Promise.all(jobs).then(() => undefined);
}

/** Draws the picture (or SVG illustration) of a scene. Raster pictures cover the frame with slow Ken Burns; SVG sits as a hero illustration. */
export function drawSceneImage(ctx: CanvasRenderingContext2D, s: SceneImageFields, W: number, H: number, t: number, dur: number): boolean {
  const k = keyOf(s), img = cache.get(k);
  if (!img || img === 'loading' || img === 'error') { if (!img && sceneImageSrc(s)) void preloadSceneImages([s]); return false; }
  const p = Math.min(1, t / Math.max(1, dur)), enter = Math.min(1, t / 0.6), e = 1 - Math.pow(1 - enter, 3);
  ctx.save();
  if (s.imageDataUrl) {
    const sc = Math.max(W / img.width, H / img.height) * (1.04 + 0.06 * p);
    ctx.globalAlpha = e; ctx.translate(W / 2 + (p - 0.5) * W * 0.02, H / 2); ctx.scale(sc, sc); ctx.drawImage(img, -img.width / 2, -img.height / 2);
    const sh = ctx.createLinearGradient(0, 0, 0, H); sh.addColorStop(0, 'rgba(0,0,0,0.28)'); sh.addColorStop(0.5, 'rgba(0,0,0,0.38)'); sh.addColorStop(1, 'rgba(0,0,0,0.6)');
    ctx.globalAlpha = e; ctx.fillStyle = sh; ctx.fillRect(-W, -H, W * 3, H * 3); // legibility overlay
  } else {
    const box = Math.min(W, H) * 0.56, y = H * 0.31 + Math.sin(t * 1.2) * H * 0.006, sc = 0.82 + 0.18 * e;
    ctx.globalAlpha = e; ctx.translate(W / 2, y); ctx.scale(sc, sc); ctx.drawImage(img, -box / 2, -box / 2, box, box);
  }
  ctx.restore();
  return true;
}
