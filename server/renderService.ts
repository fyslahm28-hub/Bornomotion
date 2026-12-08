import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { spawn, execFileSync } from 'child_process';
import type {
  AspectRatio,
  BornoProject,
  SceneElementItem,
  SceneItem,
} from '../src/types/bornomotion.ts';
import { hydrateBornoSceneProjectIfNeeded } from '../src/utils/bornoCatalog.ts';
import { resolveHtmlCssJsEntryFile } from '../src/utils/htmlCssJsRunner.ts';
import {
  renderHtmlProject,
  resolveChromeExecutablePath,
  resolveHtmlRenderDimensions,
  shouldUseHtmlRenderer,
  writeHtmlProjectFiles,
  type HtmlAudioKind,
} from './htmlFrameRenderer.ts';
import { redactSecretsFromText } from './cryptoVault.ts';
import {
  buildCaptionAssDialogue,
  buildCaptionAssStyleLines,
  captionAnchorY,
  captionDuplicatesOnScreen,
  captionMood,
  captionPages,
  cleanCaptionText,
  resolveCaptionStyles,
} from '../src/utils/captionEngine.ts';

const RENDER_ROOT = path.join(os.tmpdir(), 'bornomotion-renders');
const UPLOAD_ROOT = path.join(os.tmpdir(), 'bornomotion-uploads');
const DIAGNOSTICS_FILE = path.resolve(process.cwd(), 'data', 'mobile-diagnostics.json');
const MAX_JOB_AGE_MS = 60 * 60 * 1000;

export interface Mp4ProbeVerification {
  verified: boolean;
  videoCodec: string;
  audioCodec: string;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  sizeBytes: number;
  hasAudioStream: boolean;
  sceneCount: number;
  renderEngine: 'server-scene-ffmpeg' | 'hybrid-canvas-ffmpeg' | 'server-html-ffmpeg';
  /**
   * What the encoded audio track actually is. The server always encodes an
   * audio stream (narration / synthesized music / silence), so hasAudioStream
   * alone must never be shown to the user as "with sound" — use audioKind.
   */
  audioKind?: HtmlAudioKind;
}

export interface Mp4RenderJob {
  jobId: string;
  projectId?: string;
  title: string;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  progress: number;
  width: number;
  height: number;
  fps: number;
  expectedDurationSec: number;
  createdAt: string;
  updatedAt: string;
  outputPath?: string;
  outputFileName: string;
  outputSizeBytes?: number;
  verification?: Mp4ProbeVerification;
  error?: string;
  logs: string[];
}

export interface ChunkedUploadSession {
  uploadId: string;
  fileName: string;
  mimeType: string;
  totalChunks: number;
  receivedChunks: number[];
  filePath: string;
  createdAt: string;
}

export interface DiagnosticLogEntry {
  id: string;
  createdAt: string;
  platform: 'android' | 'pwa' | 'web';
  level: 'error' | 'warn' | 'info';
  category: string;
  message: string;
  context?: Record<string, string | number | boolean>;
  deviceInfo?: Record<string, string | number | boolean>;
}

const jobs = new Map<string, Mp4RenderJob>();
const uploads = new Map<string, ChunkedUploadSession>();
const jobPromises = new Map<string, Promise<Mp4RenderJob>>();

function ensureDirs() {
  fs.mkdirSync(RENDER_ROOT, { recursive: true });
  fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
}

function cleanupExpiredArtifacts() {
  const cutoff = Date.now() - MAX_JOB_AGE_MS;
  for (const [id, job] of jobs.entries()) {
    if (new Date(job.createdAt).getTime() < cutoff) {
      jobs.delete(id);
      jobPromises.delete(id);
      try {
        fs.rmSync(path.join(RENDER_ROOT, id), { recursive: true, force: true });
      } catch {
        // ignore cleanup error
      }
    }
  }
  for (const [id, session] of uploads.entries()) {
    if (new Date(session.createdAt).getTime() < cutoff) {
      uploads.delete(id);
      try {
        fs.rmSync(path.dirname(session.filePath), { recursive: true, force: true });
      } catch {
        // ignore cleanup error
      }
    }
  }
}

export function appendUploadChunk(params: {
  uploadId: string;
  chunkIndex: number;
  totalChunks: number;
  fileName: string;
  mimeType: string;
  chunkBase64: string;
}): ChunkedUploadSession {
  ensureDirs();
  cleanupExpiredArtifacts();

  const safeId = params.uploadId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) throw new Error('Invalid uploadId.');
  if (params.chunkIndex < 0 || params.totalChunks < 1 || params.chunkIndex >= params.totalChunks) {
    throw new Error('Invalid chunk index or totalChunks.');
  }

  const sessionDir = path.join(UPLOAD_ROOT, safeId);
  fs.mkdirSync(sessionDir, { recursive: true });
  const safeName = (params.fileName || 'video.webm').replace(/[^a-zA-Z0-9._-]/g, '_');
  const partPath = path.join(sessionDir, `chunk_${String(params.chunkIndex).padStart(5, '0')}.part`);
  const mergedPath = path.join(sessionDir, safeName);

  const buf = Buffer.from(params.chunkBase64, 'base64');
  fs.writeFileSync(partPath, buf);

  let session = uploads.get(safeId);
  if (!session) {
    session = {
      uploadId: safeId,
      fileName: safeName,
      mimeType: params.mimeType || 'video/webm',
      totalChunks: params.totalChunks,
      receivedChunks: [],
      filePath: mergedPath,
      createdAt: new Date().toISOString(),
    };
    uploads.set(safeId, session);
  }
  if (!session.receivedChunks.includes(params.chunkIndex)) {
    session.receivedChunks.push(params.chunkIndex);
    session.receivedChunks.sort((a, b) => a - b);
  }

  // Synchronous buffer merge prevents race condition when /api/render/mp4 is called immediately after final chunk
  if (session.receivedChunks.length === session.totalChunks) {
    const parts: Buffer[] = [];
    for (let i = 0; i < session.totalChunks; i++) {
      const p = path.join(sessionDir, `chunk_${String(i).padStart(5, '0')}.part`);
      parts.push(fs.readFileSync(p));
    }
    fs.writeFileSync(mergedPath, Buffer.concat(parts));
  }

  return session;
}

