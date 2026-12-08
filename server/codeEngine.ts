// esbuild is loaded lazily inside buildWithEsbuild so server startup never
// depends on it being present in a pruned production install.
import { normalizeAndEnrichProject } from '../src/utils/importEnrich.ts';
import path from 'path';
import type {
  BundledPreviewResult,
  CodeDiagnostic,
  ProjectFile,
  ProjectType,
} from '../src/types/bornomotion.ts';
import {
  extractBornoSceneJsonAttempt,
  isBornoSceneJsonObject,
} from '../src/utils/bornoCatalog.ts';
import {
  buildHtmlBridgeScript,
  buildHtmlCssJsSandboxHtml,
  htmlCssJsTotalDurationSec,
  isHtmlCssJsProjectJsonObject,
  normalizeHtmlCssJsProjectFiles,
  parseHtmlCssJsProjectJsonText,
  resolveHtmlCssJsEntryFile,
} from '../src/utils/htmlCssJsRunner.ts';

function inferLanguageFromPath(filePath: string): ProjectFile['language'] {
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

/**
 * Parses pasted raw text (could be HTML, SVG, JSON, JS/TSX, or AI markdown with multiple fenced code blocks).
 */
export function parseRawPastedCodeToFiles(rawText: string): ProjectFile[] {
  const text = rawText.trim();
  if (!text) return [];

  // First check if the pasted text is a BornoMotion scene JSON (raw or inside markdown fence)
  const sceneAttempt = extractBornoSceneJsonAttempt(text);
  if (sceneAttempt.isSceneJsonAttempt) {
    return [
      {
        path: 'project.json',
        content: sceneAttempt.jsonString || text,
        language: 'json',
      },
    ];
  }

  // An html-css-js project envelope (projectType "html-css-js" + files array)
  // is NOT a scene JSON — extract its code files so they become real files.
  const htmlCssJsProject = parseHtmlCssJsProjectJsonText(text);
  if (htmlCssJsProject) {
    return normalizeHtmlCssJsProjectFiles(htmlCssJsProject.files);
  }

  // Check for multiple fenced markdown code blocks from Claude / ChatGPT / Gemini
  const fenceRegex = /```([a-zA-Z0-9_-]*)(?:\s+([^\n]+))?\n([\s\S]*?)```/g;
  const blocks: { lang: string; hint: string; code: string }[] = [];
  let match: RegExpExecArray | null;
  while ((match = fenceRegex.exec(text)) !== null) {
    blocks.push({
      lang: (match[1] || '').toLowerCase(),
      hint: (match[2] || '').trim(),
      code: match[3].trim(),
    });
  }

  if (blocks.length > 0) {
    // A fenced ```json block holding an html-css-js project envelope yields
    // its code files directly — never a snippet text file.
    for (const b of blocks) {
      const fencedProject = parseHtmlCssJsProjectJsonText(b.code);
      if (fencedProject) {
        return normalizeHtmlCssJsProjectFiles(fencedProject.files);
      }
    }
    const files: ProjectFile[] = [];
    blocks.forEach((b, idx) => {
      let filePath = b.hint.replace(/^file:\s*/i, '').replace(/["`]/g, '').trim();
      if (!filePath || filePath.includes(' ')) {
        // Check first line for // filepath: or <!-- filename -->
        const firstLine = b.code.split('\n')[0] ?? '';
        const commentFile = firstLine.match(/(?:\/\/|#|<!--)\s*(?:file(?:name|path)?:\s*)?([A-Za-z0-9_./-]+\.[a-zA-Z0-9]+)/i);
        if (commentFile) {
          filePath = commentFile[1];
        } else if (b.lang === 'html') {
          filePath = idx === 0 ? 'index.html' : `page-${idx + 1}.html`;
        } else if (b.lang === 'css') {
          filePath = 'styles.css';
        } else if (b.lang === 'tsx' || b.lang === 'typescriptreact') {
          filePath = idx === 0 ? 'src/Composition.tsx' : `src/Component${idx + 1}.tsx`;
        } else if (b.lang === 'jsx') {
          filePath = idx === 0 ? 'src/App.jsx' : `src/Component${idx + 1}.jsx`;
        } else if (b.lang === 'ts' || b.lang === 'typescript') {
          filePath = `src/script${idx > 0 ? idx + 1 : ''}.ts`;
        } else if (b.lang === 'js' || b.lang === 'javascript') {
          filePath = `script${idx > 0 ? idx + 1 : ''}.js`;
        } else if (b.lang === 'svg') {
          filePath = 'animation.svg';
        } else if (b.lang === 'json' || extractBornoSceneJsonAttempt(b.code).isSceneJsonAttempt) {
          filePath = b.code.includes('"dependencies"') ? 'package.json' : 'project.json';
        } else {
          filePath = `snippet-${idx + 1}.txt`;
        }
      }
      files.push({
        path: filePath,
        content: b.code,
        language: inferLanguageFromPath(filePath),
      });
    });
    return files;
  }

  // Raw single code paste heuristics
  const trimmed = text;
  if (/^\s*<!doctype\s+html/i.test(trimmed) || /^\s*<html[\s>]/i.test(trimmed)) {
    return [{ path: 'index.html', content: trimmed, language: 'html' }];
  }
  if (/^\s*<svg[\s>]/i.test(trimmed)) {
    return [{ path: 'animation.svg', content: trimmed, language: 'svg' }];
  }
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      if (isBornoSceneJsonObject(obj)) {
        return [{ path: 'project.json', content: trimmed, language: 'json' }];
      }
      return [{ path: 'data.json', content: trimmed, language: 'json' }];
    } catch {
      // Not valid JSON; treat as JS
    }
  }

  const looksLikeRemotion =
    /from\s+['"]remotion['"]/.test(trimmed) ||
    /useCurrentFrame|AbsoluteFill|useVideoConfig/.test(trimmed);
  const looksLikeReactOrTsx =
    looksLikeRemotion ||
    /import\s+React|from\s+['"]react['"]|export\s+(default\s+)?function|return\s*\(\s*</.test(trimmed) ||
    /:\s*(React\.FC|FC|number|string|boolean)/.test(trimmed);

  if (looksLikeReactOrTsx) {
    const ext = /:\s*(React\.FC|FC|string|number|boolean)|interface\s+\w+|type\s+\w+\s*=/.test(trimmed)
      ? 'tsx'
      : 'jsx';
    const filePath = looksLikeRemotion ? `src/Composition.${ext}` : `src/App.${ext}`;
    return [{ path: filePath, content: trimmed, language: ext }];
  }

  if (/^[\s\S]*\{[\s\S]*:[^;]+;[\s\S]*\}/.test(trimmed) && !/function|const\s+|let\s+|=>/.test(trimmed)) {
    return [
      { path: 'styles.css', content: trimmed, language: 'css' },
      {
        path: 'index.html',
        language: 'html',
        content: `<!DOCTYPE html><html><head><link rel="stylesheet" href="styles.css"/></head><body><div class="stage">BornoMotion CSS Preview</div></body></html>`,
      },
    ];
  }

  // HTML fragment vs Canvas/JS
  if (/^<[a-zA-Z]/.test(trimmed) && /<\/[a-zA-Z]+>\s*$/.test(trimmed)) {
    return [
      {
        path: 'index.html',
        language: 'html',
        content: `<!DOCTYPE html><html><head><meta charset="UTF-8"/><style>body{margin:0;background:#06140F;color:#ECFDF5;display:flex;align-items:center;justify-content:center;min-height:100vh;font-family:'Noto Sans Bengali','Plus Jakarta Sans',sans-serif;}</style></head><body>${trimmed}</body></html>`,
      },
    ];
  }

  // JavaScript / Canvas animation snippet
  const usesCanvas = /getContext\s*\(\s*['"]2d['"]\s*\)|canvas|requestAnimationFrame/.test(trimmed);
  if (usesCanvas) {
    return [{ path: 'sketch.js', content: trimmed, language: 'javascript' }];
  }

  return [{ path: 'main.js', content: trimmed, language: 'javascript' }];
}

function detectStaticVsAnimated(files: ProjectFile[], projectType: ProjectType): boolean {
  if (projectType === 'remotion' || projectType === 'canvas' || projectType === 'bornomotion-scenes') {
    return false;
  }
  const combined = files
    .filter((f) => !f.isBinaryDataUrl)
    .map((f) => f.content)
    .join('\n');

  const hasAnimationSignals =
    /@keyframes|animation:|transition:|requestAnimationFrame|setInterval|setTimeout|canvas|getContext|<animate|useCurrentFrame|spring\(|interpolate\(|gsap|anime\(|framer-motion|motion\./i.test(
      combined,
    );
  return !hasAnimationSignals;
}

export function detectProjectStructure(files: ProjectFile[]): {
  projectType: ProjectType;
  entryFile: string;
  detectedFramework: string;
  dependencies: Record<string, string>;
  isStaticContent: boolean;
  warnings: string[];
} {
  const warnings: string[] = [];
  const normalized = files.map((f) => ({
    ...f,
    path: f.path.replace(/^\/+/, ''),
  }));

  let dependencies: Record<string, string> = {};
  const pkgFile = normalized.find((f) => f.path.toLowerCase().endsWith('package.json'));
  if (pkgFile) {
    try {
      const pkg = JSON.parse(pkgFile.content) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      dependencies = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
    } catch {
      warnings.push('package.json could not be parsed cleanly.');
    }
  }

  const allText = normalized
    .filter((f) => !f.isBinaryDataUrl)
    .map((f) => f.content)
    .join('\n');

  // Check html-css-js project envelope FIRST: it also carries a "scenes"
  // array, so the scene-JSON check below would misclaim it. The envelope's
  // code files are expanded into the file set by bundleProjectForSandbox
  // before detection, so the entry file resolves against the real files.
  const htmlCssJsJson = normalized.find(
    (f) =>
      !f.isBinaryDataUrl &&
      f.path.toLowerCase().endsWith('.json') &&
      !f.path.toLowerCase().endsWith('package.json') &&
      parseHtmlCssJsProjectJsonText(f.content) !== null,
  );
  if (htmlCssJsJson) {
    const parsed = parseHtmlCssJsProjectJsonText(htmlCssJsJson.content)!;
    return {
      projectType: 'html-css-js',
      entryFile: resolveHtmlCssJsEntryFile(parsed, normalized),
      detectedFramework: 'HTML / CSS / JS Motion',
      dependencies,
      isStaticContent: false,
      warnings,
    };
  }

  // Check BornoMotion JSON (project.json or any .json file containing scene JSON structure)
  const bmJson =
    normalized.find(
      (f) =>
        !f.isBinaryDataUrl &&
        (f.path.toLowerCase().endsWith('project.json') || f.path.toLowerCase().endsWith('.json')) &&
        !f.path.toLowerCase().endsWith('package.json') &&
        !f.path.toLowerCase().endsWith('tsconfig.json') &&
        extractBornoSceneJsonAttempt(f.content).isSceneJsonAttempt,
    ) ??
    normalized.find(
      (f) =>
        !f.isBinaryDataUrl &&
        f.path === 'project.json' &&
        parseHtmlCssJsProjectJsonText(f.content) === null &&
        (f.content.includes('"scenes"') || f.content.includes('"bornomotion-scenes"')),
    );
  if (bmJson) {
    return {
      projectType: 'bornomotion-scenes',
      entryFile: bmJson.path,
      detectedFramework: 'BornoMotion Scene JSON',
      dependencies,
      isStaticContent: false,
      warnings,
    };
  }

  // Check Remotion
  const hasRemotion =
    Boolean(dependencies['remotion']) ||
    /from\s+['"]remotion['"]|useCurrentFrame|AbsoluteFill|registerRoot/.test(allText);

  const tsxOrJsx = normalized.filter((f) => /\.(tsx|jsx)$/i.test(f.path));

  if (hasRemotion && tsxOrJsx.length > 0) {
    const entry =
      tsxOrJsx.find((f) => /composition|root|video|main|index/i.test(f.path))?.path ??
      tsxOrJsx[0].path;
    return {
      projectType: 'remotion',
      entryFile: entry,
      detectedFramework: 'Remotion / React TSX',
      dependencies,
      isStaticContent: false,
      warnings,
    };
  }

  // Check React
  const hasReact =
    Boolean(dependencies['react']) ||
    tsxOrJsx.length > 0 ||
    /from\s+['"]react['"]|createRoot|ReactDOM/.test(allText);

  if (hasReact && tsxOrJsx.length > 0) {
    const entry =
      tsxOrJsx.find((f) => /app|main|index|scene/i.test(f.path))?.path ?? tsxOrJsx[0].path;
    return {
      projectType: 'react',
      entryFile: entry,
      detectedFramework: 'React JSX/TSX',
      dependencies,
      isStaticContent: detectStaticVsAnimated(normalized, 'react'),
      warnings,
    };
  }

  // Check SVG
  const svgEntry = normalized.find((f) => f.path.toLowerCase().endsWith('.svg'));
  const htmlEntry = normalized.find((f) => /index\.html?$/i.test(f.path)) ?? normalized.find((f) => /\.html?$/i.test(f.path));

  if (svgEntry && !htmlEntry) {
    return {
      projectType: 'svg',
      entryFile: svgEntry.path,
      detectedFramework: 'Animated SVG',
      dependencies,
      isStaticContent: detectStaticVsAnimated(normalized, 'svg'),
      warnings,
    };
  }

  // Check Canvas / JS
  const jsEntry = normalized.find((f) => /\.(js|ts)$/i.test(f.path));
  if (jsEntry && !htmlEntry) {
    const isCanvas = /canvas|getContext\s*\(\s*['"]2d['"]\s*\)/.test(jsEntry.content);
    return {
      projectType: isCanvas ? 'canvas' : 'html-css-js',
      entryFile: jsEntry.path,
      detectedFramework: isCanvas ? 'HTML5 Canvas JS' : 'JavaScript Animation',
      dependencies,
      isStaticContent: false,
      warnings,
    };
  }

  if (htmlEntry) {
    const isStatic = detectStaticVsAnimated(normalized, 'html-css-js');
    return {
      projectType: isStatic ? 'static-page' : 'html-css-js',
      entryFile: htmlEntry.path,
      detectedFramework: isStatic ? 'Static HTML Page' : 'HTML / CSS / JS Motion',
      dependencies,
      isStaticContent: isStatic,
      warnings,
    };
  }

  warnings.push('No recognized HTML, SVG, React, or Remotion entry file found.');
  return {
    projectType: 'html-css-js',
    entryFile: normalized[0]?.path ?? 'index.html',
    detectedFramework: 'Unknown Source',
    dependencies,
    isStaticContent: true,
    warnings,
  };
}

/**
 * Provides an isolated React + Remotion-compatible sandbox runtime HTML for <iframe sandbox="allow-scripts">.
 */
const REMOTION_SHIM_SOURCE = `
import * as ReactModule from 'react';
export const React = ReactModule.default || ReactModule;

export const Easing = {
  linear: (t) => t,
  ease: (t) => t < 0.5 ? 2*t*t : -1+(4-2*t)*t,
  in: (fn) => (t) => fn(t),
  out: (fn) => (t) => 1 - fn(1 - t),
  inOut: (fn) => (t) => t < 0.5 ? fn(2*t)/2 : 1 - fn(2*(1-t))/2,
  quad: (t) => t * t,
  cubic: (t) => t * t * t,
};

export function interpolate(input, inputRange, outputRange, options = {}) {
  if (!inputRange || inputRange.length < 2) return outputRange?.[0] ?? 0;
  let idx = 0;
  for (let i = 0; i < inputRange.length - 1; i++) {
    if (input >= inputRange[i]) idx = i;
  }
  const inMin = inputRange[idx];
  const inMax = inputRange[idx + 1];
  const outMin = outputRange[idx];
  const outMax = outputRange[idx + 1];
  let progress = inMax === inMin ? 1 : (input - inMin) / (inMax - inMin);
  if (options.extrapolateLeft === 'clamp' && progress < 0) progress = 0;
  if (options.extrapolateRight === 'clamp' && progress > 1) progress = 1;
  if (typeof options.easing === 'function') {
    progress = options.easing(Math.max(0, Math.min(1, progress)));
  }
  return outMin + progress * (outMax - outMin);
}

export function spring({ frame = 0, fps = 30, from = 0, to = 1, config = {}, durationInFrames }) {
  const damping = config.damping ?? 10;
  const stiffness = config.stiffness ?? 100;
  const mass = config.mass ?? 1;
  const t = Math.max(0, frame) / fps;
  if (durationInFrames && frame >= durationInFrames) return to;
  const omega = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));
  let value = 1;
  if (zeta < 1) {
    const omegaD = omega * Math.sqrt(1 - zeta * zeta);
    value = 1 - Math.exp(-zeta * omega * t) * (Math.cos(omegaD * t) + (zeta / Math.sqrt(1 - zeta * zeta)) * Math.sin(omegaD * t));
  } else {
    value = 1 - Math.exp(-omega * t) * (1 + omega * t);
  }
  return from + (to - from) * value;
}

const FrameContext = React.createContext({ frame: 0, fps: 30, width: 1280, height: 720, durationInFrames: 180 });

export function __BornoFrameProvider({ value, children }) {
  return React.createElement(FrameContext.Provider, { value }, children);
}

export function useCurrentFrame() {
  return React.useContext(FrameContext).frame;
}

export function useVideoConfig() {
  return React.useContext(FrameContext);
}

export function Sequence({ from = 0, durationInFrames = Infinity, children }) {
  const ctx = React.useContext(FrameContext);
  if (ctx.frame < from || ctx.frame >= from + durationInFrames) return null;
  const childCtx = { ...ctx, frame: ctx.frame - from };
  return React.createElement(FrameContext.Provider, { value: childCtx }, children);
}

export function AbsoluteFill({ style = {}, children, ...rest }) {
  return React.createElement(
    'div',
    {
      ...rest,
      style: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        ...style,
      },
    },
    children,
  );
}

export function Composition() { return null; }
export function registerRoot() {}
export function staticFile(p) { return (window.__BORNO_ASSETS__ && window.__BORNO_ASSETS__[p]) || p; }
export function Img({ src, style, ...rest }) {
  const resolved = staticFile(src);
  return React.createElement('img', { src: resolved, style, ...rest });
}
export function Audio() { return null; }
export function Video({ src, style, ...rest }) {
  return React.createElement('video', { src: staticFile(src), style, muted: true, ...rest });
}
export function delayRender() { return 1; }
export function continueRender() {}
export function random(seed) {
  const x = Math.sin(typeof seed === 'number' ? seed : String(seed).length * 9973) * 10000;
  return x - Math.floor(x);
}
`;

export async function bundleProjectForSandbox(params: {
  files: ProjectFile[];
  preferredWidth?: number;
  preferredHeight?: number;
  preferredFps?: number;
  preferredDurationSec?: number;
}): Promise<BundledPreviewResult> {
  const diagnostics: CodeDiagnostic[] = [];
  // Expand any html-css-js project envelope (a project.json whose content is
  // the envelope) into its code files before detection. Envelope files whose
  // path already exists in the set are skipped — the standalone file wins.
  // The parsed envelope is kept so the bundle duration/dimensions can come
  // from its scene timeline and aspect ratio instead of the defaults.
  let htmlCssJsSource: Record<string, any> | null = null;
  const expandedFiles: ProjectFile[] = [];
  for (const incoming of params.files.map((x) => ({ ...x, path: x.path.replace(/^\/+/, '') }))) {
    const parsed =
      !incoming.isBinaryDataUrl && incoming.path.toLowerCase().endsWith('.json')
        ? parseHtmlCssJsProjectJsonText(incoming.content)
        : null;
    if (parsed) {
      if (!htmlCssJsSource) htmlCssJsSource = parsed;
      for (const ef of normalizeHtmlCssJsProjectFiles(parsed.files)) {
        const exists =
          expandedFiles.some((x) => x.path.toLowerCase() === ef.path.toLowerCase()) ||
          params.files.some(
            (x) => x.path.replace(/^\/+/, '').toLowerCase() === ef.path.toLowerCase(),
          );
        if (!exists) expandedFiles.push(ef);
      }
      continue; // the envelope itself never becomes a project file
    }
    expandedFiles.push(incoming);
  }
  const files = expandedFiles;
  const detected = detectProjectStructure(files);

  let width = params.preferredWidth ?? 1280;
  let height = params.preferredHeight ?? 720;
  const fps = params.preferredFps ?? 30;
  let durationSec = params.preferredDurationSec;
  if (durationSec === undefined && detected.projectType === 'html-css-js' && htmlCssJsSource) {
    durationSec = htmlCssJsTotalDurationSec(htmlCssJsSource.scenes ?? []);
  }
  if (durationSec === undefined) durationSec = 6;
  if (
    detected.projectType === 'html-css-js' &&
    htmlCssJsSource &&
    params.preferredWidth === undefined &&
    params.preferredHeight === undefined
  ) {
    const ar = htmlCssJsSource.visual?.aspectRatio;
    width = ar === '9:16' ? 720 : ar === '1:1' ? 1080 : ar === '4:5' ? 1080 : 1280;
    height = ar === '9:16' ? 1280 : ar === '1:1' ? 1080 : ar === '4:5' ? 1350 : 720;
  }

  // Build asset lookup map for staticFile & HTML asset replacement
  const assetMap: Record<string, string> = {};
  for (const f of files) {
    if (f.isBinaryDataUrl) {
      assetMap[f.path] = f.content;
      assetMap[`./${f.path}`] = f.content;
      assetMap[`/${f.path}`] = f.content;
    }
  }

  // Case 0: BornoMotion Scene JSON -> validate JSON & scenes, return native scene engine bundle metadata
  if (detected.projectType === 'bornomotion-scenes') {
    const jsonFile = files.find((f) => f.path === detected.entryFile) ?? files[0];
    const attempt = extractBornoSceneJsonAttempt(jsonFile?.content ?? '');
    if (attempt.errorBn || !attempt.parsed) {
      diagnostics.push({
        file: detected.entryFile,
        message:
          attempt.errorBn ||
          'বর্ণমোশন সিন JSON ফরম্যাটটি সঠিক নয় বা কোনো সিন (scenes) পাওয়া যায়নি।',
        severity: 'error',
      });
      return {
        ok: false,
        projectType: 'bornomotion-scenes',
        entryFile: detected.entryFile,
        detectedFramework: detected.detectedFramework,
        isStaticContent: false,
        dependencies: detected.dependencies,
        durationSec,
        fps,
        width,
        height,
        sandboxHtml: '',
        diagnostics,
        warnings: detected.warnings,
      };
    }

    const normalizedSceneProj = normalizeAndEnrichProject(attempt.parsed);
    if (normalizedSceneProj.scenes.length === 0) {
      diagnostics.push({
        file: detected.entryFile,
        message: 'বর্ণমোশন JSON ফাইলে কোনো সিন (scenes) পাওয়া যায়নি। অন্তত ১টি সিন যোগ করুন।',
        severity: 'error',
      });
      return {
        ok: false,
        projectType: 'bornomotion-scenes',
        entryFile: detected.entryFile,
        detectedFramework: detected.detectedFramework,
        isStaticContent: false,
        dependencies: detected.dependencies,
        durationSec,
        fps,
        width,
        height,
        sandboxHtml: '',
        diagnostics,
        warnings: detected.warnings,
      };
    }

    const sceneSum = normalizedSceneProj.scenes.reduce((acc, s) => acc + s.durationSec, 0);
    const totalSceneDur =
      sceneSum + (normalizedSceneProj.visual.endCardEnabled ? 2.5 : 0);
    const ar = normalizedSceneProj.visual.aspectRatio;
    const resolvedWidth =
      ar === '9:16' ? 720 : ar === '1:1' ? 1080 : ar === '4:5' ? 1080 : 1280;
    const resolvedHeight =
      ar === '9:16' ? 1280 : ar === '1:1' ? 1080 : ar === '4:5' ? 1350 : 720;

    return {
      ok: true,
      projectType: 'bornomotion-scenes',
      entryFile: detected.entryFile,
      detectedFramework: detected.detectedFramework,
      isStaticContent: false,
      dependencies: detected.dependencies,
      durationSec: Math.max(1, totalSceneDur),
      fps: normalizedSceneProj.visual.fps,
      width: resolvedWidth,
      height: resolvedHeight,
      sandboxHtml: '',
      diagnostics,
      warnings: detected.warnings,
    };
  }

  // Case 1: Remotion or React TSX/JSX -> bundle in-memory with esbuild
  if (detected.projectType === 'remotion' || detected.projectType === 'react') {
    const fileMap = new Map<string, ProjectFile>();
    for (const f of files) {
      fileMap.set(f.path, f);
    }

    // Extract VideoConfig hints if present
    const entryContent = fileMap.get(detected.entryFile)?.content ?? '';
    const durMatch = entryContent.match(/durationInFrames\s*:\s*(\d+)/);
    const fpsMatch = entryContent.match(/fps\s*:\s*(\d+)/);
    const effectiveFps = fpsMatch ? Math.max(12, Math.min(60, Number(fpsMatch[1]))) : fps;
    const effectiveDurFrames = durMatch ? Number(durMatch[1]) : Math.round(durationSec * effectiveFps);
    durationSec = Math.max(2, effectiveDurFrames / effectiveFps);

    const cssSnippets: string[] = [];
    for (const f of files) {
      if (f.path.endsWith('.css')) cssSnippets.push(f.content);
    }

    const virtualEntryCode = `
import * as ReactNamespace from 'react';
import { createRoot } from 'react-dom/client';
import * as RemotionShim from 'remotion';
import * as UserModule from './${detected.entryFile}';

const React = ReactNamespace.default || ReactNamespace;
if (typeof window !== 'undefined') {
  window.React = React;
  window.ReactDOM = { createRoot };
}
const Candidate = UserModule.default || UserModule.MyComposition || UserModule.Composition || UserModule.App || Object.values(UserModule).find(v => typeof v === 'function');
const VideoMeta = UserModule.VideoConfig || {};

function SandboxApp() {
  const [frame, setFrame] = React.useState(0);
  const [playing, setPlaying] = React.useState(true);
  const totalFps = VideoMeta.fps || ${effectiveFps};
  const totalFrames = VideoMeta.durationInFrames || ${effectiveDurFrames};
  const compW = VideoMeta.width || ${width};
  const compH = VideoMeta.height || ${height};

  React.useEffect(() => {
    function onMsg(ev) {
      if (!ev.data || ev.data.source !== 'bornomotion-host') return;
      if (ev.data.type === 'play') setPlaying(true);
      if (ev.data.type === 'pause') setPlaying(false);
      if (ev.data.type === 'restart') { setFrame(0); setPlaying(true); }
      if (ev.data.type === 'seek') {
        const target = Math.max(0, Math.min(totalFrames - 1, Math.round((ev.data.timeSec || 0) * totalFps)));
        setFrame(target);
      }
    }
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [totalFps, totalFrames]);

  React.useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    const stepMs = 1000 / totalFps;
    const tick = (now) => {
      acc += now - last;
      last = now;
      if (acc >= stepMs) {
        const adv = Math.floor(acc / stepMs);
        acc -= adv * stepMs;
        setFrame((f) => {
          const next = (f + adv) % totalFrames;
          window.parent.postMessage({ source: 'bornomotion-sandbox', type: 'tick', timeSec: next / totalFps, durationSec: totalFrames / totalFps }, '*');
          return next;
        });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, totalFps, totalFrames]);

  if (!Candidate) {
    return React.createElement('div', { style: { color: '#FCA5A5', padding: 24, fontFamily: 'sans-serif' } },
      'No React component export found in ${detected.entryFile}. Export a default component or MyComposition.');
  }

  return React.createElement(
    RemotionShim.__BornoFrameProvider,
    { value: { frame, fps: totalFps, width: compW, height: compH, durationInFrames: totalFrames } },
    React.createElement(Candidate, null)
  );
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(React.createElement(SandboxApp));
}
`;

    try {
      const esbuild = await import('esbuild');
      const hostResolveDir = process.cwd();
      const result = await esbuild.build({
        stdin: {
          contents: virtualEntryCode,
          resolveDir: hostResolveDir,
          loader: 'tsx',
        },
        bundle: true,
        minify: true,
        define: { 'process.env.NODE_ENV': '"production"' },
        write: false,
        format: 'iife',
        target: ['es2020'],
        jsx: 'automatic',
        plugins: [
          {
            name: 'bornomotion-virtual-fs',
            setup(build) {
              build.onResolve(
                { filter: /^(react|react\/jsx-runtime|react\/jsx-dev-runtime|react-dom|react-dom\/client)$/ },
                async (args) => {
                  if (args.pluginData?.fromHostResolve) return null;
                  const resolved = await build.resolve(args.path, {
                    resolveDir: hostResolveDir,
                    kind: 'import-statement',
                    pluginData: { fromHostResolve: true },
                  });
                  if (resolved.errors.length === 0 && resolved.path) {
                    return { path: resolved.path };
                  }
                  return { path: args.path, namespace: 'cdn-shim' };
                },
              );
              build.onResolve({ filter: /^remotion$/ }, () => ({ path: 'remotion', namespace: 'virtual-remotion' }));
              build.onResolve({ filter: /^lucide-react$/ }, () => ({ path: 'lucide-react', namespace: 'virtual-icons' }));

              build.onLoad({ filter: /.*/, namespace: 'virtual-remotion' }, () => ({
                contents: REMOTION_SHIM_SOURCE,
                loader: 'js',
              }));

              build.onLoad({ filter: /.*/, namespace: 'virtual-icons' }, () => ({
                contents: `
                  import React from 'react';
                  export default new Proxy({}, {
                    get: (_, name) => (props) => React.createElement('span', { style: { display: 'inline-block', width: props?.size || 18, height: props?.size || 18 } }, '◆')
                  });
                `,
                loader: 'js',
              }));

              build.onLoad({ filter: /.*/, namespace: 'cdn-shim' }, (args) => {
                if (args.path === 'react') {
                  return { contents: 'module.exports = window.React;', loader: 'js' };
                }
                if (args.path === 'react/jsx-runtime' || args.path === 'react-jsx') {
                  return {
                    contents: `
                      const R = window.React;
                      function jsx(type, props, key) {
                        const p = props ? { ...props } : {};
                        if (key !== undefined) p.key = key;
                        return R.createElement(type, p);
                      }
                      module.exports = { jsx, jsxs: jsx, Fragment: R.Fragment };
                    `,
                    loader: 'js',
                  };
                }
                return {
                  contents: `module.exports = { createRoot: (el) => window.ReactDOM.createRoot(el) };`,
                  loader: 'js',
                };
              });

              build.onResolve({ filter: /.*/ }, (args) => {
                if (args.namespace === 'virtual-file' || args.importer === '<stdin>') {
                  if (args.path.startsWith('.') || args.path.startsWith('/')) {
                    const baseDir = args.importer && args.importer !== '<stdin>'
                      ? path.posix.dirname(args.importer)
                      : '';
                    const candidateBase = path.posix.normalize(
                      path.posix.join(baseDir, args.path),
                    ).replace(/^\/+/, '');
                    const tryPaths = [
                      candidateBase,
                      `${candidateBase}.tsx`,
                      `${candidateBase}.ts`,
                      `${candidateBase}.jsx`,
                      `${candidateBase}.js`,
                      `${candidateBase}/index.tsx`,
                      `${candidateBase}/index.jsx`,
                      `${candidateBase}/index.ts`,
                      `${candidateBase}/index.js`,
                    ];
                    for (const tp of tryPaths) {
                      if (fileMap.has(tp)) {
                        return { path: tp, namespace: 'virtual-file' };
                      }
                    }
                  }
                  if (fileMap.has(args.path)) {
                    return { path: args.path, namespace: 'virtual-file' };
                  }
                }
                return undefined;
              });

              build.onLoad({ filter: /.*/, namespace: 'virtual-file' }, (args) => {
                const file = fileMap.get(args.path);
                if (!file) return { contents: '', loader: 'js' };
                if (args.path.endsWith('.css')) {
                  cssSnippets.push(file.content);
                  return { contents: '', loader: 'js' };
                }
                if (args.path.endsWith('.json')) {
                  return { contents: file.content, loader: 'json' };
                }
                if (file.isBinaryDataUrl) {
                  return { contents: `export default ${JSON.stringify(file.content)};`, loader: 'js' };
                }
                const loader = args.path.endsWith('.tsx')
                  ? 'tsx'
                  : args.path.endsWith('.ts')
                    ? 'ts'
                    : args.path.endsWith('.jsx')
                      ? 'jsx'
                      : 'js';
                return { contents: file.content, loader };
              });
            },
          },
        ],
      });

      const bundledJs = result.outputFiles?.[0]?.text ?? '';
      const sandboxHtml = buildReactSandboxHtml({
        bundledJs,
        css: cssSnippets.join('\n'),
        assetMap,
      });

      return {
        ok: true,
        projectType: detected.projectType,
        entryFile: detected.entryFile,
        detectedFramework: detected.detectedFramework,
        isStaticContent: detected.isStaticContent,
        dependencies: detected.dependencies,
        durationSec,
        fps: effectiveFps,
        width,
        height,
        sandboxHtml,
        diagnostics,
        warnings: detected.warnings,
      };
    } catch (err: unknown) {
      const esErr = err as {
        errors?: Array<{ text: string; location?: { file?: string; line?: number; column?: number } }>;
        message?: string;
      };
      if (Array.isArray(esErr.errors) && esErr.errors.length > 0) {
        for (const e of esErr.errors) {
          diagnostics.push({
            file: e.location?.file || detected.entryFile,
            line: e.location?.line,
            column: e.location?.column,
            message: e.text,
            severity: 'error',
          });
        }
      } else {
        diagnostics.push({
          file: detected.entryFile,
          message: esErr.message || String(err),
          severity: 'error',
        });
      }

      return {
        ok: false,
        projectType: detected.projectType,
        entryFile: detected.entryFile,
        detectedFramework: detected.detectedFramework,
        isStaticContent: detected.isStaticContent,
        dependencies: detected.dependencies,
        durationSec,
        fps,
        width,
        height,
        sandboxHtml: '',
        diagnostics,
        warnings: detected.warnings,
      };
    }
  }

  // Case 2: Standalone SVG
  if (detected.projectType === 'svg') {
    const svgFile = files.find((f) => f.path === detected.entryFile);
    const sandboxHtml = `<!DOCTYPE html><html><head><meta charset="UTF-8"/><style>html,body{margin:0;width:100%;height:100%;background:#06140F;display:flex;align-items:center;justify-content:center;overflow:hidden;}svg{max-width:100%;max-height:100%;width:100%;height:100%;}</style></head><body>${svgFile?.content ?? ''}${buildHtmlBridgeScript(durationSec)}</body></html>`;
    return {
      ok: true,
      projectType: 'svg',
      entryFile: detected.entryFile,
      detectedFramework: detected.detectedFramework,
      isStaticContent: detected.isStaticContent,
      dependencies: detected.dependencies,
      durationSec,
      fps,
      width,
      height,
      sandboxHtml,
      diagnostics,
      warnings: detected.warnings,
    };
  }

  // Case 3: Canvas / standalone JS
  if (detected.projectType === 'canvas' || (detected.entryFile.endsWith('.js') && !files.some((f) => f.path.endsWith('.html')))) {
    const jsFile = files.find((f) => f.path === detected.entryFile);
    const sandboxHtml = `<!DOCTYPE html><html><head><meta charset="UTF-8"/><style>html,body{margin:0;width:100%;height:100%;background:#06140F;overflow:hidden;}canvas{display:block;width:100%;height:100%;}</style></head><body><canvas id="canvas"></canvas><script>window.onerror=function(m,s,l,c){window.parent.postMessage({source:'bornomotion-sandbox',type:'error',message:String(m),line:l,column:c},'*');};try{${jsFile?.content ?? ''}}catch(e){window.parent.postMessage({source:'bornomotion-sandbox',type:'error',message:e.message},'*');}</script>${buildHtmlBridgeScript(durationSec)}</body></html>`;
    return {
      ok: true,
      projectType: detected.projectType,
      entryFile: detected.entryFile,
      detectedFramework: detected.detectedFramework,
      isStaticContent: false,
      dependencies: detected.dependencies,
      durationSec,
      fps,
      width,
      height,
      sandboxHtml,
      diagnostics,
      warnings: detected.warnings,
    };
  }

  // Case 4: HTML / CSS / JS multi-file project — local CSS/JS inlined into
  // the entry HTML (relative refs resolve inside the project, never the
  // network) plus the host bridge script.
  const sandboxHtml = buildHtmlCssJsSandboxHtml(files, detected.entryFile, durationSec);

  return {
    ok: true,
    projectType: detected.projectType,
    entryFile: detected.entryFile,
    detectedFramework: detected.detectedFramework,
    isStaticContent: detected.isStaticContent,
    dependencies: detected.dependencies,
    durationSec,
    fps,
    width,
    height,
    sandboxHtml,
    diagnostics,
    warnings: detected.warnings,
  };
}

function buildReactSandboxHtml(opts: {
  bundledJs: string;
  css: string;
  assetMap: Record<string, string>;
}): string {
  return `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=Anek+Bangla:wght@400;600;700&family=Hind+Siliguri:wght@400;600;700&family=Noto+Sans+Bengali:wght@400;600;700&family=Plus+Jakarta+Sans:wght@400;600;700&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; }
    html, body, #root { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #06140F; }
    ${opts.css}
  </style>
</head>
<body>
  <div id="root"></div>
  <script>
    window.__BORNO_ASSETS__ = ${JSON.stringify(opts.assetMap)};
    window.onerror = function(msg, src, line, col) {
      window.parent.postMessage({ source: 'bornomotion-sandbox', type: 'error', message: String(msg), line: line, column: col }, '*');
    };
    window.addEventListener('unhandledrejection', function(ev) {
      window.parent.postMessage({ source: 'bornomotion-sandbox', type: 'error', message: String(ev.reason) }, '*');
    });
  </script>
  <script>
    try {
      ${opts.bundledJs}
    } catch (e) {
      window.parent.postMessage({ source: 'bornomotion-sandbox', type: 'error', message: e && e.message ? e.message : String(e) }, '*');
    }
  </script>
</body>
</html>`;
}
