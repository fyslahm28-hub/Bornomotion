// Tests for Studio chat memory (server/studioMemory.ts + storage caps):
// device-scoped conversation resolution, turn persistence, the 12-message
// history window, plan-consume, per-device list visibility and the
// 20-conversations / 100-messages caps.
// Run: npx tsx --test tests/conversation-memory.test.ts
//
// NOTE: the on-disk store is isolated to a temp dir. storage.ts resolves its
// data dir at import time, so the cwd MUST change before the dynamic imports
// below. No live provider is needed — everything here is pure persistence.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'borno-mem-test-'));
process.chdir(tmp);

const {
  STUDIO_HISTORY_MESSAGE_COUNT,
  appendStudioAssistantError,
  appendStudioAssistantReply,
  appendStudioUserMessage,
  historyForTurn,
  mapStudioTurnIntent,
  markStudioPlanConsumed,
  resolveStudioConversation,
} = await import('../server/studioMemory.ts');
const {
  getConversation,
  listConversations,
  upsertConversation,
} = await import('../server/storage.ts');
import type { ConversationState } from '../src/types/bornomotion.ts';

const DEV_A = 'DEV-TEST-AAAA';
const DEV_B = 'DEV-TEST-BBBB';

let n = 0;
const mkState = (over: Partial<ConversationState> = {}): ConversationState => {
  n += 1;
  // Real current timestamps (never future-dated): the store is shared by
  // every test in this file, and future dates would make later tests' fresh
  // conversations look older than these and get pruned.
  const now = new Date().toISOString();
  return {
    id: `conv-test-${n}`,
    createdAt: now,
    updatedAt: now,
    messages: [],
    currentIntent: 'conversation',
    awaitingApproval: false,
    ...over,
  };
};

const userMsg = (content: string, at = Date.now()) => ({
  id: `m-u-${at}-${Math.random().toString(36).slice(2, 6)}`,
  role: 'user' as const,
  content,
  timestamp: at,
});

const asstMsg = (content: string, at = Date.now()) => ({
  id: `m-a-${at}-${Math.random().toString(36).slice(2, 6)}`,
  role: 'assistant' as const,
  content,
  timestamp: at,
});

test('resolve: fresh id for a new conversation, same one back once persisted', () => {
  const fresh = resolveStudioConversation(undefined, DEV_A);
  assert.ok(fresh.id.startsWith('conv-'));
  assert.equal(fresh.deviceId, DEV_A);
  assert.deepEqual(fresh.messages, []);

  // An id that was never persisted (nothing appended yet) is NOT reused —
  // reusing it would risk overwriting another device's conversation.
  const againUnsaved = resolveStudioConversation(fresh.id, DEV_A);
  assert.notEqual(againUnsaved.id, fresh.id);
  assert.ok(againUnsaved.id.startsWith('conv-'));

  // Once a turn is persisted, the same id resolves back to it.
  appendStudioUserMessage(fresh, 'হ্যালো');
  const again = resolveStudioConversation(fresh.id, DEV_A);
  assert.equal(again.id, fresh.id);
  assert.equal(again.messages.length, 1);
});

test('resolve: another device id starts a NEW conversation, never appends to foreign one', () => {
  const mine = resolveStudioConversation(undefined, DEV_A);
  appendStudioUserMessage(mine, 'আমার গোপন কথা');
  const foreign = resolveStudioConversation(mine.id, DEV_B);
  assert.notEqual(foreign.id, mine.id, 'foreign device must not reuse my id');
  assert.deepEqual(foreign.messages, []);
  assert.equal(getConversation(mine.id)?.messages.length, 1);
});

test('append user message sets the list title from the first message', () => {
  const conv = resolveStudioConversation(undefined, DEV_A);
  appendStudioUserMessage(conv, 'কফির উপকারিতা নিয়ে ৩০ সেকেন্ডের ভিডিও বানাও');
  const saved = getConversation(conv.id)!;
  assert.equal(saved.title, 'কফির উপকারিতা নিয়ে ৩০ সেকেন্ডের ভিডিও বানাও'.slice(0, 40));
  assert.equal(saved.messages.length, 1);
  assert.equal(saved.messages[0].role, 'user');
});

test('plan-only turn stays pending (video_plan); create turn records video_result and clears it', () => {
  const conv = resolveStudioConversation(undefined, DEV_A);
  appendStudioUserMessage(conv, 'বিড়ালের গল্প নিয়ে ভিডিও বানাও');
  appendStudioAssistantReply(conv, {
    intent: 'plan',
    reply: 'প্ল্যান তৈরি',
    plan: { topic: 'বিড়াল', summary: 's' } as never,
  });
  let saved = getConversation(conv.id)!;
  assert.equal(saved.awaitingApproval, true);
  assert.equal(saved.messages[1].attachment?.type, 'video_plan');
  assert.equal(saved.pendingPlan?.topic, 'বিড়াল');

  appendStudioAssistantReply(conv, {
    intent: 'create',
    reply: 'ভিডিও তৈরি',
    plan: { topic: 'বিড়াল', summary: 's' } as never,
    project: { id: 'bm-proj-1' },
  });
  saved = getConversation(conv.id)!;
  assert.equal(saved.awaitingApproval, false);
  assert.equal(saved.pendingPlan, undefined);
  assert.equal(saved.activeProjectId, 'bm-proj-1');
  assert.equal(saved.messages[2].attachment?.type, 'video_result');
});

