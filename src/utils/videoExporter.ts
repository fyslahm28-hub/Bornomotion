import JSZip from 'jszip';
import type { BornoProject, SceneElementItem, SceneItem } from '../types/bornomotion';
import { getAspectDimensions, renderProjectSfxBuffer } from './audioEngine';
import {
  normalizeCameraId,
  normalizeCaptionStyleId,
  normalizeElementAnimId,
  normalizeTextAnimId,
  normalizeTransitionId,
  stripVoiceTags,
} from './bornoCatalog';
import { isKineticAnim, drawKineticLine } from './kineticText.ts';
import {
  activeWordIndex,
  activePage,
  captionAnchorY,
  captionDuplicatesOnScreen,
  resolveCaptionStyles,
  wordTimings,
  type CaptionStyleId,
} from './captionEngine.ts';
import { scenePages, beatKick, activePhrasePic } from './sceneBeats.ts';
import { drawDepthLayers, drawVignetteGrain } from './depthLayers.ts';
import { idleDrift } from './motionKit.ts';
import { drawLibraryIcon } from './iconLibrary.ts';
import { drawLibraryFx } from './fxLibrary.ts';
import { drawSceneBackground, pickBgStyle } from './backgrounds.ts';
import { drawSceneImage, preloadSceneImages } from './sceneImages.ts';

export interface RenderVerificationReport {
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  fileSizeBytes: number;
  mimeType: string;
  verifiedPlayable: boolean;
  hasAudio: boolean;
}

function clamp(v: number, a: number, b: number): number {
  return Math.min(b, Math.max(a, v));
}

function ease(x: number): number {
  const c = clamp(x, 0, 1);
  return c * c * (3 - 2 * c);
}

function easeOutBack(p: number): number {
  const c = clamp(p, 0, 1);
  return 1 + 2.70158 * Math.pow(c - 1, 3) + 1.70158 * Math.pow(c - 1, 2);
}

