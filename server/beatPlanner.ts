// server/beatPlanner.ts — gives each spoken phrase its own picture when the phrase is about something new.
// scene.phrasePics[k] is aligned with caption page k (src/utils/speechTiming.ts). null = keep the previous picture.
import { captionPages } from '../src/utils/speechTiming.ts';
import { matchSubject, subjectSvg } from './subjectVisuals.ts';

export function planPhrasePictures<S extends Record<string, any>>(scenes: S[]): S[] {
  return scenes.map((s) => {
    const text = String(s.subtitleText || s.narration || '');
    const pages = captionPages(text, Math.max(1, Number(s.durationSec) || 4), { maxWords: 5 });
    if (pages.length < 2 || s.imageDataUrl) return s;
    let currentKey = matchSubject([s.narration, s.visualConcept].filter(Boolean).join(' '));
    const used = new Set<string>(currentKey ? [currentKey] : []);
    const pics: Array<string | null> = pages.map((p, k) => {
      if (k === 0) return null;
      const key = matchSubject(p.text);
      if (!key || key === currentKey || used.has(key)) return null;
      currentKey = key; used.add(key);
      return subjectSvg(key);
    });
    return pics.some(Boolean) ? { ...s, phrasePics: pics } : s;
  });
}