function parseTimeSeconds(line: string): number | null {
  const m = line.match(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  const sec = Number(m[3]);
  if (!Number.isFinite(h) || !Number.isFinite(min) || !Number.isFinite(sec)) return null;
  return h * 3600 + min * 60 + sec;
}

function runFfmpegSpawn(args: string[], job: Mp4RenderJob): Promise<void> {
  const cmdPreview = `ffmpeg ${args.map((a) => (a.includes(' ') ? `"${a}"` : a)).join(' ')}`;
  console.log(`[MP4-RENDER][FFMPEG-START] jobId=${job.jobId} | cmd=${cmdPreview}`);
  job.logs.push(`[ffmpeg:start] ${cmdPreview}`);

  return new Promise((resolve, reject) => {
    const proc = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderrTail = '';

    proc.stderr.on('data', (chunk: Buffer) => {
      const text = redactSecretsFromText(chunk.toString('utf8'));
      stderrTail += text;
      if (stderrTail.length > 8000) stderrTail = stderrTail.slice(-8000);

      for (const line of text.split(/\r?\n/)) {
        const clean = line.trim();
        if (!clean) continue;
        if (job.logs.length > 60) job.logs.shift();
        job.logs.push(clean);

        const sec = parseTimeSeconds(clean);
        if (sec !== null && job.expectedDurationSec > 0) {
          const pct = Math.min(96, Math.max(8, Math.round((sec / job.expectedDurationSec) * 95)));
          job.progress = Math.max(job.progress, pct);
          job.updatedAt = new Date().toISOString();
        }
      }
    });

    proc.on('error', (err) => {
      console.error(
        `[MP4-RENDER][FFMPEG-ERROR] jobId=${job.jobId} | Failed to spawn ffmpeg: ${err.stack || err.message}`,
      );
      reject(new Error(`Failed to launch ffmpeg: ${err.message}`));
    });

    proc.on('close', (code) => {
      const tail = stderrTail.split(/\r?\n/).filter(Boolean).slice(-8).join(' | ');
      if (code === 0) {
        console.log(
          `[MP4-RENDER][FFMPEG-EXIT] jobId=${job.jobId} | code=0 | stderrTail=${tail || '(empty)'}`,
        );
        resolve();
      } else {
        console.error(
          `[MP4-RENDER][FFMPEG-EXIT] jobId=${job.jobId} | code=${code} | stderrTail=${tail}`,
        );
        reject(new Error(`FFmpeg exited with code ${code}: ${tail}`));
      }
    });
  });
}

function probeHasAudio(inputPath: string): Promise<boolean> {
  return new Promise((resolve) => {
    const proc = spawn('ffprobe', [
      '-v',
      'error',
      '-select_streams',
      'a',
      '-show_entries',
      'stream=codec_type',
      '-of',
      'csv=p=0',
      inputPath,
    ]);
    let out = '';
    proc.stdout.on('data', (d: Buffer) => {
      out += d.toString('utf8');
    });
    proc.on('close', () => {
      resolve(out.trim().length > 0);
    });
    proc.on('error', () => resolve(false));
  });
}

export function verifyRenderedMp4WithFfprobe(
  outputPath: string,
  expectedWidth: number,
  expectedHeight: number,
  expectedFps: number,
  sceneCount: number,
  renderEngine: 'server-scene-ffmpeg' | 'hybrid-canvas-ffmpeg' | 'server-html-ffmpeg',
): Promise<Mp4ProbeVerification> {
  return new Promise((resolve, reject) => {
    const proc = spawn('ffprobe', [
      '-v',
      'error',
      '-show_format',
      '-show_streams',
      '-of',
      'json',
      outputPath,
    ]);
    let out = '';
    let errOut = '';
    proc.stdout.on('data', (d: Buffer) => {
      out += d.toString('utf8');
    });
    proc.stderr.on('data', (d: Buffer) => {
      errOut += d.toString('utf8');
    });
    proc.on('error', (err) => {
      reject(new Error(`ffprobe failed to start: ${err.message}`));
    });
    proc.on('close', (code) => {
      if (code !== 0) {
        return reject(new Error(`ffprobe exited with code ${code}: ${errOut.slice(0, 240)}`));
      }
      try {
        const parsed = JSON.parse(out) as {
          streams?: Array<{
            codec_type?: string;
            codec_name?: string;
            width?: number;
            height?: number;
            r_frame_rate?: string;
            duration?: string;
          }>;
          format?: {
            duration?: string;
            size?: string;
          };
        };
        const streams = parsed.streams ?? [];
        const vStream = streams.find((s) => s.codec_type === 'video');
        const aStream = streams.find((s) => s.codec_type === 'audio');
        if (!vStream) {
          return reject(new Error('Rendered MP4 does not contain a valid video stream.'));
        }
        const durationSec = Number(
          parsed.format?.duration ?? vStream.duration ?? 0,
        );
        const sizeBytes = Number(
          parsed.format?.size ?? (fs.existsSync(outputPath) ? fs.statSync(outputPath).size : 0),
        );
        if (!Number.isFinite(durationSec) || durationSec <= 0.1) {
          return reject(new Error(`Rendered MP4 has invalid duration (${durationSec}s).`));
        }
        let fps = expectedFps;
        if (vStream.r_frame_rate && vStream.r_frame_rate.includes('/')) {
          const [num, den] = vStream.r_frame_rate.split('/').map(Number);
          if (num > 0 && den > 0) fps = Math.round(num / den);
        }
        resolve({
          verified: true,
          videoCodec: vStream.codec_name || 'h264',
          audioCodec: aStream?.codec_name || 'none',
          width: vStream.width || expectedWidth,
          height: vStream.height || expectedHeight,
          fps,
          durationSec: Number(durationSec.toFixed(2)),
          sizeBytes,
          hasAudioStream: Boolean(aStream),
          sceneCount,
          renderEngine,
        });
      } catch (e) {
        reject(
          new Error(
            `Failed to parse ffprobe output: ${e instanceof Error ? e.message : String(e)}`,
          ),
        );
      }
    });
  });
}

function getDimensionsForAspectRatio(aspectRatio: AspectRatio): {
  width: number;
  height: number;
} {
  switch (aspectRatio) {
    case '9:16':
      return { width: 720, height: 1280 };
    case '1:1':
      return { width: 1080, height: 1080 };
    case '4:5':
      return { width: 864, height: 1080 };
    case '16:9':
    default:
      return { width: 1280, height: 720 };
  }
}

function hexToRgb(hex: string, fallback: [number, number, number] = [11, 29, 23]): [number, number, number] {
  const cleaned = (hex || '').trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return [
      parseInt(cleaned.slice(0, 2), 16),
      parseInt(cleaned.slice(2, 4), 16),
      parseInt(cleaned.slice(4, 6), 16),
    ];
  }
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return [
      parseInt(cleaned[0] + cleaned[0], 16),
      parseInt(cleaned[1] + cleaned[1], 16),
      parseInt(cleaned[2] + cleaned[2], 16),
    ];
  }
  return fallback;
}

function hexToAssColor(hex: string, alphaHex = '00'): string {
  const [r, g, b] = hexToRgb(hex, [243, 247, 245]);
  const rr = r.toString(16).padStart(2, '0').toUpperCase();
  const gg = g.toString(16).padStart(2, '0').toUpperCase();
  const bb = b.toString(16).padStart(2, '0').toUpperCase();
  return `&H${alphaHex}${bb}${gg}${rr}`;
}

function blendPixel(
  buf: Buffer,
  width: number,
  height: number,
  x: number,
  y: number,
  r: number,
  g: number,
  b: number,
  alpha: number,
) {
  if (x < 0 || y < 0 || x >= width || y >= height || alpha <= 0) return;
  const a = Math.min(1, Math.max(0, alpha));
  const idx = (y * width + x) * 3;
  buf[idx] = Math.round(buf[idx] * (1 - a) + r * a);
  buf[idx + 1] = Math.round(buf[idx + 1] * (1 - a) + g * a);
  buf[idx + 2] = Math.round(buf[idx + 2] * (1 - a) + b * a);
}

function drawFilledCircle(
  buf: Buffer,
  width: number,
  height: number,
  cx: number,
  cy: number,
  radius: number,
  rgb: [number, number, number],
  alpha = 1,
  softEdge = false,
) {
  const rSq = radius * radius;
  const minX = Math.max(0, Math.floor(cx - radius));
  const maxX = Math.min(width - 1, Math.ceil(cx + radius));
  const minY = Math.max(0, Math.floor(cy - radius));
  const maxY = Math.min(height - 1, Math.ceil(cy + radius));
  for (let y = minY; y <= maxY; y++) {
    const dy = y - cy;
    for (let x = minX; x <= maxX; x++) {
      const dx = x - cx;
      const dSq = dx * dx + dy * dy;
      if (dSq <= rSq) {
        const edgeFactor = softEdge ? Math.max(0, 1 - Math.sqrt(dSq) / radius) : 1;
        blendPixel(buf, width, height, x, y, rgb[0], rgb[1], rgb[2], alpha * edgeFactor);
      }
    }
  }
}

