// server/qualityGate.ts — deterministic quality score for a finished scene list. No model calls. Attach to the plan, show it, gate CI on it.
import { findAdviceMode } from './executionGuard.ts';
import { echoesCaption } from './screenText.ts';

export interface GateScene {
  id?: string; title?: string; narration?: string; onScreenText?: string; subtitleText?: string; durationSec?: number;
  illustrationSvg?: string; imageDataUrl?: string; elements?: Array<{ type?: string }>;
  textAnimation?: string; camera?: string; transition?: string; backgroundStyle?: string; artSource?: string;
}
export interface GateIssue { code: string; severity: 'high' | 'medium' | 'low'; message: string; penalty: number; }
export interface QualityReport {
  score: number; grade: 'A' | 'B' | 'C' | 'D'; issues: GateIssue[];
  metrics: { scenes: number; avgDurationSec: number; maxDurationSec: number; uniquePictures: number; uniqueElements: number; uniqueTextAnims: number; uniqueCameras: number; textRepeatsCaption: number; titleRepeatsCaption: number; repeatedOnScreen: number; emptyScenes: number; aiPictures: number };
}

const norm = (s = '') => s.toLowerCase().replace(/[\s\p{P}]+/gu, ' ').trim();
const wset = (s: string) => new Set(norm(s).split(' ').filter(Boolean));
function overlap(a: string, b: string) { const A = wset(a), B = wset(b); if (!A.size || !B.size) return 0; let n = 0; A.forEach((w) => B.has(w) && n++); return n / Math.min(A.size, B.size); }
const hash = (s = '') => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return String(h); };
const uniq = (xs: string[]) => new Set(xs.filter(Boolean)).size;

