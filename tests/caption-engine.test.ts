import test from 'node:test';
import assert from 'node:assert/strict';
import {
  activeWordIndex,
  buildCaptionAssDialogue,
  captionDuplicatesOnScreen,
  captionMood,
  captionWords,
  resolveCaptionStyles,
  wordTimings,
} from '../src/utils/captionEngine.ts';

const mk = (n: number, extra: Record<string, unknown> = {}) =>
  Array.from({ length: n }, (_, i) => ({ narration: `সিন ${i} এর সাধারণ একটি বাক্য এখানে`, ...extra }));

test('wordTimings: contiguous, ordered, inside the scene, long words get more time', () => {
  const t = wordTimings('আমি, অন্তর্নিহিত সৌন্দর্য দেখি।', 6);
  assert.equal(t.length, 4);
  for (let i = 1; i < t.length; i++) assert.ok(Math.abs(t[i].start - t[i - 1].end) < 1e-9);
  assert.ok(t[0].start >= 0 && t[t.length - 1].end <= 6);
  assert.ok(t[1].end - t[1].start > t[0].end - t[0].start, 'longer word must get a longer slot');
});

test('wordTimings: empty text and tiny durations do not throw or go NaN', () => {
  assert.deepEqual(wordTimings('', 3), []);
  const t = wordTimings('এক দুই', 0.01);
  assert.ok(t.every((x) => Number.isFinite(x.start) && Number.isFinite(x.end) && x.end > x.start));
});

test('activeWordIndex: first word active at t=0, last word after the end', () => {
  const t = wordTimings('এক দুই তিন', 3);
  assert.equal(activeWordIndex(t, 0), 0);
  assert.equal(activeWordIndex(t, 99), 2);
});

test('captionMood reads voice tags, punctuation and length', () => {
  assert.equal(captionMood('[laugh] দারুণ!'), 'energetic');
  assert.equal(captionMood('[whisper] আস্তে বলো'), 'calm');
  assert.equal(captionMood('কী হলো এটা?!'), 'energetic');
  assert.equal(captionMood('সাধারণ বাক্য'), 'neutral');
});

test('resolveCaptionStyles: varied, never the same style back-to-back', () => {
  const s = resolveCaptionStyles(mk(24), { captionStyle: 'word-highlight' });
  assert.equal(s.length, 24);
  assert.ok(new Set(s).size >= 3, 'expected at least 3 distinct styles');
  for (let i = 1; i < s.length; i++) assert.notEqual(s[i], s[i - 1]);
});

test('resolveCaptionStyles: captionAutoVariety=false keeps one style', () => {
  const s = resolveCaptionStyles(mk(8), { captionStyle: 'word_pop', captionAutoVariety: false });
  assert.deepEqual([...new Set(s)], ['word_pop']);
});

test('resolveCaptionStyles: a style stamped on every scene is treated as the default, not intent', () => {
  const s = resolveCaptionStyles(mk(10, { captionAnimation: 'word-highlight' }), {});
  assert.ok(new Set(s).size >= 3);
});

test('resolveCaptionStyles: a deliberately varied explicit style is respected', () => {
  const scenes = mk(4);
  (scenes[1] as any).captionAnimation = 'zoom_punch';
  (scenes[2] as any).captionAnimation = 'elastic';
  const s = resolveCaptionStyles(scenes, {});
  assert.equal(s[1], 'zoom_punch');
  assert.equal(s[2], 'elastic');
});

test('captionDuplicatesOnScreen mirrors the old inline rule', () => {
  assert.equal(captionDuplicatesOnScreen('জায়নামাজে দাঁড়িয়ে নাম নিলাম', 'জায়নামাজে দাঁড়িয়ে নাম নিলাম'), true);
  assert.equal(captionDuplicatesOnScreen('শান্তি', 'আজ আকাশ খুব সুন্দর'), false);
  assert.equal(captionDuplicatesOnScreen('', 'কিছু একটা'), false);
});

test('captionWords keeps Bengali words whole (matras are combining marks, not punctuation)', () => {
  // Regression: the old /[^\p{L}\p{N}\s]/ tokenizer stripped matras and
  // shattered "খুশির লাফ" into ["খ","শ","র","ল","ফ"].
  assert.deepEqual(captionWords('খুশির লাফ'), ['খুশির', 'লাফ']);
  assert.deepEqual(captionWords('মিনি দুধের বাটি দেখে খুশিতে লাফ দিল।'), [
    'মিনি', 'দুধের', 'বাটি', 'দেখে', 'খুশিতে', 'লাফ', 'দিল',
  ]);
  // Latin behaviour unchanged.
  assert.deepEqual(captionWords('Hello, World! 123'), ['hello', 'world', '123']);
});

