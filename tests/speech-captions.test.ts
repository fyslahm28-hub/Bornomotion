import test from 'node:test';
import assert from 'node:assert/strict';
import { syllables, pauseAfter, naturalSpeechSec, wordTimeline, captionPages, activePage, splitPhrases } from '../src/utils/speechTiming.ts';
import { wordTimings, buildCaptionAssDialogue } from '../src/utils/captionEngine.ts';
import { scenePages, beatKick, activePhrasePic } from '../src/utils/sceneBeats.ts';

const LINE = 'রাহাত রিকশায় উঠে বলল, মামা, সোজা যান। কিন্তু রিকশাওয়ালা হেসে বলল, ভাই, এই রাস্তা তো বন্ধ আজকে!';

test('syllables: short word = 1, long Bengali word has several', () => {
  assert.equal(syllables('সে'), 1);
  assert.ok(syllables('প্রতিক্রিয়া') >= 4);
  assert.equal(syllables('hello'), 2);
});
test('pauses: danda > comma > none', () => {
  assert.ok(pauseAfter('শেষ।') > pauseAfter('বলল,') && pauseAfter('বলল,') > pauseAfter('শব্দ'));
});
test('natural speech time of a line is human (not dur / words)', () => {
  const n = naturalSpeechSec('রাহাত রিকশায় উঠে বলল, মামা, সোজা যান।');
  assert.ok(n > 2.5 && n < 5.5, String(n));
});
test('speech is not stretched to fill a long silent scene, and compresses into a short one', () => {
  const w = LINE.split(' ');
  assert.ok(wordTimeline(w, 30).at(-1)!.end < 10);
  assert.ok(wordTimeline(w, 4).at(-1)!.end <= 4);
});
test('captionPages: ≤5 words each, ordered, cover the whole line, break at punctuation', () => {
  const pages = captionPages(LINE, 9, { maxWords: 5 });
  assert.ok(pages.length >= 3);
  assert.equal(pages.map((p) => p.text).join(' '), LINE);
  pages.forEach((p, i) => { assert.ok(p.words.length <= 5 && p.words.length >= 1); if (i) assert.ok(p.start >= pages[i - 1].start); });
  assert.equal(pages[0].start, 0);
  assert.equal(pages.at(-1)!.end, 9);
  assert.ok(pages.some((p) => /[।,!]$/.test(p.text)), 'pages end at punctuation');
  assert.ok(!pages.some((p, i) => i > 0 && p.words.length === 1), 'no one-word orphan pages');
});
test('captionPages: deterministic, empty-safe, tags stripped', () => {
  assert.deepEqual(captionPages('', 5), []);
  assert.equal(captionPages('[laugh] এক দুই', 3)[0].text, 'এক দুই');
  assert.deepEqual(captionPages(LINE, 9), captionPages(LINE, 9));
});
test('activePage follows time', () => {
  const pages = captionPages(LINE, 9);
  assert.equal(activePage(pages, 0)!.index, 0);
  assert.equal(activePage(pages, 99)!.index, pages.length - 1);
});
test('wordTimings (used by browser + server renderers) is contiguous and inside the scene', () => {
  const t = wordTimings('আমি, অন্তর্নিহিত সৌন্দর্য দেখি।', 6);
  for (let i = 1; i < t.length; i++) assert.ok(Math.abs(t[i].start - t[i - 1].end) < 1e-9);
  assert.ok(t.at(-1)!.end <= 6);
});
test('ASS: explicit page timings are used', () => {
  const line = buildCaptionAssDialogue({ start: '0:00:00.00', end: '0:00:02.00', style: 'word_pop', text: 'এক দুই', durSec: 2, width: 1080, height: 1920, marginV: 200, timings: [{ word: 'এক', start: 0.1, end: 0.6 }, { word: 'দুই', start: 0.6, end: 1.2 }] });
  assert.ok(line && line.includes('\\t(100,') && line.includes('\\t(600,'), String(line));
});
test('beats: camera kick only after the first phrase and decays', () => {
  const pages = scenePages({ narration: LINE, durationSec: 9 }, 1080, 1920);
  assert.equal(beatKick(pages, 0.2).scale, 1);
  const p1 = pages[1].start;
  assert.ok(beatKick(pages, p1 + 0.02).scale > 1.03);
  assert.equal(beatKick(pages, p1 + 0.6).scale, 1);
});
test('beats: phrase picture is the latest non-null one up to the active page', () => {
  const sc = { narration: LINE, durationSec: 9, phrasePics: [null, '<svg/>A', null, '<svg/>B'] as Array<string | null> };
  const pages = scenePages(sc, 1080, 1920);
  assert.equal(activePhrasePic(sc, pages, 0.1), null);
  assert.equal(activePhrasePic(sc, pages, pages[2].start + 0.1)!.svg, '<svg/>A');
  assert.equal(activePhrasePic(sc, pages, 8.9)!.k, Math.min(3, pages.length - 1) === 3 ? 3 : 1);
  assert.equal(activePhrasePic({ ...sc, imageDataUrl: 'data:image/png;base64,AA==' }, pages, 5), null);
});
test('splitPhrases handles a long sentence without comma', () => {
  const g = splitPhrases('এক দুই তিন চার পাঁচ ছয় সাত আট নয় দশ', 5);
  assert.deepEqual(g.map((x) => x.length), [5, 5]);
});