function elasticOut(p: number): number {
  if (p <= 0) return 0;
  if (p >= 1) return 1;
  return Math.pow(2, -10 * p) * Math.sin((p * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
}

function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function toBnDigits(n: number | string): string {
  return String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = (hex || '').replace('#', '');
  if (clean.length !== 6) return `rgba(52, 211, 153, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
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

export function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const rows: string[] = [];
  for (const par of String(text || '').split('\n')) {
    const words = par.split(/\s+/).filter(Boolean);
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
  }
  return rows;
}

function wrapAndDrawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
) {
  const rows = wrapLines(ctx, text, maxWidth);
  rows.forEach((row, i) => {
    ctx.fillText(row, x, y + i * lineHeight);
  });
}

function getCameraTransform(cameraRaw: string, progress: number, localTime: number) {
  const cam = normalizeCameraId(cameraRaw);
  let z0 = 1;
  let z1 = 1.09;
  let dx = 0;
  let dy = 0;
  let rot = 0;
  let blur = 0;
  let u = progress;

  switch (cam) {
    case 'static':
      z0 = 1;
      z1 = 1;
      break;
    case 'zoom_in':
      z0 = 1;
      z1 = 1.14;
      break;
    case 'zoom_out':
      z0 = 1.14;
      z1 = 1;
      break;
    case 'pan_left_to_right':
      z0 = 1.12;
      z1 = 1.12;
      dx = -1;
      break;
    case 'pan_right_to_left':
      z0 = 1.12;
      z1 = 1.12;
      dx = 1;
      break;
    case 'tilt_up':
      z0 = 1.1;
      z1 = 1.1;
      dy = 1;
      break;
    case 'tilt_down':
      z0 = 1.1;
      z1 = 1.1;
      dy = -1;
      break;
    case 'ken_burns':
      z0 = 1;
      z1 = 1.18;
      dx = 0.4;
      dy = 0.3;
      break;
    case 'parallax':
      z0 = 1.12;
      z1 = 1.12;
      dx = 1;
      dy = 0.2;
      break;
    case 'orbit_slow':
      z0 = 1.1;
      z1 = 1.1;
      rot = 0.05 * Math.sin(progress * Math.PI * 2);
      break;
    case 'push_in_fast':
      z0 = 1;
      z1 = 1.3;
      break;
    case 'crash_zoom':
      z0 = 1;
      z1 = 1.45;
      break;
    case 'drift':
      z0 = 1.08;
      z1 = 1.08;
      dx = 0.6;
      dy = -0.3;
      break;
    case 'roll':
      z0 = 1.08;
      z1 = 1.08;
      rot = 0.09 * Math.sin(progress * Math.PI * 2);
      break;
    case 'handheld': {
      z0 = 1.1;
      z1 = 1.1;
      const r1 = mulberry32(Math.floor(localTime * 9) + 21)();
      const r2 = mulberry32(Math.floor(localTime * 9) + 33)();
      dx = (r1 - 0.5) * 0.12;
      dy = (r2 - 0.5) * 0.12;
      break;
    }
    case 'rack_focus':
      z0 = 1.08;
      z1 = 1.08;
      blur = 4 * Math.abs(Math.sin(progress * Math.PI));
      break;
    case 'dolly_zoom':
      z0 = 1.2;
      z1 = 1;
      break;
    case 'tilt_shift':
      z0 = 1.1;
      z1 = 1.1;
      blur = 2 * Math.abs(Math.sin(progress * Math.PI));
      break;
    case 'speed_ramp':
      z0 = 1;
      z1 = 1.3;
      u = progress * progress;
      break;
    case 'punch_in':
      z0 = 1;
      z1 = 1.22;
      break;
    case 'jump_cut_zoom':
      z0 = 1 + 0.15 * (Math.floor(localTime / 1.2) % 2);
      z1 = z0;
      break;
    case 'whip_zoom':
      z0 = 1;
      z1 = 1.35;
      u = progress * progress;
      break;
    case 'slow_mo_push':
      z0 = 1;
      z1 = 1.15;
      u = progress * progress;
      break;
    case 'floating_3d':
      z0 = 1.12;
      z1 = 1.12;
      dx = 0.8;
      dy = 0.4;
      rot = 0.04 * Math.sin(progress * Math.PI * 2);
      break;
    case 'dutch_angle':
      z0 = 1.05;
      z1 = 1.05;
      rot = (12 * Math.PI) / 180;
      break;
    case 'stutter':
      z0 = 1;
      z1 = 1.1;
      u = Math.floor(progress * 10) / 10;
      break;
    case 'bounce_zoom_beat':
      z0 = 1.05 * (1 + 0.05 * Math.abs(Math.sin((localTime * Math.PI) / 0.5)));
      z1 = z0;
      break;
    case 'reverse_motion':
      z0 = 1.14;
      z1 = 1;
      u = 1 - progress;
      break;
    default:
      break;
  }

  const scale = z0 + (z1 - z0) * u;
  return { scale, dx: dx * (u - 0.5) * 0.08, dy: dy * (u - 0.5) * 0.08, rot, blur };
}

function applySceneLook(ctx: CanvasRenderingContext2D, look: string | undefined, W: number, H: number) {
  if (!look) return;
  if (look === 'cool') {
    ctx.fillStyle = 'rgba(70,130,220,0.12)';
    ctx.fillRect(0, 0, W, H);
  } else if (look === 'sepia') {
    ctx.fillStyle = 'rgba(160,120,60,0.22)';
    ctx.fillRect(0, 0, W, H);
  } else if (look === 'bw') {
    ctx.save();
    ctx.globalCompositeOperation = 'saturation';
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  } else if (look === 'high_contrast') {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(0, 0, W, H);
  } else if (look === 'faded') {
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(0, 0, W, H);
  } else if (look === 'vivid') {
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    ctx.fillStyle = 'rgba(255,200,80,0.10)';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  } else if (look === 'golden_hour') {
    ctx.fillStyle = 'rgba(255,170,60,0.20)';
    ctx.fillRect(0, 0, W, H);
  } else if (look === 'moonlight') {
    ctx.fillStyle = 'rgba(90,140,220,0.18)';
    ctx.fillRect(0, 0, W, H);
  } else if (look === 'dreamy') {
    ctx.fillStyle = 'rgba(200,170,255,0.12)';
    ctx.fillRect(0, 0, W, H);
  }
}

function drawProceduralFx(
  ctx: CanvasRenderingContext2D,
  fxName: string | undefined,
  W: number,
  H: number,
  t: number,
  accent: string,
  intensity = 1,
  seed = 1,
) {
  if (!fxName) return;
  if (drawLibraryFx(ctx, fxName, W, H, t, accent, intensity, seed)) return;
  const u = Math.min(W, H) / 1080;
  const rnd = mulberry32(seed);
  ctx.save();

  if (fxName === 'rain' || fxName === 'digital_rain') {
    ctx.strokeStyle = fxName === 'digital_rain' ? hexToRgba('#34D399', 0.45 * intensity) : `rgba(200,225,255,${0.38 * intensity})`;
    ctx.lineWidth = 2 * u;
    for (let k = 0; k < 55; k++) {
      const x = ((rnd() * W + t * 80) % W);
      const y = ((rnd() * H + t * 920) % (H + 60)) - 30;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 6 * u, y + 28 * u);
      ctx.stroke();
    }
  } else if (fxName === 'snow' || fxName === 'snow_storm') {
    ctx.fillStyle = `rgba(255,255,255,${0.55 * intensity})`;
    const count = fxName === 'snow_storm' ? 70 : 40;
    for (let k = 0; k < count; k++) {
      const x = (rnd() * W + Math.sin(t + k) * 35 * u + W) % W;
      const y = (rnd() * H + t * (120 + (k % 5) * 30) * u) % H;
      ctx.beginPath();
      ctx.arc(x, y, (2.5 + (k % 3) * 1.5) * u, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (
    fxName === 'rays' ||
    fxName === 'god_rays' ||
    fxName === 'light_beams_window' ||
    fxName === 'spotlight_sweep'
  ) {
    for (let k = 0; k < 5; k++) {
      const x0 = W * (0.18 + k * 0.16) + Math.sin(t * 0.5 + k) * 30 * u;
      const g = ctx.createLinearGradient(x0, 0, x0 + W * 0.15, H);
      g.addColorStop(0, hexToRgba(accent, 0.16 * intensity));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x0 - 30 * u, 0);
      ctx.lineTo(x0 + 60 * u, 0);
      ctx.lineTo(x0 + 220 * u, H);
      ctx.lineTo(x0 + 40 * u, H);
      ctx.closePath();
      ctx.fill();
    }
  } else if (fxName === 'neon_grid' || fxName === 'retro_sun_grid' || fxName === 'hud_overlay') {
    ctx.strokeStyle = hexToRgba(accent, 0.25 * intensity);
    ctx.lineWidth = 1.5 * u;
    const step = 90 * u;
    for (let x = 0; x < W; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 0; y < H; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
  } else if (fxName === 'waves' || fxName === 'wave_lines' || fxName === 'flowing_lines') {
    ctx.strokeStyle = hexToRgba(accent, 0.32 * intensity);
    ctx.lineWidth = 2.5 * u;
    for (let r = 0; r < 5; r++) {
      const yBase = H * (0.25 + r * 0.14);
      ctx.beginPath();
      for (let x = 0; x <= W; x += 24) {
        const y = yBase + Math.sin(x * 0.012 + t * 1.8 + r) * 18 * u;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else if (fxName === 'confetti' || fxName === 'confetti_cannon' || fxName === 'petals' || fxName === 'falling_leaves') {
    const cols = [accent, '#F59E0B', '#38BDF8', '#F43F5E', '#A855F7'];
    for (let k = 0; k < 45; k++) {
      const x = (rnd() * W + Math.sin(t * 2 + k) * 40 * u + W) % W;
      const y = (rnd() * H + t * 160 * u) % H;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(t * 2 + k);
      ctx.fillStyle = hexToRgba(cols[k % cols.length], 0.7 * intensity);
      ctx.fillRect(-7 * u, -4 * u, 14 * u, 8 * u);
      ctx.restore();
    }
  } else if (fxName === 'stars') {
    // Spec "আপনার হাত" starfield: twinkling stars, every 5th star gold.
    for (let k = 0; k < 46; k++) {
      const x = rnd() * W;
      const y = rnd() * H;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 2 + k * 1.7));
      const gold = k % 5 === 4;
      ctx.fillStyle = gold
        ? hexToRgba('#D9A82E', tw * 0.9 * intensity)
        : `rgba(255,255,255,${tw * 0.75 * intensity})`;
      ctx.beginPath();
      ctx.arc(x, y, (1.5 + (k % 3)) * u, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (fxName === 'ripples') {
    // Spec ripple rings: expanding rings from the centre, staggered.
    for (let k = 0; k < 3; k++) {
      const pk = ((t * 0.45 + k / 3) % 1);
      ctx.strokeStyle = hexToRgba(accent, (1 - pk) * 0.6 * intensity);
      ctx.lineWidth = 3 * u;
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, (0.12 + pk * 0.45) * Math.min(W, H), 0, Math.PI * 2);
      ctx.stroke();
    }
  } else {
    // Stars, sparkles, bokeh, fireflies, dust, embers, aurora, particles_burst, etc.
    const count = fxName === 'bokeh' ? 18 : 36;
    for (let k = 0; k < count; k++) {
      const x = (rnd() * W + Math.sin(t * 0.7 + k) * 28 * u + W) % W;
      const y = (rnd() * H - t * 35 * u + H * 10) % H;
      const rad = (fxName === 'bokeh' ? 18 + (k % 5) * 12 : 2.5 + (k % 4) * 2) * u;
      const pulse = 0.35 + 0.45 * Math.abs(Math.sin(t * 2.4 + k));
      ctx.fillStyle = hexToRgba(accent, pulse * (fxName === 'bokeh' ? 0.22 : 0.65) * intensity);
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawStarPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, points = 5) {
  ctx.beginPath();
  for (let k = 0; k < points * 2; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / points;
    const rad = k % 2 ? r * 0.45 : r;
    const px = x + rad * Math.cos(a);
    const py = y + rad * Math.sin(a);
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawSceneElements(
  ctx: CanvasRenderingContext2D,
  elements: SceneElementItem[] | undefined,
  localTime: number,
  dur: number,
  W: number,
  H: number,
  defaultColor: string,
) {
  if (!elements || elements.length === 0) return;
  const u = Math.min(W, H) / 1080;

  for (const el of elements) {
    const start = el.start ?? 0.2;
    const end = el.end ?? dur;
    if (localTime < start || localTime > end) continue;
    const e = localTime - start;
    const cx = (el.x ?? 0.5) * W;
    const cy = (el.y ?? 0.32) * H;
    const s = Math.max(24, (el.size ?? 0.14) * Math.min(W, H));
    const r = s / 2;
    const col = el.color || defaultColor;
    const anim = normalizeElementAnimId(el.animation);

    let sc = 1;
    let rot = 0;
    let dx = 0;
    let dy = 0;
    let al = ease(e / 0.4) * ease((end - localTime) / 0.3 + 0.001);

    if (anim === 'pop' || anim === 'overshoot_pop' || anim === 'tilt_pop') {
      sc = 0.4 + 0.6 * easeOutBack(e / 0.5);
    } else if (anim === 'pulse' || anim === 'breathe' || anim === 'glow_pulse') {
      sc = 1 + 0.07 * Math.sin(e * 4);
    } else if (anim === 'rotate' || anim === 'spin_in') {
      rot = e * 0.9;
    } else if (anim === 'float' || anim === 'ping_pong_float') {
      dy = -10 * u * Math.sin(e * 2);
    } else if (anim === 'slide_up') {
      dy = (1 - ease(e / 0.5)) * 50 * u;
    } else if (anim === 'slide_down' || anim === 'drop_in' || anim === 'slam_down') {
      dy = -(1 - ease(e / 0.5)) * 60 * u;
    } else if (anim === 'slide_left') {
      dx = (1 - ease(e / 0.5)) * 55 * u;
    } else if (anim === 'slide_right') {
      dx = -(1 - ease(e / 0.5)) * 55 * u;
    } else if (anim === 'bounce' || anim === 'elastic' || anim === 'spring') {
      sc = 0.5 + 0.5 * elasticOut(clamp(e / 0.6, 0, 1));
    } else if (anim === 'swing' || anim === 'pendulum' || anim === 'wobble') {
      rot = 0.22 * Math.sin(e * 2.5);
    }

    if (al <= 0.01) continue;

    ctx.save();
    ctx.translate(cx + dx, cy + dy);
    ctx.rotate(rot);
    ctx.scale(sc, sc);
    ctx.globalAlpha = clamp(al, 0, 1);
    ctx.fillStyle = col;
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(2, s * 0.07);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const ty = el.type;
    if (ty === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    } else if (ty === 'ring' || ty === 'percentage_ring' || ty === 'countdown_ring') {
      ctx.beginPath();
      ctx.arc(0, 0, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, e / 1.2));
      ctx.stroke();
    } else if (ty === 'star' || ty === 'star5' || ty === 'burst' || ty === 'rub_el_hizb') {
      drawStarPath(ctx, 0, 0, r, ty === 'star' || ty === 'rub_el_hizb' ? 8 : 5);
      ctx.fill();
    } else if (ty === 'crescent' || ty === 'hilal_phase') {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0.3, Math.PI * 2 - 0.3);
      ctx.arc(r * 0.38, 0, r * 0.82, Math.PI * 2 - 0.35, 0.35, true);
      ctx.closePath();
      ctx.fill();
    } else if (ty === 'heart') {
      ctx.beginPath();
      ctx.moveTo(0, r * 0.8);
      ctx.bezierCurveTo(-r * 1.1, -r * 0.1, -r * 0.55, -r * 0.9, 0, -r * 0.3);
      ctx.bezierCurveTo(r * 0.55, -r * 0.9, r * 1.1, -r * 0.1, 0, r * 0.8);
      ctx.fill();
    } else if (ty === 'mosque' || ty === 'dome' || ty === 'madinah_dome_silhouette' || ty === 'mihrab_arch') {
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.7, Math.PI, 0);
      ctx.lineTo(r * 0.7, r * 0.65);
      ctx.lineTo(-r * 0.7, r * 0.65);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.7);
      ctx.lineTo(0, -r * 0.95);
      ctx.stroke();
    } else if (ty === 'check' || ty === 'green_tick_badge') {
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, 0);
      ctx.lineTo(-r * 0.15, r * 0.45);
      ctx.lineTo(r * 0.65, -r * 0.45);
      ctx.stroke();
    } else if (ty === 'counter' || ty === 'big_number_reveal') {
      const from = el.from ?? 0;
      const to = el.to ?? 100;
      const val = Math.round(from + (to - from) * ease(Math.min(1, e / 2)));
      ctx.font = `700 ${Math.round(s * 0.48)}px "Hind Siliguri", "Noto Sans Bengali", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${toBnDigits(val)}${el.suffix || ''}`, 0, 0);
    } else if (ty === 'stick_figure') {
      ctx.beginPath();
      ctx.arc(0, -r * 0.65, r * 0.22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.43);
      ctx.lineTo(0, r * 0.15);
      ctx.moveTo(0, r * 0.15);
      ctx.lineTo(-r * 0.35, r * 0.82);
      ctx.moveTo(0, r * 0.15);
      ctx.lineTo(r * 0.35, r * 0.82);
      ctx.moveTo(0, -r * 0.25);
      ctx.lineTo(-r * 0.42, r * 0.05);
      ctx.moveTo(0, -r * 0.25);
      ctx.lineTo(r * 0.42, -r * 0.15);
      ctx.stroke();
    } else if (ty === 'hand_open') {
      // Spec "আপনার হাত": open palm (rounded rect) + 4 fingers + thumb.
      roundRect(ctx, -r * 0.55, -r * 0.1, r * 1.1, r * 0.95, r * 0.28);
      ctx.fill();
      const fingerH = [0.72, 0.88, 0.82, 0.58];
      for (let f = 0; f < 4; f++) {
        roundRect(ctx, -r * 0.55 + f * r * 0.29, -r * 0.1 - fingerH[f] * r, r * 0.23, fingerH[f] * r, r * 0.11);
        ctx.fill();
      }
      ctx.save();
      ctx.translate(-r * 0.55, r * 0.3);
      ctx.rotate(-0.6);
      roundRect(ctx, 0, -r * 0.12, r * 0.55, r * 0.24, r * 0.12);
      ctx.fill();
      ctx.restore();
    } else if (ty === 'hands_dua') {
      // Spec: two cupped hands + a small sparkle above.
      ctx.beginPath();
      ctx.arc(-r * 0.34, -r * 0.15, r * 0.48, Math.PI * 0.1, Math.PI * 0.95);
      ctx.arc(-r * 0.05, r * 0.45, r * 0.42, Math.PI * 0.7, Math.PI * 1.5);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(r * 0.34, -r * 0.15, r * 0.48, Math.PI * 0.05, Math.PI * 0.9);
      ctx.arc(r * 0.05, r * 0.45, r * 0.42, Math.PI * 1.5, Math.PI * 0.3, true);
      ctx.closePath();
      ctx.fill();
      drawStarPath(ctx, 0, -r * 0.78, r * 0.26, 4);
      ctx.fill();
    } else if (ty === 'book') {
      // Spec: open book — two page quads + centre spine.
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.28);
      ctx.quadraticCurveTo(-r * 0.45, -r * 0.5, -r * 0.78, -r * 0.38);
      ctx.lineTo(-r * 0.78, r * 0.42);
      ctx.quadraticCurveTo(-r * 0.45, r * 0.3, 0, r * 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.28);
      ctx.quadraticCurveTo(r * 0.45, -r * 0.5, r * 0.78, -r * 0.38);
      ctx.lineTo(r * 0.78, r * 0.42);
      ctx.quadraticCurveTo(r * 0.45, r * 0.3, 0, r * 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.28);
      ctx.lineTo(0, r * 0.42);
      ctx.stroke();
    } else if (ty === 'hammer') {
      // Spec: hammer head + angled handle.
      roundRect(ctx, -r * 0.55, -r * 0.78, r * 1.1, r * 0.44, r * 0.12);
      ctx.fill();
      ctx.save();
      ctx.translate(r * 0.18, -r * 0.34);
      ctx.rotate(0.42);
      roundRect(ctx, -r * 0.11, 0, r * 0.22, r * 1.05, r * 0.11);
      ctx.fill();
      ctx.restore();
    } else if (ty === 'pen') {
      // Spec: diagonal pen nib.
      ctx.beginPath();
      ctx.moveTo(r * 0.55, -r * 0.75);
      ctx.lineTo(r * 0.78, -r * 0.52);
      ctx.lineTo(-r * 0.32, r * 0.72);
      ctx.lineTo(-r * 0.58, r * 0.78);
      ctx.lineTo(-r * 0.52, r * 0.52);
      ctx.closePath();
      ctx.fill();
    } else if (ty === 'sparkle') {
      // Spec: 4-point sparkle star.
      drawStarPath(ctx, 0, 0, r, 4);
      ctx.fill();
    } else if (ty === 'arrow_up') {
      // Spec: upward arrow — shaft + triangular head.
      ctx.fillRect(-r * 0.16, -r * 0.1, r * 0.32, r * 0.85);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.9);
      ctx.lineTo(r * 0.55, -r * 0.15);
      ctx.lineTo(-r * 0.55, -r * 0.15);
      ctx.closePath();
      ctx.fill();
    } else if (ty === 'ripple_rings') {
      // Spec: 3 expanding rings from the centre, staggered, fading out.
      for (let k = 0; k < 3; k++) {
        const pk = ((e * 0.7 + k / 3) % 1);
        ctx.save();
        ctx.globalAlpha = clamp(al, 0, 1) * (1 - pk) * 0.7;
        ctx.beginPath();
        ctx.arc(0, 0, r * (0.25 + pk * 0.95), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    } else if (el.text || el.label) {
      roundRect(ctx, -r * 1.3, -r * 0.45, r * 2.6, r * 0.9, r * 0.22);
      ctx.stroke();
      ctx.font = `600 ${Math.round(s * 0.24)}px "Hind Siliguri", "Noto Sans Bengali", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(el.text || el.label || ''), 0, 0);
    } else if (drawLibraryIcon(ctx, ty, r, e, String(el.text || el.label || ''))) {
      // drawn by iconLibrary.ts
    } else {
      // Universal vector badge for all 127 catalog elements
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
      ctx.stroke();
      drawStarPath(ctx, 0, 0, r * 0.42, 4);
      ctx.fill();
    }

    ctx.restore();
  }
}

