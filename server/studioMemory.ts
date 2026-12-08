// Studio chat memory — persists /api/agent/studio-stream turns in the same
// ConversationState store the Unified Agent (PR #25) introduced, so the
// Studio chat can remember earlier turns across reloads and app restarts.
//
// What was true before this: chat messages lived only in React state
// (CreateView.tsx) and the client sent the last 6 in-memory messages as
// `history` with each studio-stream request. Reload the page (or leave the
// app) and the history was gone — the agent forgot everything. Nothing was
// persisted server-side for studio-stream turns: the only server-side
// "memory" was the in-memory studioStreamJobs map (15-min TTL, idempotency
// only). The PR #25 ConversationState store existed but was used only by
// /api/agent/chat (voice turns).
//
// Design: the server owns the history now. The studio-stream route resolves
// (or creates) a device-scoped conversation, loads the last few persisted
// turns into the turn context, and appends each completed turn. The client
// still sends its in-memory `history` as a fallback for the very first turn
// (and for old clients); whenever persisted history exists it wins, so a
// turn is never counted twice.
//
// Scope: per-device only. The app has no per-user auth, so conversations
// never sync across devices and no per-user identity is claimed. No
// long-term profiling, no cross-conversation summarisation, no paid service.
import type {
  AgentIntent,
  AgentTaskPlan,
  ConversationMessage,
  ConversationState,
} from '../src/types/bornomotion.ts';
import {
  getConversation,
  isConversationVisibleToDevice,
  upsertConversation,
} from './storage.ts';

/**
 * History window loaded into a turn: last 12 stored messages = 6 full
 * user+assistant turns. Chosen to match the window the client already sent
 * today (last 6 messages) while giving the agent a little more room; the
 * 'chat' branch of runConversationalStudioTurn already slices to its last 6
 * and truncates each message to 400 chars, so prompt size stays bounded.
 */
export const STUDIO_HISTORY_MESSAGE_COUNT = 12;

/** Title length for the conversation list, taken from the first user message. */
export const STUDIO_TITLE_LENGTH = 40;

function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function deriveStudioTitle(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, STUDIO_TITLE_LENGTH);
}

export type StudioTurnIntent = 'chat' | 'plan' | 'create' | 'edit';

export function mapStudioTurnIntent(intent: StudioTurnIntent): AgentIntent {
  switch (intent) {
    case 'plan':
    case 'create':
      return 'video_create';
    case 'edit':
      return 'video_edit';
    case 'chat':
    default:
      return 'conversation';
  }
}

/**
 * Find the conversation a studio-stream turn belongs to, or start a new one.
 * A supplied id is honoured only when that conversation exists AND is
 * visible to this device; otherwise a fresh conversation is started (with a
 * fresh id, so one device can never append to another device's conversation).
 */
export function resolveStudioConversation(
  conversationId: string | undefined,
  deviceId: string | undefined,
): ConversationState {
  const cleanId = (conversationId || '').trim();
  const cleanDevice = (deviceId || '').trim().slice(0, 128) || undefined;
  if (cleanId) {
    const existing = getConversation(cleanId);
    if (existing && isConversationVisibleToDevice(existing, cleanDevice)) {
      return existing;
    }
  }
  // Never reuse a supplied id that does not belong to this device: the
  // store keys conversations by id, so reusing it would overwrite the other
  // device's conversation on the next upsert. Always start fresh instead.
  const now = new Date().toISOString();
  return {
    id: newId('conv'),
    createdAt: now,
    updatedAt: now,
    deviceId: cleanDevice,
    messages: [],
    currentIntent: 'conversation',
    awaitingApproval: false,
  };
}

/** Prior turns for the turn context: last few stored messages, oldest first. */
export function historyForTurn(
  state: ConversationState,
): Array<{ role: 'user' | 'assistant'; text: string }> {
  return state.messages
    .slice(-STUDIO_HISTORY_MESSAGE_COUNT)
    .map((m) => ({ role: m.role, text: m.content }));
}

/** Append the user's message (sets the list title from the first one). */
export function appendStudioUserMessage(state: ConversationState, text: string): void {
  const trimmed = text.trim();
  if (!state.title && trimmed) state.title = deriveStudioTitle(trimmed);
  state.messages.push({
    id: newId('msg'),
    role: 'user',
    content: text,
    timestamp: Date.now(),
  });
  state.updatedAt = new Date().toISOString();
  upsertConversation(state);
}

export interface StudioTurnReplyLike {
  intent: StudioTurnIntent;
  reply: string;
  plan?: AgentTaskPlan;
  project?: { id: string };
  suggestedVideoPrompt?: string;
}

/**
 * Append the assistant's reply for a completed turn. A turn that returned a
 * saved project is recorded as a video_result (the plan is already acted on,
 * so the UI must not offer to create it again); a plan-only turn is recorded
 * as a video_plan and stays pending until the user confirms it.
 */
export function appendStudioAssistantReply(
  state: ConversationState,
  result: StudioTurnReplyLike,
): void {
  const msg: ConversationMessage = {
    id: newId('msg'),
    role: 'assistant',
    content: result.reply,
    timestamp: Date.now(),
  };
  if (result.project) {
    msg.attachment = { type: 'video_result', projectId: result.project.id };
  } else if (result.plan) {
    msg.attachment = { type: 'video_plan', plan: result.plan };
  }
  if (result.suggestedVideoPrompt) {
    msg.suggestedVideoPrompt = result.suggestedVideoPrompt;
  }
  state.messages.push(msg);
  state.currentIntent = mapStudioTurnIntent(result.intent);
  if (result.project) {
    state.activeProjectId = result.project.id;
    state.pendingPlan = undefined;
    state.pendingPlanSnapshotId = undefined;
    state.awaitingApproval = false;
  } else if (result.plan) {
    state.pendingPlan = result.plan;
    state.pendingPlanSnapshotId = newId('plansnap');
    state.awaitingApproval = true;
  }
  state.updatedAt = new Date().toISOString();
  upsertConversation(state);
}

/** Append an assistant error message for a failed turn (history stays honest). */
export function appendStudioAssistantError(state: ConversationState, message: string): void {
  state.messages.push({
    id: newId('msg'),
    role: 'assistant',
    content: message,
    timestamp: Date.now(),
    attachment: { type: 'error', message },
  });
  state.updatedAt = new Date().toISOString();
  upsertConversation(state);
}

/**
 * Called after the user confirms a plan-first plan in the UI (which creates
 * the project via POST /api/projects, outside the studio-stream turn): mark
 * the plan consumed so reopening this conversation does not offer to create
 * it again. Returns false when the conversation does not exist or is not
 * visible to this device.
 */
export function markStudioPlanConsumed(
  conversationId: string,
  projectId: string,
  deviceId?: string,
): boolean {
  const state = getConversation(conversationId);
  if (!state) return false;
  const cleanDevice = (deviceId || '').trim() || undefined;
  if (!isConversationVisibleToDevice(state, cleanDevice)) return false;
  state.pendingPlan = undefined;
  state.pendingPlanSnapshotId = undefined;
  state.awaitingApproval = false;
  state.activeProjectId = projectId;
  state.updatedAt = new Date().toISOString();
  upsertConversation(state);
  return true;
}