test('history window: last 12 stored messages (6 turns), oldest first', () => {
  const conv = resolveStudioConversation(undefined, DEV_A);
  for (let i = 0; i < 10; i++) {
    appendStudioUserMessage(conv, `প্রশ্ন ${i}`);
    appendStudioAssistantReply(conv, { intent: 'chat', reply: `উত্তর ${i}` });
  }
  const saved = getConversation(conv.id)!;
  assert.equal(saved.messages.length, 20);
  const hist = historyForTurn(saved);
  assert.equal(hist.length, STUDIO_HISTORY_MESSAGE_COUNT);
  assert.equal(hist.length, 12);
  assert.equal(hist[0].text, 'প্রশ্ন 4', 'window starts at the 5th turn');
  assert.equal(hist[hist.length - 1].text, 'উত্তর 9');
  assert.deepEqual(
    hist.map((m) => m.role),
    ['user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant'],
  );
});

test('plan-consumed clears the pending plan and records the project', () => {
  const conv = resolveStudioConversation(undefined, DEV_A);
  appendStudioUserMessage(conv, 'চায়ের ভিডিও বানাও');
  appendStudioAssistantReply(conv, {
    intent: 'plan',
    reply: 'প্ল্যান তৈরি',
    plan: { topic: 'চা', summary: 's' } as never,
  });
  assert.equal(getConversation(conv.id)!.awaitingApproval, true);

  assert.equal(markStudioPlanConsumed(conv.id, 'bm-proj-9', DEV_A), true);
  const saved = getConversation(conv.id)!;
  assert.equal(saved.awaitingApproval, false);
  assert.equal(saved.pendingPlan, undefined);
  assert.equal(saved.activeProjectId, 'bm-proj-9');

  assert.equal(markStudioPlanConsumed('conv-does-not-exist', 'bm-x', DEV_A), false);
  assert.equal(markStudioPlanConsumed(conv.id, 'bm-proj-10', DEV_B), false);
});

test('list: own + legacy (no device) conversations visible, foreign hidden, newest first, capped at 20', () => {
  const mine = resolveStudioConversation(undefined, DEV_A);
  appendStudioUserMessage(mine, 'আমার কথা');
  const mineSaved = getConversation(mine.id)!;
  mineSaved.updatedAt = '2026-01-01T00:00:00.000Z';
  upsertConversation(mineSaved);
  const legacy = mkState({ deviceId: undefined });
  legacy.messages = [userMsg('পুরনো ভয়েস চ্যাট')];
  legacy.updatedAt = '2026-01-02T00:00:00.000Z';
  upsertConversation(legacy);
  const foreign = resolveStudioConversation(undefined, DEV_B);
  appendStudioUserMessage(foreign, 'অন্য ডিভাইসের কথা');

  const listed = listConversations(DEV_A);
  const ids = listed.map((c) => c.id);
  assert.ok(ids.includes(mine.id), 'own conversation listed');
  assert.ok(ids.includes(legacy.id), 'legacy conversation listed');
  assert.ok(!ids.includes(foreign.id), 'foreign conversation hidden');
  assert.ok(
    listed[0].updatedAt >= listed[1].updatedAt,
    'newest first',
  );
  assert.equal(listed.find((c) => c.id === mine.id)?.messageCount, 1);

  // 21 newer same-device conversations -> the oldest one (mine, Jan 1) is
  // pruned and the list stays capped at 20.
  for (let i = 0; i < 21; i++) {
    const c = mkState({ deviceId: DEV_A });
    c.messages = [userMsg(`কথা ${i}`)];
    upsertConversation(c);
  }
  const capped = listConversations(DEV_A);
  assert.equal(capped.length, 20);
  assert.ok(!capped.some((c) => c.id === mine.id), 'oldest same-device conversation pruned');
});

test('upsert caps messages at 100, keeping the newest', () => {
  const conv = mkState({ deviceId: DEV_A });
  conv.messages = Array.from({ length: 105 }, (_, i) =>
    i % 2 === 0 ? userMsg(`u${i}`, 1000 + i) : asstMsg(`a${i}`, 1000 + i),
  );
  upsertConversation(conv);
  const saved = getConversation(conv.id)!;
  assert.equal(saved.messages.length, 100);
  assert.equal(saved.messages[0].content, 'a5', 'oldest 5 dropped');
  assert.equal(saved.messages[99].content, 'u104');
});

test('error turn is recorded as an error attachment, history stays honest', () => {
  const conv = resolveStudioConversation(undefined, DEV_A);
  appendStudioUserMessage(conv, 'ভিডিও বানাও');
  appendStudioAssistantError(conv, 'প্রোভাইডার পাওয়া যায়নি');
  const saved = getConversation(conv.id)!;
  assert.equal(saved.messages.length, 2);
  assert.equal(saved.messages[1].attachment?.type, 'error');
});

test('intent mapping for stored currentIntent', () => {
  assert.equal(mapStudioTurnIntent('chat'), 'conversation');
  assert.equal(mapStudioTurnIntent('plan'), 'video_create');
  assert.equal(mapStudioTurnIntent('create'), 'video_create');
  assert.equal(mapStudioTurnIntent('edit'), 'video_edit');
});
