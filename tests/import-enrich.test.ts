import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeImportedBornoSceneProject } from '../src/utils/bornoCatalog.ts';
import { enrichImportedProject } from '../src/utils/importEnrich.ts';

const lines = ['আজ আমরা জানব কীভাবে ফোনের ব্যাটারি বাঁচাবেন', 'প্রথমে স্ক্রিনের উজ্জ্বলতা কমিয়ে দিন, তাতে অনেক চার্জ বাঁচে', 'তারপর অপ্রয়োজনীয় অ্যাপ বন্ধ রাখুন', 'রাতে ফোন চার্জে দিয়ে ঘুমাবেন না', 'শেষে মনে রাখুন, ছোট অভ্যাসেই বড় পরিবর্তন'];
const raw = { scenes: lines.map((t, i) => ({ id: 's' + i, title: 'দৃশ্য ' + i, durationSec: 5, narration: t, onScreenText: t.split(' ').slice(0, 3).join(' ') })) };

test('pasted JSON with no styling is no longer monotone', () => {
  const p = enrichImportedProject(normalizeImportedBornoSceneProject(raw as any));
  const sc = p.scenes as any[];
  assert.ok(new Set(sc.map((s) => s.camera)).size >= 4, 'cameras vary');
  assert.ok(new Set(sc.map((s) => s.transition)).size >= 3, 'transitions vary');
  assert.ok(new Set(sc.map((s) => s.backgroundColor)).size >= 3, 'colours vary');
  assert.ok(sc.every((s) => s.illustrationSvg), 'every scene has a picture');
  for (let i = 1; i < sc.length; i++) assert.notEqual(sc[i].camera, sc[i - 1].camera);
  assert.ok(sc.some((s) => (s.sfx || []).length > 0), 'sfx planned');
});
test('author choices are kept, and running twice changes nothing', () => {
  const mine = { scenes: raw.scenes.map((s, i) => ({ ...s, camera: i % 2 ? 'static' : 'drift', transition: i % 2 ? 'glitch' : 'iris' })) };
  const a = enrichImportedProject(normalizeImportedBornoSceneProject(mine as any));
  assert.deepEqual((a.scenes as any[]).map((s) => s.camera), ['drift', 'static', 'drift', 'static', 'drift'].map((x) => x));
  const p1 = enrichImportedProject(normalizeImportedBornoSceneProject(raw as any));
  const p2 = enrichImportedProject(p1 as any);
  assert.deepEqual((p2.scenes as any[]).map((s) => [s.camera, s.transition, s.backgroundColor]), (p1.scenes as any[]).map((s) => [s.camera, s.transition, s.backgroundColor]));
});