export function scoreScenes(scenes: GateScene[], opts: { scriptUnits?: number; summary?: string; skillReason?: string; targetDurationSec?: number; endCardSec?: number } = {}): QualityReport {
  const n = scenes.length, issues: GateIssue[] = [];
  const add = (code: string, severity: GateIssue['severity'], message: string, penalty: number) => issues.push({ code, severity, message, penalty });
  const durs = scenes.map((s) => Number(s.durationSec) || 0), total = durs.reduce((a, b) => a + b, 0);
  const avg = n ? total / n : 0, max = Math.max(0, ...durs);
  const pics = scenes.map((s) => (s.illustrationSvg ? hash(s.illustrationSvg) : s.imageDataUrl ? hash(s.imageDataUrl.slice(-200)) : ''));
  const els = scenes.map((s) => s.elements?.[0]?.type || '');
  const empty = scenes.filter((s) => !s.illustrationSvg && !s.imageDataUrl && !(s.elements && s.elements.length)).length;
  // "Repeats the caption" = a contiguous copy of it (see screenText.echoesCaption).
  // A short key phrase picked out of the sentence is deliberate emphasis, not a repeat.
  const dupText = scenes.filter((s) => s.onScreenText && (s.subtitleText || s.narration) && echoesCaption(s.onScreenText, s.subtitleText || s.narration || '')).length;
  const titleEchoes = scenes.filter((s) => s.title && (s.subtitleText || s.narration) && echoesCaption(s.title, s.subtitleText || s.narration || '')).length;

  if (n === 0) add('no_scenes', 'high', 'No scenes were produced.', 100);
  if (opts.scriptUnits && n < Math.ceil(opts.scriptUnits * 0.8)) add('collapsed', 'high', `Only ${n} scenes for ${opts.scriptUnits} script lines (story was squeezed into too few scenes).`, 25);
  else if (n > 0 && avg > 9) add('scenes_too_long', 'high', `Average scene is ${avg.toFixed(1)}s; one picture stays on screen too long.`, 20);
  if (max > 14) add('very_long_scene', 'medium', `Longest scene is ${max.toFixed(1)}s.`, 12);
  if (n > 2 && uniq(pics) / n < 0.7) add('repeated_pictures', 'high', 'Many scenes share the same picture.', 15);
  if (n > 2 && uniq(els) / n < 0.5) add('repeated_elements', 'medium', 'Scene icons are too repetitive.', 8);
  if (n > 3 && uniq(scenes.map((s) => s.textAnimation || '')) / n < 0.34) add('flat_text_motion', 'medium', 'Text animation is the same in most scenes.', 8);
  if (n > 3 && uniq(scenes.map((s) => s.camera || '')) / n < 0.34) add('flat_camera', 'low', 'Camera move is the same in most scenes.', 6);
  if (n > 2 && dupText / n > 0.6) add('text_repeats_caption', 'medium', 'On-screen text repeats the caption in most scenes (text appears twice).', 8);
  if (empty > 0) add('empty_scenes', 'high', `${empty} scene(s) have no picture and no icon.`, Math.min(20, empty * 10));
  if (n > 0 && Math.min(...durs) < 1.5) add('too_short_scene', 'low', 'Some scenes are shorter than 1.5s.', 5);
  // Total length vs requested length: without this, a 60s video for a 30s
  // request scored 100/100. The delivered video is scenes + end card, so
  // the check compares the FULL length against whatever duration the user
  // asked for (any seconds/minutes — never a hardcoded number).
  // Tolerance matches the QA timing check.
  if (opts.targetDurationSec && opts.targetDurationSec > 0 && n > 0) {
    const videoTotal = total + (opts.endCardSec || 0);
    const gap = Math.abs(videoTotal - opts.targetDurationSec);
    const tolerance = Math.max(3, opts.targetDurationSec * 0.15);
    if (gap > tolerance) {
      add(
        'duration_mismatch',
        'medium',
        `Video is ${videoTotal.toFixed(0)}s but the requested length is ${opts.targetDurationSec}s.`,
        12,
      );
    }
  }
  const normTitle = (t = '') => t.trim().replace(/\s+/g, ' ').toLowerCase();
  const titleCounts = new Map<string, number>();
  for (const s of scenes) {
    const t = normTitle(s.title || '');
    if (t) titleCounts.set(t, (titleCounts.get(t) || 0) + 1);
  }
  const repeatedTitles = [...titleCounts.entries()].filter(([, c]) => c > 1);
  if (repeatedTitles.length) {
    add(
      'repeated_titles',
      'medium',
      `${repeatedTitles.length} title(s) repeat across the video (e.g. "${repeatedTitles[0][0]}" × ${repeatedTitles[0][1]}).`,
      Math.min(20, repeatedTitles.length * 6),
    );
  }
  // Same big on-screen text on more than one scene (live: end card repeated on scenes 18-21).
  const screenCounts = new Map<string, number>();
  for (const s of scenes) {
    const k = norm(s.onScreenText || '');
    if (k) screenCounts.set(k, (screenCounts.get(k) || 0) + 1);
  }
  const repeatedScreen = [...screenCounts.entries()].filter(([, c]) => c > 1);
  if (repeatedScreen.length) {
    const extra = repeatedScreen.reduce((a, [, c]) => a + (c - 1), 0);
    add('repeated_onscreen_text', 'medium', `${extra} scene(s) show the same big on-screen text as an earlier scene (e.g. "${repeatedScreen[0][0].slice(0, 40)}" × ${repeatedScreen[0][1]}).`, Math.min(20, extra * 5));
  }
  if (n > 3 && titleEchoes / n > 0.4) add('title_repeats_caption', 'medium', `Scene title is a copy of the caption in ${titleEchoes} of ${n} scenes (same words twice).`, 8);
  const advice = findAdviceMode({ summary: opts.summary, skillReason: opts.skillReason, scenes: scenes as any });
  if (advice.length) add('advice_mode', 'high', `Agent wrote advice instead of video content (${advice.slice(0, 3).join(', ')}).`, 40);

  const score = Math.max(0, 100 - issues.reduce((a, i) => a + i.penalty, 0));
  return { score, grade: score >= 85 ? 'A' : score >= 70 ? 'B' : score >= 55 ? 'C' : 'D', issues,
    metrics: { scenes: n, avgDurationSec: +avg.toFixed(2), maxDurationSec: +max.toFixed(2), uniquePictures: uniq(pics), uniqueElements: uniq(els), uniqueTextAnims: uniq(scenes.map((s) => s.textAnimation || '')), uniqueCameras: uniq(scenes.map((s) => s.camera || '')), textRepeatsCaption: dupText, titleRepeatsCaption: titleEchoes, repeatedOnScreen: repeatedScreen.length, emptyScenes: empty, aiPictures: scenes.filter((s) => s.artSource === 'ai').length } };
}