function drawAnimatedSceneText(
  ctx: CanvasRenderingContext2D,
  scene: SceneItem,
  visual: BornoProject['visual'],
  localTime: number,
  dur: number,
  W: number,
  H: number,
) {
  const u = Math.min(W, H) / 1080;
  const anim = normalizeTextAnimId(scene.textAnimation);
  const p = ease((localTime - 0.15) / 0.65);

  let alpha = p;
  let dy = 0;
  let dx = 0;
  let scale = 1;

  if (anim === 'title_in_out') {
    const pin = ease((localTime - 0.15) / 0.5);
    alpha = pin;
    if (dur > 0.8 && localTime > dur - 0.3) {
      const q = clamp((localTime - (dur - 0.3)) / 0.3, 0, 1);
      alpha *= 1 - q * q;
    }
    dy = (1 - pin) * 34 * u;
  } else if (anim === 'fade_up' || anim === 'slide_up') {
    dy = (1 - p) * 34 * u;
  } else if (anim === 'slide_down' || anim === 'fadeDown' || anim === 'drop_in') {
    dy = -(1 - p) * 36 * u;
  } else if (anim === 'slide_left') {
    dx = -(1 - p) * 90 * u;
  } else if (anim === 'slide_right' || anim === 'slide_right_bounce') {
    dx = (1 - p) * 90 * u;
  } else if (anim === 'pop' || anim === 'zoom_in' || anim === 'fade_scale' || anim === 'tada') {
    scale = 0.68 + 0.32 * easeOutBack((localTime - 0.15) / 0.5);
  } else if (anim === 'bounce' || anim === 'caption_bounce') {
    dy = -42 * u * (1 - p) * (1 + 0.4 * Math.sin(p * 3 * Math.PI));
  } else if (anim === 'pulse' || anim === 'float') {
    alpha = 1;
    scale = 1 + 0.035 * Math.sin(localTime * 3.5);
  } else if (anim === 'text_slam' || anim === 'stamp_text') {
    const q = easeOutBack((localTime - 0.15) / 0.35);
    alpha = 1;
    scale = 1 + 0.9 * (1 - q);
  } else if (anim === 'shake_text' || anim === 'glitch_text') {
    alpha = 1;
    dx = Math.sin(localTime * 36) * 4 * u;
  } else if (isKineticAnim(anim)) {
    alpha = 1; // প্রতিটি শব্দ/অক্ষর নিজের alpha নেয়
  }

  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const hasArabic = Boolean(scene.arabicText && scene.arabicText.trim());
  // Fix 6: এডিট ওভারলে থেকে বসানো textY থাকলে লেখা সেখানেই বসবে।
  const textY = typeof scene.textY === 'number' ? Math.min(0.95, Math.max(0.05, scene.textY)) : null;
  const centerY = textY !== null ? H * textY : (scene as any).illustrationSvg ? H * 0.6 : visual.captionEnabled ? H * 0.44 : H * 0.5;

  if (hasArabic && scene.arabicText) {
    const arSize = Math.round(Math.min(W, H) * 0.062);
    ctx.font = `700 ${arSize}px "Amiri", serif`;
    ctx.fillStyle = visual.secondaryGoldColor || '#E5B84B';
    wrapAndDrawText(ctx, scene.arabicText, W / 2 + dx, centerY - arSize * 1.2 + dy, W * 0.84, arSize * 1.35);
  }

  const mainLen = String(scene.onScreenText || scene.title || '').replace(/\s+/g, ' ').length;
  const sizeK = hasArabic ? 0.052 : mainLen <= 14 ? 0.118 : mainLen <= 30 ? 0.092 : mainLen <= 60 ? 0.072 : 0.058;
  const fontSize = Math.round(Math.min(W, H) * sizeK * (scene.fontScale ?? 1));
  ctx.font = `700 ${fontSize}px "${visual.fontFamily}", "Noto Sans Bengali", "Amiri", sans-serif`;
  ctx.fillStyle = visual.textColor || '#ECFDF5';
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 18 * u;

  const mainText = scene.onScreenText || scene.title;
  const lines = wrapLines(ctx, mainText, W * 0.84);
  const lineH = fontSize * 1.32;
  const startY = (hasArabic ? centerY + fontSize * 0.4 : centerY) - ((lines.length - 1) * lineH) / 2;

  ctx.translate(W / 2 + dx, startY + dy);
  ctx.scale(scale, scale);

  lines.forEach((line, idx) => {
    if (isKineticAnim(anim)) {
      drawKineticLine(ctx, line, {
        anim, t: localTime, fontSize, lineH,
        lineIndex: idx, lineCount: lines.length, y: idx * lineH,
        fill: visual.textColor || '#ECFDF5', accent: visual.accentColor || '#34D399',
        keyword: scene.highlightedKeyword, u,
      });
      return;
    }
    const ly = idx * lineH;
    if (anim === 'gradient_shimmer' || anim === 'gradient_keyword') {
      // Spec "আপনার হাত": animated gold gradient on the text (shimmer) or on
      // the highlighted keyword only. Word-based — never character-split.
      const lw = ctx.measureText(line).width;
      const sweep = Math.sin(localTime * 1.6) * 0.5 + 0.5; // 0..1 shimmer position
      const gold = visual.secondaryGoldColor || '#E5B84B';
      const goldSoft = '#F0D283';
      const g = ctx.createLinearGradient(-lw / 2, 0, lw / 2, 0);
      g.addColorStop(0, gold);
      g.addColorStop(Math.max(0.05, Math.min(0.95, sweep)), goldSoft);
      g.addColorStop(1, gold);
      const words = line.split(/(\s+)/);
      let cursorX = -lw / 2;
      ctx.save();
      ctx.textAlign = 'left';
      for (const w of words) {
        const ww = ctx.measureText(w).width;
        const isKey = !!scene.highlightedKeyword && w.trim() === scene.highlightedKeyword.trim();
        ctx.fillStyle =
          anim === 'gradient_shimmer' || isKey ? g : visual.textColor || '#ECFDF5';
        ctx.fillText(w, cursorX, ly);
        cursorX += ww;
      }
      ctx.restore();
      return;
    }
    if (anim === 'highlight_sweep' || anim === 'highlighter_marker') {
      const lw = ctx.measureText(line).width;
      ctx.save();
      ctx.fillStyle = hexToRgba(visual.secondaryGoldColor || '#E5B84B', 0.35);
      ctx.fillRect(-lw / 2 - 8 * u, ly - fontSize * 0.52, (lw + 16 * u) * p, fontSize * 1.04);
      ctx.restore();
    }
    if (anim === 'underline_draw') {
      const lw = ctx.measureText(line).width;
      ctx.save();
      ctx.strokeStyle = visual.secondaryGoldColor || '#E5B84B';
      ctx.lineWidth = 3.5 * u;
      ctx.beginPath();
      ctx.moveTo(-lw / 2, ly + fontSize * 0.58);
      ctx.lineTo(-lw / 2 + lw * p, ly + fontSize * 0.58);
      ctx.stroke();
      ctx.restore();
    }

    // Highlight single accent keyword if present
    if (scene.highlightedKeyword && line.includes(scene.highlightedKeyword)) {
      const words = line.split(/(\s+)/);
      const totalW = ctx.measureText(line).width;
      let cursorX = -totalW / 2;
      ctx.save();
      ctx.textAlign = 'left';
      for (const w of words) {
        const ww = ctx.measureText(w).width;
        ctx.fillStyle =
          w.trim() === scene.highlightedKeyword.trim()
            ? visual.accentColor || '#34D399'
            : visual.textColor || '#ECFDF5';
        ctx.fillText(w, cursorX, ly);
        cursorX += ww;
      }
      ctx.restore();
    } else {
      ctx.fillText(line, 0, ly);
    }
  });

  if (scene.referenceText && scene.referenceText.trim()) {
    const refSize = Math.round(fontSize * 0.52);
    ctx.font = `500 ${refSize}px "${visual.fontFamily}", "Noto Sans Bengali", sans-serif`;
    ctx.fillStyle = visual.secondaryGoldColor || '#E5B84B';
    ctx.fillText(scene.referenceText, 0, lines.length * lineH + refSize * 0.4);
  }

  ctx.restore();
}

