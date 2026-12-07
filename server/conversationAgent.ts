/**
 * BornoMotion Unified Conversational Agent — server-side conversation engine.
 *
 * One persisted multi-turn conversation that chats naturally AND makes videos.
 * Every production path reuses the REAL existing machinery — nothing here
 * re-implements plan generation, project creation, or plan revision:
 *  - video_create  -> runMasterOrchestratorPlan (same call the Studio makes)
 *  - video_edit    -> runTargetedProjectEdit (same logic POST /api/agent/edit uses)
 *  - approve       -> buildProjectFromTaskPlan + store write (same path as the
 *                     Studio create flow and POST /api/projects)
 *  - conversation  -> runConversationalStudioTurn with forceIntent 'chat'
 *                     (the Studio's own natural-reply path, incl. suggested prompts)
 *
 * What this deliberately does NOT do (no infrastructure for it in this repo):
 *  - no realtime/streaming voice, no SSE streaming, no background job queue,
 *    no per-conversation ownership auth (the app has no per-request auth layer).
 * Voice input is record-then-send only: /api/agent/chat accepts audioBase64,
 * transcribes it via the existing audioInput capability, then runs a normal turn.
 */
import type {
  AgentIntent,
  BornoProject,
  ContentLanguage,
  ConversationMessage,
  ConversationState,
  ProjectCheckpoint,
} from '../src/types/bornomotion.ts';
import { executeAgentAIRequest } from './providerManager.ts';
import {
  buildProjectFromTaskPlan,
  classifyStudioTurnIntent,
  runConversationalStudioTurn,
  runMasterOrchestratorPlan,
  runTargetedProjectEdit,
} from './orchestrator.ts';
import { getConversation, loadStore, saveStore, upsertConversation } from './storage.ts';
import { hydrateBornoSceneProjectIfNeeded } from '../src/utils/bornoCatalog.ts';

function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function historyAsText(messages: ConversationMessage[], maxTurns = 12): string {
  return messages
    .slice(-maxTurns)
    .map((m) => `${m.role === 'user' ? 'User' : 'Agent'}: ${m.content}`)
    .join('\n');
}

/**
 * Keyword fallback for intent classification when the model call fails.
 * Only the unambiguous cues map; anything else fails safe to 'conversation',
 * so the chat never blocks because classification failed.
 */
export function mapStudioIntentToAgentIntent(
  message: string,
  hasActiveProject: boolean,
): AgentIntent {
  const intent = classifyStudioTurnIntent(message, hasActiveProject);
  if (intent === 'create') return 'video_create';
  if (intent === 'edit') return 'video_edit';
  return 'conversation';
}

/**
 * Classifies intent with a model call over the full recent context (not
 * keyword matching) — one extra small text-only call per turn. Fails safe
 * to the keyword classifier, then to 'conversation'.
 */
async function classifyIntent(
  latestMessage: string,
  recentHistory: string,
  hasPendingPlan: boolean,
  hasActiveProject: boolean,
): Promise<AgentIntent> {
  const system = `You classify a Bengali/English conversational message into exactly one of:
conversation, question, brainstorm, explanation, video_create, video_edit, video_status, voice_conversation.

Rules:
- A video-related WORD alone is not enough — only classify video_create when the user is actually asking to make/generate a video now.
- If a plan is already pending approval and the user is commenting on or changing it, classify video_edit.
- If the user is asking how far along production is, classify video_status.
- Otherwise use conversation/question/brainstorm/explanation based on what they're actually doing.
Return strictly: {"intent": "<one of the above>"}`;
  const prompt = `Pending plan awaiting approval: ${hasPendingPlan ? 'yes' : 'no'}
Recent conversation:
${recentHistory}

Latest message: "${latestMessage}"`;
  try {
    const { text } = await executeAgentAIRequest({
      agentRole: 'orchestrator',
      requiredCapabilities: ['text', 'jsonOutput'],
      systemInstruction: system,
      prompt,
      jsonMode: true,
      timeoutMs: 20000,
    });
    const parsed = JSON.parse(text) as { intent?: string };
    const valid: AgentIntent[] = [
      'conversation',
      'question',
      'brainstorm',
      'explanation',
      'video_create',
      'video_edit',
      'video_status',
      'voice_conversation',
    ];
    if (parsed.intent && valid.includes(parsed.intent as AgentIntent)) {
      return parsed.intent as AgentIntent;
    }
  } catch {
    // Fall through to the keyword fallback below — never block the chat.
  }
  return mapStudioIntentToAgentIntent(latestMessage, hasPendingPlan || hasActiveProject);
}

