// Tests for server/jsonRepair.ts (parseJsonLoose / repairTruncatedJson).
// Run: npx tsx --test tests/json-repair.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseJsonLoose, repairTruncatedJson } from '../server/jsonRepair.ts';

const valid = {
  summary: 'ok',
  steps: [],
  proposedScenes: [{ id: 'sc-1', title: 'শুরু', durationSec: 4 }],
};

test('valid JSON parses unchanged', () => {
  assert.deepEqual(parseJsonLoose(JSON.stringify(valid)), valid);
});

test('markdown fence is stripped', () => {
  assert.deepEqual(parseJsonLoose('```json\n' + JSON.stringify(valid) + '\n```'), valid);
});

test('text before/after JSON is ignored', () => {
  assert.deepEqual(
    parseJsonLoose('Here is the plan:\n' + JSON.stringify(valid) + '\nDone.'),
    valid,
  );
});

test('truncated: missing closing braces are added', () => {
  const s = JSON.stringify(valid).slice(0, -3); // cuts inside the last scene object
  const out = parseJsonLoose(s) as any;
  assert.equal(out.summary, 'ok');
  assert.ok(Array.isArray(out.proposedScenes));
});

test('truncated mid-string: unterminated string is closed', () => {
  const s = '{"summary": "অর্ধেক লেখা';
  const out = parseJsonLoose(s) as any;
  assert.equal(out.summary, 'অর্ধেক লেখা');
});

test('truncated mid-array: unclosed array is closed', () => {
  const s = '{"summary": "ok", "steps": [1, 2, 3';
  const out = parseJsonLoose(s) as any;
  assert.deepEqual(out.steps, [1, 2, 3]);
});

test('trailing comma is removed', () => {
  const out = parseJsonLoose('{"a": 1, "b": [1, 2,],}') as any;
  assert.equal(out.a, 1);
  assert.deepEqual(out.b, [1, 2]);
});

test('single-quoted JSON is repaired', () => {
  const out = parseJsonLoose("{'a': 1, 'b': 'x'}") as any;
  assert.equal(out.a, 1);
  assert.equal(out.b, 'x');
});

test('control characters inside strings are escaped', () => {
  const out = parseJsonLoose('{"a": "line1\nline2"}') as any;
  assert.equal(out.a, 'line1\nline2');
});

test('empty object / empty array truncations', () => {
  assert.deepEqual(parseJsonLoose('{"a": {}'), { a: {} });
  assert.deepEqual(parseJsonLoose('{"a": [1, 2'), { a: [1, 2] });
});

test('nested truncation deep inside scenes', () => {
  const big = JSON.stringify({
    summary: 's',
    proposedScenes: [
      { id: 'sc-1', title: 'এক', durationSec: 4, camera: 'zoom_in' },
      { id: 'sc-2', title: 'দুই', durationSec: 3, camera: 'pan_right' },
      { id: 'sc-3', title: 'তিন', durationSec: 3, camera: 'zoom_out' },
    ],
  });
  // Cut in the middle of the 3rd scene's camera value.
  const cut = big.indexOf('zoom_out') + 4;
  const out = parseJsonLoose(big.slice(0, cut)) as any;
  assert.equal(out.proposedScenes.length, 3);
  assert.equal(out.proposedScenes[0].title, 'এক');
  assert.equal(out.proposedScenes[1].camera, 'pan_right');
});

test('repairTruncatedJson returns a string for garbage; parseJsonLoose throws', () => {
  assert.equal(typeof repairTruncatedJson('not json at all {{{'), 'string');
  assert.throws(() => parseJsonLoose('not json at all {{{'));
  assert.throws(() => parseJsonLoose(''));
});

test('unquoted keys are quoted', () => {
  const out = parseJsonLoose('{a: 1, b: "x"}') as any;
  assert.equal(out.a, 1);
  assert.equal(out.b, 'x');
});

test('trailing junk after a complete object is dropped', () => {
  const out = parseJsonLoose(JSON.stringify(valid) + ' trailing ]]} garbage') as any;
  assert.equal(out.summary, 'ok');
});
