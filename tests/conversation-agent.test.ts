// Tests for the Unified Conversational Agent (server/conversationAgent.ts):
// model-classification fail-safe mapping, the "one missing question" helper,
// conversation persistence, and the backend-enforced approve path (real
// project creation, no TODO stub).
// Run: npx tsx --test tests/conversation-agent.test.ts
//
// NOTE: the on-disk store is isolated to a temp dir. storage.ts resolves its
// data dir at import time, so the cwd MUST change before the dynamic imports
// below. The full turn (runConversationTurn) is NOT tested here — it needs a
// live provider; it is covered by the live in-app acceptance test instead.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'borno-conv-test-'));
process.chdir(tmp);

const {
  mapStudioIntentToAgentIntent,
  nextMissingVideoQuestion,
  approvePendingPlan,
} = await import('../server/conversationAgent.ts');
const { getConversation, upsertConversation, loadStore } = await import(
  '../server/storage.ts'
);
import type { AgentTaskPlan, ConversationState } from '../src/types/bornomotion.ts';

const mkPlan = (): AgentTaskPlan => ({
  taskId: 'task-test',
  topic: 'একটি মজার বিড়ালের গল্প',
  summary: 'A short 2-scene Bengali comedy story',
  estimatedDurationSec: 12,
  aspectRatio: '9:16',
  language: 'Bengali',
  theme: 'Story',
  skillId: 'foysal-ultra-fusion',
  resolvedMusicStyle: 'ambient-pad',
  resolvedNarrationProvider: 'none',
  resolvedSubtitlesEnabled: true,
  steps: [],
  proposedScenes: [
    {
      id: 'sc-1',
      title: 'শুরু',
      durationSec: 6,
      narration: 'একদিন একটি দুষ্টু বিড়াল ঘরে ঢুকল।',
      onScreenText: 'দুষ্টু বিড়াল!',
      subtitleText: 'একদিন একটি দুষ্টু বিড়াল ঘরে ঢুকল।',
      camera: 'zoom-in',
      visualPrompt: 'Cartoon boy surprised looking at cat',
      backgroundType: 'gradient',
      backgroundColor: '#062018',
      accentColor: '#34D399',
      transition: 'fade',
    },
    {
      id: 'sc-2',
      title: 'শেষ',
      durationSec: 6,
      narration: 'বিড়ালটি মাছ নিয়ে দৌড়ে পালাল।',
      onScreenText: 'মাছ নিয়ে দৌড়!',
      subtitleText: 'বিড়ালটি মাছ নিয়ে দৌড়ে পালাল।',
      camera: 'pan-right',
      visualPrompt: 'Cat running playfully',
      backgroundType: 'gradient',
      backgroundColor: '#0B1F18',
      accentColor: '#E5B84B',
      transition: 'fade',
    },
  ],
});

