// Tests for the "narration is performance, not instructions" fix:
// server/scriptEngine.ts (instructional_narration lint rule + directive block),
// server/skills.ts (skill-fence boundary), server/orchestrator.ts (schema line).
// Run: npx tsx --test tests/script-narration.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildScriptDirective,
  isInstructionalNarration,
  lintScript,
} from '../server/scriptEngine.ts';
import { buildSkillPromptFence, selectSkillForTopic } from '../server/skills.ts';

const INSTRUCTIONAL_BN =
  'তোমার ৩টা জিনিস লাগবে, প্রথমে একটা মজার বিষয়, দ্বিতীয় একটা চরিত্র, তৃতীয় একটা টুইস্ট';
const PERFORMED_JOKE =
  'আরে ভাই, জিপিএস বলছে ডানে যাও — ডানে তো নদী! আমি বললাম, নদীতে সাঁতার কাটতে যাব নাকি?';

const codes = (narration: string) =>
  lintScript([{ id: 'sc-1', narration }], 'comedy').map((l) => l.code);

test('lint flags the instructional sample narration', () => {
  assert.equal(isInstructionalNarration(INSTRUCTIONAL_BN), true);
  assert.ok(codes(INSTRUCTIONAL_BN).includes('instructional_narration'));
});

test('lint does NOT flag a genuine performed joke narration', () => {
  assert.equal(isInstructionalNarration(PERFORMED_JOKE), false);
  assert.ok(!codes(PERFORMED_JOKE).includes('instructional_narration'));
});

test('a single "প্রথমে" inside real dialogue does NOT flag (tight rule)', () => {
  const line = 'প্রথমে সে দরজাটা খুলল, ভেতরে অন্ধকার ছাড়া কিছু নেই।';
  assert.equal(isInstructionalNarration(line), false);
  assert.ok(!codes(line).includes('instructional_narration'));
});

test('step-number lists and English how-to patterns flag', () => {
  assert.equal(isInstructionalNarration('ধাপ ১ ঠিক করো, ধাপ ২ তে চরিত্র বসাও, ধাপ ৩ তে শেষ করো।'), true);
  assert.equal(isInstructionalNarration('To make a funny video you need 3 things: a topic, a character, a twist.'), true);
  assert.equal(isInstructionalNarration('আজকের ভিডিওতে শিখবেন কীভাবে ফানি ভিডিও বানাতে হয়।'), true);
  assert.equal(isInstructionalNarration('In this video we will learn how to make a funny video.'), true);
});

test('directive contains the performance-not-instructions block', () => {
  const d = buildScriptDirective('comedy', 'Bengali', 60);
  assert.ok(d.includes('NARRATION IS PERFORMANCE, NOT INSTRUCTIONS'));
  assert.ok(d.includes('তোমার … লাগবে'));
});

test('skill fence carries the private-manual boundary', () => {
  const skill = selectSkillForTopic({ topic: 'funny video' }).skill;
  const fence = buildSkillPromptFence(skill);
  assert.ok(fence.includes('PRIVATE production manual'));
  assert.ok(fence.includes('NEVER to be spoken, quoted, or summarized in narration'));
  assert.ok(!fence.includes('Show the beat list for confirmation'));
  assert.ok(!fence.includes('ready for user confirmation'));
});