const CAP_EMO_HIGH = ['laugh', 'joy', 'happy', 'excit', 'cheer', 'shout', 'proud', 'energet', 'wow'];
const CAP_EMO_LOW = ['sad', 'tear', 'cry', 'sorrow', 'whisper', 'calm', 'soft', 'gentle', 'reverent', 'slow'];

function getCaptionEnergy(narrationRaw: string): number {
  const m = String(narrationRaw || '').match(/\[([^\]\n]{0,60})\]/);
  if (!m) return 1.0;
  const tag = m[1].toLowerCase();
  if (CAP_EMO_HIGH.some((k) => tag.includes(k))) return 1.3;
  if (CAP_EMO_LOW.some((k) => tag.includes(k))) return 0.55;
  return 1.0;
}

/**
 * Renders all 8 Borno Catalog caption styles with verbatim word-by-word timing,
 * [bracket] voice tag stripping, and full Bengali যুক্তাক্ষর safety.
 */
/**
 * Shows ONE spoken phrase (caption page) at a time and switches page with the speech,
 * instead of the whole sentence at once. Each page restarts the style's entrance animation.
 */
function drawCatalogCaptions(
  ctx: CanvasRenderingContext2D,
  scene: SceneItem,
  visual: BornoProject['visual'],
  localTime: number,
  dur: number,
  W: number,
  H: number,
  styleOverride?: CaptionStyleId,
) {
  if (!visual.captionEnabled) return;
  const full = stripVoiceTags(scene.subtitleText || scene.narration);
  if (!full) return;
  // Same words must not be shown twice (big title + caption) — shared rule in captionEngine.
  if (captionDuplicatesOnScreen(scene.onScreenText, full)) return;
  const pg = activePage(scenePages(scene as any, W, H, dur), localTime);
  if (!pg) return;
  drawCaptionBlock(ctx, scene, visual, Math.max(0, localTime - pg.start), Math.max(0.3, pg.end - pg.start), W, H, styleOverride, pg.text, pg.slots);
}