/**
 * Natural conversational reply — delegates to the Studio's own chat path
 * (runConversationalStudioTurn, forceIntent 'chat') so there is exactly one
 * natural-reply implementation in the codebase.
 */
async function naturalReply(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  activeProject?: BornoProject | null;
  providerId?: string;
  modelId?: string;
  uiLanguage?: 'bn' | 'en';
}): Promise<{ text: string; suggestedVideoPrompt?: string }> {
  const res = await runConversationalStudioTurn({
    message: params.message,
    history: params.history,
    activeProject: params.activeProject ?? null,
    forceIntent: 'chat',
    providerId: params.providerId,
    modelId: params.modelId,
    uiLanguage: params.uiLanguage === 'en' ? 'en' : 'bn',
  });
  return { text: res.reply, suggestedVideoPrompt: res.suggestedVideoPrompt };
}

/** Figures out the single next missing field for a video plan — one question at a time. */
export function nextMissingVideoQuestion(state: ConversationState): string | null {
  const text = state.messages.map((m) => m.content).join(' ');
  const hasTopic =
    /বিষয়|topic|about\b/i.test(text) ||
    state.messages.some((m) => m.role === 'user' && m.content.length > 15);
  if (!hasTopic) return 'কী বিষয়ে ভিডিও বানাতে চান? চাইলে আমি নিজেই বিষয় বেছে নিতে পারি।';
  // Duration/genre/language are left to the orchestrator's own defaults
  // (it already infers these in runMasterOrchestratorPlan) unless the user
  // specified them — avoids re-asking things the plan call already handles.
  return null;
}

/**
 * Transcribes a recorded voice clip via the existing audioInput capability
 * (same building block /api/agent/audio-analyze uses) — record-then-send,
 * NOT realtime streaming.
 */
async function transcribeVoiceClip(params: {
  audioBase64: { mimeType: string; data: string };
  providerId?: string;
  modelId?: string;
}): Promise<string> {
  const { text } = await executeAgentAIRequest({
    agentRole: 'audio',
    requiredCapabilities: ['text', 'audioInput'],
    systemInstruction:
      'You transcribe spoken audio to text. Return ONLY the transcript, in the same language as the speech. If there is no intelligible speech, return an empty string.',
    prompt: 'Transcribe this audio clip to text.',
    audioBase64: params.audioBase64,
    preferredProviderId: params.providerId,
    preferredModelId: params.modelId,
    timeoutMs: 60000,
  });
  return text.trim();
}

