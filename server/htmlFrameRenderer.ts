/**
 * server/htmlFrameRenderer.ts — renders an "html-css-js" project to a
 * frame-exact H.264/AAC MP4.
 *
 * Why this exists: the in-app preview runs project HTML in a sandboxed
 * iframe, but there is no reliable in-app frame capture for a live DOM
 * (iframe pixels cannot be drawn to a canvas, and foreignObject snapshots
 * lose JS canvas state such as confetti/particles). So MP4 export for code
 * projects runs on the server: a headless Chrome poses the page at one
 * exact time per frame via the project's `window.__bornoSeek(t)` timeline
 * (see the Eid ad v2 script.js), screenshots each frame as PNG, and pipes
 * the frames to ffmpeg.
 *
 * Environment note (honest): this needs a Chrome/Chromium binary AND
 * ffmpeg on the server. It uses `puppeteer-core` (no browser is downloaded
 * at install time) and resolves Chrome in this order:
 *   1. PUPPETEER_EXECUTABLE_PATH / CHROME_PATH env var (when set + exists)
 *   2. PUPPETEER_CACHE_DIR, when set — the @puppeteer/browsers cache;
 *      authoritative: the defaults below are NOT consulted then.
 *   3. ~/.cache/puppeteer (the puppeteer library's default cache)
 *   4. <cwd>/.cache/puppeteer — where this repo's render.yaml installs
 *      Chrome on Render (see the buildCommand), so the build and the
 *      resolver agree without depending on the build user's $HOME.
 * Each cache root is scanned for the newest chrome/<platform>-<buildId>/
 * folder; both chrome-linux64/chrome and chrome-linux/chrome are accepted.
 * If nothing is found the render fails with a clear Bengali error instead
 * of crashing the server. On Render's free tier the native Node image
 * does NOT ship Chrome, so render.yaml installs it at build time — but
 * a 512 MB box running a 1080x1920 360-frame screenshot + ffmpeg pipe may
 * still OOM or be very slow. Do NOT claim this works on Render free
 * until a real deploy proves it. The client falls back to the ZIP bundle
 * in that case — see EditorWorkspace/CreateView export handlers.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import type { BornoProject, ProjectFile } from '../src/types/bornomotion.ts';
import { resolveHtmlRenderDimensions } from '../src/utils/htmlCssJsRunner.ts';

export type HtmlAudioKind = 'narration' | 'music' | 'silence';

export interface HtmlRenderOpts {
  /** Folder where the project's files were written (index.html, styles.css, ...). */
  dir: string;
  entry?: string;
  out: string;
  fps?: number;
  width?: number;
  height?: number;
  /** Seconds; defaults to window.__bornoDuration read from the page. */
  duration?: number;
  /** Narration/music mix file (WAV). When absent, a silent track is encoded. */
  audioPath?: string | null;
  onProgress?: (frameIndex: number, totalFrames: number) => void;
}

export interface HtmlRenderResult {
  outPath: string;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  totalFrames: number;
  /** What the encoded audio track actually is — never claim silence is sound. */
  audioKind: HtmlAudioKind;
}

/** True only for html-css-js projects — the only ones this renderer serves. */
export function shouldUseHtmlRenderer(project: BornoProject | undefined | null): boolean {
  return !!project && project.projectType === 'html-css-js';
}

// Re-exported for callers that already import render helpers from here.
export { resolveHtmlRenderDimensions };

/**
 * Writes a project's files under `dir`, rejecting absolute paths and any
 * `..` segment so a hostile file list cannot escape the render folder.
 * Binary data-URL files (isBinaryDataUrl) are decoded to real files.
 * Returns the written file paths.
 */
export function writeHtmlProjectFiles(files: ProjectFile[], dir: string): string[] {
  fs.mkdirSync(dir, { recursive: true });
  const written: string[] = [];
  for (const f of files ?? []) {
    if (typeof f?.path !== 'string' || typeof f?.content !== 'string') continue;
    const rel = f.path.replace(/^\/+/, '').replace(/\\/g, '/');
    const parts = rel.split('/').filter((p) => p && p !== '.');
    if (parts.length === 0 || parts.includes('..')) continue;
    const dest = path.join(dir, ...parts);
    if (!dest.startsWith(path.resolve(dir) + path.sep)) continue;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    if (f.isBinaryDataUrl) {
      const match = f.content.match(/^data:[^;]+;base64,(.*)$/s);
      fs.writeFileSync(dest, match ? Buffer.from(match[1], 'base64') : Buffer.from(f.content, 'utf8'));
    } else {
      fs.writeFileSync(dest, f.content, 'utf8');
    }
    written.push(dest);
  }
  return written;
}

/**
 * Finds an installed Chrome binary inside an @puppeteer/browsers cache
 * root (the folder that holds `chrome/<platform>-<buildId>/`). Picks the
 * newest buildId that actually has a binary, so a stale install never
 * shadows a newer one. Accepts both `chrome-linux64/chrome` (current
 * Chrome-for-Testing layout) and `chrome-linux/chrome` (older layout).
 * Returns null when the cache holds no usable binary. Pure + testable:
 * pass a temp fake cache dir in tests — never downloads a browser.
 */
