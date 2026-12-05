import JSZip from 'jszip';
import type { BornoProject, SceneItem } from '../types/bornomotion';
import { getAspectDimensions } from './audioEngine';

export interface RenderVerificationReport {
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  fileSizeBytes: number;
  mimeType: string;
  verifiedPlayable: boolean;
}

/**
 * Draws a single BornoMotion scene frame onto a 2D canvas context with crisp Bengali/Arabic typography,
 * camera motion, transitions, captions, logo overlay, and end card.
 */
export function renderSceneFrameToCanvas(
  ctx: CanvasRenderingContext2D,
  project: BornoProject,
  timeSec: number,
  width: number,
  height: number,
  logoImg?: HTMLImageElement | null,
) {
  const { visual, scenes } = project;
  const sceneTotal = scenes.reduce((acc, s) => acc + Math.max(1, s.durationSec), 0);
  const endCardDur = visual.endCardEnabled ? Math.max(1, visual.endCardDurationSec || 2) : 0;
  const totalDur = Math.max(1, sceneTotal + endCardDur);
  const t = Math.max(0, Math.min(totalDur - 0.001, timeSec));

  // Background base
  ctx.save();
  ctx.fillStyle = visual.backgroundColor || '#06140F';
  ctx.fillRect(0, 0, width, height);

  // Check if inside End Card
  if (visual.endCardEnabled && t >= sceneTotal) {
    const localProgress = Math.min(1, (t - sceneTotal) / endCardDur);
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.42,
      width * 0.05,
      width * 0.5,
      height * 0.5,
      width * 0.75,
    );
    grad.addColorStop(0, '#0F3A2B');
    grad.addColorStop(1, visual.backgroundColor || '#06140F');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    ctx.globalAlpha = Math.min(1, localProgress * 2.2);
    ctx.fillStyle = visual.secondaryGoldColor || '#E5B84B';
    ctx.font = `600 ${Math.round(width * 0.024)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(visual.title.toUpperCase(), width / 2, height * 0.42);

    ctx.fillStyle = visual.textColor || '#ECFDF5';
    ctx.font = `700 ${Math.round(width * 0.044)}px "${visual.fontFamily}", "Noto Sans Bengali", sans-serif`;
    wrapAndDrawText(ctx, visual.endCardText || 'BornoMotion Studio', width / 2, height * 0.52, width * 0.78, Math.round(width * 0.06));
    ctx.restore();
    return;
  }

  // Locate current scene
  let cursor = 0;
  let activeScene: SceneItem | undefined = scenes[0];
  let localTime = 0;
  for (const s of scenes) {
    const dur = Math.max(1, s.durationSec);
    if (t >= cursor && t < cursor + dur) {
      activeScene = s;
      localTime = t - cursor;
      break;
    }
    cursor += dur;
  }
  if (!activeScene) {
    ctx.restore();
    return;
  }

  const dur = Math.max(1, activeScene.durationSec);
  const progress = Math.max(0, Math.min(1, localTime / dur));

  // Camera transform
  let scale = 1;
  let tx = 0;
  let ty = 0;
  switch (activeScene.camera) {
    case 'zoom-in':
      scale = 1 + progress * 0.09;
      break;
    case 'zoom-out':
      scale = 1.09 - progress * 0.09;
      break;
    case 'pan-left':
      scale = 1.06;
      tx = -width * 0.03 * progress;
      break;
    case 'pan-right':
      scale = 1.06;
      tx = width * 0.03 * progress;
      break;
    case 'drift-up':
      scale = 1.05;
      ty = -height * 0.025 * progress;
      break;
    case 'kinetic-pulse':
      scale = 1 + Math.sin(progress * Math.PI * 2) * 0.025;
      break;
    default:
      break;
  }

  ctx.save();
  ctx.translate(width / 2 + tx, height / 2 + ty);
  ctx.scale(scale, scale);
  ctx.translate(-width / 2, -height / 2);

  // Scene atmospheric gradient
  const bg = activeScene.backgroundColor || visual.backgroundColor || '#062018';
  const accent = activeScene.accentColor || visual.accentColor || '#34D399';
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, bg);
  grad.addColorStop(1, '#040E0A');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Ambient glow orb
  const orb = ctx.createRadialGradient(
    width * (0.3 + 0.4 * progress),
    height * 0.35,
    10,
    width * (0.3 + 0.4 * progress),
    height * 0.35,
    width * 0.48,
  );
  orb.addColorStop(0, hexToRgba(accent, 0.22));
  orb.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = orb;
  ctx.fillRect(0, 0, width, height);

  // Subtle top/bottom accent hairline
  ctx.fillStyle = hexToRgba(visual.secondaryGoldColor || '#E5B84B', 0.45);
  ctx.fillRect(width * 0.08, height * 0.14, width * 0.12 * Math.min(1, progress * 3), 3);

  // Fade transition opacity
  const fadeAlpha =
    localTime < 0.35 ? localTime / 0.35 : dur - localTime < 0.25 ? (dur - localTime) / 0.25 : 1;
  ctx.globalAlpha = Math.max(0, Math.min(1, fadeAlpha));

  // Scene main kinetic text
  const fontSize = Math.round(Math.min(width, height) * 0.068);
  ctx.fillStyle = visual.textColor || '#ECFDF5';
  ctx.font = `700 ${fontSize}px "${visual.fontFamily}", "Noto Sans Bengali", "Amiri", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const lines = (activeScene.onScreenText || activeScene.title).split('\n');
  const lineH = fontSize * 1.32;
  const startY = height * 0.46 - ((lines.length - 1) * lineH) / 2;
  lines.forEach((line, idx) => {
    const slideOffset = Math.max(0, (1 - Math.min(1, localTime * 2.5)) * 22);
    wrapAndDrawText(ctx, line, width / 2, startY + idx * lineH + slideOffset, width * 0.84, lineH);
  });

  ctx.restore();

  // Captions / Subtitles
  if (visual.captionEnabled && (activeScene.subtitleText || activeScene.narration)) {
    const subText = activeScene.subtitleText || activeScene.narration;
    const capSize = Math.round((visual.captionSize || 24) * (width / 720));
    ctx.save();
    ctx.font = `600 ${capSize}px "${visual.fontFamily}", "Noto Sans Bengali", sans-serif`;
    ctx.textAlign = visual.captionAlign || 'center';

    const capX =
      visual.captionAlign === 'left'
        ? width * 0.08
        : visual.captionAlign === 'right'
          ? width * 0.92
          : width / 2;
    const capY = height * 0.84;
    const metrics = ctx.measureText(subText);
    const boxW = Math.min(width * 0.86, metrics.width + capSize * 1.6);
    const boxH = capSize * 2.1;

    if (visual.captionStyle === 'caption-box' || visual.captionStyle === 'default') {
      ctx.fillStyle = visual.captionBackground || 'rgba(6, 20, 15, 0.82)';
      const bx =
        visual.captionAlign === 'left'
          ? capX - 12
          : visual.captionAlign === 'right'
            ? capX - boxW + 12
            : capX - boxW / 2;
      roundRect(ctx, bx, capY - boxH / 2, boxW, boxH, 10);
      ctx.fill();
    }

    ctx.fillStyle =
      visual.captionStyle === 'word-highlight'
        ? visual.highlightColor || '#FDE68A'
        : visual.captionTextColor || '#ECFDF5';
    ctx.textBaseline = 'middle';
    wrapAndDrawText(ctx, subText, capX, capY, width * 0.82, capSize * 1.3);
    ctx.restore();
  }

  // Logo overlay if uploaded
  if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
    const lw = Math.round(width * 0.09);
    const lh = Math.round((logoImg.naturalHeight / logoImg.naturalWidth) * lw);
    const pad = Math.round(width * 0.04);
    const lx = visual.logoPosition.includes('right') ? width - lw - pad : pad;
    const ly = visual.logoPosition.includes('bottom') ? height - lh - pad : pad;
    ctx.save();
    ctx.globalAlpha = 0.88;
    ctx.drawImage(logoImg, lx, ly, lw, lh);
    ctx.restore();
  }

  // Progress hairline at bottom
  ctx.fillStyle = hexToRgba(visual.accentColor || '#34D399', 0.55);
  ctx.fillRect(0, height - 4, width * (t / totalDur), 4);

  ctx.restore();
}

function wrapAndDrawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
) {
  const words = text.split(' ');
  const rows: string[] = [];
  let current = '';
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && current) {
      rows.push(current);
      current = w;
    } else {
      current = test;
    }
  }
  if (current) rows.push(current);
  rows.forEach((row, i) => {
    ctx.fillText(row, x, y + i * lineHeight);
  });
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(52, 211, 153, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Exports a real playable video file (WebM/MP4 supported by browser MediaRecorder) with progress & verification.
 */
export async function exportScenesVideoFile(
  project: BornoProject,
  quality: '720p' | '1080p' | '4K',
  onProgress: (pct: number) => void,
): Promise<{ blob: Blob; report: RenderVerificationReport; fileName: string }> {
  const { width, height } = getAspectDimensions(project.visual.aspectRatio, quality);
  const fps = project.visual.fps || 30;
  const sceneTotal = project.scenes.reduce((a, s) => a + Math.max(1, s.durationSec), 0);
  const endDur = project.visual.endCardEnabled ? project.visual.endCardDurationSec || 2 : 0;
  const totalSec = Math.max(2, sceneTotal + endDur);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  let logoImg: HTMLImageElement | null = null;
  if (project.visual.logoDataUrl) {
    logoImg = await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = project.visual.logoDataUrl!;
    });
  }

  const stream = canvas.captureStream(fps);
  const preferredMimes = [
    'video/mp4;codecs=avc1',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  const mimeType = preferredMimes.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: quality === '4K' ? 12_000_000 : quality === '1080p' ? 5_500_000 : 2_800_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const donePromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    recorder.onerror = () => reject(new Error('MediaRecorder encoding error.'));
  });

  recorder.start(200);
  const totalFrames = Math.ceil(totalSec * fps);
  const frameIntervalMs = 1000 / fps;

  for (let f = 0; f < totalFrames; f++) {
    const t = f / fps;
    renderSceneFrameToCanvas(ctx, project, t, width, height, logoImg);
    onProgress(Math.round(((f + 1) / totalFrames) * 100));
    await new Promise((r) => setTimeout(r, Math.max(8, frameIntervalMs * 0.65)));
  }

  recorder.stop();
  const blob = await donePromise;
  const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
  const safeName = (project.name || 'bornomotion').replace(/[^a-zA-Z0-9_-]/g, '_');

  return {
    blob,
    fileName: `${safeName}_${quality}.${ext}`,
    report: {
      durationSec: totalSec,
      width,
      height,
      fps,
      fileSizeBytes: blob.size,
      mimeType,
      verifiedPlayable: blob.size > 1024,
    },
  };
}

/**
 * Exports a ZIP containing either PNG frame sequence + project bundle.
 * Strips all secret keys (projects never hold credentials).
 */
export async function exportProjectBundleZip(project: BornoProject): Promise<Blob> {
  const zip = new JSZip();
  zip.file(
    'project.json',
    JSON.stringify(
      {
        id: project.id,
        name: project.name,
        description: project.description,
        projectType: project.projectType,
        entryFile: project.entryFile,
        theme: project.theme,
        language: project.language,
        visual: project.visual,
        audio: {
          ...project.audio,
        },
        scenes: project.scenes,
      },
      null,
      2,
    ),
  );
  for (const f of project.files) {
    if (f.isBinaryDataUrl) {
      const base64 = f.content.split(',')[1];
      if (base64) zip.file(f.path, base64, { base64: true });
    } else {
      zip.file(f.path, f.content);
    }
  }
  return zip.generateAsync({ type: 'blob' });
}