function drawFilledRoundedRect(
  buf: Buffer,
  width: number,
  height: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  cornerRadius: number,
  rgb: [number, number, number],
  alpha = 1,
) {
  const x0 = Math.max(0, Math.floor(rx));
  const y0 = Math.max(0, Math.floor(ry));
  const x1 = Math.min(width - 1, Math.ceil(rx + rw));
  const y1 = Math.min(height - 1, Math.ceil(ry + rh));
  const cr = Math.max(0, Math.min(cornerRadius, rw / 2, rh / 2));

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      let inside = true;
      if (x < rx + cr && y < ry + cr) {
        inside = Math.hypot(x - (rx + cr), y - (ry + cr)) <= cr;
      } else if (x > rx + rw - cr && y < ry + cr) {
        inside = Math.hypot(x - (rx + rw - cr), y - (ry + cr)) <= cr;
      } else if (x < rx + cr && y > ry + rh - cr) {
        inside = Math.hypot(x - (rx + cr), y - (ry + rh - cr)) <= cr;
      } else if (x > rx + rw - cr && y > ry + rh - cr) {
        inside = Math.hypot(x - (rx + rw - cr), y - (ry + rh - cr)) <= cr;
      }
      if (inside) {
        blendPixel(buf, width, height, x, y, rgb[0], rgb[1], rgb[2], alpha);
      }
    }
  }
}

function drawStarPolygon(
  buf: Buffer,
  width: number,
  height: number,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  rgb: [number, number, number],
  alpha = 1,
) {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? outerR : innerR;
    pts.push([cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]);
  }
  const minX = Math.max(0, Math.floor(cx - outerR));
  const maxX = Math.min(width - 1, Math.ceil(cx + outerR));
  const minY = Math.max(0, Math.floor(cy - outerR));
  const maxY = Math.min(height - 1, Math.ceil(cy + outerR));

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const xi = pts[i][0], yi = pts[i][1];
        const xj = pts[j][0], yj = pts[j][1];
        const intersect =
          yi > y !== yj > y &&
          x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-7) + xi;
        if (intersect) inside = !inside;
      }
      if (inside) {
        blendPixel(buf, width, height, x, y, rgb[0], rgb[1], rgb[2], alpha);
      }
    }
  }
}

function renderSceneBackdropPpm(
  scene: SceneItem,
  sceneIndex: number,
  totalScenes: number,
  project: BornoProject,
  width: number,
  height: number,
  outputPath: string,
): void {
  const header = Buffer.from(`P6\n${width} ${height}\n255\n`, 'ascii');
  const pixels = Buffer.alloc(width * height * 3);

  const bgRgb = hexToRgb(scene.backgroundColor || project.visual.backgroundColor || '#0B1D17');
  const accentRgb = hexToRgb(
    scene.accentColor || project.visual.secondaryGoldColor || project.visual.accentColor || '#D4A853',
    [212, 168, 83],
  );
  const primaryRgb = hexToRgb(project.visual.primaryColor || '#0D9488', [13, 148, 136]);

  // 1. Rich multi-stop backdrop gradient with subtle vignette
  for (let y = 0; y < height; y++) {
    const ny = y / height;
    for (let x = 0; x < width; x++) {
      const nx = x / width;
      const distCenter = Math.hypot(nx - 0.5, ny - 0.45);
      const radialGlow = Math.max(0, 1 - distCenter * 1.45);
      const vignette = Math.max(0.45, 1 - Math.pow(distCenter * 1.15, 2));

      const r = Math.min(
        255,
        Math.round((bgRgb[0] * 0.85 + primaryRgb[0] * 0.22 * radialGlow + accentRgb[0] * 0.1 * (1 - ny)) * vignette),
      );
      const g = Math.min(
        255,
        Math.round((bgRgb[1] * 0.85 + primaryRgb[1] * 0.24 * radialGlow + accentRgb[1] * 0.08 * (1 - ny)) * vignette),
      );
      const b = Math.min(
        255,
        Math.round((bgRgb[2] * 0.85 + primaryRgb[2] * 0.22 * radialGlow + accentRgb[2] * 0.08 * ny) * vignette),
      );

      const idx = (y * width + x) * 3;
      pixels[idx] = r;
      pixels[idx + 1] = g;
      pixels[idx + 2] = b;
    }
  }

  // 2. Ambient glow orbs
  drawFilledCircle(
    pixels,
    width,
    height,
    width * (0.25 + (sceneIndex % 3) * 0.22),
    height * 0.28,
    Math.min(width, height) * 0.36,
    accentRgb,
    0.16,
    true,
  );
  drawFilledCircle(
    pixels,
    width,
    height,
    width * 0.72,
    height * 0.68,
    Math.min(width, height) * 0.32,
    primaryRgb,
    0.18,
    true,
  );

  // 3. Visual Effects (particles, bokeh, stars, rays, gold-dust)
  const fxList = [
    ...(scene.effects ?? []),
    ...(scene.fx && scene.fx !== 'none' ? [scene.fx] : []),
  ].map((s) => s.toLowerCase());

  const particleCount = fxList.some((f) =>
    f.includes('particle') || f.includes('bokeh') || f.includes('star') || f.includes('dust') || f.includes('sparkle'),
  )
    ? 36
    : 18;

  for (let i = 0; i < particleCount; i++) {
    const seed = (sceneIndex + 1) * 131 + i * 97;
    const px = ((seed * 73) % 940) / 1000 * width;
    const py = ((seed * 149) % 900) / 1000 * height;
    const isBokeh = fxList.some((f) => f.includes('bokeh')) && i % 3 === 0;
    const pr = isBokeh ? 14 + (i % 16) : 3 + (i % 5);
    const alpha = isBokeh ? 0.14 : 0.38;
    drawFilledCircle(
      pixels,
      width,
      height,
      px,
      py,
      pr,
      i % 2 === 0 ? accentRgb : [245, 250, 248],
      alpha,
      true,
    );
  }

  // 4. Center stage glass card frame
  const cardW = Math.round(width * 0.84);
  const cardH = Math.round(height * 0.44);
  const cardX = Math.round((width - cardW) / 2);
  const cardY = Math.round(height * 0.24);
  drawFilledRoundedRect(
    pixels,
    width,
    height,
    cardX,
    cardY,
    cardW,
    cardH,
    24,
    [8, 22, 18],
    0.52,
  );
  // Top gold accent bar on the card
  drawFilledRoundedRect(
    pixels,
    width,
    height,
    Math.round(width * 0.35),
    cardY + 14,
    Math.round(width * 0.3),
    4,
    2,
    accentRgb,
    0.85,
  );

  // 5. Render Scene Elements (circle, star, badge, progressbar, chart, etc.)
  const elements: SceneElementItem[] = scene.elements ?? [];
  elements.forEach((el, idx) => {
    const rawType = (el.type || 'circle').toLowerCase().replace(/[_-\s]/g, '');
    const cx =
      typeof el.x === 'number'
        ? el.x <= 1
          ? el.x * width
          : (el.x / 100) * width
        : width * (0.3 + idx * 0.2);
    const cy =
      typeof el.y === 'number'
        ? el.y <= 1
          ? el.y * height
          : (el.y / 100) * height
        : height * 0.28;
    const size = typeof el.size === 'number' ? Math.max(24, Math.min(220, el.size)) : 72;
    const elRgb = hexToRgb(el.color || scene.accentColor || '#D4A853', accentRgb);

    if (rawType.includes('star') || rawType.includes('sparkle')) {
      drawFilledCircle(pixels, width, height, cx, cy, size * 0.8, elRgb, 0.22, true);
      drawStarPolygon(pixels, width, height, cx, cy, size * 0.52, size * 0.24, elRgb, 0.92);
    } else if (rawType.includes('badge') || rawType.includes('pill') || rawType.includes('rect') || rawType.includes('card')) {
      const bw = Math.max(size * 1.9, 150);
      const bh = Math.max(size * 0.62, 48);
      drawFilledRoundedRect(
        pixels,
        width,
        height,
        cx - bw / 2,
        cy - bh / 2,
        bw,
        bh,
        bh / 2,
        elRgb,
        0.88,
      );
    } else if (rawType.includes('progress')) {
      const pw = Math.min(width * 0.68, Math.max(220, size * 2.5));
      const ph = 18;
      drawFilledRoundedRect(
        pixels,
        width,
        height,
        cx - pw / 2,
        cy - ph / 2,
        pw,
        ph,
        9,
        [255, 255, 255],
        0.2,
      );
      const pct = Math.max(0.15, Math.min(1, Number(el.to ?? el.end ?? el.value ?? 85) / 100));
      drawFilledRoundedRect(
        pixels,
        width,
        height,
        cx - pw / 2,
        cy - ph / 2,
        pw * pct,
        ph,
        9,
        elRgb,
        0.92,
      );
    } else {
      // Circle / Ring / Orb
      drawFilledCircle(pixels, width, height, cx, cy, size * 0.72, elRgb, 0.24, true);
      drawFilledCircle(pixels, width, height, cx, cy, size * 0.45, elRgb, 0.9, false);
    }
  });

  // 6. Scene progress indicator dots at top
  const dotSpacing = 22;
  const totalDotsW = (totalScenes - 1) * dotSpacing;
  const startDotX = width / 2 - totalDotsW / 2;
  for (let s = 0; s < totalScenes; s++) {
    drawFilledCircle(
      pixels,
      width,
      height,
      startDotX + s * dotSpacing,
      44,
      s === sceneIndex ? 6 : 4,
      s === sceneIndex ? accentRgb : [200, 215, 210],
      s === sceneIndex ? 0.95 : 0.45,
      false,
    );
  }

  fs.writeFileSync(outputPath, Buffer.concat([header, pixels]));
}