export function findChromeInPuppeteerCache(cacheRoot: string): string | null {
  const chromeDir = path.join(cacheRoot, 'chrome');
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(chromeDir, { withFileTypes: true });
  } catch {
    return null;
  }
  const candidates = entries
    .filter((e) => e.isDirectory())
    .map((e) => {
      const versionMatch = e.name.match(/(\d+(?:\.\d+)+)$/);
      const version = versionMatch
        ? versionMatch[1].split('.').map((n) => Number(n))
        : [0];
      let mtime = 0;
      try {
        mtime = fs.statSync(path.join(chromeDir, e.name)).mtimeMs;
      } catch {
        /* ignore — version order decides */
      }
      return { name: e.name, version, mtime };
    })
    .sort((a, b) => {
      const len = Math.max(a.version.length, b.version.length);
      for (let i = 0; i < len; i++) {
        const diff = (b.version[i] ?? 0) - (a.version[i] ?? 0);
        if (diff !== 0) return diff;
      }
      return b.mtime - a.mtime;
    });
  for (const c of candidates) {
    for (const sub of ['chrome-linux64', 'chrome-linux']) {
      const binary = path.join(chromeDir, c.name, sub, 'chrome');
      if (fs.existsSync(binary)) return binary;
    }
  }
  return null;
}

/**
 * Resolves the Chrome binary for the frame renderer:
 *   1. PUPPETEER_EXECUTABLE_PATH / CHROME_PATH env var (when set + exists)
 *   2. PUPPETEER_CACHE_DIR when set — authoritative, the defaults below
 *      are not consulted then (so a test or an operator can pin the cache)
 *   3. ~/.cache/puppeteer, then <cwd>/.cache/puppeteer (where this repo's
 *      render.yaml build installs Chrome on Render)
 * Throws the same clear Bengali error as before when nothing is found.
 */
export async function resolveChromeExecutablePath(): Promise<string> {
  const envPath =
    process.env.PUPPETEER_EXECUTABLE_PATH || process.env.CHROME_PATH || '';
  if (envPath && fs.existsSync(envPath)) return envPath;
  const cacheEnv = process.env.PUPPETEER_CACHE_DIR || '';
  if (cacheEnv) {
    const found = findChromeInPuppeteerCache(cacheEnv);
    if (found) return found;
  } else {
    for (const root of [
      path.join(os.homedir(), '.cache', 'puppeteer'),
      path.join(process.cwd(), '.cache', 'puppeteer'),
    ]) {
      const found = findChromeInPuppeteerCache(root);
      if (found) return found;
    }
  }
  throw new Error(
    'HTML ভিডিও রেন্ডার করতে Chrome দরকার — এই সার্ভারে Chrome পাওয়া যায়নি। ' +
      'সার্ভারে CHROME_PATH সেট করুন (Chrome/Chromium বাইনারির পথ)।',
  );
}

function runFfmpegImagePipe(
  args: string[],
  onStderrLine?: (line: string) => void,
): { stdin: NodeJS.WritableStream; done: Promise<void> } {
  const proc = spawn('ffmpeg', args, { stdio: ['pipe', 'ignore', 'pipe'] });
  let stderrTail = '';
  proc.stderr.on('data', (chunk: Buffer) => {
    const text = chunk.toString('utf8');
    stderrTail += text;
    if (stderrTail.length > 8000) stderrTail = stderrTail.slice(-8000);
    if (onStderrLine) {
      for (const line of text.split(/\r?\n/)) {
        if (line.trim()) onStderrLine(line.trim());
      }
    }
  });
  const done = new Promise<void>((resolve, reject) => {
    proc.on('error', (err) => reject(new Error(`Failed to launch ffmpeg: ${err.message}`)));
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else {
        const tail = stderrTail.split(/\r?\n/).slice(-8).join(' | ');
        reject(new Error(`FFmpeg exited with code ${code}: ${tail}`));
      }
    });
  });
  return { stdin: proc.stdin, done };
}

