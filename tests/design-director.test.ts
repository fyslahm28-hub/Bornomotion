// Tests for server/designDirector.ts + src/utils/sceneLayout.ts.
// Run: npx tsx --test tests/design-director.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diversifyScenes } from '../server/designDirector.ts';
import { layoutElements, dedupeScreenText } from '../src/utils/sceneLayout.ts';

function sameScenes(n: number) {
  return Array.from({ length: n }, (_, i) => ({
    id: `sc-${i + 1}`,
    camera: 'zoom_in',
    textAnimation: 'title_in_out',
    fx: 'sparkles',
    look: 'golden_hour',
    transition: 'fade',
    elements: [{ type: 'star', animation: 'pop', x: 0.5, y: 0.48, size: 0.14 }],
    sfx: [{ type: 'whoosh_soft', at: 0.1, volume: 0.5 }],
    backgroundColor: '#062018',
    accentColor: '#34D399',
  }));
}

test('diversifyScenes: no two adjacent scenes share camera/textAnimation/fx/look/sfx', () => {
  const out = diversifyScenes(sameScenes(8), { skillId: 'foysal-ultra-fusion', isCalm: true, seed: 3 });
  assert.equal(out.length, 8);
  for (let i = 1; i < out.length; i++) {
    assert.notEqual(out[i].camera, out[i - 1].camera, `scene ${i} camera`);
    assert.notEqual(out[i].textAnimation, out[i - 1].textAnimation, `scene ${i} textAnimation`);
    assert.notEqual(out[i].fx, out[i - 1].fx, `scene ${i} fx`);
    assert.notEqual(out[i].look, out[i - 1].look, `scene ${i} look`);
    assert.notEqual(out[i].sfx[0].type, out[i - 1].sfx[0].type, `scene ${i} sfx`);
  }
});

test('diversifyScenes: background palettes rotate', () => {
  const out = diversifyScenes(sameScenes(6), { skillId: 'motion-graphics', isCalm: false, seed: 1 });
  const bgs = new Set(out.map((s) => s.backgroundColor));
  assert.ok(bgs.size >= 3, `expected >=3 palettes, got ${bgs.size}`);
});

test('diversifyScenes: final scene transition stays fade', () => {
  const out = diversifyScenes(sameScenes(4), { skillId: 'foysal-ultra-fusion', isCalm: true, seed: 0 });
  assert.equal(out[3].transition, 'fade');
});

test('layoutElements: nothing stays in the middle text band, max 2', () => {
  const out = layoutElements(
    [
      { type: 'star', x: 0.5, y: 0.48, size: 0.14 },
      { type: 'crescent', x: 0.5, y: 0.5, size: 0.2 },
      { type: 'lantern', x: 0.3, y: 0.4, size: 0.12 },
    ],
    { seed: 1 },
  );
  assert.ok(out.length <= 2);
  for (const el of out) {
    assert.ok(el.y! < 0.26 || el.y! > 0.68, `y=${el.y} inside text band`);
    assert.ok(el.size! <= 0.15 || el.size! <= 0.2);
  }
});

test('layoutElements: duplicate types are dropped', () => {
  const out = layoutElements(
    [
      { type: 'star', x: 0.2, y: 0.1 },
      { type: 'star', x: 0.8, y: 0.1 },
    ],
    {},
  );
  assert.equal(out.length, 1);
});

test('dedupeScreenText: repeated on-screen text becomes a short hook', () => {
  const out = dedupeScreenText({
    onScreenText: 'ধৈর্য ধরুন, সহজতা আসবেই',
    subtitleText: 'ধৈর্য ধরুন, সহজতা আসবেই',
    narration: 'ধৈর্য ধরুন, সহজতা আসবেই',
  });
  assert.notEqual(out.onScreenText, 'ধৈর্য ধরুন, সহজতা আসবেই');
  assert.ok(out.onScreenText!.split(' ').length <= 6);
});

test('dedupeScreenText: different text is left alone', () => {
  const scene = {
    onScreenText: 'শুকরিয়া',
    subtitleText: 'আল্লাহর শুকরিয়া আদায় করুন প্রতিদিন',
    narration: 'আল্লাহর শুকরিয়া আদায় করুন প্রতিদিন',
  };
  assert.deepEqual(dedupeScreenText(scene), scene);
});