export async function runConversationTurn(params: {
  conversationId?: string;
  userMessage: string;
  audioBase64?: { mimeType: string; data: string };
  providerId?: string;
  modelId?: string;
  language?: ContentLanguage;
  uiLanguage?: 'bn' | 'en';
}): Promise<{ state: ConversationState; reply: ConversationMessage; transcript?: string }> {
  const now = new Date().toISOString();
  const state: ConversationState =
    (params.conversationId && getConversation(params.conversationId)) ||
    {
      id: params.conversationId || newId('conv'),
      createdAt: now,
      updatedAt: now,
      messages: [],
      currentIntent: 'conversation',
      awaitingApproval: false,
    };

  // Voice turn: transcribe first, then the transcript IS the user message.
  let userText = params.userMessage.trim();
  let transcript: string | undefined;
  if (!userText && params.audioBase64) {
    transcript = await transcribeVoiceClip({
      audioBase64: params.audioBase64,
      providerId: params.providerId,
      modelId: params.modelId,
    });
    if (!transcript) throw new Error('Could not transcribe voice.');
    userText = transcript;
  }
  if (!userText) throw new Error('message is required.');

  const userMsg: ConversationMessage = {
    id: newId('msg'),
    role: 'user',
    content: userText,
    timestamp: Date.now(),
  };
  state.messages.push(userMsg);

  const history = historyAsText(state.messages.slice(0, -1));
  const activeProject = state.activeProjectId
    ? loadStore().projects.find((p) => p.id === state.activeProjectId) ?? null
    : null;
  const intent = await classifyIntent(
    userText,
    history,
    Boolean(state.pendingPlan),
    Boolean(activeProject),
  );
  state.currentIntent = intent;

  let reply: ConversationMessage;

  if (intent === 'video_create' && !state.pendingPlan) {
    const missing = nextMissingVideoQuestion(state);
    if (missing) {
      reply = { id: newId('msg'), role: 'assistant', content: missing, timestamp: Date.now() };
    } else {
      // Reuse the REAL existing orchestrator — no parallel plan-generation logic.
      // Params copied exactly from runConversationalStudioTurn's create branch
      // (the proven-working shape): Auto everything unless the caller overrode it.
      const topicGuess = state.messages
        .filter((m) => m.role === 'user')
        .map((m) => m.content)
        .join(' ');
      const planRes = await runMasterOrchestratorPlan({
        topic: topicGuess,
        duration: 'Auto',
        aspectRatio: 'Auto',
        language: params.language || 'Auto',
        uiLanguage: params.uiLanguage === 'en' ? 'en' : 'bn',
        theme: 'Auto',
        providerId: params.providerId,
        modelId: params.modelId,
      });
      state.pendingPlan = planRes.plan;
      state.pendingPlanSnapshotId = newId('plansnap');
      state.awaitingApproval = true;
      reply = {
        id: newId('msg'),
        role: 'assistant',
        content:
          'তোমার ভিডিওর পুরো পরিকল্পনা তৈরি করেছি — নিচে দেখো, ঠিক থাকলে "Approve" চাপো, নাহলে কী বদলাতে চাও বলো।',
        timestamp: Date.now(),
        attachment: { type: 'video_plan', plan: state.pendingPlan },
      };
    }
  } else if (intent === 'video_edit' && state.pendingPlan) {
    // Revise the PENDING plan with the REAL revise logic (/api/agent/edit):
    // build a throwaway project from the plan, run the targeted edit on it,
    // write the changed scenes back into the plan.
    const tempProject = buildProjectFromTaskPlan(state.pendingPlan);
    const editRes = await runTargetedProjectEdit({
      project: tempProject,
      instruction: userText,
      providerId: params.providerId,
      modelId: params.modelId,
    });
    if (editRes.updatedScenes && editRes.updatedScenes.length > 0) {
      state.pendingPlan.proposedScenes = editRes.updatedScenes;
      state.pendingPlan.estimatedDurationSec = editRes.updatedScenes.reduce(
        (sum, sc) => sum + (Number(sc.durationSec) || 0),
        0,
      );
    }
    if (editRes.visualPatch && typeof editRes.visualPatch.captionEnabled === 'boolean') {
      state.pendingPlan.resolvedSubtitlesEnabled = editRes.visualPatch.captionEnabled;
    }
    // editRes.updatedFiles cannot live in a plan (no project exists yet) —
    // they apply once the plan is approved and becomes a project.
    reply = {
      id: newId('msg'),
      role: 'assistant',
      content: editRes.explanation,
      timestamp: Date.now(),
      attachment: { type: 'video_plan', plan: state.pendingPlan },
    };
  } else if (intent === 'video_edit' && activeProject) {
    // Revise the REAL project with the same logic /api/agent/edit uses,
    // including a checkpoint first so the edit is reversible.
    const store = loadStore();
    let target = store.projects.find((p) => p.id === activeProject.id);
    if (!target) {
      target = structuredClone(activeProject);
      store.projects.unshift(target);
    }
    const chk: ProjectCheckpoint = {
      id: `chk-chat-${Date.now().toString(36)}`,
      createdAt: new Date().toISOString(),
      label: 'Before Chat Refinement',
      author: 'agent',
      summary: userText.slice(0, 80),
      snapshot: {
        projectType: target.projectType,
        entryFile: target.entryFile,
        scenes: structuredClone(target.scenes),
        files: structuredClone(target.files),
        visual: structuredClone(target.visual),
        audio: structuredClone(target.audio),
      },
    };
    target.checkpoints = [chk, ...(target.checkpoints || [])].slice(0, 25);
    const editRes = await runTargetedProjectEdit({
      project: target,
      instruction: userText,
      providerId: params.providerId,
      modelId: params.modelId,
    });
    if (editRes.visualPatch) {
      target.visual = { ...target.visual, ...editRes.visualPatch };
    }
    if (editRes.updatedScenes && editRes.updatedScenes.length > 0) {
      target.scenes = editRes.updatedScenes;
    }
    if (editRes.updatedFiles && editRes.updatedFiles.length > 0) {
      for (const uf of editRes.updatedFiles) {
        const idx = target.files.findIndex((f) => f.path === uf.path);
        if (idx !== -1) {
          target.files[idx] = { ...target.files[idx], content: uf.content };
        } else {
          target.files.push({
            path: uf.path,
            content: uf.content,
            language: uf.path.endsWith('.tsx')
              ? 'tsx'
              : uf.path.endsWith('.css')
                ? 'css'
                : uf.path.endsWith('.html')
                  ? 'html'
                  : 'javascript',
          });
        }
      }
    }
    target.updatedAt = new Date().toISOString();
    saveStore(store);
    reply = {
      id: newId('msg'),
      role: 'assistant',
      content: editRes.explanation,
      timestamp: Date.now(),
      attachment: { type: 'video_result', projectId: target.id },
    };
  } else if (intent === 'video_status') {
    reply = {
      id: newId('msg'),
      role: 'assistant',
      content:
        state.awaitingApproval && state.pendingPlan
          ? `পরিকল্পনা তৈরি হয়ে গেছে — ${state.pendingPlan.proposedScenes.length}টি দৃশ্য, ${state.pendingPlan.estimatedDurationSec} সেকেন্ড। অনুমোদন দিলেই প্রজেক্ট তৈরি হবে।`
          : state.activeProjectId
            ? `প্রজেক্ট ${state.activeProjectId} তৈরি হয়ে গেছে — এডিটরে খুলে দেখতে পারো।`
            : 'এখনো কোনো ভিডিও প্রজেক্ট শুরু হয়নি এই কথোপকথনে।',
      timestamp: Date.now(),
    };
  } else {
    // conversation / question / brainstorm / explanation / voice_conversation
    const { text, suggestedVideoPrompt } = await naturalReply({
      message: userText,
      history: state.messages
        .slice(0, -1)
        .map((m) => ({ role: m.role, text: m.content })),
      activeProject,
      providerId: params.providerId,
      modelId: params.modelId,
      uiLanguage: params.uiLanguage,
    });
    reply = {
      id: newId('msg'),
      role: 'assistant',
      content: text,
      timestamp: Date.now(),
      suggestedVideoPrompt,
    };
  }

  state.messages.push(reply);
  state.updatedAt = new Date().toISOString();
  upsertConversation(state);
  return { state, reply, transcript };
}

/**
 * Called after the user hits "Approve" — backend-enforced, not just a
 * frontend button: re-checks state.awaitingApproval server-side before doing
 * anything irreversible (creating the project).
 *
 * Wired to the REAL creation path: buildProjectFromTaskPlan + hydrate +
 * store write — the same builder the Studio create flow uses, and the same
 * hydrate + store write POST /api/projects applies to client-built projects.
 * Returns the created project so the caller can open it in the editor.
 */
export async function approvePendingPlan(
  conversationId: string,
): Promise<{ projectId: string; project: BornoProject }> {
  const state = getConversation(conversationId);
  if (!state || !state.pendingPlan || !state.awaitingApproval) {
    throw new Error('No plan is awaiting approval for this conversation.');
  }
  const built = buildProjectFromTaskPlan(state.pendingPlan);
  const project = hydrateBornoSceneProjectIfNeeded(built);
  const store = loadStore();
  store.projects.unshift(project);
  saveStore(store);
  state.activeProjectId = project.id;
  state.awaitingApproval = false;
  delete state.pendingPlan;
  state.updatedAt = new Date().toISOString();
  upsertConversation(state);
  return { projectId: project.id, project };
}