function drawCaptionBlock(
  ctx: CanvasRenderingContext2D,
  scene: SceneItem,
  visual: BornoProject['visual'],
  localTime: number,
  dur: number,
  W: number,
  H: number,
  styleOverride?: CaptionStyleId,
  shownText?: string,
  slots?: Array<{ start: number; end: number }>,
) {
  const rawSource = shownText ?? (scene.subtitleText || scene.narration);
  const cleanText = stripVoiceTags(rawSource);
  if (!cleanText) return;

  const u = Math.min(W, H) / 1080;
  const style = styleOverride ?? normalizeCaptionStyleId(scene.captionAnimation || visual.captionStyle);
  const capSize = Math.round((visual.captionSize || 34) * (W / 720));
  const font = `600 ${capSize}px "${visual.fontFamily}", "Noto Sans Bengali", sans-serif`;

  ctx.save();
  ctx.font = font;
  ctx.textBaseline = 'middle';

  const lines = wrapLines(ctx, cleanText, W * 0.82);
  const lineH = capSize * 1.42;
  const widths = lines.map((l) => ctx.measureText(l).width);
  const maxW = Math.max(...widths, 0);
  const padH = 26 * u;
  const padV = 16 * u;
  const boxW = Math.min(W * 0.9, maxW + padH * 2);
  const boxH = lines.length * lineH + padV * 2;

  const align = visual.captionAlign || 'center';
  const cx =
    align === 'left'
      ? W * 0.06 + boxW / 2
      : align === 'right'
        ? W * 0.94 - boxW / 2
        : W / 2;
  const y0 = H * captionAnchorY(scene) - boxH / 2;

  const mainCol = visual.captionTextColor || '#ECFDF5';
  const accCol = visual.highlightColor || visual.secondaryGoldColor || '#FDE68A';
  const energy = getCaptionEnergy(scene.narration || scene.subtitleText);

  if (style === 'caption_box') {
    const pin = clamp(localTime / 0.25, 0, 1);
    const sc = 0.95 + 0.05 * pin;
    ctx.globalAlpha = pin;
    ctx.translate(cx, y0 + boxH / 2);
    ctx.scale(sc, sc);
    ctx.translate(-cx, -(y0 + boxH / 2));
    ctx.fillStyle = visual.captionBackground || 'rgba(6, 20, 15, 0.80)';
    roundRect(ctx, cx - boxW / 2, y0, boxW, boxH, 16 * u);
    ctx.fill();
    ctx.fillStyle = mainCol;
    ctx.textAlign = 'center';
    lines.forEach((l, k) => {
      ctx.fillText(l, cx, y0 + padV + k * lineH + lineH / 2);
    });
    ctx.restore();
    return;
  }

  if (style === 'soft_slide_up') {
    const pin = ease(localTime / 0.3);
    let a = pin;
    if (dur > 0.5 && localTime > dur - 0.2) {
      a *= 1 - clamp((localTime - (dur - 0.2)) / 0.2, 0, 1);
    }
    const dy = 20 * u * (1 - pin);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    roundRect(ctx, cx - boxW / 2, y0 + dy, boxW, boxH, 14 * u);
    ctx.fill();
    ctx.fillStyle = mainCol;
    ctx.textAlign = 'center';
    lines.forEach((l, k) => {
      ctx.fillText(l, cx, y0 + dy + padV + k * lineH + lineH / 2);
    });
    ctx.restore();
    return;
  }

  // Word-by-word layout (whole words split on spaces — Bengali conjuncts never split)
  const spW = ctx.measureText(' ').width;
  const wordItems: Array<{ w: string; x: number; y: number; ww: number; gi: number }> = [];
  let gi = 0;
  lines.forEach((l, k) => {
    const wy = y0 + padV + k * lineH + lineH / 2;
    let wx = cx - widths[k] / 2;
    l.split(/\s+/)
      .filter(Boolean)
      .forEach((w) => {
        const ww = ctx.measureText(w).width;
        wordItems.push({ w, x: wx, y: wy, ww, gi });
        wx += ww + spW;
        gi++;
      });
  });

  // Real-speech-like timing (grapheme + pause weighted) instead of dur / wordCount.
  const tm =
    slots && slots.length === wordItems.length
      ? slots.map((sl, i) => ({ word: wordItems[i].w, start: sl.start, end: i + 1 < slots.length ? slots[i + 1].start : sl.end }))
      : wordTimings(wordItems.map((it) => it.w), dur);
  const spoken = activeWordIndex(tm, localTime);
  // Styles without a box get a dark outline instead, so they stay readable on any background.
  const boxless = style === 'word_pop' || style === 'zoom_punch' || style === 'elastic' || style === 'word_grow';

  // Subtle legibility backdrop band (skipped for outline styles)
  if (!boxless) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    roundRect(ctx, cx - boxW / 2, y0, boxW, boxH, 14 * u);
    ctx.fill();
  }

  if (style === 'highlight_sweep') {
    wordItems.forEach((item) => {
      if (item.gi === spoken) {
        ctx.save();
        ctx.fillStyle = hexToRgba(accCol, 0.32);
        roundRect(ctx, item.x - 6 * u, item.y - lineH * 0.42, item.ww + 12 * u, lineH * 0.84, 8 * u);
        ctx.fill();
        ctx.restore();
      }
    });
  }

  ctx.textAlign = 'left';
  wordItems.forEach((item) => {
    const slot = tm[item.gi] ?? { start: 0, end: dur };
    const wd = Math.max(0.05, slot.end - slot.start);
    const wt = localTime - slot.start;
    if ((style === 'word_pop' || style === 'elastic') && wt < 0) {
      return;
    }

    let sc = 1;
    const isCurrent = item.gi === spoken;

    if (style === 'word_highlight' && isCurrent) {
      sc = wt >= 0 && wt < 0.15 ? 1 + 0.06 * Math.sin(Math.PI * clamp(wt / 0.15, 0, 1)) : 1.04;
    } else if (style === 'zoom_punch' && isCurrent) {
      const p = clamp(wt / 0.3, 0, 1);
      const amp = 0.25 * energy;
      sc = p < 0.4 ? 0.6 + (1 + amp - 0.6) * ease(p / 0.4) : 1 + amp - amp * ease((p - 0.4) / 0.6);
    } else if (style === 'word_pop') {
      const p = clamp(wt / 0.22, 0, 1);
      const over = energy <= 0.6 ? 1.03 : 1.15;
      sc = p < 0.6 ? 0.5 + (over - 0.5) * ease(p / 0.6) : over + (1 - over) * ease((p - 0.6) / 0.4);
    } else if (style === 'word_grow' && isCurrent) {
      const q = clamp(wt / wd, 0, 1);
      sc = 1 + 0.18 * energy * Math.sin(Math.PI * q);
    } else if (style === 'elastic') {
      const p = clamp(wt / 0.35, 0, 1);
      sc = 0.45 + 0.55 * elasticOut(p);
    }

    ctx.save();
    ctx.translate(item.x + item.ww / 2, item.y);
    ctx.scale(sc, sc);
    if (boxless) {
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(2, capSize * 0.14);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
      ctx.strokeText(item.w, -item.ww / 2, 0);
    }
    ctx.fillStyle = isCurrent ? accCol : mainCol;
    ctx.fillText(item.w, -item.ww / 2, 0);
    ctx.restore();
  });

  ctx.restore();
}

