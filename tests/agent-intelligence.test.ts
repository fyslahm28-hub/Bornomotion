// Tests for the Agent Intelligence upgrade:
// server/scriptMapping.ts, server/agentExecution.ts, server/qaChecks.ts,
// server/skills.ts (multi-skill routing), server/designDirector.ts
// (semantic diversity), server/jsonRecovery.ts (no 160-char limit).
// Run: npx tsx --test tests/agent-intelligence.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildScriptUnits,
  checkScriptCoverage,
  matchSceneToUnit,
  parseSrt,
  splitLongSentence,
  splitSentences,
} from '../server/scriptMapping.ts';
import {
  bindStepsToExecution,
  failExecution,
  finishExecution,
  runWithRetry,
  startExecution,
  summarizeExecution,
} from '../server/agentExecution.ts';
import { runFullQa } from '../server/qaChecks.ts';
import { semanticDiversityIssues } from '../server/designDirector.ts';
import { selectSkillsForTopic, selectSkillForTopic } from '../server/skills.ts';
import { RECOVERY_OUTPUT_RULES } from '../server/jsonRecovery.ts';

const BN_SRT = `1
00:00:00,000 --> 00:00:04,000
ফজরের নামাজের ফজিলত অনেক।

2
00:00:04,000 --> 00:00:08,500
যে ব্যক্তি ফজর পড়ে সে আল্লাহর হেফাজতে থাকে।`;

test('SRT: parses cues with timing and verbatim text', () => {
  const cues = parseSrt(BN_SRT);
  assert.equal(cues.length, 2);
  assert.equal(cues[0].startSec, 0);
  assert.equal(cues[0].endSec, 4);
  assert.equal(cues[0].text, 'ফজরের নামাজের ফজিলত অনেক।');
  assert.equal(cues[1].startSec, 4);
  assert.equal(cues[1].endSec, 8.5);
});

test('SRT: malformed text returns [] instead of crashing', () => {
  assert.deepEqual(parseSrt('not srt at all'), []);
  assert.deepEqual(parseSrt('1\n00:00:99,000 --> 00:00:01,000\nbad'), []);
  assert.deepEqual(parseSrt(''), []);
});

test('SRT: strips HTML tags from cue text', () => {
  const cues = parseSrt('1\n00:00:00,000 --> 00:00:02,000\n<i>সালাম</i> বন্ধুরা');
  assert.equal(cues[0].text, 'সালাম বন্ধুরা');
});

test('sentences: Bengali danda splits correctly', () => {
  const out = splitSentences('ফজর পড়ো। মন শান্ত হবে। তারপর কাজে যাও।');
  assert.deepEqual(out, ['ফজর পড়ো।', 'মন শান্ত হবে।', 'তারপর কাজে যাও।']);
});

test('sentences: English + Hindi + mixed language', () => {
  assert.deepEqual(splitSentences('Wake up early. Pray Fajr!'), ['Wake up early.', 'Pray Fajr!']);
  assert.deepEqual(splitSentences('सुबह उठो। नमाज़ पढ़ो।'), ['सुबह उठो।', 'नमाज़ पढ़ो।']);
  const mixed = splitSentences('ফজর পড়ো। Wake up early. তারপর breakfast করো।');
  assert.equal(mixed.length, 3);
  assert.equal(mixed[1], 'Wake up early.');
});

test('script units: SRT input wins over sentences', () => {
  const units = buildScriptUnits({ srtOrNotes: BN_SRT, topic: 'ফজর' });
  assert.equal(units.length, 2);
  assert.equal(units[0].kind, 'srt');
  assert.equal(units[0].id, 'srt-1');
  assert.equal(units[1].durationSec, 4.5);
});

test('script units: plain topic becomes one unit per sentence', () => {
  const units = buildScriptUnits({ topic: 'ফজর নিয়ে বানাও। মন শান্ত হবে।' });
  assert.equal(units.length, 2);
  assert.equal(units[0].kind, 'sentence');
  assert.ok(units[0].durationSec >= 2);
});

test('script units: long sentences split at natural beats', () => {
  const long =
    'ফজরের নামাজ পড়লে মন শান্ত হয়, এবং সারাদিনের কাজে বরকত আসে, তাই প্রতিদিন ভোরে উঠে নামাজ পড়া উচিত সবার জন্য, কারণ ভোরের এই সময়টায় আল্লাহর রহমত সবচেয়ে বেশি নাজিল হয়।';
  const pieces = splitLongSentence(long);
  assert.ok(pieces.length >= 2, `expected split, got ${pieces.length}`);
  assert.equal(pieces.join(' ').replace(/\s+/g, ' ').trim(), long);
});

test('coverage: complete when every unit has exactly one scene', () => {
  const units = buildScriptUnits({ srtOrNotes: BN_SRT, topic: 'ফজর' });
  const report = checkScriptCoverage(units, [
    { sceneId: 'sc-1', sourceUnitId: 'srt-1', narration: 'x', subtitleText: 'x' },
    { sceneId: 'sc-2', sourceUnitId: 'srt-2', narration: 'y', subtitleText: 'y' },
  ]);
  assert.equal(report.complete, true);
  assert.equal(report.mappedUnits, 2);
});

