import test from 'node:test';
import assert from 'node:assert/strict';
import { keyPhrase, echoesCaption, uniquifyScreenText } from '../server/screenText.ts';
import { scoreScenes } from '../server/qualityGate.ts';

test('keyPhrase returns a natural contiguous 2-word window', () => {
  const src = 'পাখির ডাকে সকালটা আরও সুন্দর হলো';
  const p = keyPhrase(src);
  assert.equal(p.split(' ').length, 2);
  assert.ok(src.includes(p), 'must be a contiguous slice');
});

test('echoesCaption: 3+ word copy is an echo, 2-word emphasis is not', () => {
  const cap = 'জায়নামাজে দাঁড়িয়ে আল্লাহর নাম নিলাম';
  assert.equal(echoesCaption('জায়নামাজে দাঁড়িয়ে আল্লাহর', cap), true);
  assert.equal(echoesCaption('আল্লাহর নাম', cap), false);
  assert.equal(echoesCaption('', cap), false);
});

test('uniquifyScreenText: no big text repeats anywhere in the video', () => {
  const END = 'শান্তি আসে ধৈর্যে\nগল্প শেষ, মন শান্ত হোক';
  const lines = [
    'আজকের গল্প এখানেই শেষ হলো বন্ধুরা',
    'ধৈর্য ধরলে মনে শান্তি আসে সত্যিই',
    'আল্লাহর ওপর ভরসা রাখলে সব সহজ হয়',
    'শান্তি আসে ধৈর্যে গল্প শেষ মন শান্ত হোক',
  ];
  const scenes = lines.map((l, i) => ({
    id: `s${i}`,
    title: l.split(' ').slice(0, 6).join(' '),
    narration: l,
    subtitleText: l,
    onScreenText: i >= 1 ? END : l.split(' ').slice(0, 6).join(' '),
  }));
  const out = uniquifyScreenText(scenes);
  const keys = out.map((s) => s.onScreenText.toLowerCase().replace(/\s+/g, ' ').trim());
  assert.equal(new Set(keys).size, keys.length, 'on-screen text must be unique');
  out.forEach((s) => assert.equal(echoesCaption(s.title, s.subtitleText), false, 'title must not copy the caption'));
});

test('quality gate flags repeated on-screen text and caption-copy titles', () => {
  const sc = (i: number) => ({
    id: `s${i}`,
    title: `একই কথা এই শিরোনাম ${i}`,
    narration: `একই কথা এই শিরোনাম ${i} আরও কিছু`,
    subtitleText: `একই কথা এই শিরোনাম ${i} আরও কিছু`,
    onScreenText: 'একই লেখা',
    durationSec: 4,
    illustrationSvg: `<svg>${i}</svg>`,
  });
  const rep = scoreScenes([1, 2, 3, 4, 5].map(sc));
  const codes = rep.issues.map((x) => x.code);
  assert.ok(codes.includes('repeated_onscreen_text'));
  assert.ok(codes.includes('title_repeats_caption'));
});