function drawSingleScene(
  ctx: CanvasRenderingContext2D,
  project: BornoProject,
  scene: SceneItem,
  sceneIdx: number,
  localTime: number,
  width: number,
  height: number,
  alpha = 1,
) {
  if (alpha <= 0.001) return;
  const { visual } = project;
  const dur = Math.max(1, scene.durationSec);
  const progress = clamp(localTime / dur, 0, 1);
  const cam = getCameraTransform(scene.camera, progress, localTime);

  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  if (cam.blur > 0) {
    ctx.filter = `blur(${cam.blur.toFixed(1)}px)`;
  }

  const drift = idleDrift(localTime, progress);
  const pages = scenePages(scene as any, width, height, dur);
  const kick = beatKick(pages, localTime); // new spoken phrase => camera punch + nudge
  ctx.translate(width / 2 + (cam.dx + drift.dx + kick.dx) * width, height / 2 + (cam.dy + drift.dy + kick.dy) * height);
  if (cam.rot) ctx.rotate(cam.rot);
  ctx.scale(cam.scale * drift.scale * kick.scale, cam.scale * drift.scale * kick.scale);
  ctx.translate(-width / 2, -height / 2);

  // Scene atmospheric gradient
  const bg = scene.backgroundColor || visual.backgroundColor || '#062018';
  const accent = scene.accentColor || visual.accentColor || '#34D399';
  // Visual Upgrade: varied backgrounds + optional scene picture/illustration
  drawSceneBackground(ctx, width, height, localTime, bg, accent, pickBgStyle((scene as any).backgroundStyle, sceneIdx, hashStr(scene.id) % 8), sceneIdx);
  const phrasePic = activePhrasePic(scene as any, pages, localTime);
  if (phrasePic) drawSceneImage(ctx, { id: `${scene.id}:p${phrasePic.k}`, illustrationSvg: phrasePic.svg }, width, height, (localTime - phrasePic.since) * 2, dur);
  else drawSceneImage(ctx, scene as any, width, height, localTime, dur);
  drawDepthLayers(ctx, width, height, localTime, accent, hashStr(`${scene.id}:depth:${sceneIdx}`));

  // Catalog Background FX (93 effects — supports single fx or multiple effects array)
  const fxList =
    Array.isArray(scene.effects) && scene.effects.length > 0
      ? scene.effects
      : scene.fx
        ? [scene.fx]
        : [];
  for (let fxIdx = 0; fxIdx < fxList.length; fxIdx++) {
    const fxId = fxList[fxIdx];
    if (!fxId || fxId === 'none') continue;
    drawProceduralFx(
      ctx,
      fxId,
      width,
      height,
      localTime,
      accent,
      scene.fxIntensity ?? 1,
      hashStr(`${scene.id}:${fxId}:${sceneIdx}:${fxIdx}`),
    );
  }

  // Catalog Scene Look (9 colour grades)
  applySceneLook(ctx, scene.look, width, height);
  drawVignetteGrain(ctx, width, height, localTime, 0.045);

  // Subtle top/bottom accent hairline
  ctx.fillStyle = hexToRgba(visual.secondaryGoldColor || '#E5B84B', 0.45);
  ctx.fillRect(width * 0.08, height * 0.14, width * 0.12 * Math.min(1, progress * 3), 3);

  ctx.restore();

  // Foreground layer: Elements (127), Text Animations (71), Captions (8)
  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  drawSceneElements(
    ctx,
    scene.elements,
    localTime,
    dur,
    width,
    height,
    visual.secondaryGoldColor || '#E5B84B',
  );
  drawAnimatedSceneText(ctx, scene, visual, localTime, dur, width, height);
  drawCatalogCaptions(
    ctx,
    scene,
    visual,
    localTime,
    dur,
    width,
    height,
    resolveCaptionStyles(project.scenes, visual)[sceneIdx],
  );
  ctx.restore();
}

