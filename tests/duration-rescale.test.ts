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

test('target below the 2s-per-scene floor stays at the floor', () => {
  const { scenes, afterSec } = rescaleScenesToTargetDuration(mkScenes([6, 6, 6, 6, 6]), 5);
  assert.ok(scenes.every((s) => s.durationSec >= 2));
  assert.ok(afterSec >= 10, `afterSec=${afterSec}`);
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
