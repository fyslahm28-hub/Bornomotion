import test from 'node:test';
import assert from 'node:assert/strict';
import { planSfx } from '../src/utils/sfxPlanner.ts';
import { wordTimeline, splitPhrases } from '../src/utils/speechTiming.ts';

const mk = (id: string, narration: string, durationSec: number, transition = 'fade', sfx: any[] = [{ type: 'impact', at: 0.1, volume: 0.6 }]) => ({ id, narration, durationSec, transition, sfx });
const scenes = [
  mk('a', 'আজ আমি দেখলাম একটা অবিশ্বাস্য ব্যাপার, ৫০০ টাকা পড়ে আছে!', 7),
  mk('b', 'কিন্তু হঠাৎ কেউ ছুটে এসে সেটা নিয়ে গেল।', 6, 'cut'),
  mk('c', 'শেষে সবাই হাসতে হাসতে বাড়ি ফিরল।', 6, 'slide'),
];

test('every hit lands on (just before) a real spoken word, not at a guessed 0.1 s', () => {
  const out = planSfx(scenes);
  for (const s of out) {
    const slots = wordTimeline(splitPhrases(s.narration, 99).flat(), s.durationSec);
    for (const c of s.sfx) {
      if (/whoosh|swipe|flip|swoosh/.test(c.type)) continue; // transition lead-ins sit at the end of the previous scene
      assert.ok(Math.min(...slots.map((w) => Math.abs(w.start - c.at))) <= 0.06, `${s.id}:${c.type}@${c.at}`);
    }
  }
});
test('transition whoosh starts before the cut (end of the previous scene)', () => {
  const out = planSfx(scenes);
  const w = out[1].sfx.find((c) => /whoosh|swipe/.test(c.type));
  assert.ok(w && w.at > scenes[1].durationSec - 0.5, JSON.stringify(out[1].sfx));
});
test('density: ≥ 0.8 s apart, ≤ 3 per scene, volumes sane', () => {
  const out = planSfx(scenes);
  const abs: number[] = []; let base = 0;
  out.forEach((s, i) => { assert.ok(s.sfx.length <= 3); s.sfx.forEach((c) => { assert.ok(c.volume! >= 0.2 && c.volume! <= 0.8); abs.push(base + c.at); }); base += scenes[i].durationSec; });
  abs.sort((a, b) => a - b); for (let i = 1; i < abs.length; i++) assert.ok(abs[i] - abs[i - 1] >= 0.79);
});
test('forbidden (calm/Islamic) sounds are never used; ambience beds stay put', () => {
  const calm = new Set(['impact', 'stinger', 'ka_ching', 'rimshot', 'whoosh_fast', 'fail_womp', 'ui_swipe']);
  const out = planSfx([mk('x', 'টাকা বিস্ফোরণ হঠাৎ!', 6, 'cut', [{ type: 'rain', at: 0, volume: 0.3 }, { type: 'impact', at: 0.2 }])], { forbidden: calm });
  out[0].sfx.forEach((c) => assert.ok(!calm.has(c.type), c.type));
  assert.ok(out[0].sfx.some((c) => c.type === 'rain' && c.at === 0));
});
test('no sound, no crash: short or empty scenes', () => {
  assert.deepEqual(planSfx([mk('e', '', 4, 'fade', [])])[0].sfx, []);
  assert.doesNotThrow(() => planSfx([mk('s', 'এক', 1)]));
});
test('same sound is not repeated back-to-back', () => {
  const out = planSfx([mk('1', 'হঠাৎ কী হলো!', 5), mk('2', 'আবার হঠাৎ কী হলো!', 5)]);
  const types = out.flatMap((s) => s.sfx.map((c) => c.type));
  for (let i = 1; i < types.length; i++) assert.notEqual(types[i], types[i - 1]);
});