function formatAssTime(sec: number): string {
  const clamped = Math.max(0, sec);
  const hours = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = Math.floor(clamped % 60);
  const cs = Math.round((clamped - Math.floor(clamped)) * 100);
  return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(Math.min(99, cs)).padStart(2, '0')}`;
}

function escapeAssText(raw: string): string {
  return (raw || '')
    .replace(/\\/g, '/')
    .replace(/\{/g, '(')
    .replace(/\}/g, ')')
    .replace(/\r?\n/g, '\\N')
    .trim();
}

function generateProjectAssScript(
  project: BornoProject,
  width: number,
  height: number,
): string {
  const isPortrait = height > width;
  const titleFontSize = isPortrait ? 46 : 44;
  // Same formula as the canvas renderer (videoExporter.drawCatalogCaptions) so preview == MP4.
  const captionFontSize = Math.round((project.visual.captionSize || 34) * (width / 720));
  const captionMarginV = isPortrait ? 140 : 65;
  const accentAssColor = hexToAssColor(
    project.visual.highlightColor || project.visual.secondaryGoldColor || '#FDE68A',
    '00',
  );
  const headerFontSize = isPortrait ? 24 : 22;
  const badgeFontSize = isPortrait ? 26 : 24;

  const primaryTextColor = hexToAssColor(project.visual.textColor || '#F3F7F5', '00');
  const goldAssColor = hexToAssColor(
    project.visual.secondaryGoldColor || project.visual.accentColor || '#D4A853',
    '00',
  );
  const captionTextAssColor = hexToAssColor(project.visual.captionTextColor || '#FFFFFF', '00');
  const darkBoxAssColor = '&H40101808';

  const lines: string[] = [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${width}`,
    `PlayResY: ${height}`,
    'ScaledBorderAndShadow: yes',
    'WrapStyle: 1',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: SceneHeader,Noto Sans Bengali,${headerFontSize},${goldAssColor},${goldAssColor},&H00081610,${darkBoxAssColor},1,0,0,0,100,100,1,0,1,2,1,8,40,40,75,1`,
    `Style: MainTitle,Noto Sans Bengali,${titleFontSize},${primaryTextColor},${goldAssColor},&H00081610,&H60000000,1,0,0,0,100,100,0,0,1,3,2,5,60,60,30,1`,
    `Style: ElementBadge,Noto Sans Bengali,${badgeFontSize},&H00101808,${goldAssColor},&H00FFFFFF,&H00000000,1,0,0,0,100,100,0,0,1,2,0,5,30,30,20,1`,
    `Style: CaptionBar,Noto Sans Bengali,${captionFontSize},${captionTextAssColor},${goldAssColor},&H0008140E,&H5506120D,1,0,0,0,100,100,0,0,3,14,0,2,55,55,${captionMarginV},1`,
    ...buildCaptionAssStyleLines({
      fontName: 'Noto Sans Bengali',
      fontSize: captionFontSize,
      mainColor: captionTextAssColor,
      accentColor: accentAssColor,
      outlineColor: '&H00101010',
      backColor: '&H80000000',
      marginH: 55,
      marginV: captionMarginV,
    }),
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];

  let cursorSec = 0;
  const scenes = project.scenes ?? [];
  const captionStyles = resolveCaptionStyles(scenes, project.visual);
  const captionOn = project.visual.captionEnabled !== false;

  scenes.forEach((scene, idx) => {
    const dur = Math.max(1, Number(scene.durationSec) || 4);
    const startSec = cursorSec;
    const endSec = cursorSec + dur;
    cursorSec = endSec;

    const tStart = formatAssTime(startSec);
    const tEnd = formatAssTime(endSec);

    // 1. Scene header title
    const headerTitle = escapeAssText(scene.title || `দৃশ্য ${idx + 1}`);
    lines.push(
      `Dialogue: 2,${tStart},${tEnd},SceneHeader,,0,0,0,,{\\fad(220,200)}${headerTitle}`,
    );

    // 2. Main on-screen text with motion animation
    // When captions are on, the narration is already shown as the caption — don't print it twice.
    const mainText = escapeAssText(
      scene.onScreenText ||
        (captionOn ? '' : scene.narration || scene.subtitleText || scene.title || ''),
    );
    if (mainText) {
      const centerX = Math.round(width / 2);
      const centerY = Math.round(height * 0.45);
      const anim = (scene.textAnimation || 'fade-up').toLowerCase();
      let animTag = `\\fad(280,220)\\move(${centerX},${centerY + 26},${centerX},${centerY},0,380)`;
      if (anim.includes('scale') || anim.includes('pop') || anim.includes('zoom')) {
        animTag = `\\fad(200,200)\\pos(${centerX},${centerY})\\fscx75\\fscy75\\t(0,360,\\fscx100\\fscy100)`;
      } else if (anim.includes('slide')) {
        animTag = `\\fad(240,200)\\move(${centerX - 48},${centerY},${centerX},${centerY},0,380)`;
      }
      lines.push(
        `Dialogue: 3,${tStart},${tEnd},MainTitle,,0,0,0,,{${animTag}}${mainText}`,
      );
    }

    // 3. Element labels (e.g. badge text "BornoMotion")
    for (const el of scene.elements ?? []) {
      const label = escapeAssText(el.text || el.label || '');
      if (!label) continue;
      const ex =
        typeof el.x === 'number'
          ? el.x <= 1
            ? Math.round(el.x * width)
            : Math.round((el.x / 100) * width)
          : Math.round(width * 0.5);
      const ey =
        typeof el.y === 'number'
          ? el.y <= 1
            ? Math.round(el.y * height)
            : Math.round((el.y / 100) * height)
          : Math.round(height * 0.28);
      lines.push(
        `Dialogue: 4,${tStart},${tEnd},ElementBadge,,0,0,0,,{\\fad(200,180)\\pos(${ex},${ey})}${label}`,
      );
    }

    // 4. Subtitle / Caption text
    if (captionOn) {
      const capSource = scene.subtitleText || scene.narration || '';
      if (!captionDuplicatesOnScreen(scene.onScreenText, cleanCaptionText(capSource))) {
        // one dialogue per spoken phrase (caption page), timed to the speech — not the whole sentence at once
        for (const pg of captionPages(capSource, dur, { maxWords: 5 })) {
          const capLine = buildCaptionAssDialogue({
            start: formatAssTime(startSec + pg.start),
            end: formatAssTime(startSec + pg.end),
            style: captionStyles[idx],
            text: pg.text,
            durSec: Math.max(0.3, pg.end - pg.start),
            width,
            height,
            marginV: captionMarginV,
            anchorY: (scene as { captionY?: number }).captionY ? captionAnchorY(scene as { captionY?: number }) : undefined,
            mood: captionMood(scene.narration || scene.subtitleText),
            timings: pg.words.map((w, j) => ({ word: w, start: pg.slots[j].start, end: pg.slots[j + 1] ? pg.slots[j + 1].start : pg.slots[j].end })),
          });
          if (capLine) lines.push(capLine);
        }
      }
    }
  });

  if (project.visual.endCardEnabled && project.visual.endCardText) {
    const endCardDur = Math.max(1, Number(project.visual.endCardDurationSec) || 2);
    const tStart = formatAssTime(cursorSec);
    const tEnd = formatAssTime(cursorSec + endCardDur);
    lines.push(
      `Dialogue: 6,${tStart},${tEnd},MainTitle,,0,0,0,,{\\fad(250,250)}${escapeAssText(project.visual.endCardText)}`,
    );
  }

  return lines.join('\n');
}

export function synthesizeProjectAudioWav(
  project: BornoProject,
  outputPath: string,
  totalDurationSec: number,
): void {
  const sampleRate = 44100;
  const numChannels = 2;
  const durationSec = Math.max(1, totalDurationSec);
  const totalSamples = Math.ceil(durationSec * sampleRate);

  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  const musicStyle = (project.audio?.musicStyle || 'ambient-pad')
    .toLowerCase()
    .replace(/_/g, '-');
  const musicVol =
    musicStyle === 'none'
      ? 0
      : Math.max(0.08, Math.min(0.85, Number(project.audio?.musicVolume ?? 0.34)));
  const sfxVol = Math.max(0.1, Math.min(1, Number(project.audio?.sfxVolume ?? 0.55)));

  // 1. Synthesize ambient background music bed
  if (musicVol > 0) {
    const baseFreqs =
      musicStyle.includes('drone') || musicStyle.includes('space')
        ? [110.0, 164.81, 220.0, 277.18]
        : musicStyle.includes('string')
          ? [196.0, 246.94, 293.66, 392.0]
          : [174.61, 220.0, 261.63, 349.23]; // Warm F-major 7th ambient pad

    for (let i = 0; i < totalSamples; i++) {
      const t = i / sampleRate;
      const slowLfo = 0.82 + 0.18 * Math.sin(2 * Math.PI * 0.22 * t);
      let sampleL = 0;
      let sampleR = 0;
      for (let f = 0; f < baseFreqs.length; f++) {
        const freq = baseFreqs[f];
        const detune = f % 2 === 0 ? 1.0015 : 0.9985;
        const wL = Math.sin(2 * Math.PI * freq * t);
        const wR = Math.sin(2 * Math.PI * freq * detune * t + f * 0.4);
        const weight = 0.25 / (1 + f * 0.25);
        sampleL += wL * weight;
        sampleR += wR * weight;
      }

      // Fade in first 0.6s and fade out last 0.8s
      const fadeIn = Math.min(1, t / 0.6);
      const fadeOut =
        project.audio?.fadeOutEnabled !== false
          ? Math.min(1, Math.max(0.05, (durationSec - t) / 0.9))
          : 1;

      left[i] += sampleL * musicVol * slowLfo * fadeIn * fadeOut;
      right[i] += sampleR * musicVol * slowLfo * fadeIn * fadeOut;
    }
  }

  // 2. Synthesize scheduled scene SFX cues (chime, soft_chime, whoosh_soft, bell, boom, pop)
  let sceneStartSec = 0;
  for (const scene of project.scenes ?? []) {
    const sceneDur = Math.max(1, Number(scene.durationSec) || 4);
    const cues: Array<{ type: string; at: number; volume: number }> = [];

    for (const item of scene.sfx ?? []) {
      if (item?.type && item.type !== 'none') {
        cues.push({
          type: item.type.toLowerCase(),
          at: sceneStartSec + Math.max(0, Number(item.at) || 0),
          volume: Number(item.volume ?? 0.6),
        });
      }
    }
    const legacyCue = (scene.audioCue || scene.soundEffect || '').trim().toLowerCase();
    if (legacyCue && legacyCue !== 'none' && cues.length === 0) {
      cues.push({
        type: legacyCue,
        at: sceneStartSec + 0.08,
        volume: 0.6,
      });
    }

    for (const cue of cues) {
      const startSample = Math.max(0, Math.floor(cue.at * sampleRate));
      const gain = Math.min(0.9, sfxVol * cue.volume);

      if (cue.type.includes('whoosh') || cue.type.includes('wind') || cue.type.includes('swipe')) {
        const sfxLen = Math.floor(0.55 * sampleRate);
        for (let k = 0; k < sfxLen && startSample + k < totalSamples; k++) {
          const st = k / sampleRate;
          const env = Math.sin((Math.PI * k) / sfxLen);
          const sweepFreq = 180 + 420 * Math.sin((Math.PI * k) / sfxLen);
          const noise = ((Math.sin(k * 12.9898) * 43758.5453) % 1) * 0.35;
          const sig = (Math.sin(2 * Math.PI * sweepFreq * st) * 0.65 + noise) * env * gain * 0.45;
          left[startSample + k] += sig;
          right[startSample + k] += sig * 0.92;
        }
      } else {
        // Bell / Chime / Soft Chime / Shimmer
        const sfxLen = Math.floor(0.9 * sampleRate);
        const f1 = cue.type.includes('bell') ? 659.25 : 587.33;
        const f2 = f1 * 1.5;
        for (let k = 0; k < sfxLen && startSample + k < totalSamples; k++) {
          const st = k / sampleRate;
          const env = Math.exp(-st * 4.5) * Math.min(1, st / 0.015);
          const sig =
            (Math.sin(2 * Math.PI * f1 * st) * 0.65 +
              Math.sin(2 * Math.PI * f2 * st) * 0.35) *
            env *
            gain *
            0.5;
          left[startSample + k] += sig;
          right[startSample + k] += sig;
        }
      }
    }

    sceneStartSec += sceneDur;
  }

  // 3. Encode 16-bit PCM WAV
  const dataBytes = totalSamples * numChannels * 2;
  const wav = Buffer.alloc(44 + dataBytes);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + dataBytes, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16); // PCM chunk size
  wav.writeUInt16LE(1, 20); // PCM format
  wav.writeUInt16LE(numChannels, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * numChannels * 2, 28);
  wav.writeUInt16LE(numChannels * 2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(dataBytes, 40);

  let offset = 44;
  for (let i = 0; i < totalSamples; i++) {
    const clampedL = Math.max(-0.98, Math.min(0.98, left[i]));
    const clampedR = Math.max(-0.98, Math.min(0.98, right[i]));
    wav.writeInt16LE(Math.round(clampedL * 32767), offset);
    wav.writeInt16LE(Math.round(clampedR * 32767), offset + 2);
    offset += 4;
  }

  fs.writeFileSync(outputPath, wav);
}

async function renderSceneProjectDirectlyToMp4(
  rawProject: BornoProject,
  job: Mp4RenderJob,
  jobDir: string,
  outputPath: string,
  externalAudioPath: string | null,
): Promise<void> {
  const project = hydrateBornoSceneProjectIfNeeded(rawProject);
  const scenes = project.scenes ?? [];
  if (scenes.length === 0) {
    throw new Error('Project has no scenes to render into MP4.');
  }

  const width = job.width;
  const height = job.height;
  const fps = job.fps;

  job.logs.push(
    `Rendering ${scenes.length} scene(s) at ${width}x${height} @ ${fps}fps (${project.visual.aspectRatio})`,
  );

  // 1. Render each scene segment with its backdrop, visual elements, and camera motion
  const segmentPaths: string[] = [];
  for (let i = 0; i < scenes.length; i++) {
    const scene = scenes[i];
    const durSec = Math.max(1, Number(scene.durationSec) || 4);
    const ppmPath = path.join(jobDir, `scene_${i}.ppm`);
    const segPath = path.join(jobDir, `seg_${i}.mp4`);

    console.log(
      `[MP4-RENDER][SCENE-PROGRESS] jobId=${job.jobId} | scene=${i + 1}/${scenes.length} (id=${scene.id || i}) | durSec=${durSec}s | resolution=${width}x${height}`,
    );

    renderSceneBackdropPpm(scene, i, scenes.length, project, width, height, ppmPath);

    const cam = (scene.camera || 'zoom-in').toLowerCase().replace(/_/g, '-');
    const isFade = (scene.transition || 'fade').toLowerCase() !== 'cut';
    const fadeOutStart = Math.max(0, durSec - 0.28).toFixed(2);
    const fadeFilter = isFade
      ? `,fade=t=in:st=0:d=0.25,fade=t=out:st=${fadeOutStart}:d=0.25`
      : '';

    // Smooth camera pan/zoom filter via upscaled crop or gentle breathing transform
    let motionVf = `scale=${width}:${height},setsar=1${fadeFilter}`;
    if (cam.includes('pan-right') || cam.includes('left-to-right')) {
      const upW = Math.round(width * 1.12);
      const upH = Math.round(height * 1.12);
      motionVf = `scale=${upW}:${upH},crop=${width}:${height}:'(in_w-out_w)*(t/${durSec})':'(in_h-out_h)/2',setsar=1${fadeFilter}`;
    } else if (cam.includes('pan-left') || cam.includes('right-to-left')) {
      const upW = Math.round(width * 1.12);
      const upH = Math.round(height * 1.12);
      motionVf = `scale=${upW}:${upH},crop=${width}:${height}:'(in_w-out_w)*(1-t/${durSec})':'(in_h-out_h)/2',setsar=1${fadeFilter}`;
    } else if (cam.includes('drift-up') || cam.includes('tilt-up')) {
      const upW = Math.round(width * 1.12);
      const upH = Math.round(height * 1.12);
      motionVf = `scale=${upW}:${upH},crop=${width}:${height}:'(in_w-out_w)/2':'(in_h-out_h)*(1-t/${durSec})',setsar=1${fadeFilter}`;
    }

    await runFfmpegSpawn(
      [
        '-y',
        '-loop',
        '1',
        '-t',
        String(durSec),
        '-r',
        String(fps),
        '-i',
        ppmPath,
        '-vf',
        motionVf,
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-crf',
        '19',
        '-pix_fmt',
        'yuv420p',
        segPath,
      ],
      job,
    );
    segmentPaths.push(segPath);
    job.progress = Math.min(70, Math.round(((i + 1) / scenes.length) * 65));
    job.updatedAt = new Date().toISOString();
  }

  // Optional end card segment
  let totalDurationSec = scenes.reduce(
    (acc, s) => acc + Math.max(1, Number(s.durationSec) || 4),
    0,
  );
  if (project.visual.endCardEnabled && project.visual.endCardText) {
    const endDur = Math.max(1, Number(project.visual.endCardDurationSec) || 2);
    totalDurationSec += endDur;
    const endPpm = path.join(jobDir, 'scene_end.ppm');
    const endSeg = path.join(jobDir, 'seg_end.mp4');
    renderSceneBackdropPpm(
      {
        id: 'end-card',
        title: project.name,
        durationSec: endDur,
        narration: project.visual.endCardText,
        onScreenText: project.visual.endCardText,
        subtitleText: '',
        camera: 'static',
        visualPrompt: '',
        backgroundType: 'gradient',
        backgroundColor: project.visual.backgroundColor || '#0B1D17',
        accentColor: project.visual.secondaryGoldColor || '#D4A853',
        transition: 'fade',
      },
      scenes.length - 1,
      scenes.length,
      project,
      width,
      height,
      endPpm,
    );
    await runFfmpegSpawn(
      [
        '-y',
        '-loop',
        '1',
        '-t',
        String(endDur),
        '-r',
        String(fps),
        '-i',
        endPpm,
        '-vf',
        `scale=${width}:${height},setsar=1,fade=t=in:st=0:d=0.25`,
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-crf',
        '19',
        '-pix_fmt',
        'yuv420p',
        endSeg,
      ],
      job,
    );
    segmentPaths.push(endSeg);
  }

  job.expectedDurationSec = totalDurationSec;

  // 2. Concatenate scene segments
  const concatListPath = path.join(jobDir, 'concat.txt');
  fs.writeFileSync(
    concatListPath,
    segmentPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'),
    'utf8',
  );

  // 3. Generate frame-accurate Bengali/English/Arabic ASS script for titles, labels & subtitles
  const assPath = path.join(jobDir, 'scenes.ass');
  fs.writeFileSync(assPath, generateProjectAssScript(project, width, height), 'utf8');

  // 4. Prepare audio track (synthesized music + scene SFX, or external voiceover)
  const synthWavPath = path.join(jobDir, 'soundtrack.wav');
  synthesizeProjectAudioWav(project, synthWavPath, totalDurationSec);

  let voiceoverPath = externalAudioPath;
  if (!voiceoverPath && project.audio?.voiceoverDataUrl?.startsWith('data:')) {
    const cleanedVo = project.audio.voiceoverDataUrl.replace(/^data:[^;]+;base64,/, '');
    voiceoverPath = path.join(jobDir, 'voiceover.audio');
    fs.writeFileSync(voiceoverPath, Buffer.from(cleanedVo, 'base64'));
  }

  // 5. Final compose: concat video + burn ASS typography/subtitles + mix audio into H.264/AAC MP4
  const escapedAssPath = assPath.replace(/\\/g, '/').replace(/:/g, '\\:');
  const finalArgs: string[] = [
    '-y',
    '-f',
    'concat',
    '-safe',
    '0',
    '-i',
    concatListPath,
    '-i',
    synthWavPath,
  ];

  if (voiceoverPath && fs.existsSync(voiceoverPath)) {
    finalArgs.push(
      '-i',
      voiceoverPath,
      '-filter_complex',
      `[0:v]ass='${escapedAssPath}'[vout];[1:a][2:a]amix=inputs=2:duration=first:dropout_transition=2[aout]`,
      '-map',
      '[vout]',
      '-map',
      '[aout]',
    );
  } else {
    finalArgs.push(
      '-vf',
      `ass='${escapedAssPath}'`,
      '-map',
      '0:v:0',
      '-map',
      '1:a:0',
    );
  }

  finalArgs.push(
    '-r',
    String(fps),
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '20',
    '-profile:v',
    'high',
    '-level',
    '4.1',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '160k',
    '-ar',
    '44100',
    '-t',
    String(totalDurationSec),
    '-movflags',
    '+faststart',
    outputPath,
  );

  await runFfmpegSpawn(finalArgs, job);
}

export async function startMp4RenderJob(params: {
  projectId?: string;
  project?: BornoProject;
  title?: string;
  videoBase64?: string;
  uploadId?: string;
  audioBase64?: string;
  srtText?: string;
  width?: number;
  height?: number;
  fps?: number;
  durationSec?: number;
}): Promise<Mp4RenderJob> {
  ensureDirs();
  cleanupExpiredArtifacts();

  const jobId = `mp4-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
  const jobDir = path.join(RENDER_ROOT, jobId);
  fs.mkdirSync(jobDir, { recursive: true });

  console.log(
    `[MP4-RENDER][JOB-RECEIVED] jobId=${jobId} | projectId=${params.projectId || params.project?.id || 'none'} | ` +
      `reqWidth=${params.width ?? 'auto'} reqHeight=${params.height ?? 'auto'} reqFps=${params.fps ?? 'auto'} ` +
      `reqDurationSec=${params.durationSec ?? 'auto'} | hasUploadId=${Boolean(params.uploadId)} ` +
      `hasVideoBase64=${Boolean(params.videoBase64)} hasAudioBase64=${Boolean(params.audioBase64)} ` +
      `hasProject=${Boolean(params.project)}`,
  );

  const resolvedProject = params.project
    ? hydrateBornoSceneProjectIfNeeded(params.project)
    : undefined;

  const effectiveTitle =
    params.title || resolvedProject?.name || resolvedProject?.visual?.title || 'bornomotion-video';
  const safeTitle =
    effectiveTitle
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'bornomotion_video';
  const outputFileName = `${safeTitle}.mp4`;
  const outputPath = path.join(jobDir, outputFileName);
  const inputWebmPath = path.join(jobDir, 'input.webm');

  const hasUploadedVideo = Boolean(params.uploadId || params.videoBase64);
  if (params.uploadId) {
    const session = uploads.get(params.uploadId.replace(/[^a-zA-Z0-9_-]/g, ''));
    if (!session || !fs.existsSync(session.filePath)) {
      throw new Error('Chunked upload not found or incomplete.');
    }
    fs.copyFileSync(session.filePath, inputWebmPath);
  } else if (params.videoBase64) {
    const cleaned = params.videoBase64.replace(/^data:[^;]+;base64,/, '');
    fs.writeFileSync(inputWebmPath, Buffer.from(cleaned, 'base64'));
  } else if (!resolvedProject) {
    throw new Error(
      'Provide a project (or projectId), videoBase64, or completed uploadId for MP4 rendering.',
    );
  }

  let audioPath: string | null = null;
  if (params.audioBase64?.trim()) {
    const cleanedAudio = params.audioBase64.replace(/^data:[^;]+;base64,/, '');
    audioPath = path.join(jobDir, 'narration.audio');
    fs.writeFileSync(audioPath, Buffer.from(cleanedAudio, 'base64'));
  }

  let srtPath: string | null = null;
  if (params.srtText?.trim()) {
    srtPath = path.join(jobDir, 'subtitles.srt');
    fs.writeFileSync(srtPath, params.srtText.trim(), 'utf8');
  }

  const projectDims = resolvedProject
    ? getDimensionsForAspectRatio(resolvedProject.visual.aspectRatio || '16:9')
    : { width: 1280, height: 720 };

  const width = Math.max(
    360,
    Math.min(1920, Math.round(((params.width || projectDims.width) / 2)) * 2),
  );
  const height = Math.max(
    360,
    Math.min(1920, Math.round(((params.height || projectDims.height) / 2)) * 2),
  );
  const fps = (params.fps ?? resolvedProject?.visual?.fps) === 24 ? 24 : 30;
  const projectDurationSec = resolvedProject
    ? (resolvedProject.scenes ?? []).reduce(
        (acc, s) => acc + Math.max(1, Number(s.durationSec) || 4),
        0,
      ) +
      (resolvedProject.visual?.endCardEnabled
        ? Math.max(1, Number(resolvedProject.visual.endCardDurationSec) || 2)
        : 0)
    : 8;
  const expectedDurationSec = Math.max(
    1,
    Number(params.durationSec || projectDurationSec || 8),
  );

  const job: Mp4RenderJob = {
    jobId,
    projectId: params.projectId || resolvedProject?.id,
    title: effectiveTitle,
    status: 'queued',
    progress: 5,
    width,
    height,
    fps,
    expectedDurationSec,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    outputPath,
    outputFileName,
    logs: ['Render job queued'],
  };
  jobs.set(jobId, job);

  const executionPromise = (async (): Promise<Mp4RenderJob> => {
    try {
      job.status = 'processing';
      job.progress = 8;
      job.updatedAt = new Date().toISOString();

      let renderEngine: 'server-scene-ffmpeg' | 'hybrid-canvas-ffmpeg' | 'server-html-ffmpeg' =
        'hybrid-canvas-ffmpeg';
      let htmlAudioKind: HtmlAudioKind | undefined;

      if (!hasUploadedVideo && resolvedProject && shouldUseHtmlRenderer(resolvedProject)) {
        // HTML code projects: frame-exact headless-Chrome render. The scene
        // renderer must never see these — it would draw only onScreenText
        // on a glow (the old fake-MP4 bug) plus its own gold hairline and
        // progress bar. Audio is honest: narration when provided, else the
        // synthesized music bed when the project has a music style, else
        // silence — never labelled "with sound" when it is silence.
        renderEngine = 'server-html-ffmpeg';
        const dims = resolveHtmlRenderDimensions(
          resolvedProject.visual?.aspectRatio || '16:9',
        );
        job.width = dims.width;
        job.height = dims.height;
        job.updatedAt = new Date().toISOString();

        let htmlAudioPath = audioPath;
        htmlAudioKind = htmlAudioPath ? 'narration' : 'silence';
        const musicStyle = String(resolvedProject.audio?.musicStyle || 'none')
          .toLowerCase()
          .replace(/_/g, '-');
        if (!htmlAudioPath && musicStyle !== 'none') {
          const synthAudio = path.join(jobDir, 'synthesized_project_audio.wav');
          synthesizeProjectAudioWav(resolvedProject, synthAudio, expectedDurationSec);
          htmlAudioPath = synthAudio;
          htmlAudioKind = 'music';
        }

        const htmlDir = path.join(jobDir, 'html');
        const written = writeHtmlProjectFiles(resolvedProject.files ?? [], htmlDir);
        if (written.length === 0) {
          throw new Error('HTML প্রজেক্টে কোনো ফাইল নেই — MP4 বানানো যাচ্ছে না।');
        }
        const entry = resolveHtmlCssJsEntryFile(
          resolvedProject as unknown as Record<string, unknown>,
          (resolvedProject.files ?? []) as never,
        );
        // [MP4-RENDER] prep log: resolve the REAL Chrome path with the same
        // resolver renderHtmlProject uses (env vars, ~/.cache/puppeteer,
        // <cwd>/.cache/puppeteer) — Argon's draft only checked env vars,
        // which would have reported "(default-puppeteer-cache)" even when
        // the Render build had installed Chrome in .cache/puppeteer.
        let resolvedChromePath = '(unresolved)';
        let detectedChromeVersion = 'unknown';
        try {
          resolvedChromePath = await resolveChromeExecutablePath();
          detectedChromeVersion = execFileSync(resolvedChromePath, ['--version'], {
            encoding: 'utf8',
            timeout: 4000,
          }).trim();
        } catch (verErr) {
          detectedChromeVersion = `version-check-failed: ${
            verErr instanceof Error ? verErr.message : String(verErr)
          }`;
        }
        console.log(
          `[MP4-RENDER][PUPPETEER-PREP] jobId=${jobId} | engine=server-html-ffmpeg | ` +
            `executablePath=${resolvedChromePath} | chromeVersion=${detectedChromeVersion} | ` +
            `dims=${dims.width}x${dims.height}@${fps}fps | duration=${expectedDurationSec}s | ` +
            `entry=${entry} | filesWritten=${written.length} | audioKind=${htmlAudioKind}`,
        );
        job.logs.push(
          `Rendering HTML project at ${dims.width}x${dims.height} @ ${fps}fps (${resolvedProject.visual?.aspectRatio || '16:9'}, audio: ${htmlAudioKind})`,
        );
        try {
          await renderHtmlProject({
            dir: htmlDir,
            entry,
            out: outputPath,
            fps,
            width: dims.width,
            height: dims.height,
            duration: expectedDurationSec,
            audioPath: htmlAudioPath,
            onProgress: (frame, total) => {
              if (frame === 1 || frame === total || frame % Math.max(1, fps) === 0) {
                console.log(
                  `[MP4-RENDER][PUPPETEER-FRAME] jobId=${jobId} | frame=${frame}/${total} (${Math.round(
                    (frame / Math.max(1, total)) * 100,
                  )}%)`,
                );
              }
              job.progress = Math.max(
                job.progress,
                Math.min(96, 8 + Math.round((frame / Math.max(1, total)) * 88)),
              );
              job.updatedAt = new Date().toISOString();
            },
          });
          console.log(`[MP4-RENDER][PUPPETEER-SUCCESS] jobId=${jobId} | out=${outputPath}`);
        } catch (htmlErr) {
          console.error(
            `[MP4-RENDER][PUPPETEER-FAILURE] jobId=${jobId} | error=${
              htmlErr instanceof Error ? htmlErr.stack || htmlErr.message : String(htmlErr)
            }`,
          );
          throw htmlErr;
        }
      } else if (!hasUploadedVideo && resolvedProject) {
        renderEngine = 'server-scene-ffmpeg';
        console.log(
          `[MP4-RENDER][ENGINE-SELECT] jobId=${jobId} | engine=server-scene-ffmpeg | scenes=${
            (resolvedProject.scenes ?? []).length
          } | dims=${width}x${height}@${fps}fps`,
        );
        await renderSceneProjectDirectlyToMp4(
          resolvedProject,
          job,
          jobDir,
          outputPath,
          audioPath,
        );
      } else {
        // Hybrid mode: WebM video uploaded from client canvas capture + FFmpeg H.264/AAC encoding
        console.log(
          `[MP4-RENDER][ENGINE-SELECT] jobId=${jobId} | engine=hybrid-canvas-ffmpeg | inputWebmPath=${inputWebmPath} | dims=${width}x${height}@${fps}fps`,
        );
        const hasEmbeddedAudio = await probeHasAudio(inputWebmPath);
        if (!audioPath && !hasEmbeddedAudio && resolvedProject) {
          const synthAudio = path.join(jobDir, 'synthesized_project_audio.wav');
          synthesizeProjectAudioWav(resolvedProject, synthAudio, expectedDurationSec);
          audioPath = synthAudio;
        }

        const args: string[] = ['-y', '-i', inputWebmPath];
        let audioInputCount = 0;
        if (audioPath) {
          args.push('-i', audioPath);
          audioInputCount++;
        }
        if (!audioPath && !hasEmbeddedAudio) {
          args.push('-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100');
          audioInputCount++;
        }
        if (srtPath) {
          args.push('-i', srtPath);
        }

        args.push('-map', '0:v:0');
        if (audioPath && hasEmbeddedAudio) {
          // ন্যারেশন + ক্লায়েন্টের SFX/মিউজিক একসাথে মিক্স করো (আগে ন্যারেশন থাকলে ক্লায়েন্ট অডিও ফেলে দেওয়া হতো)
          args.push(
            '-filter_complex',
            '[0:a][1:a]amix=inputs=2:duration=longest:dropout_transition=0[aout]',
            '-map',
            '[aout]',
          );
        } else if (audioPath || !hasEmbeddedAudio) {
          args.push('-map', `${audioInputCount ? 1 : 0}:a:0`);
        } else {
          args.push('-map', '0:a:0');
        }

        if (srtPath) {
          const srtIdx = 1 + audioInputCount;
          args.push('-map', `${srtIdx}:0`, '-c:s', 'mov_text', '-metadata:s:s:0', 'language=ben');
        }

        args.push(
          '-vf',
          `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=#06140F,setsar=1`,
          '-r',
          String(fps),
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-crf',
          '21',
          '-profile:v',
          'high',
          '-level',
          '4.1',
          '-pix_fmt',
          'yuv420p',
          '-c:a',
          'aac',
          '-b:a',
          '160k',
          '-ar',
          '44100',
          '-shortest',
          '-movflags',
          '+faststart',
          outputPath,
        );

        try {
          await runFfmpegSpawn(args, job);
        } catch (errWithSubtitles) {
          if (srtPath) {
            job.logs.push('Retrying MP4 transcode without soft subtitle track...');
            const fallbackArgs = args.filter(
              (val, idx, arr) => val !== '-i' || arr[idx + 1] !== srtPath,
            );
            const cleanedArgs: string[] = [];
            for (let i = 0; i < fallbackArgs.length; i++) {
              if (
                (fallbackArgs[i] === '-map' && fallbackArgs[i + 1] === '2:0') ||
                (fallbackArgs[i] === '-c:s' && fallbackArgs[i + 1] === 'mov_text') ||
                (fallbackArgs[i] === '-metadata:s:s:0' &&
                  fallbackArgs[i + 1] === 'language=ben')
              ) {
                i += 1;
                continue;
              }
              if (fallbackArgs[i] === srtPath) continue;
              cleanedArgs.push(fallbackArgs[i]);
            }
            await runFfmpegSpawn(cleanedArgs, job);
          } else {
            throw errWithSubtitles;
          }
        }
      }

      if (!fs.existsSync(outputPath)) {
        throw new Error('FFmpeg completed without producing an output MP4 file.');
      }

      const stat = fs.statSync(outputPath);
      if (stat.size < 1024) {
        throw new Error('Rendered MP4 output is unexpectedly empty.');
      }

      const verification = await verifyRenderedMp4WithFfprobe(
        outputPath,
        job.width,
        job.height,
        fps,
        resolvedProject?.scenes?.length ?? 1,
        renderEngine,
      );
      if (htmlAudioKind) verification.audioKind = htmlAudioKind;

      job.outputSizeBytes = stat.size;
      job.verification = verification;
      job.status = 'completed';
      job.progress = 100;
      job.updatedAt = new Date().toISOString();
      job.logs.push(
        `MP4 verified (${verification.videoCodec}/${verification.audioCodec}, ${verification.width}x${verification.height}, ${verification.durationSec}s, ${(stat.size / 1024).toFixed(1)} KB)`,
      );
      console.log(
        `[MP4-RENDER][FINAL-SUCCESS] jobId=${jobId} | engine=${renderEngine} | outputPath=${outputPath} | ` +
          `sizeBytes=${stat.size} | dims=${verification.width}x${verification.height}@${verification.fps}fps | ` +
          `durationSec=${verification.durationSec}s | audioCodec=${verification.audioCodec} | audioKind=${verification.audioKind || 'default'}`,
      );
      return job;
    } catch (err) {
      job.status = 'failed';
      job.error = redactSecretsFromText(
        err instanceof Error ? err.message : 'MP4 encoding failed.',
      );
      job.updatedAt = new Date().toISOString();
      job.logs.push(`ERROR: ${job.error}`);
      console.error(
        `[MP4-RENDER][FINAL-FAILURE] jobId=${jobId} | error=${job.error} | stack=${
          err instanceof Error ? err.stack || 'n/a' : 'n/a'
        }`,
      );
      return job;
    }
  })();

  jobPromises.set(jobId, executionPromise);
  return job;
}