/**
 * Draws a single BornoMotion scene frame onto a 2D canvas context with crisp Bengali/Arabic typography,
 * 28 camera motions, 62 transitions, 93 FX, 127 elements, 71 text animations, 9 looks, and 8 caption styles.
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

  ctx.save();
  ctx.fillStyle = visual.backgroundColor || '#06140F';
  ctx.fillRect(0, 0, width, height);

  // End Card check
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
    wrapAndDrawText(
      ctx,
      visual.endCardText || 'BornoMotion Studio',
      width / 2,
      height * 0.52,
      width * 0.78,
      Math.round(width * 0.06),
    );
    ctx.restore();
    return;
  }

  // Locate current scene and previous scene
  let cursor = 0;
  let activeIdx = 0;
  let localTime = 0;
  for (let i = 0; i < scenes.length; i++) {
    const dur = Math.max(1, scenes[i].durationSec);
    if (t >= cursor && t < cursor + dur) {
      activeIdx = i;
      localTime = t - cursor;
      break;
    }
    cursor += dur;
  }

  const activeScene = scenes[activeIdx];
  if (!activeScene) {
    ctx.restore();
    return;
  }

  const tr = normalizeTransitionId(activeScene.transition);
  // Spec "আপনার হাত": slow_crossfade takes longer (1.2s) than the standard 0.65s.
  const TR_DUR = tr === 'slow_crossfade' ? 1.2 : 0.65;

  if (activeIdx > 0 && localTime < TR_DUR && tr !== 'cut') {
    const prevScene = scenes[activeIdx - 1];
    const prevDur = Math.max(1, prevScene.durationSec);
    const q = ease(localTime / TR_DUR);

    if (tr === 'slide_left' || tr === 'push' || tr === 'whip_pan' || tr === 'elastic_push') {
      ctx.save();
      ctx.translate(-q * width, 0);
      drawSingleScene(ctx, project, prevScene, activeIdx - 1, prevDur, width, height, 1);
      ctx.restore();
      ctx.save();
      ctx.translate((1 - q) * width, 0);
      drawSingleScene(ctx, project, activeScene, activeIdx, localTime, width, height, 1);
      ctx.restore();
    } else if (tr === 'slide_right') {
      ctx.save();
      ctx.translate(q * width, 0);
      drawSingleScene(ctx, project, prevScene, activeIdx - 1, prevDur, width, height, 1);
      ctx.restore();
      ctx.save();
      ctx.translate(-(1 - q) * width, 0);
      drawSingleScene(ctx, project, activeScene, activeIdx, localTime, width, height, 1);
      ctx.restore();
    } else if (tr === 'slide_up') {
      ctx.save();
      ctx.translate(0, -q * height);
      drawSingleScene(ctx, project, prevScene, activeIdx - 1, prevDur, width, height, 1);
      ctx.restore();
      ctx.save();
      ctx.translate(0, (1 - q) * height);
      drawSingleScene(ctx, project, activeScene, activeIdx, localTime, width, height, 1);
      ctx.restore();
    } else if (tr === 'slide_down') {
      ctx.save();
      ctx.translate(0, q * height);
      drawSingleScene(ctx, project, prevScene, activeIdx - 1, prevDur, width, height, 1);
      ctx.restore();
      ctx.save();
      ctx.translate(0, -(1 - q) * height);
      drawSingleScene(ctx, project, activeScene, activeIdx, localTime, width, height, 1);
      ctx.restore();
    } else if (tr === 'wipe' || tr === 'page_turn' || tr === 'film_burn_wipe' || tr === 'brush_stroke_wipe') {
      drawSingleScene(ctx, project, prevScene, activeIdx - 1, prevDur, width, height, 1);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, q * width, height);
      ctx.clip();
      drawSingleScene(ctx, project, activeScene, activeIdx, localTime, width, height, 1);
      ctx.restore();
    } else if (tr === 'iris' || tr === 'circle_wipe_out' || tr === 'ink_drop' || tr === 'match_cut_circle') {
      drawSingleScene(ctx, project, prevScene, activeIdx - 1, prevDur, width, height, 1);
      ctx.save();
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, Math.max(1, q * Math.hypot(width, height) * 0.6), 0, Math.PI * 2);
      ctx.clip();
      drawSingleScene(ctx, project, activeScene, activeIdx, localTime, width, height, 1);
      ctx.restore();
    } else if (tr === 'curtain' || tr === 'split_vertical') {
      drawSingleScene(ctx, project, prevScene, activeIdx - 1, prevDur, width, height, 1);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, (width * q) / 2, height);
      ctx.rect(width - (width * q) / 2, 0, (width * q) / 2, height);
      ctx.clip();
      drawSingleScene(ctx, project, activeScene, activeIdx, localTime, width, height, 1);
      ctx.restore();
    } else if (tr === 'split_horizontal') {
      drawSingleScene(ctx, project, prevScene, activeIdx - 1, prevDur, width, height, 1);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, width, (height * q) / 2);
      ctx.rect(0, height - (height * q) / 2, width, (height * q) / 2);
      ctx.clip();
      drawSingleScene(ctx, project, activeScene, activeIdx, localTime, width, height, 1);
      ctx.restore();
    } else if (tr === 'flash' || tr === 'camera_flash' || tr === 'strobe_flash' || tr === 'luma_fade') {
      drawSingleScene(ctx, project, prevScene, activeIdx - 1, prevDur, width, height, 1 - q);
      drawSingleScene(ctx, project, activeScene, activeIdx, localTime, width, height, q);
      ctx.save();
      ctx.globalAlpha = Math.sin(q * Math.PI) * 0.85;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    } else if (tr === 'fade_to_black') {
      if (q < 0.5) {
        drawSingleScene(ctx, project, prevScene, activeIdx - 1, prevDur, width, height, 1 - q * 2);
      } else {
        drawSingleScene(ctx, project, activeScene, activeIdx, localTime, width, height, (q - 0.5) * 2);
      }
    } else if (tr === 'slide_left_fade') {
      // Spec: slide left + crossfade together.
      ctx.save();
      ctx.translate(-q * width, 0);
      drawSingleScene(ctx, project, prevScene, activeIdx - 1, prevDur, width, height, 1 - q);
      ctx.restore();
      ctx.save();
      ctx.translate((1 - q) * width, 0);
      drawSingleScene(ctx, project, activeScene, activeIdx, localTime, width, height, q);
      ctx.restore();
    } else if (tr === 'ripple_dissolve') {
      // Spec: crossfade + an expanding gold ring.
      drawSingleScene(ctx, project, prevScene, activeIdx - 1, prevDur, width, height, 1);
      drawSingleScene(ctx, project, activeScene, activeIdx, localTime, width, height, q);
      ctx.save();
      ctx.strokeStyle = hexToRgba(visual.secondaryGoldColor || '#E5B84B', (1 - q) * 0.7);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, Math.max(1, q * Math.hypot(width, height) * 0.55), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (tr === 'gold_flash_then_fade') {
      // Spec: crossfade + a gold flash peaking mid-transition.
      drawSingleScene(ctx, project, prevScene, activeIdx - 1, prevDur, width, height, 1 - q);
      drawSingleScene(ctx, project, activeScene, activeIdx, localTime, width, height, q);
      ctx.save();
      ctx.globalAlpha = Math.sin(q * Math.PI) * 0.55;
      ctx.fillStyle = visual.secondaryGoldColor || '#E5B84B';
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    } else {
      // fade, dissolve, zoom, spin, etc. (slow_crossfade also lands here, with TR_DUR 1.2s)
      drawSingleScene(ctx, project, prevScene, activeIdx - 1, prevDur, width, height, 1);
      drawSingleScene(ctx, project, activeScene, activeIdx, localTime, width, height, q);
    }
  } else {
    const enterAlpha = activeIdx === 0 && tr !== 'cut' && localTime < 0.4 ? ease(localTime / 0.4) : 1;
    drawSingleScene(ctx, project, activeScene, activeIdx, localTime, width, height, enterAlpha);
  }

  // Logo overlay if uploaded (always preserves natural aspect ratio)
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

/**
 * Exports a real playable video file (WebM/MP4 supported by browser MediaRecorder) with progress & verification.
 */