export async function renderHtmlProject(opts: HtmlRenderOpts): Promise<HtmlRenderResult> {
  const fps = opts.fps === 24 ? 24 : 30;
  const width = opts.width ?? 1080;
  const height = opts.height ?? 1920;
  const entry = opts.entry || 'index.html';
  const entryPath = path.resolve(opts.dir, entry);
  if (!fs.existsSync(entryPath)) {
    throw new Error(`HTML প্রজেক্টের এন্ট্রি ফাইল পাওয়া যায়নি: ${entry}`);
  }

  const chromePath = await resolveChromeExecutablePath();
  let puppeteer: typeof import('puppeteer-core');
  try {
    puppeteer = await import('puppeteer-core');
  } catch {
    throw new Error('puppeteer-core ইনস্টল করা নেই — সার্ভারে npm install চালান।');
  }

  const headlessEnv = (process.env.PUPPETEER_HEADLESS || '').toLowerCase();
  const headless = headlessEnv === 'shell' ? ('shell' as const) : true;
  const launchOptions = {
    executablePath: chromePath,
    headless,
    args: [
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--font-render-hinting=none',
      '--force-device-scale-factor=1',
      '--hide-scrollbars',
    ],
  };

  // [MP4-RENDER] launch logs: the exact resolved executablePath + browser
  // version, or the full launch error — a missing/broken Chrome used to
  // fail silently and fall back to ZIP with no trace.
  console.log(
    `[MP4-RENDER][PUPPETEER-LAUNCH-ATTEMPT] executablePath=${launchOptions.executablePath || '(puppeteer-default)'} | ` +
      `args=${JSON.stringify(launchOptions.args || [])} | viewport=${width}x${height}`,
  );
  let browser;
  try {
    browser = await puppeteer.launch(launchOptions);
    const browserVersion = await browser.version().catch(() => 'unknown-version');
    console.log(
      `[MP4-RENDER][PUPPETEER-LAUNCH-SUCCESS] browserVersion=${browserVersion} | executablePath=${
        launchOptions.executablePath || '(puppeteer-default)'
      }`,
    );
  } catch (launchErr) {
    console.error(
      `[MP4-RENDER][PUPPETEER-LAUNCH-ERROR] executablePath=${
        launchOptions.executablePath || '(puppeteer-default)'
      } | fullError=${launchErr instanceof Error ? launchErr.stack || launchErr.message : String(launchErr)}`,
    );
    throw launchErr;
  }

  try {
    const page = await browser.newPage();
    await page.setViewport({ width, height, deviceScaleFactor: 1 });
    // Capture mode: the page's script must NOT run its own rAF/setTimeout
    // clock — the renderer drives time with __bornoSeek(t) per frame.
    await page.evaluateOnNewDocument(() => {
      (window as unknown as Record<string, unknown>).__bornoCapture = true;
    });
    await page.goto(`file://${entryPath}`, {
      waitUntil: 'networkidle0',
      timeout: 60000,
    });
    // Let webfonts arrive (Google Fonts link in the project), but never
    // hang the render when offline — 8s is enough for the font to settle.
    await Promise.race([
      page.evaluate(() => (document as Document).fonts.ready),
      new Promise((r) => setTimeout(r, 8000)),
    ]);
    const hasSeek = await page.evaluate(
      () => typeof (window as unknown as Record<string, unknown>).__bornoSeek === 'function',
    );
    if (!hasSeek) {
      throw new Error(
        'HTML প্রজেক্টে window.__bornoSeek(t) নেই — ফ্রেম-নির্ভুল রেন্ডারের জন্য ' +
          'সময়-চালিত (time-driven) স্ক্রিপ্ট দরকার।',
      );
    }
    const duration =
      typeof opts.duration === 'number' && opts.duration > 0
        ? opts.duration
        : await page.evaluate(
            () =>
              (window as unknown as Record<string, unknown>).__bornoDuration as number,
          );
    if (typeof duration !== 'number' || !Number.isFinite(duration) || duration <= 0) {
      throw new Error('HTML প্রজেক্টের দৈর্ঘ্য (__bornoDuration) পাওয়া যায়নি।');
    }
    const totalFrames = Math.max(1, Math.round(duration * fps));
    const audioKind: HtmlAudioKind = opts.audioPath ? 'narration' : 'silence';

    const audioArgs = opts.audioPath
      ? ['-i', opts.audioPath]
      : ['-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo'];
    const ff = runFfmpegImagePipe([
      '-y',
      '-loglevel',
      'error',
      '-f',
      'image2pipe',
      '-framerate',
      String(fps),
      '-i',
      '-',
      ...audioArgs,
      '-map',
      '0:v',
      '-map',
      '1:a',
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '18',
      '-pix_fmt',
      'yuv420p',
      '-r',
      String(fps),
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-ar',
      '44100',
      '-af',
      'loudnorm=I=-16:TP=-1.5:LRA=11',
      '-t',
      String(duration),
      '-movflags',
      '+faststart',
      opts.out,
    ]);

    for (let i = 0; i < totalFrames; i++) {
      await page.evaluate((t) => {
        (window as unknown as { __bornoSeek: (t: number) => void }).__bornoSeek(t);
      }, i / fps);
      const png = await page.screenshot({ type: 'png' });
      if (!ff.stdin.write(png)) {
        await new Promise((r) => ff.stdin.once('drain', r));
      }
      if (opts.onProgress) opts.onProgress(i + 1, totalFrames);
    }
    ff.stdin.end();
    await ff.done;

    if (!fs.existsSync(opts.out) || fs.statSync(opts.out).size < 1024) {
      throw new Error('FFmpeg MP4 তৈরি করতে পারেনি (আউটপুট খালি)।');
    }
    return { outPath: opts.out, width, height, fps, durationSec: duration, totalFrames, audioKind };
  } finally {
    await browser.close();
  }
}
