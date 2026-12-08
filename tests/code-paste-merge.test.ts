// Tests for mergePastedText (src/utils/bornoCatalog.ts) — the paste-merge the
// code-paste textarea's onPaste handler commits to React state immediately.
// A paste on Android/Gboard can sit inside an unfinished IME composition, so
// the native paste + onChange path may never deliver the text; the handler
// relies on this merge being exactly right. Run: npx tsx --test tests/code-paste-merge.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergePastedText } from '../src/utils/bornoCatalog.ts';

test('paste into an empty textarea yields the pasted text', () => {
  assert.equal(mergePastedText('', 0, 0, '{"scenes":[]}'), '{"scenes":[]}');
});

test('paste at the caret inserts without losing surrounding text', () => {
  assert.equal(mergePastedText('ab', 1, 1, 'X'), 'aXb');
});

test('paste over a selection replaces the selection', () => {
  assert.equal(mergePastedText('hello world', 6, 11, 'there'), 'hello there');
});

test('paste at the end appends', () => {
  assert.equal(mergePastedText('{"a":1}', 7, 7, ',"b":2'), '{"a":1},"b":2');
});

test('out-of-range selection bounds are clamped, never corrupt the text', () => {
  assert.equal(mergePastedText('ab', 99, 99, 'X'), 'abX');
  assert.equal(mergePastedText('ab', -5, -1, 'X'), 'Xab');
  assert.equal(mergePastedText('ab', 1, 99, 'X'), 'aX');
});

test('a full scene JSON pasted at once survives intact', () => {
  const json =
    '{"projectType":"bornomotion-scenes","scenes":[{"id":"scene-1","durationSec":3.5}]}';
  assert.equal(mergePastedText('', 0, 0, json), json);
});