export async function waitForMp4RenderJob(
  jobId: string,
  timeoutMs = 120000,
): Promise<Mp4RenderJob> {
  const existingJob = jobs.get(jobId);
  if (!existingJob) {
    throw new Error('Render job not found.');
  }
  const promise = jobPromises.get(jobId);
  if (!promise) return existingJob;

  return Promise.race([
    promise,
    new Promise<Mp4RenderJob>((_, reject) =>
      setTimeout(() => reject(new Error('MP4 render job timed out.')), timeoutMs),
    ),
  ]);
}

export function getMp4RenderJob(jobId: string): Mp4RenderJob | null {
  return jobs.get(jobId) || null;
}

export function recordDiagnosticLog(input: {
  platform?: 'android' | 'pwa' | 'web';
  level?: 'error' | 'warn' | 'info';
  category?: string;
  message: string;
  context?: Record<string, string | number | boolean>;
  deviceInfo?: Record<string, string | number | boolean>;
}): DiagnosticLogEntry {
  fs.mkdirSync(path.dirname(DIAGNOSTICS_FILE), { recursive: true });
  let list: DiagnosticLogEntry[] = [];
  if (fs.existsSync(DIAGNOSTICS_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(DIAGNOSTICS_FILE, 'utf8'));
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      list = [];
    }
  }

  const entry: DiagnosticLogEntry = {
    id: `diag-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
    createdAt: new Date().toISOString(),
    platform: input.platform || 'web',
    level: input.level || 'info',
    category: (input.category || 'app').slice(0, 60),
    message: redactSecretsFromText((input.message || '').slice(0, 800)),
    context: input.context,
    deviceInfo: input.deviceInfo,
  };

  list.unshift(entry);
  list = list.slice(0, 120);
  fs.writeFileSync(DIAGNOSTICS_FILE, JSON.stringify(list, null, 2), 'utf8');
  return entry;
}

export function listDiagnosticLogs(limit = 50): DiagnosticLogEntry[] {
  if (!fs.existsSync(DIAGNOSTICS_FILE)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(DIAGNOSTICS_FILE, 'utf8'));
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, limit);
  } catch {
    return [];
  }
}