test('coverage: reports unmapped, duplicated and unit-less scenes', () => {
  const units = buildScriptUnits({ srtOrNotes: BN_SRT, topic: 'ফজর' });
  const report = checkScriptCoverage(units, [
    { sceneId: 'sc-1', sourceUnitId: 'srt-1', narration: 'x', subtitleText: 'x' },
    { sceneId: 'sc-2', sourceUnitId: 'srt-1', narration: 'x', subtitleText: 'x' },
    { sceneId: 'sc-3', narration: 'z', subtitleText: 'z' },
  ]);
  assert.equal(report.complete, false);
  assert.deepEqual(report.unmappedUnitIds, ['srt-2']);
  assert.deepEqual(report.duplicatedUnitIds, ['srt-1']);
  assert.deepEqual(report.scenesWithoutUnit, ['sc-3']);
});

test('matchSceneToUnit: verbatim narration finds its unit', () => {
  const units = buildScriptUnits({ srtOrNotes: BN_SRT, topic: 'ফজর' });
  const hit = matchSceneToUnit(
    { narration: 'যে ব্যক্তি ফজর পড়ে সে আল্লাহর হেফাজতে থাকে।', subtitleText: '' },
    units,
  );
  assert.equal(hit?.id, 'srt-2');
  assert.equal(
    matchSceneToUnit({ narration: 'সম্পূর্ণ অন্য কথা', subtitleText: '' }, units),
    undefined,
  );
});

test('execution: step records bind to a real run, never bare "done"', () => {
  const steps = bindStepsToExecution(
    [
      { id: 'st-1', agent: 'research', title: 'Research', description: 'd' },
      { id: 'st-2', agent: 'qa', title: 'QA', description: 'd' },
    ],
    {
      ok: true,
      executionId: 'exec-abc',
      providerId: 'freemodel',
      providerName: 'FreeModel',
      modelId: 'm1',
      latencyMs: 1234,
    },
  );
  assert.equal(steps[0].status, 'done');
  assert.equal(steps[0].executionId, 'exec-abc');
  assert.equal(steps[0].providerId, 'freemodel');
  assert.equal(steps[0].latencyMs, 1234);
  const failed = bindStepsToExecution([{ id: 'st-1', agent: 'research' }], {
    ok: false,
    executionId: 'exec-xyz',
    error: 'provider down',
  });
  assert.equal(failed[0].status, 'failed');
  assert.equal(failed[0].error, 'provider down');
  assert.equal(failed[0].executionId, 'exec-xyz');
});

test('execution: lifecycle pending/running/done/failed with attempts', () => {
  const rec = startExecution('script', 'individual');
  assert.equal(rec.status, 'running');
  assert.ok(rec.executionId.startsWith('exec-'));
  const done = finishExecution(rec, { outputRef: 'script', providerId: 'p1' });
  assert.equal(done.status, 'done');
  assert.equal(done.outputRef, 'script');
  const bad = failExecution(startExecution('qa', 'individual'), 'boom');
  assert.equal(bad.status, 'failed');
  assert.equal(bad.error, 'boom');
  const summary = summarizeExecution([
    { id: 'a', agent: 'research', title: '', description: '', status: 'done' },
    { id: 'b', agent: 'qa', title: '', description: '', status: 'failed' },
  ]);
  assert.equal(summary.allDone, false);
  assert.equal(summary.done, 1);
  assert.equal(summary.failed, 1);
});

test('execution: retry retries transient errors, fails fast on auth errors', async () => {
  let n = 0;
  const r = await runWithRetry(async () => {
    n++;
    if (n < 3) throw new Error('429 rate limit');
    return 'ok';
  });
  assert.equal(r.value, 'ok');
  assert.equal(r.attempts, 3);
  let m = 0;
  await assert.rejects(
    runWithRetry(async () => {
      m++;
      throw new Error('401 invalid api key');
    }),
    /401/,
  );
  assert.equal(m, 1, 'auth errors must not retry');
});

test('skills: single-skill routing unchanged for a plain story topic', () => {
  const s = selectSkillForTopic({ topic: 'একটা ইসলামিক গল্প বানাও', srtOrNotes: '' });
  assert.equal(s.skill.id, 'foysal-ultra-fusion');
});

test('skills: multi-skill routing adds a supporting skill when evidenced', () => {
  const m = selectSkillsForTopic({
    topic: 'ইসলামিক গল্পের চরিত্র নিয়ে তথ্য ও পরিসংখ্যান দিয়ে ব্যাখ্যা করো',
    srtOrNotes: '',
  });
  assert.equal(m.primary.id, 'foysal-ultra-fusion');
  assert.ok(
    m.supporting.some((s) => s.id === 'motion-graphics'),
    `expected motion-graphics supporting, got ${m.supporting.map((s) => s.id)}`,
  );
});

