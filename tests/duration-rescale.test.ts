// Tests for the deterministic duration enforcement fix:
// a 30s request came out ~60s because the model is only asked to fit the
// total and per-line splitting gives every split part its own full
// speech-time duration. rescaleScenesToTargetDuration shrinks the sum to
// the requested total; scoreScenes now flags a mismatch instead of
// scoring a 60s video 100/100 for a 30s request.
// Run: npx tsx --test tests/duration-rescale.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rescaleScenesToTargetDuration } from '../server/scriptMapping.ts';
import { scoreScenes } from '../server/qualityGate.ts';
import { resolveAutoDuration } from '../server/orchestrator.ts';

const mkScenes = (durs: number[]) =>
  durs.map((d, i) => ({
    id: `sc-${i + 1}`,
    title: `Scene ${i + 1}`,
    durationSec: d,
    narration: `কথা ${i + 1}`,
    onScreenText: `শিরোনাম ${i + 1}`,
    subtitleText: `কথা ${i + 1}`,
  }));

test('10 scenes of ~6s rescale to a 30s target (the reported case)', () => {
  const { scenes, rescaled, beforeSec, afterSec } = rescaleScenesToTargetDuration(
    mkScenes([6, 6, 6, 6, 6, 6, 6, 6, 6, 6]),
    30,
  );
  assert.equal(rescaled, true);
  assert.equal(beforeSec, 60);
  assert.ok(Math.abs(afterSec - 30) <= 0.5, `afterSec=${afterSec}`);
  assert.ok(scenes.every((s) => s.durationSec >= 2), 'no scene below the 2s floor');
  assert.equal(scenes.length, 10, 'no scene is dropped');
});

test('no rescale when the sum already fits the target', () => {
  const input = mkScenes([5, 5, 5, 5, 5, 5]);
  const { scenes, rescaled, afterSec } = rescaleScenesToTargetDuration(input, 30);
  assert.equal(rescaled, false);
  assert.equal(afterSec, 30);
  assert.deepEqual(
    scenes.map((s) => s.durationSec),
    [5, 5, 5, 5, 5, 5],
  );
});

test('proportional shrink keeps relative lengths and never drops below 2s', () => {
  const { scenes, afterSec } = rescaleScenesToTargetDuration(mkScenes([10, 5, 5]), 10);
  assert.ok(Math.abs(afterSec - 10) <= 0.5, `afterSec=${afterSec}`);
  assert.ok(scenes[0].durationSec > scenes[1].durationSec, 'longest scene stays longest');
  assert.ok(scenes.every((s) => s.durationSec >= 2));
});

// --- Short-duration overshoot (PR #25 live test): a 20s request came out
// 24.8s because the fixed 2s-per-scene floor (11 scenes × 2s = 22s) exceeded
// the 17.5s scene target. The floor is now adaptive: it drops toward the
// target's per-scene share (never below the 1s absolute floor), and any
// clamp-up excess is shaved off the longest scenes so the sum still lands
// on the target. Per-line scenes are kept — only display time shrinks.

test('short target with many scenes reaches the target instead of the floor', () => {
  const { scenes, afterSec } = rescaleScenesToTargetDuration(mkScenes([6, 6, 6, 6, 6]), 5);
  assert.ok(Math.abs(afterSec - 5) <= 0.5, `afterSec=${afterSec}`);
  assert.ok(scenes.every((s) => s.durationSec >= 1), 'no scene below the 1s absolute floor');
  assert.equal(scenes.length, 5, 'no scene is dropped');
});

test('live case: 20s request, 11 scenes summing 45s rescale to a 17.5s scene target', () => {
  const { scenes, rescaled, afterSec } = rescaleScenesToTargetDuration(
    mkScenes([3.5, 4.8, 5.3, 4.4, 2, 6.5, 4.8, 3.5, 3.5, 2.2, 4.5]),
    17.5,
  );
  assert.equal(rescaled, true);
  assert.ok(Math.abs(afterSec - 17.5) <= 0.5, `afterSec=${afterSec}`);
  assert.ok(scenes.every((s) => s.durationSec >= 1), 'no scene below the 1s absolute floor');
  assert.equal(scenes.length, 11, 'no scene is dropped or merged');
});

test('live case: rescaled 20s video passes the gate (scenes + 2.5s end card)', () => {
  const { scenes, afterSec } = rescaleScenesToTargetDuration(
    mkScenes([3.5, 4.8, 5.3, 4.4, 2, 6.5, 4.8, 3.5, 3.5, 2.2, 4.5]),
    17.5,
  );
  const rep = scoreScenes(scenes as never, { targetDurationSec: 20, endCardSec: 2.5 });
  assert.ok(!rep.issues.some((i) => i.code === 'duration_mismatch'), 'no mismatch');
  assert.ok(Math.abs(afterSec + 2.5 - 20) <= 0.5, `total=${afterSec + 2.5}`);
});

test('extreme scene counts bottom out at the 1s absolute floor (documented bound)', () => {
  const { scenes, afterSec } = rescaleScenesToTargetDuration(
    mkScenes(Array.from({ length: 25 }, () => 3)),
    17.5,
  );
  assert.ok(scenes.every((s) => s.durationSec >= 1), 'no scene below the 1s absolute floor');
  assert.ok(Math.abs(afterSec - 25) <= 0.5, `afterSec=${afterSec}`);
  assert.equal(scenes.length, 25, 'no scene is dropped');
});