const mkState = (over: Partial<ConversationState> = {}): ConversationState => ({
  id: `conv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  messages: [],
  currentIntent: 'conversation',
  awaitingApproval: false,
  ...over,
});

test('intent fail-safe mapping: greeting stays conversation, create/edit cues map', () => {
  assert.equal(mapStudioIntentToAgentIntent('হ্যালো কেমন আছ?', false), 'conversation');
  assert.equal(
    mapStudioIntentToAgentIntent('একটা মজার বিড়ালের ৩০ সেকেন্ডের ভিডিও বানাও', false),
    'video_create',
  );
  assert.equal(
    mapStudioIntentToAgentIntent('দ্বিতীয় দৃশ্যের লেখা ছোট করো', true),
    'video_edit',
  );
  // Edit vocabulary with no project/plan: the keyword classifier's own
  // default (BORNO_INTENT_FIX) treats any non-greeting topic as a create
  // request — that is pre-existing Studio behaviour, not this engine's
  // choice. The model classifier is what tells edit-vocabulary apart when
  // no project exists; the keyword path only runs when the model call fails.
  assert.equal(
    mapStudioIntentToAgentIntent('দ্বিতীয় দৃশ্যের লেখা ছোট করো', false),
    'video_create',
  );
});

test('nextMissingVideoQuestion asks for a topic once, then stops asking', () => {
  const empty = mkState({ messages: [] });
  assert.ok(nextMissingVideoQuestion(empty), 'no topic yet -> asks');
  const withTopic = mkState({
    messages: [
      {
        id: 'm1',
        role: 'user',
        content: 'কফির উপকারিতা নিয়ে ভিডিও বানাও',
        timestamp: Date.now(),
      },
    ],
  });
  assert.equal(nextMissingVideoQuestion(withTopic), null);
});

test('conversation persistence round-trips through the store', () => {
  const state = mkState({
    messages: [
      { id: 'm1', role: 'user', content: 'হ্যালো', timestamp: Date.now() },
      { id: 'm2', role: 'assistant', content: 'হ্যালো! কী বানাবো?', timestamp: Date.now() },
    ],
  });
  assert.equal(getConversation(state.id), undefined);
  upsertConversation(state);
  const back = getConversation(state.id);
  assert.ok(back);
  assert.equal(back.messages.length, 2);
  assert.equal(back.messages[1].content, 'হ্যালো! কী বানাবো?');
  // Upsert updates in place, never duplicates.
  upsertConversation({ ...state, awaitingApproval: true });
  assert.equal(
    loadStore().conversations.filter((c) => c.id === state.id).length,
    1,
  );
  assert.equal(getConversation(state.id)?.awaitingApproval, true);
});

test('approvePendingPlan refuses when nothing awaits approval', async () => {
  await assert.rejects(approvePendingPlan('conv-does-not-exist'), /No plan is awaiting approval/);
  const noPlan = mkState({ awaitingApproval: false });
  upsertConversation(noPlan);
  await assert.rejects(approvePendingPlan(noPlan.id), /No plan is awaiting approval/);
});

test('approvePendingPlan creates a REAL project and consumes the plan', async () => {
  const plan = mkPlan();
  const state = mkState({
    pendingPlan: plan,
    pendingPlanSnapshotId: 'plansnap-test',
    awaitingApproval: true,
  });
  upsertConversation(state);

  const { projectId, project } = await approvePendingPlan(state.id);
  assert.ok(projectId.startsWith('bm-'), `projectId=${projectId}`);
  assert.equal(project.id, projectId);
  assert.equal(project.scenes.length, 2, 'both plan scenes land in the project');
  assert.equal(project.visual.aspectRatio, '9:16');

  const stored = loadStore().projects.find((p) => p.id === projectId);
  assert.ok(stored, 'project is in the store');

  const after = getConversation(state.id);
  assert.equal(after?.activeProjectId, projectId);
  assert.equal(after?.awaitingApproval, false);
  assert.equal(after?.pendingPlan, undefined, 'plan is consumed, not re-approvable');

  // Second approve must fail — one approval creates exactly one project.
  await assert.rejects(approvePendingPlan(state.id), /No plan is awaiting approval/);
  assert.equal(
    loadStore().projects.filter((p) => p.id === projectId).length,
    1,
    'no duplicate project from a second approve',
  );
});

test('wiring: chat routes exist in server.ts and voice clip prop is wired', async () => {
  const serverCode = fs.readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  assert.ok(serverCode.includes("'/api/agent/chat'"), 'POST /api/agent/chat route exists');
  assert.ok(
    serverCode.includes("'/api/agent/chat/approve'"),
    'POST /api/agent/chat/approve route exists',
  );
  assert.ok(
    serverCode.includes("'/api/agent/chat/:conversationId'"),
    'GET /api/agent/chat/:conversationId route exists',
  );
  const chatCode = fs.readFileSync(
    new URL('../src/components/CreateStudioChat.tsx', import.meta.url),
    'utf8',
  );
  assert.ok(chatCode.includes('onSendVoiceClip'), 'chat exposes onSendVoiceClip prop');
  const createViewCode = fs.readFileSync(
    new URL('../src/components/CreateView.tsx', import.meta.url),
    'utf8',
  );
  assert.ok(
    createViewCode.includes('onSendVoiceClip={(mimeType, base64)'),
    'CreateView wires the voice clip handler into the existing chat',
  );
  assert.ok(
    createViewCode.includes("'/api/agent/chat'"),
    'CreateView posts voice clips to /api/agent/chat',
  );
  // No second chat panel was built — the existing Studio chat is the only one.
  assert.ok(
    !fs.existsSync(new URL('../src/components/AgentChatPanel.tsx', import.meta.url)),
    'no parallel AgentChatPanel exists',
  );
});
