import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { spawn } from 'child_process';
import { redactSecretsFromText } from './cryptoVault.ts';

const RENDER_ROOT = path.join(os.tmpdir(), 'bornomotion-renders');
const UPLOAD_ROOT = path.join(os.tmpdir(), 'bornomotion-uploads');
const DIAGNOSTICS_FILE = path.resolve(process.cwd(), 'data', 'mobile-diagnostics.json');
const MAX_JOB_AGE_MS = 60 * 60 * 1000;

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

function ensureDirs() {
  fs.mkdirSync(RENDER_ROOT, { recursive: true });
  fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
}

function cleanupExpiredArtifacts() {
  const cutoff = Date.now() - MAX_JOB_AGE_MS;
  for (const [id, job] of jobs.entries()) {
    if (new Date(job.createdAt).getTime() < cutoff) {
      jobs.delete(id);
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

  if (session.receivedChunks.length === session.totalChunks) {
    const out = fs.createWriteStream(mergedPath);
    for (let i = 0; i < session.totalChunks; i++) {
      const p = path.join(sessionDir, `chunk_${String(i).padStart(5, '0')}.part`);
      out.write(fs.readFileSync(p));
    }
    out.end();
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
      reject(new Error(`Failed to launch ffmpeg: ${err.message}`));
    });

    proc.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        const tail = stderrTail.split(/\r?\n/).slice(-8).join(' | ');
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

export async function startMp4RenderJob(params: {
  projectId?: string;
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

  const safeTitle = (params.title || 'bornomotion-video')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'bornomotion_video';
  const outputFileName = `${safeTitle}.mp4`;
  const outputPath = path.join(jobDir, outputFileName);
  const inputWebmPath = path.join(jobDir, 'input.webm');

  if (params.uploadId) {
    const session = uploads.get(params.uploadId.replace(/[^a-zA-Z0-9_-]/g, ''));
    if (!session || !fs.existsSync(session.filePath)) {
      throw new Error('Chunked upload not found or incomplete.');
    }
    fs.copyFileSync(session.filePath, inputWebmPath);
  } else if (params.videoBase64) {
    const cleaned = params.videoBase64.replace(/^data:[^;]+;base64,/, '');
    fs.writeFileSync(inputWebmPath, Buffer.from(cleaned, 'base64'));
  } else {
    throw new Error('Either videoBase64 or completed uploadId is required for MP4 encoding.');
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

  const width = Math.max(360, Math.min(1920, Math.round((params.width || 1280) / 2) * 2));
  const height = Math.max(360, Math.min(1920, Math.round((params.height || 720) / 2) * 2));
  const fps = params.fps === 24 ? 24 : 30;
  const expectedDurationSec = Math.max(1, Number(params.durationSec || 8));

  const job: Mp4RenderJob = {
    jobId,
    projectId: params.projectId,
    title: params.title || 'BornoMotion Video',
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

  // Execute FFmpeg asynchronously while keeping API responsive
  void (async () => {
    try {
      job.status = 'processing';
      job.progress = 8;
      job.updatedAt = new Date().toISOString();

      const hasAudio = audioPath ? true : await probeHasAudio(inputWebmPath);
      const args: string[] = ['-y', '-i', inputWebmPath];

      if (audioPath) {
        args.push('-i', audioPath);
      } else if (!hasAudio) {
        args.push('-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100');
      }

      if (srtPath) {
        args.push('-i', srtPath);
      }

      args.push(
        '-map',
        '0:v:0',
        '-map',
        audioPath || !hasAudio ? '1:a:0' : '0:a:0',
      );

      if (srtPath) {
        args.push('-map', '2:0', '-c:s', 'mov_text', '-metadata:s:s:0', 'language=ben');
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
            (val, idx, arr) =>
              val !== '-i' || arr[idx + 1] !== srtPath,
          );
          const cleanedArgs: string[] = [];
          for (let i = 0; i < fallbackArgs.length; i++) {
            if (
              (fallbackArgs[i] === '-map' && fallbackArgs[i + 1] === '2:0') ||
              (fallbackArgs[i] === '-c:s' && fallbackArgs[i + 1] === 'mov_text') ||
              (fallbackArgs[i] === '-metadata:s:s:0' && fallbackArgs[i + 1] === 'language=ben')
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

      if (!fs.existsSync(outputPath)) {
        throw new Error('FFmpeg completed without producing an output MP4 file.');
      }

      const stat = fs.statSync(outputPath);
      if (stat.size < 1024) {
        throw new Error('Rendered MP4 output is unexpectedly empty.');
      }

      job.outputSizeBytes = stat.size;
      job.status = 'completed';
      job.progress = 100;
      job.updatedAt = new Date().toISOString();
      job.logs.push(`MP4 completed (${(stat.size / (1024 * 1024)).toFixed(2)} MB)`);
    } catch (err) {
      job.status = 'failed';
      job.error = redactSecretsFromText(err instanceof Error ? err.message : 'MP4 encoding failed.');
      job.updatedAt = new Date().toISOString();
      job.logs.push(`ERROR: ${job.error}`);
    }
  })();

  return job;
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