test('scoreScenes flags a 60s video for a 30s request', () => {
  const rep = scoreScenes(mkScenes([6, 6, 6, 6, 6, 6, 6, 6, 6, 6]) as never, {
    targetDurationSec: 30,
  });
  assert.ok(rep.issues.some((i) => i.code === 'duration_mismatch'), 'mismatch flagged');
  assert.ok(rep.score < 100, `score=${rep.score}`);
});

test('scoreScenes does NOT flag a video that fits its target', () => {
  const rep = scoreScenes(mkScenes([5, 5, 5, 5, 5, 5]) as never, {
    targetDurationSec: 30,
  });
  assert.ok(!rep.issues.some((i) => i.code === 'duration_mismatch'));
});

// --- Requested-duration detection: any length the user asks for (seconds or
// minutes, Bengali/Devanagari/Arabic-Indic/full-width digits) must be
// detected generically — never a hardcoded number. Regression: "৩০ সেকেন্ড"
// used to fall through to the 45s default because \d matches ASCII only.

test('resolveAutoDuration detects Bengali-digit seconds: "৩০ সেকেন্ড" → 30', () => {
  const r = resolveAutoDuration('Auto', 'কফির উপকারিতা নিয়ে ৩০ সেকেন্ডের ভিডিও');
  assert.equal(r.durationSec, 30);
});

test('resolveAutoDuration detects Bengali-digit minutes: "২ মিনিট" → 120', () => {
  const r = resolveAutoDuration('Auto', '২ মিনিটের ভিডিও বানাও');
  assert.equal(r.durationSec, 120);
});

test('resolveAutoDuration detects "৫ মিনিট" → 300', () => {
  const r = resolveAutoDuration('Auto', '৫ মিনিটের গল্প');
  assert.equal(r.durationSec, 300);
});

test('resolveAutoDuration still detects ASCII durations', () => {
  assert.equal(resolveAutoDuration('Auto', 'make a 45 second video').durationSec, 45);
  assert.equal(resolveAutoDuration('Auto', 'make a 3 min video').durationSec, 180);
});

test('resolveAutoDuration detects Devanagari, Arabic-Indic and full-width digits', () => {
  assert.equal(resolveAutoDuration('Auto', '९० sec video').durationSec, 90);
  assert.equal(resolveAutoDuration('Auto', '٦٠ sec video').durationSec, 60);
  assert.equal(resolveAutoDuration('Auto', '３０ sec video').durationSec, 30);
});

test('resolveAutoDuration falls back to the 45s default when no duration is asked', () => {
  const r = resolveAutoDuration('Auto', 'কফির উপকারিতা নিয়ে ভিডিও');
  assert.equal(r.durationSec, 45);
});

// --- End-card accounting: the finished video is scenes + end card (2.5s),
// so scenes must sum to the requested total minus the end card, and the
// gate must compare the FULL length against the requested duration.

test('live case: 11 scenes summing 45s rescale to a 27.5s scene target (30s − 2.5s end card)', () => {
  const { scenes, afterSec } = rescaleScenesToTargetDuration(
    mkScenes([3.5, 4.8, 5.3, 4.4, 2, 6.5, 4.8, 3.5, 3.5, 2.2, 4.5]),
    27.5,
  );
  assert.ok(Math.abs(afterSec - 27.5) <= 0.5, `afterSec=${afterSec}`);
  assert.ok(scenes.every((s) => s.durationSec >= 2), 'no scene below the 2s floor');
});

test('scoreScenes counts the end card: 27.5s scenes + 2.5s end card fits a 30s request', () => {
  const scaled = [3.5, 4.8, 5.3, 4.4, 2, 6.5, 4.8, 3.5, 3.5, 2.2, 4.5].map((d) => (d / 45) * 27.5);
  const rep = scoreScenes(mkScenes(scaled) as never, {
    targetDurationSec: 30,
    endCardSec: 2.5,
  });
  assert.ok(!rep.issues.some((i) => i.code === 'duration_mismatch'), 'no mismatch');
});

test('scoreScenes still flags 45s scenes + end card against a 30s request', () => {
  const rep = scoreScenes(mkScenes([3.5, 4.8, 5.3, 4.4, 2, 6.5, 4.8, 3.5, 3.5, 2.2, 4.5]) as never, {
    targetDurationSec: 30,
    endCardSec: 2.5,
  });
  assert.ok(rep.issues.some((i) => i.code === 'duration_mismatch'), 'mismatch flagged');
  assert.ok(rep.score < 100, `score=${rep.score}`);
});

test('scoreScenes counts the end card for minutes too: 117.5s scenes + 2.5s fits a 2-minute request', () => {
  const rep = scoreScenes(mkScenes([23.5, 23.5, 23.5, 23.5, 23.5]) as never, {
    targetDurationSec: 120,
    endCardSec: 2.5,
  });
  assert.ok(!rep.issues.some((i) => i.code === 'duration_mismatch'), 'no mismatch');
});
