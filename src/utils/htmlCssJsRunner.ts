/**
 * html-css-js code runner — shared helpers for "code to video" projects.
 *
 * A BornoMotion html-css-js project is a JSON envelope (projectType
 * "html-css-js", entryFile, scenes as timeline metadata, files array with
 * index.html / styles.css / script.js) whose HTML is the visual truth.
 * The app used to treat any JSON with a "scenes" array as a
 * bornomotion-scenes project and silently dropped the code files, so the
 * preview/export rendered only the scene model (title text on a glow).
 * These helpers detect that envelope, extract its files, resolve the entry
 * file, and build the sandboxed preview HTML (local CSS/JS inlined, no
 * network, no access to app data).
 *
 * Shared by the client (import fallback, preview) and the server
 * (codeEngine bundling, import route) — both already import from src/utils.
 */
import type { ProjectFile } from '../types/bornomotion';

export type HtmlCssJsFileInput = {
  path?: unknown;
  content?: unknown;
  language?: unknown;
  sizeBytes?: number;
  isBinaryDataUrl?: boolean;
  mimeType?: string;
};

/** A parsed JSON object is an html-css-js project envelope. */
export function isHtmlCssJsProjectJsonObject(obj: unknown): obj is Record<string, any> {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
  const rec = obj as Record<string, any>;
  if (rec.projectType !== 'html-css-js' && rec.project_type !== 'html-css-js') return false;
  if (!Array.isArray(rec.files) || rec.files.length === 0) return false;
  return rec.files.some(
    (f: unknown) =>
      f &&
      typeof f === 'object' &&
      typeof (f as Record<string, any>).path === 'string' &&
      typeof (f as Record<string, any>).content === 'string' &&
      /\.(html?|css|js|mjs)$/i.test((f as Record<string, any>).path),
  );
}

/**
 * Parses raw text (plain JSON or a single ```json fenced block) and returns
 * the parsed object only when it is an html-css-js project envelope.
 * Returns null for anything else — including scene JSON and invalid JSON.
 */
export function parseHtmlCssJsProjectJsonText(rawText: string): Record<string, any> | null {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return null;
  let candidate = trimmed;
  const singleFence = trimmed.match(/^```([a-zA-Z0-9_-]*)\s*\n([\s\S]*?)```\s*$/);
  if (singleFence) {
    candidate = singleFence[2].trim();
  }
  if (!candidate.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(candidate) as unknown;
    return isHtmlCssJsProjectJsonObject(parsed) ? (parsed as Record<string, any>) : null;
  } catch {
    return null;
  }
}

export function inferHtmlCssJsFileLanguage(filePath: string): ProjectFile['language'] {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.tsx')) return 'tsx';
  if (lower.endsWith('.jsx')) return 'jsx';
  if (lower.endsWith('.ts')) return 'typescript';
  if (lower.endsWith('.js') || lower.endsWith('.mjs')) return 'javascript';
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.svg')) return 'svg';
  if (lower.endsWith('.srt')) return 'srt';
  if (lower.endsWith('.md')) return 'markdown';
  return 'asset';
}

/** Normalizes the `files` array of an html-css-js project envelope. */
export function normalizeHtmlCssJsProjectFiles(rawFiles: unknown): ProjectFile[] {
  if (!Array.isArray(rawFiles)) return [];
  const out: ProjectFile[] = [];
  for (const entry of rawFiles) {
    if (!entry || typeof entry !== 'object') continue;
    const f = entry as HtmlCssJsFileInput;
    if (typeof f.path !== 'string' || typeof f.content !== 'string') continue;
    const path = f.path.replace(/^\/+/, '').trim();
    if (!path) continue;
    out.push({
      path,
      content: f.content,
      language:
        typeof f.language === 'string' && f.language
          ? (f.language as ProjectFile['language'])
          : inferHtmlCssJsFileLanguage(path),
      sizeBytes: typeof f.sizeBytes === 'number' ? f.sizeBytes : f.content.length,
      ...(typeof f.isBinaryDataUrl === 'boolean' ? { isBinaryDataUrl: f.isBinaryDataUrl } : {}),
      ...(typeof f.mimeType === 'string' ? { mimeType: f.mimeType } : {}),
    });
  }
  return out;
}

/**
 * Resolves the entry HTML file: the envelope's entryFile when it names a
 * file that exists, else index.html, else the first .html file, else the
 * first file. Falls back to 'index.html' for an empty file list.
 */
export function resolveHtmlCssJsEntryFile(
  rawObj: Record<string, any>,
  files: ProjectFile[],
): string {
  const byPath = new Map(files.map((f) => [f.path.toLowerCase(), f.path]));
  const pick = (candidate: unknown): string | null => {
    if (typeof candidate !== 'string') return null;
    const cleaned = candidate.replace(/^\/+/, '').trim();
    if (!cleaned) return null;
    return byPath.get(cleaned.toLowerCase()) ?? null;
  };
  return (
    pick(rawObj.entryFile) ??
    pick(rawObj.entry_file) ??
    pick('index.html') ??
    files.find((f) => /\.html?$/i.test(f.path))?.path ??
    files[0]?.path ??
    'index.html'
  );
}