test('skills: explicit user lock means primary only, no supporting skill', () => {
  const m = selectSkillsForTopic({
    skillId: 'stickman-animation',
    topic: 'পরিসংখ্যান দিয়ে গল্প',
    srtOrNotes: '',
  });
  assert.equal(m.mode, 'explicit');
  assert.deepEqual(m.supporting, []);
});

test('skills: no topic evidence activates at most the fallback skill', () => {
  const m = selectSkillsForTopic({ topic: 'অজানা বিষয় xyz', srtOrNotes: '' });
  assert.equal(m.supporting.length, 0);
});

test('semantic diversity: identical adjacent concepts flagged, distinct pass', () => {
  const issues = semanticDiversityIssues([
    { id: 'sc-1', visualPrompt: 'lonely boy at dawn window hope first light', narration: 'boy waits' },
    { id: 'sc-2', visualPrompt: 'lonely boy at dawn window hope first light', narration: 'boy waits' },
    { id: 'sc-3', visualPrompt: 'busy market crowd buying vegetables evening', narration: 'market day' },
  ]);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].sceneId, 'sc-2');
  const clean = semanticDiversityIssues([
    { id: 'sc-1', visualPrompt: 'lonely boy at dawn window', narration: 'a' },
    { id: 'sc-2', visualPrompt: 'busy market crowd vegetables', narration: 'b' },
  ]);
  assert.equal(clean.length, 0);
});

test('QA: full report passes on a well-formed plan', () => {
  const units = buildScriptUnits({ srtOrNotes: BN_SRT, topic: 'ফজর' });
  const scenes: any[] = [
    {
      id: 'sc-1', title: 'শুরু', durationSec: 4, narration: 'ফজরের নামাজের ফজিলত অনেক।',
      onScreenText: 'ফজরের ফজিলত', subtitleText: 'ফজরের নামাজের ফজিলত অনেক।',
      camera: 'zoom_in', visualPrompt: 'A lone worshipper at dawn window, golden first light, quiet mosque courtyard, cinematic wide shot, soft mist, peaceful mood, slow push-in, warm amber lighting, character in white prayer cap, calm expression, gentle rising motion, foreground prayer beads, background minaret silhouette, continuity of dawn palette.',
      backgroundType: 'gradient', backgroundColor: '#0B2A22', transition: 'fade',
      sourceUnitId: 'srt-1', requiredSkill: 'foysal-ultra-fusion',
    },
    {
      id: 'sc-2', title: 'হেফাজত', durationSec: 5, narration: 'যে ব্যক্তি ফজর পড়ে সে আল্লাহর হেফাজতে থাকে।',
      onScreenText: 'আল্লাহর হেফাজত', subtitleText: 'যে ব্যক্তি ফজর পড়ে সে আল্লাহর হেফাজতে থাকে।',
      camera: 'drift', visualPrompt: 'A protective golden shield of light around a praying family at home, warm interior, morning rays through window, ornate Islamic geometric pattern, medium shot, slow drift, soft golden lighting, father and son in prayer caps, serene expressions, gentle bowing motion, foreground prayer mat, background bookshelf, continuity of warm gold palette.',
      backgroundType: 'gradient', backgroundColor: '#2A1F0E', transition: 'fade',
      sourceUnitId: 'srt-2', requiredSkill: 'foysal-ultra-fusion',
    },
  ];
  const report = runFullQa({
    scenes, units, totalDurationSec: 9,
    characterBibleNames: [], skillIds: ['foysal-ultra-fusion'], executionAllDone: true,
  });
  assert.equal(report.passed, true, JSON.stringify(report.checks.filter((c) => !c.passed)));
});

test('QA: missing unit + thin visual prompt fail honestly', () => {
  const units = buildScriptUnits({ srtOrNotes: BN_SRT, topic: 'ফজর' });
  const scenes: any[] = [
    {
      id: 'sc-1', title: 'শুরু', durationSec: 4, narration: 'ফজরের নামাজের ফজিলত অনেক।',
      onScreenText: 'x', subtitleText: 'x', camera: 'zoom_in', visualPrompt: 'short',
      backgroundType: 'gradient', backgroundColor: '#000', transition: 'fade',
      sourceUnitId: 'srt-1', requiredSkill: 'foysal-ultra-fusion',
    },
  ];
  const report = runFullQa({
    scenes, units, totalDurationSec: 9,
    characterBibleNames: [], skillIds: ['foysal-ultra-fusion'], executionAllDone: true,
  });
  assert.equal(report.passed, false);
  assert.ok(report.failedIds.includes('script-coverage'));
  assert.ok(report.failedIds.includes('visual-relevance'));
});

test('jsonRecovery: 160-char limit is gone, 250-500 rule present', () => {
  assert.ok(!RECOVERY_OUTPUT_RULES.includes('160'), '160 limit must not remain');
  assert.ok(RECOVERY_OUTPUT_RULES.includes('250-500'));
  assert.ok(RECOVERY_OUTPUT_RULES.includes('NEVER drop'));
});