test('captionDuplicatesOnScreen: one shared Bengali word is not a duplicate', () => {
  // Only "লাফ" is shared between the title and the caption — 1/2 title
  // words, well under the 0.8 threshold. The old tokenizer reported 5/5.
  assert.equal(
    captionDuplicatesOnScreen('খুশির লাফ', 'মিনি দুধের বাটি দেখে খুশিতে লাফ দিল।'),
    false,
  );
});

test('captionDuplicatesOnScreen: a genuinely duplicated Bengali title still hides the caption', () => {
  assert.equal(
    captionDuplicatesOnScreen('মিনি দুধের বাটি', 'মিনি দুধের বাটি দেখে খুশিতে লাফ দিল।'),
    true,
  );
});

test('captionDuplicatesOnScreen: cat-story v2 JSON — no scene hides its subtitle', () => {
  // Foysal's exported v2 cat story (5 scenes, onScreenText + subtitleText
  // per scene), embedded inline so the test is self-contained — the earlier
  // version read the JSON from an absolute path that only exists on the
  // author's machine and failed CI with ENOENT.
  const scenes: Array<{ id: string; onScreenText: string; subtitleText: string }> = [
    { id: 'scene-1', onScreenText: 'ঘুম ভাঙল', subtitleText: 'সকালে ছোট্ট বিড়াল মিনি ঘুম থেকে উঠল।' },
    { id: 'scene-2', onScreenText: 'খুশির লাফ', subtitleText: 'মিনি দুধের বাটি দেখে খুশিতে লাফ দিল।' },
    { id: 'scene-3', onScreenText: 'বাগানে দৌড়', subtitleText: 'তারপর মিনি বাগানে প্রজাপতির পেছনে দৌড়াল।' },
    { id: 'scene-4', onScreenText: 'বন্ধুত্ব', subtitleText: 'প্রজাপতি মিনির বন্ধু হয়ে গেল।' },
    { id: 'scene-5', onScreenText: 'মিষ্টি ঘুম', subtitleText: 'দিন শেষে মিনি খুশি মনে ঘুমাতে গেল।' },
  ];
  assert.equal(scenes.length, 5);
  for (const scene of scenes) {
    assert.equal(
      captionDuplicatesOnScreen(scene.onScreenText, scene.subtitleText),
      false,
      `${scene.id}: "${scene.onScreenText}" must not hide "${scene.subtitleText}"`,
    );
  }
});

test('buildCaptionAssDialogue: every style yields a valid Dialogue line', () => {
  const styles = ['word_highlight', 'soft_slide_up', 'caption_box', 'zoom_punch', 'word_pop', 'word_grow', 'highlight_sweep', 'elastic'] as const;
  for (const style of styles) {
    const d = buildCaptionAssDialogue({
      start: '0:00:00.00', end: '0:00:04.00', style, text: '[laugh] আজ আকাশ খুব সুন্দর, তাই না?',
      durSec: 4, width: 1280, height: 720, marginV: 65,
    });
    assert.ok(d && d.startsWith('Dialogue: 5,0:00:00.00,0:00:04.00,'), style);
    assert.ok(!d!.includes('[laugh]'), 'voice tags must be stripped');
    assert.ok(!d!.includes('\n'));
    assert.equal((d!.match(/\{/g) || []).length, (d!.match(/\}/g) || []).length, `balanced braces for ${style}`);
  }
  assert.equal(buildCaptionAssDialogue({ start: 'a', end: 'b', style: 'word_pop', text: '[laugh]', durSec: 2, width: 1, height: 1, marginV: 1 }), null);
});

test('buildCaptionAssDialogue: never splits a Bengali word (each word is one run)', () => {
  const d = buildCaptionAssDialogue({
    start: '0:00:00.00', end: '0:00:03.00', style: 'highlight_sweep', text: 'দুর্ধর্ষ সম্ভাবনা', durSec: 3, width: 720, height: 1280, marginV: 140,
  })!;
  assert.ok(d.includes('}দুর্ধর্ষ ') && d.includes('}সম্ভাবনা'));
});

console.log('ALL PASS');
