// src/utils/sceneBeats.ts — "a new frame on every spoken phrase".
// A beat = the start of a caption page (a short spoken phrase). On every beat the renderer:
//   1) changes the caption (caption page),  2) kicks the camera (punch-in + sideways nudge),
//   3) swaps the hero picture when the new phrase is about something else (scene.phrasePics[k]).
// Pure, deterministic, no DOM: the same function drives preview, export and tests.
import { captionPages, activePage, type CaptionPage } from './speechTiming.ts';

export interface BeatSceneLike {
  id?: string;
  narration?: string;
  subtitleText?: string;
  durationSec?: number;
  imageDataUrl?: string;
  phrasePics?: Array<string | null>;
}

/** Same page size everywhere (captions, picture beats, ASS) so page k always means the same words. */
export const CAPTION_MAX_WORDS = 5;
export const captionMaxWords = (_W?: number, _H?: number) => CAPTION_MAX_WORDS;

const cache = new Map<string, CaptionPage[]>();
export function scenePages(scene: BeatSceneLike, W = 1080, H = 1920, dur?: number): CaptionPage[] {
  const text = String(scene.subtitleText || scene.narration || '');
  const d = Math.max(1, Number(dur ?? scene.durationSec) || 1);
  const mw = captionMaxWords(W, H);
  const key = `${mw}|${d.toFixed(2)}|${text}`;
  let hit = cache.get(key);
  if (!hit) {
    hit = captionPages(text, d, { maxWords: mw });
    if (cache.size > 400) cache.clear();
    cache.set(key, hit);
  }
  return hit;
}

/** Camera kick that decays within 0.45 s of every phrase start (not on the first phrase: the scene enter handles that). */
export function beatKick(pages: CaptionPage[], t: number): { scale: number; dx: number; dy: number } {
  if (pages.length < 2) return { scale: 1, dx: 0, dy: 0 };
  const pg = activePage(pages, t);
  if (!pg || pg.index === 0) return { scale: 1, dx: 0, dy: 0 };
  const age = t - pg.start;
  if (age < 0 || age > 0.45) return { scale: 1, dx: 0, dy: 0 };
  const k = Math.pow(1 - age / 0.45, 2);
  const dir = pg.index % 2 ? 1 : -1;
  return { scale: 1 + 0.045 * k, dx: dir * 0.008 * k, dy: -0.004 * k };
}

/** Which phrase picture is showing now: the latest non-null phrasePics[k] with k <= active page. */
export function activePhrasePic(scene: BeatSceneLike, pages: CaptionPage[], t: number): { k: number; since: number; svg: string } | null {
  const pics = scene.phrasePics;
  if (!pics || !pics.length || scene.imageDataUrl || !pages.length) return null;
  const pg = activePage(pages, t);
  if (!pg) return null;
  for (let k = Math.min(pg.index, pics.length - 1); k >= 0; k--) {
    const svg = pics[k];
    if (svg) return { k, since: pages[k]?.start ?? 0, svg };
  }
  return null;
}