/** Total duration of an html-css-js project = sum of its scene durations. */
export function htmlCssJsTotalDurationSec(
  scenes: Array<{ durationSec?: unknown }>,
): number {
  if (!Array.isArray(scenes) || scenes.length === 0) return 8;
  const sum = scenes.reduce(
    (acc, s) => acc + (typeof s.durationSec === 'number' && s.durationSec > 0 ? s.durationSec : 0),
    0,
  );
  return sum > 0 ? sum : 8;
}

/**
 * Full-HD render dimensions for an aspect ratio, shared by the client
 * (export request) and the server (headless-Chrome renderer). The Eid ad is
 * 9:16, so it renders at 1080x1920 — not the 720x1280 the scene renderer
 * uses for 9:16.
 */
export function resolveHtmlRenderDimensions(aspectRatio: string): {
  width: number;
  height: number;
} {
  switch ((aspectRatio || '16:9').trim()) {
    case '9:16':
      return { width: 1080, height: 1920 };
    case '1:1':
      return { width: 1080, height: 1080 };
    case '4:5':
      return { width: 1080, height: 1350 };
    case '16:9':
    default:
      return { width: 1920, height: 1080 };
  }
}

/**
 * Bridge script injected into the sandboxed preview page. The host drives
 * play / pause / restart / seek over postMessage; CSS animations are posed
 * with the Web Animations API so seek lands on the right frame. JS-driven
 * state inside the page (rAF counters, canvas particles) runs on its own
 * clock and cannot be rewound — restart/seek only re-poses the CSS
 * animations, which is a known limitation, not a silent failure.
 */
export function buildHtmlBridgeScript(durationSec: number): string {
  const totalDur =
    typeof durationSec === 'number' && Number.isFinite(durationSec) && durationSec > 0
      ? durationSec
      : 8;
  return `<script>
(function(){
  let playing = true;
  let elapsed = 0;
  const totalDur = ${totalDur};
  let last = performance.now();
  function setAnimationsPaused(paused) {
    try {
      document.getAnimations().forEach(a => paused ? a.pause() : a.play());
    } catch {}
  }
  window.addEventListener('message', function(ev) {
    if (!ev.data || ev.data.source !== 'bornomotion-host') return;
    if (ev.data.type === 'play') { playing = true; setAnimationsPaused(false); }
    if (ev.data.type === 'pause') { playing = false; setAnimationsPaused(true); }
    if (ev.data.type === 'restart') {
      elapsed = 0; playing = true;
      try { document.getAnimations().forEach(a => { a.currentTime = 0; a.play(); }); } catch {}
    }
    if (ev.data.type === 'seek') {
      elapsed = Number(ev.data.timeSec || 0);
      try { document.getAnimations().forEach(a => { a.currentTime = elapsed * 1000; }); } catch {}
    }
  });
  function loop(now) {
    const dt = (now - last) / 1000;
    last = now;
    if (playing) {
      elapsed = (elapsed + dt) % totalDur;
      window.parent.postMessage({ source: 'bornomotion-sandbox', type: 'tick', timeSec: elapsed, durationSec: totalDur }, '*');
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
</script>`;
}

/**
 * Builds the sandboxed preview HTML for an html-css-js project: the entry
 * HTML with local CSS/JS references inlined (relative refs resolve inside
 * the project, never the network) plus an error hook and the bridge script.
 * The page runs inside <iframe sandbox="allow-scripts">, so it cannot touch
 * app data, storage, or APIs, and cannot navigate the top page.
 */
export function buildHtmlCssJsSandboxHtml(
  files: ProjectFile[],
  entryFile: string,
  durationSec: number,
): string {
  const htmlFile = files.find((f) => f.path === entryFile);
  let html = htmlFile?.content ?? '<html><body><p>Empty project</p></body></html>';

  for (const f of files) {
    if (f.path === entryFile) continue;
    const escaped = f.path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (f.path.endsWith('.css')) {
      const linkRe = new RegExp(`<link[^>]+href=["'](?:\\.?\\/)?${escaped}["'][^>]*>`, 'gi');
      if (linkRe.test(html)) {
        html = html.replace(linkRe, `<style>${f.content}</style>`);
      } else {
        html = html.replace('</head>', `<style>${f.content}</style></head>`);
      }
    } else if (f.path.endsWith('.js')) {
      const scriptRe = new RegExp(
        `<script[^>]+src=["'](?:\\.?\\/)?${escaped}["'][^>]*>\\s*<\\/script>`,
        'gi',
      );
      if (scriptRe.test(html)) {
        html = html.replace(scriptRe, `<script>${f.content}<\/script>`);
      } else {
        html = html.replace('</body>', `<script>${f.content}<\/script></body>`);
      }
    } else if (f.isBinaryDataUrl) {
      html = html.split(f.path).join(f.content);
    }
  }

  const errorHook = `<script>window.onerror=function(m,s,l,c){window.parent.postMessage({source:'bornomotion-sandbox',type:'error',message:String(m),line:l,column:c},'*');};window.addEventListener('unhandledrejection',function(e){window.parent.postMessage({source:'bornomotion-sandbox',type:'error',message:String(e.reason)},'*');});</script>${buildHtmlBridgeScript(durationSec)}`;
  if (html.includes('</body>')) {
    html = html.replace('</body>', `${errorHook}</body>`);
  } else {
    html += errorHook;
  }
  return html;
}