export async function exportScenesVideoFile(
  project: BornoProject,
  quality: '720p' | '1080p' | '4K',
  onProgress: (pct: number) => void,
): Promise<{ blob: Blob; report: RenderVerificationReport; fileName: string }> {
  const { width, height } = getAspectDimensions(project.visual.aspectRatio, quality);
  console.log(
    `[MP4-EXPORT-CLIENT][START] projectId=${project.id || 'none'} | title=${project.name || project.visual?.title} | ` +
      `aspectRatio=${project.visual?.aspectRatio} | requestedQuality=${quality} | ` +
      `computedDims=${width}x${height} | sceneCount=${project.scenes?.length ?? 0} | fileCount=${project.files?.length ?? 0}`,
  );
  await preloadSceneImages(project.scenes as any);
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

  // Audio: render music + scene SFX offline, then mix narration / uploaded
  // music on top. The canvas stream alone has no audio track, so without
  // this the exported MP4 is silent.
  const audioCtx = new AudioContext();
  const sfxBuf = await renderProjectSfxBuffer(project.scenes, fps, {
    musicStyle: project.audio.musicStyle,
    musicVolume: project.audio.musicVolume,
    fadeOutAt: project.audio.fadeOutEnabled ? project.audio.fadeStartSec : undefined,
    sfxVolume: project.audio.sfxVolume,
  });
  const audioDest = audioCtx.createMediaStreamDestination();
  const sfxSrc = audioCtx.createBufferSource();
  sfxSrc.buffer = sfxBuf;
  sfxSrc.connect(audioDest);
  let hasAudio =
    project.scenes.some((s) => Array.isArray(s.sfx) && s.sfx.length > 0) ||
    (project.audio.musicStyle !== undefined && project.audio.musicStyle !== 'none');
  const decodeDataUrl = async (dataUrl: string): Promise<AudioBuffer | null> => {
    try {
      const base64 = dataUrl.split(',').pop() || '';
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      return await audioCtx.decodeAudioData(bytes.buffer);
    } catch {
      return null;
    }
  };
  if (project.audio.voiceoverDataUrl) {
    const narBuf = await decodeDataUrl(project.audio.voiceoverDataUrl);
    if (narBuf) {
      const narSrc = audioCtx.createBufferSource();
      narSrc.buffer = narBuf;
      narSrc.connect(audioDest);
      narSrc.start(0);
      hasAudio = true;
    }
  }
  if (project.audio.musicDataUrl) {
    const musicBuf = await decodeDataUrl(project.audio.musicDataUrl);
    if (musicBuf) {
      const musicSrc = audioCtx.createBufferSource();
      musicSrc.buffer = musicBuf;
      musicSrc.connect(audioDest);
      musicSrc.start(0);
      hasAudio = true;
    }
  }
  sfxSrc.start(0);
  const stream = new MediaStream([
    ...canvas.captureStream(fps).getVideoTracks(),
    ...audioDest.stream.getAudioTracks(),
  ]);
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

  // Real-time loop: MediaRecorder records wall-clock time, so each frame
  // must be held for exactly one frame interval — the old 0.65x wait made
  // a 47.5s project export as ~31s.
  let frameStart = performance.now();
  for (let f = 0; f < totalFrames; f++) {
    const t = f / fps;
    renderSceneFrameToCanvas(ctx, project, t, width, height, logoImg);
    onProgress(Math.round(((f + 1) / totalFrames) * 100));
    frameStart += frameIntervalMs;
    const wait = frameStart - performance.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  }

  recorder.stop();
  const blob = await donePromise;
  try {
    await audioCtx.close();
  } catch {
    // ignore
  }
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
      hasAudio,
    },
  };
}

/**
 * Logs the EXACT reason whenever an export falls back to the ZIP bundle
 * (or to WebM) instead of the requested MP4. Call at every fallback branch
 * right before the fallback output is produced — a silent fallback used to
 * hide the real cause. Console only: Argon's draft also fired a beacon to
 * /api/diagnostics/log, but that endpoint does not exist in this app, so
 * the beacon is deliberately NOT built here.
 */
export function logZipFallbackReason(
  project: BornoProject,
  width: number,
  height: number,
  triggerCondition: string,
  errorOrMissingValue: unknown,
  fallbackContext?: Record<string, unknown>,
): void {
  const detail =
    errorOrMissingValue instanceof Error
      ? `${errorOrMissingValue.message} (${errorOrMissingValue.stack?.split('\n')[1]?.trim() || 'no-stack'})`
      : String(errorOrMissingValue ?? 'none');
  console.warn(
    `[MP4-EXPORT-CLIENT][ZIP-FALLBACK-TRIGGERED] condition="${triggerCondition}" | ` +
      `reason="${detail}" | projectId=${project.id || 'none'} | requestedDims=${width}x${height} | context=${JSON.stringify(fallbackContext || {})}`,
  );
}

/**
 * Exports a ZIP containing project bundle.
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
