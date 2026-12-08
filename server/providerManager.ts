import { GoogleGenAI } from '@google/genai';
import type {
  AgentAttemptDiagnostic,
  AgentErrorDiagnostics,
  AgentReadinessSnapshot,
  AgentRole,
  BuiltInAgentReadiness,
  ErrorClassification,
  ProviderConfig,
} from '../src/types/bornomotion.ts';
import {
  computeProviderRuntimeStatus,
  getDecryptedProviderKeys,
  loadStore,
  saveStore,
} from './storage.ts';
import type { StoredData, StoredKeySecret } from './storage.ts';
import { redactSecretsFromText } from './cryptoVault.ts';

export type AgentRequiredCapability =
  | 'text'
  | 'jsonOutput'
  | 'reasoning'
  | 'coding'
  | 'vision'
  | 'audioInput'
  | 'imageGeneration'
  | 'videoGeneration';

export interface BuiltInAgentDefinition {
  role: AgentRole;
  name: string;
  nameBn: string;
  description: string;
  requiredCapabilities: AgentRequiredCapability[];
  preferReasoning: boolean;
  preferJson: boolean;
}

export const BUILT_IN_AGENTS: Record<AgentRole, BuiltInAgentDefinition> = {
  orchestrator: {
    role: 'orchestrator',
    name: 'Master Orchestrator Agent',
    nameBn: 'মাস্টার অর্কেস্ট্রেটর এজেন্ট',
    description: 'Plans full video productions and coordinates all specialist sub-agents.',
    requiredCapabilities: ['text', 'jsonOutput'],
    preferReasoning: true,
    preferJson: true,
  },
  research: {
    role: 'research',
    name: 'Research Agent',
    nameBn: 'রিসার্চ এজেন্ট',
    description: 'Gathers facts, references, angles, and audience hooks for a topic.',
    requiredCapabilities: ['text'],
    preferReasoning: true,
    preferJson: false,
  },
  script: {
    role: 'script',
    name: 'Script Agent',
    nameBn: 'স্ক্রিপ্ট এজেন্ট',
    description: 'Writes natural Bengali/English voiceover scripts and narration beats.',
    requiredCapabilities: ['text'],
    preferReasoning: false,
    preferJson: true,
  },
  storyboard: {
    role: 'storyboard',
    name: 'Storyboard Agent',
    nameBn: 'স্টোরিবোর্ড এজেন্ট',
    description: 'Structures timed scenes, camera moves, transitions, and on-screen copy.',
    requiredCapabilities: ['text', 'jsonOutput'],
    preferReasoning: false,
    preferJson: true,
  },
  coding: {
    role: 'coding',
    name: 'Coding Agent',
    nameBn: 'কোডিং এজেন্ট',
    description: 'Generates and edits Remotion, React TSX, HTML5 Canvas, and SVG motion code.',
    requiredCapabilities: ['text', 'coding'],
    preferReasoning: true,
    preferJson: true,
  },
  design: {
    role: 'design',
    name: 'Design Agent',
    nameBn: 'ডিজাইন এজেন্ট',
    description: 'Refines visual hierarchy, typography, palettes, and scene composition.',
    requiredCapabilities: ['text'],
    preferReasoning: false,
    preferJson: true,
  },
  animation: {
    role: 'animation',
    name: 'Animation Agent',
    nameBn: 'অ্যানিমেশন এজেন্ট',
    description: 'Designs motion keyframes, kinetic typography, camera paths, and transitions.',
    requiredCapabilities: ['text'],
    preferReasoning: false,
    preferJson: true,
  },
  audio: {
    role: 'audio',
    name: 'Audio Agent',
    nameBn: 'অডিও এজেন্ট',
    description: 'Creates SRT subtitles, audio cues, SFX plans, and voiceover transcripts.',
    requiredCapabilities: ['text'],
    preferReasoning: false,
    preferJson: true,
  },
  debugging: {
    role: 'debugging',
    name: 'Debugging Agent',
    nameBn: 'ডিবাগিং এজেন্ট',
    description: 'Diagnoses build, bundle, and runtime sandbox errors and produces minimal patches.',
    requiredCapabilities: ['text', 'coding'],
    preferReasoning: true,
    preferJson: true,
  },
  qa: {
    role: 'qa',
    name: 'Quality Assurance Agent',
    nameBn: 'কোয়ালিটি অ্যাসিউরেন্স এজেন্ট',
    description: 'Audits scripts, timing, spelling, layout safety, and render readiness.',
    requiredCapabilities: ['text'],
    preferReasoning: true,
    preferJson: true,
  },
};

export const BUILT_IN_AGENT_LIST: BuiltInAgentDefinition[] = [
  BUILT_IN_AGENTS.orchestrator,
  BUILT_IN_AGENTS.research,
  BUILT_IN_AGENTS.script,
  BUILT_IN_AGENTS.storyboard,
  BUILT_IN_AGENTS.coding,
  BUILT_IN_AGENTS.design,
  BUILT_IN_AGENTS.animation,
  BUILT_IN_AGENTS.audio,
  BUILT_IN_AGENTS.debugging,
  BUILT_IN_AGENTS.qa,
];

export interface UnifiedLLMRequest {
  agentRole?: AgentRole;
  requiredCapabilities?: AgentRequiredCapability[];
  systemInstruction?: string;
  prompt: string;
  jsonMode?: boolean;
  preferredProviderId?: string;
  preferredModelId?: string;
  timeoutMs?: number;
  audioBase64?: { mimeType: string; data: string };
  maxOutputTokens?: number;
  excludeProviderIds?: string[];
}

export interface UnifiedLLMResponse {
  text: string;
  agentRole: AgentRole;
  agentName: string;
  providerId: string;
  providerName: string;
  modelId: string;
  latencyMs: number;
  failoverAttempted: boolean;
  attempts: AgentAttemptDiagnostic[];
  truncated?: boolean;
}

export class AgentExecutionError extends Error {
  public readonly diagnostics: AgentErrorDiagnostics;
  public readonly statusCode: number;

  constructor(diagnostics: AgentErrorDiagnostics, statusCode = 400) {
    super(diagnostics.message);
    this.name = 'AgentExecutionError';
    this.diagnostics = diagnostics;
    this.statusCode = statusCode;
  }
}

export function extractAgentErrorDiagnostics(
  err: unknown,
  fallbackAgent: AgentRole = 'orchestrator',
): AgentErrorDiagnostics {
  if (err instanceof AgentExecutionError) {
    return err.diagnostics;
  }
  const agentDef = BUILT_IN_AGENTS[fallbackAgent] ?? BUILT_IN_AGENTS.orchestrator;
  const rawMessage = redactSecretsFromText(err instanceof Error ? err.message : String(err));
  const httpStatus = (err as { statusCode?: number; status?: number })?.statusCode ??
    (err as { status?: number })?.status;
  const errClass = classifyHttpError(httpStatus ?? 0, rawMessage);
  // A JSON parse failure means the provider DID answer — the answer was
  // truncated/invalid. Report it as invalid_json, never as "network".
  const errorCategory: ErrorClassification =
    err instanceof SyntaxError || /json/i.test(rawMessage) ? 'invalid_json' : errClass;
  return {
    agent: agentDef.role,
    agentName: agentDef.name,
    providerId: 'none',
    providerName: 'Unresolved',
    modelId: 'none',
    errorCategory,
    ...(httpStatus ? { httpStatus } : {}),
    message: rawMessage || 'Agent execution failed.',
    hintBn: hintBnForErrorClass(errorCategory),
    failoverAttempted: false,
    compatibleProviderAvailable: false,
    compatibleProvidersCount: 0,
    attempts: [],
  };
}

function isBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '::' ||
    lower === '0.0.0.0' ||
    lower === '169.254.169.254' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower.startsWith('fe80:') ||
    lower.startsWith('fc') ||
    lower.startsWith('fd') ||
    lower.startsWith('::ffff:')
  ) {
    return true;
  }
  const parts = lower.split('.').map(Number);
  if (parts.length === 4 && parts.every((n) => !Number.isNaN(n))) {
    if (parts[0] === 10 || parts[0] === 0) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
  }
  return false;
}

export function validateExternalHttpsUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl.trim());
  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS provider URLs are permitted.');
  }
  if (isBlockedHost(parsed.hostname)) {
    throw new Error('Blocked private or loopback host.');
  }
  return parsed;
}

export function classifyHttpError(status: number, message: string): ErrorClassification {
  const lower = message.toLowerCase();
  if (status === 429) return '429_rate_limit';
  // Fix 9: "Permission denied" (403 / PERMISSION_DENIED) আলাদা শ্রেণি — এটা
  // কী ভুল নয়, API/প্রজেক্ট/মডেলের অনুমতির সমস্যা।
  if (
    lower.includes('permission_denied') ||
    lower.includes('permission denied') ||
    lower.includes('permissiondenied') ||
    lower.includes('api not enabled') ||
    lower.includes('does not have permission') ||
    lower.includes('service account does not have')
  ) {
    return 'permission_denied';
  }
  if (status === 401 || status === 403) {
    if (
      status === 403 &&
      (lower.includes('model') || lower.includes('not available') || lower.includes('tier'))
    ) {
      return 'model_unavailable';
    }
    return '401_403_auth';
  }
  if (status === 402) return '402_quota';
  if (status === 404) {
    if (lower.includes('model') || lower.includes('not found') || lower.includes('no endpoints')) {
      return 'model_unavailable';
    }
    return 'invalid_request';
  }
  if (status === 400 || status === 422) {
    if (lower.includes('api_key_invalid') || lower.includes('api key not valid')) {
      return '401_403_auth';
    }
    // A decommissioned model is gone for good, exactly like a 404 "model
    // does not exist": Groq answers HTTP 400 "The model qwen-qwq-32b has
    // been decommissioned and is no longer supported." Without this, the
    // executor's retire logic never fired and qwq-32b stayed the first
    // candidate on every Groq request, failing with the same 400 forever.
    if (
      lower.includes('model') &&
      (lower.includes('not found') ||
        lower.includes('invalid model') ||
        lower.includes('does not exist') ||
        lower.includes('decommission') ||
        lower.includes('no longer supported'))
    ) {
      return 'model_unavailable';
    }
    return 'invalid_request';
  }
  if (status >= 500) return '5xx_server';
  if (lower.includes('timeout') || lower.includes('abort')) return 'timeout';
  if (lower.includes('rate') || lower.includes('resource_exhausted') || lower.includes('too many requests')) {
    return '429_rate_limit';
  }
  if (
    lower.includes('permission') ||
    lower.includes('api_key_invalid') ||
    lower.includes('invalid api key') ||
    lower.includes('unauth') ||
    lower.includes('missing_api_key')
  ) {
    return '401_403_auth';
  }
  if (lower.includes('quota') || lower.includes('billing') || lower.includes('insufficient credits')) {
    return '402_quota';
  }
  if (lower.includes('model not found') || lower.includes('no endpoints found')) {
    return 'model_unavailable';
  }
  return 'network';
}

function getGeminiClient(apiKeyOverride?: string): GoogleGenAI {
  const userKeys = getDecryptedProviderKeys('gemini-server');
  const apiKey =
    apiKeyOverride?.trim() ||
    userKeys[0]?.key?.trim() ||
    process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw Object.assign(
      new Error(
        'No Gemini API key configured. Enter your Gemini API key (AIza...) in Settings or configure GEMINI_API_KEY.',
      ),
      { statusCode: 401 },
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export const VERIFIED_PROVIDER_MODEL_CATALOG: Record<string, string[]> = {
  'gemini-server': [
    'gemini-4-hydrogen',
    'gemini-3.1-flash-lite',
    'gemini-4-neon',
    'gemini-4-carbon',
    'gemini-4-argon',
  ],
  // FreeModel free plan (verified against freemodel.in, 2026-12-06):
  // GPT-6.2 Astra, GPT-6 Luna, Claude Haiku 5.5, GLM-5.3 Flash and
  // DeepSeek V4.1 Flash 1017 — 1M tokens/month. The old entries
  // ('llama-3.3-70b-instruct', 'deepseek-v3', 'qwen-2.5-72b-instruct',
  // 'freemodel/auto') do not exist on freemodel.in and made every
  // verification fail with HTTP 404 "model does not exist".
  freemodel: [
    'claude-haiku-5.5',
    'gpt-6-luna',
    'gpt-6.2-astra',
    'glm-5.3-flash',
    'deepseek-v4.1-flash-1017',
  ],
  // OpenRouter (verified alive 2026-12-08 via the public /api/v1/models list:
  // $0 pricing, >=1 endpoint each, response_format supported except
  // nemotron-3.5-lightning which the 400/422 retry covers). The old entries
  // were removed from OpenRouter and every generation 404'd on them:
  // 'meta-llama/llama-3.3-70b-instruct:free', 'deepseek/deepseek-chat-v3-0324:free'
  // and 'google/gemma-3-27b-it:free' no longer exist; the paid slugs
  // 'google/gemini-2.5-flash' and 'anthropic/claude-3.5-sonnet' are gone too.
  // 'openrouter/free' stays only as a last-resort router before the paid
  // qwen fallback — it is a router, not a model, and did not save generation
  // on its own. Never add a :free entry here without checking the live list.
  openrouter: [
    'google/gemma-4-31b-it:free',
    'google/gemma-4-26b-a4b-it:free',
    'nvidia/nemotron-3.5-lightning:free',
    'nvidia/nemotron-3.5-super-vl:free',
    'openrouter/free',
    'qwen/qwen-2.5-72b-instruct',
  ],
  llmsrelay: ['gpt-4o-mini', 'llama-3.3-70b-instruct', 'deepseek-chat'],
  // Groq (verified alive 2026-12-08 — only these three still exist on the
  // live Groq model list). The old entries are all decommissioned:
  // 'llama-3.3-70b-versatile' and 'llama-3.1-8b-instant' are gone since
  // Aug 2026, 'qwen-qwq-32b' answers HTTP 400 "model decommissioned",
  // 'mixtral-8x7b-32768' is gone. Keeping a dead model in this list made
  // the switch hook treat it as servable, so a stored qwq-32b pin was
  // never repointed and was tried first on every Groq request. The first
  // entry is the default Groq model: gpt-oss-20b.
  groq: ['gpt-oss-20b', 'gpt-oss-120b', 'qwen/qwen3.8-27b'],
  cerebras: ['llama-3.3-70b', 'llama3.1-8b', 'qwen-3-32b'],
  together: [
    'meta-llama/Llama-3.3-70B-Instruct-Turbo',
    'Qwen/Qwen2.5-72B-Instruct-Turbo',
    'deepseek-ai/DeepSeek-V3',
  ],
  fireworks: [
    'accounts/fireworks/models/llama-v3p3-70b-instruct',
    'accounts/fireworks/models/deepseek-v3',
    'accounts/fireworks/models/qwen2p5-72b-instruct',
  ],
  mistral: [
    'mistral-large-latest',
    'mistral-small-latest',
    'codestral-latest',
  ],
  cohere: ['command-a-03-2025', 'command-r-plus-08-2024', 'command-r-08-2024'],
  deepseek: ['deepseek-chat', 'deepseek-reasoner'],
  anthropic: [
    'claude-sonnet-4-20250514',
    'claude-3-7-sonnet-latest',
    'claude-3-5-sonnet-latest',
    'claude-3-5-haiku-latest',
  ],
  zai: ['glm-4.5', 'glm-4-plus', 'glm-4-flash'],
  dahl: ['default'],
  aihubmix: ['gpt-4o-mini', 'claude-3-5-sonnet-latest', 'deepseek-chat'],
  agentrouter: ['auto', 'gpt-4o-mini', 'claude-3-5-sonnet'],
  xpiki: [
    'claude-sonnet-5-5',
    'claude-opus-5-5',
    'claude-fable-5-1',
    'claude-haiku-5-5',
    'claude-sonnet-4-6',
    'claude-haiku-4-5',
  ],
  xai: ['grok-2-latest', 'grok-3-beta', 'grok-3-mini-beta'],
  perplexity: ['sonar-pro', 'sonar', 'sonar-reasoning-pro'],
  nvidia: [
    'meta/llama-3.3-70b-instruct',
    'deepseek-ai/deepseek-r1',
    'qwen/qwen2.5-72b-instruct',
  ],
  sambanova: [
    'Meta-Llama-3.3-70B-Instruct',
    'DeepSeek-R1',
    'Qwen2.5-72B-Instruct',
  ],
};

/**
 * Model ids verified DEAD on 2026-12-08 (explicit list only — never
 * guessed). A stored pin on one of these is unservable even when it still
 * sits in a provider's availableModels (live discovery listed it before
 * it died) or in an old catalog. Used by applyPrimaryProviderSwitch and
 * reconcileStaleProviderState to repoint the pin at the provider's first
 * verified catalog model. Groq: qwen-qwq-32b died with HTTP 400 "model
 * decommissioned" on the live 2026-12-08 video test; the llama/mixtral
 * entries are gone since Aug 2026.
 */
export const DECOMMISSIONED_PROVIDER_MODELS: Record<string, string[]> = {
  groq: [
    'llama-3.3-70b-versatile',
    'llama-3.1-8b-instant',
    'qwen-qwq-32b',
    'mixtral-8x7b-32768',
  ],
};

/**
 * One-time reconciliation of stale provider state. Runs lazily on the
 * first resolution after server start (see resolveCompatibleProvidersForRequest):
 * the switch hook only runs when primaryProviderId CHANGES in PUT
 * /api/settings, so a switch made BEFORE a deploy never revived anything
 * — and the Firestore mirror carries no settings, so after a redeploy the
 * stored primary, keys and model pins are whatever the last save left,
 * including pins on models that have since been decommissioned.
 * Idempotent and additive-only: it only repoints a stored modelId that is
 * on the known-dead list (to the provider's first verified catalog model),
 * drops dead ids from availableModels, and revives transient
 * 'rate_limited' marks older than the cooldown (exactly what the switch
 * hook does for a fresh switch). Auth/quota failures are NOT touched.
 * Returns true when anything changed (caller persists the store).
 */
export function reconcileStaleProviderState(store: StoredData): boolean {
  let changed = false;
  for (const p of store.providers) {
    const catalog = VERIFIED_PROVIDER_MODEL_CATALOG[p.id] ?? [];
    const dead = DECOMMISSIONED_PROVIDER_MODELS[p.id] ?? [];
    if (dead.length > 0 && dead.includes(p.modelId) && catalog.length > 0) {
      p.modelId = catalog[0];
      changed = true;
    }
    if (Array.isArray(p.availableModels) && dead.length > 0) {
      const kept = p.availableModels.filter((m) => !dead.includes(m));
      if (kept.length !== p.availableModels.length) {
        p.availableModels = kept;
        changed = true;
      }
    }
  }
  for (const keys of Object.values(store.encryptedProviderKeys ?? {})) {
    for (const k of keys ?? []) {
      if (k.status === 'rate_limited' && k.lastUsedAt) {
        const last = Date.parse(k.lastUsedAt);
        if (!Number.isNaN(last) && Date.now() - last >= RATE_LIMIT_COOLDOWN_MS) {
          k.status = 'active';
          k.lastError = undefined;
          changed = true;
        }
      }
    }
  }
  return changed;
}

export function detectProviderFromApiKey(
  rawKey: string,
  preferredProviderId?: string,
): string {
  const trimmed = rawKey.trim();
  const explicit =
    preferredProviderId &&
    preferredProviderId.trim() !== '' &&
    preferredProviderId.trim().toLowerCase() !== 'auto'
      ? preferredProviderId.trim()
      : undefined;

  if (explicit) return explicit;

  if (/^fm_(live_|test_)?[0-9A-Za-z_-]{6,}/i.test(trimmed)) return 'freemodel';
  if (/^AIza[0-9A-Za-z_-]{20,}/.test(trimmed)) return 'gemini-server';
  if (/^sk-or-v1-[0-9A-Za-z_-]{16,}/.test(trimmed)) return 'openrouter';
  if (/^gsk_[0-9A-Za-z_-]{16,}/.test(trimmed)) return 'groq';
  if (/^sk-ant-[0-9A-Za-z_-]{16,}/.test(trimmed)) return 'anthropic';
  if (/^csk-[0-9A-Za-z_-]{16,}/.test(trimmed)) return 'cerebras';
  if (/^fw_[0-9A-Za-z_-]{12,}/.test(trimmed)) return 'fireworks';
  if (/^nvapi-[0-9A-Za-z_-]{16,}/.test(trimmed)) return 'nvidia';
  if (/^xai-[0-9A-Za-z_-]{16,}/.test(trimmed)) return 'xai';
  if (/^pplx-[0-9A-Za-z_-]{16,}/.test(trimmed)) return 'perplexity';
  if (/^r8_[0-9A-Za-z_-]{16,}/.test(trimmed)) return 'replicate';
  if (/^hf_[0-9A-Za-z_-]{16,}/.test(trimmed)) return 'huggingface';
  if (/^sk-[0-9A-Za-z_-]{20,}/.test(trimmed)) return 'deepseek';
  return 'openrouter';
}

export function formatHumanReadableConnectError(
  providerName: string,
  errClass: ErrorClassification,
  rawMessage: string,
): string {
  const cleaned = redactSecretsFromText(rawMessage).trim();
  if (errClass === 'permission_denied') {
    return `${providerName} AI-র অনুমতি নেই (403)। API কী/প্রজেক্ট/মডেলের অনুমতি দেখুন — ${cleaned}`;
  }
  if (errClass === '401_403_auth') {
    return `${providerName} API Key সঠিক নয় বা অনুমোদিত নয় (Invalid API Key / HTTP 401-403) — ${cleaned}`;
  }
  if (errClass === '429_rate_limit') {
    return `${providerName} রেট লিমিট অতিক্রম করেছে — অনুরোধ বেশি, এক মিনিট পরে চেষ্টা করুন (HTTP 429) — ${cleaned}`;
  }
  if (errClass === '402_quota') {
    return `${providerName} কোটা বা ব্যালেন্স শেষ হয়েছে (Quota / Billing exceeded / HTTP 402) — ${cleaned}`;
  }
  if (errClass === 'model_unavailable') {
    return `${providerName} মডেলটি এই অ্যাকাউন্টের জন্য উপলব্ধ নয় (Model unavailable) — ${cleaned}`;
  }
  if (errClass === 'invalid_request') {
    return `${providerName} রিকোয়েস্ট ফরম্যাট গ্রহণ করেনি (Invalid request / HTTP 400) — ${cleaned}`;
  }
  if (errClass === 'timeout') {
    return `${providerName} সার্ভার রেসপন্স করতে বেশি সময় নিচ্ছে (Connection timed out) — ${cleaned}`;
  }
  if (errClass === '5xx_server') {
    return `${providerName} সার্ভার সাময়িকভাবে ডাউন আছে (Provider server error 5xx) — ${cleaned}`;
  }
  return `${providerName} সার্ভারে সংযোগ করা যায়নি (Network / Provider unreachable) — ${cleaned}`;
}

/** Fix 9: এরর শ্রেণি অনুযায়ী বাংলায় করণীয় — সার্ভার এরর বডির hintBn। */
export function hintBnForErrorClass(errClass: ErrorClassification): string {
  switch (errClass) {
    case 'permission_denied':
      return 'AI-র অনুমতি নেই (403)। API কী/প্রজেক্ট/মডেলের অনুমতি দেখুন — Google Cloud-এ Generative Language API চালু আছে কিনা ও কী-র restriction দেখুন।';
    case '429_rate_limit':
      return 'অনুরোধ বেশি, এক মিনিট পরে চেষ্টা করুন।';
    case '401_403_auth':
      return 'API কী যাচাই করুন — সেটিংসে গিয়ে সঠিক কী দিয়ে আবার সংযোগ যাচাই করুন।';
    case '402_quota':
      return 'কোটা/ব্যালেন্স শেষ — প্রোভাইডারের বিলিং বা ফ্রি কোটা দেখুন।';
    case 'model_unavailable':
      return 'মডেলটি এই অ্যাকাউন্টে উপলব্ধ নয় — অন্য মডেল বাছুন।';
    case 'no_active_provider':
    case 'no_compatible_provider':
      return 'সেটিংসে গিয়ে প্রোভাইডারের API কী দিন ও সংযোগ যাচাই করুন।';
    case 'invalid_json':
      return 'এজেন্টের উত্তর কেটে গেছে — আবার চেষ্টা করুন, প্রয়োজনে ছোট টপিক দিন।';
    case 'timeout':
      return 'সার্ভার দেরি করছে — একটু পরে আবার চেষ্টা করুন।';
    case '5xx_server':
      return 'প্রোভাইডারের সার্ভার সাময়িক সমস্যায় আছে — একটু পরে আবার চেষ্টা করুন।';
    case 'invalid_request':
      return 'অনুরোধটি গ্রহণ হয়নি — টপিক/সেটিংস দেখে আবার চেষ্টা করুন।';
    case 'network':
    default:
      return 'সার্ভারে সংযোগ হচ্ছে না — নেট ও সার্ভার চালু আছে কিনা দেখুন।';
  }
}

export function isNonGenerationModelId(modelId: string): boolean {
  const lower = modelId.toLowerCase();
  return (
    lower.includes('whisper') ||
    lower.includes('embedding') ||
    lower.includes('text-embedding') ||
    lower.includes('bge-') ||
    lower.includes('rerank') ||
    lower.includes('moderation') ||
    lower.includes('llama-guard') ||
    lower.includes('prompt-guard') ||
    lower.includes('tts') ||
    lower.includes('transcribe') ||
    lower.includes('stable-diffusion') ||
    lower.includes('flux-') ||
    lower.includes('sdxl') ||
    lower.includes('dall-e') ||
    lower.includes('imagen') ||
    lower.includes('lyria') ||
    lower.includes('veo') ||
    lower.includes('sora') ||
    lower.includes('midjourney') ||
    lower.includes('-image') ||
    lower.includes('nano-banana') ||
    lower.includes('-live') ||
    lower.includes('genie-') ||
    lower.includes('decision-') ||
    lower.includes('aqa')
  );
}

export function isDeprecatedGeminiModelId(modelId: string): boolean {
  const lower = modelId.toLowerCase();
  return (
    lower.startsWith('gemini-1.0') ||
    lower.startsWith('gemini-1.5') ||
    lower === 'gemini-pro' ||
    lower === 'gemini-pro-vision' ||
    lower.startsWith('gemini-2.0')
  );
}

export function inferModelCapabilities(
  provider: ProviderConfig,
  modelId: string,
): ProviderConfig['capabilities'] {
  const lower = (modelId || provider.modelId || '').toLowerCase();
  const isGemini =
    provider.protocol === 'gemini-native' ||
    (lower.includes('gemini') && !lower.includes('/'));

  if (isNonGenerationModelId(lower)) {
    return {
      text: false,
      vision: false,
      toolCalling: false,
      jsonOutput: false,
      reasoning: false,
      imageAudioVideo: false,
      contextLength: 0,
      maxOutput: 0,
    };
  }

  const vision =
    isGemini ||
    lower.includes('vision') ||
    lower.includes('vl') ||
    lower.includes('claude-3') ||
    lower.includes('claude-sonnet') ||
    lower.includes('claude-opus') ||
    lower.includes('gpt-4o') ||
    lower.includes('gemini-2.5') ||
    lower.includes('gemini-3') ||
    lower.includes('gemini-4') ||
    lower.includes('pixtral') ||
    lower.includes('llava') ||
    lower.includes('grok-2-vision');

  const imageAudioVideo =
    isGemini ||
    lower.includes('omni') ||
    lower.includes('audio') ||
    lower.includes('multimodal');

  const reasoning =
    isGemini ||
    lower.includes('70b') ||
    lower.includes('72b') ||
    lower.includes('405b') ||
    lower.includes('r1') ||
    lower.includes('reason') ||
    lower.includes('qwq') ||
    lower.includes('sonnet') ||
    lower.includes('opus') ||
    lower.includes('deepseek') ||
    lower.includes('mistral-large') ||
    lower.includes('codestral') ||
    lower.includes('command-a') ||
    lower.includes('command-r-plus') ||
    lower.includes('grok-3');

  const jsonOutput =
    !lower.includes('instruct-v0.1') && !lower.includes('base');

  const toolCalling =
    isGemini ||
    lower.includes('llama-3') ||
    lower.includes('qwen') ||
    lower.includes('claude-') ||
    lower.includes('mistral') ||
    lower.includes('command') ||
    lower.includes('deepseek') ||
    lower.includes('gpt-4') ||
    lower.includes('glm-4') ||
    lower.includes('auto');

  return {
    text: true,
    vision,
    toolCalling,
    jsonOutput,
    reasoning,
    imageAudioVideo,
    contextLength: isGemini ? 1048576 : 128000,
    maxOutput: isGemini ? 65536 : 8192,
  };
}

function modelMatchesRequiredCapabilities(
  provider: ProviderConfig,
  modelId: string,
  required: AgentRequiredCapability[],
  hasAudioInput: boolean,
): boolean {
  const caps = inferModelCapabilities(provider, modelId);
  const lower = modelId.toLowerCase();

  if (required.includes('imageGeneration')) {
    // Never select a text-only model for dedicated image generation
    return lower.includes('image') || lower.includes('nano-banana') || lower.includes('imagen');
  }
  if (required.includes('videoGeneration')) {
    // Never select a text-only model for dedicated video generation
    return lower.includes('omni') || lower.includes('veo') || lower.includes('sora');
  }
  if (!caps.text) return false;
  if ((hasAudioInput || required.includes('audioInput')) && !caps.imageAudioVideo) {
    return false;
  }
  if (required.includes('vision') && !caps.vision) {
    return false;
  }
  return true;
}

export function selectCandidateModelsForTask(
  provider: ProviderConfig,
  req?: UnifiedLLMRequest,
): string[] {
  const agentDef = req?.agentRole ? BUILT_IN_AGENTS[req.agentRole] : undefined;
  const requiredCaps: AgentRequiredCapability[] = [
    ...(req?.requiredCapabilities ?? agentDef?.requiredCapabilities ?? ['text']),
  ];
  const hasAudioInput = Boolean(req?.audioBase64);

  const pool = new Set<string>();
  const liveDiscovered = (provider.availableModels ?? []).filter((m) => m?.trim());

  // The pinned model belongs to the pinned provider only. Without this
  // guard, pinning FreeModel/claude-haiku-5.5 made OpenRouter try
  // 'claude-haiku-5.5' first (+600) — a model OpenRouter does not serve —
  // burning the first attempt on an impossible model.
  if (req?.preferredModelId?.trim() && (!req.preferredProviderId || req.preferredProviderId === provider.id)) {
    pool.add(req.preferredModelId.trim());
  }
  if (provider.modelId?.trim()) {
    pool.add(provider.modelId.trim());
  }
  for (const m of liveDiscovered) {
    pool.add(m.trim());
  }
  // Only mix verified catalog models if live discovery hasn't returned an exhaustive list,
  // or to provide known-good fallback routes for standard providers
  for (const m of VERIFIED_PROVIDER_MODEL_CATALOG[provider.id] ?? []) {
    if (m?.trim()) pool.add(m.trim());
  }

  const candidates = Array.from(pool).filter((m) => {
    if (provider.protocol === 'gemini-native' && isDeprecatedGeminiModelId(m)) {
      return false;
    }
    return modelMatchesRequiredCapabilities(provider, m, requiredCaps, hasAudioInput);
  });

  const catalogOrder = VERIFIED_PROVIDER_MODEL_CATALOG[provider.id] ?? [];
  const preferCoding = requiredCaps.includes('coding') || agentDef?.role === 'coding' || agentDef?.role === 'debugging';
  const preferReasoning = Boolean(agentDef?.preferReasoning || requiredCaps.includes('reasoning'));

  candidates.sort((a, b) => {
    const scoreModel = (m: string): number => {
      let s = 0;
      const caps = inferModelCapabilities(provider, m);
      const lower = m.toLowerCase();

      if (req?.preferredModelId && m === req.preferredModelId) s += 600;
      if (m === provider.modelId && provider.health === 'healthy') s += 260;
      else if (m === provider.modelId) s += 120;

      if (liveDiscovered.includes(m)) s += 140;
      const catIdx = catalogOrder.indexOf(m);
      if (catIdx !== -1) s += Math.max(25, 130 - catIdx * 18);

      // For OpenRouter, prefer :free or openrouter/free routes if user hasn't verified a paid model yet
      if (provider.id === 'openrouter') {
        if (lower === 'openrouter/free' || lower.endsWith(':free')) {
          s += provider.health === 'healthy' && !provider.modelId.endsWith(':free') ? 10 : 180;
        }
      }

      if (req?.jsonMode && caps.jsonOutput) s += 55;
      if (hasAudioInput && caps.imageAudioVideo) s += 220;
      if (preferReasoning && caps.reasoning) s += 50;
      if (preferCoding && (lower.includes('coder') || lower.includes('codestral') || lower.includes('sonnet') || lower.includes('deepseek') || lower.includes('neon') || lower.includes('70b'))) {
        s += 45;
      }
      if (caps.toolCalling) s += 15;
      if (lower.includes('preview') || lower.includes('experimental')) s -= 15;
      if (lower.includes('guard') || lower.includes('moderation')) s -= 500;
      return s;
    };
    return scoreModel(b) - scoreModel(a);
  });

  return candidates.slice(0, 6);
}

function extractOpenAITextContent(data: {
  choices?: Array<{
    message?: {
      content?: string | Array<{ type?: string; text?: string }>;
      reasoning_content?: string;
    };
    text?: string;
  }>;
  content?: Array<{ type?: string; text?: string }>;
}): string {
  const msg = data.choices?.[0]?.message;
  if (typeof msg?.content === 'string' && msg.content.trim()) {
    return msg.content;
  }
  if (Array.isArray(msg?.content)) {
    const joined = msg.content
      .map((part) => (typeof part?.text === 'string' ? part.text : ''))
      .join('')
      .trim();
    if (joined) return joined;
  }
  if (typeof msg?.reasoning_content === 'string' && msg.reasoning_content.trim()) {
    return msg.reasoning_content;
  }
  if (typeof data.choices?.[0]?.text === 'string' && data.choices[0].text.trim()) {
    return data.choices[0].text;
  }
  const anthropicText = data.content
    ?.filter((c) => c.type === 'text' && typeof c.text === 'string')
    .map((c) => c.text)
    .join('')
    .trim();
  if (anthropicText) return anthropicText;
  return '';
}

function shouldRetryWithoutResponseFormat(status: number, rawBody: string): boolean {
  if (status !== 400 && status !== 422) return false;
  const lower = rawBody.toLowerCase();
  return (
    lower.includes('response_format') ||
    lower.includes('json_object') ||
    lower.includes('json mode') ||
    lower.includes('structured') ||
    lower.includes('unsupported') ||
    lower.includes('not supported') ||
    lower.includes('provider returned error') ||
    lower.includes('invalid parameter') ||
    lower.includes('extra_forbidden')
  );
}

interface SingleProviderCallResult {
  text: string;
  retriedWithoutJsonFormat: boolean;
  truncated?: boolean;
}

async function callSingleProvider(
  provider: ProviderConfig,
  modelId: string,
  req: UnifiedLLMRequest,
  apiKeyOverride?: string,
): Promise<SingleProviderCallResult> {
  const timeoutMs = req.timeoutMs ?? 45000;
  // TPM-aware cap: on ceilinged providers (Groq free: 8,000 TPM) the
  // declared max_tokens must fit inside the budget or the call is
  // rejected at admission. Computed once here so all three branches
  // (Gemini-native, Anthropic-compatible, OpenAI-compatible) declare
  // the same capped value.
  const effectiveMaxTokens = computeEffectiveMaxTokens(provider.id, req);

  if (provider.protocol === 'gemini-native') {
    const userKeys = getDecryptedProviderKeys(provider.id);
    const envKey = process.env.GEMINI_API_KEY?.trim();
    const keyCandidates: { id?: string; key: string }[] = apiKeyOverride?.trim()
      ? [{ id: undefined, key: apiKeyOverride.trim() }]
      : [
          ...userKeys.map((k) => ({ id: k.id, key: k.key })),
          ...(envKey ? [{ id: undefined, key: envKey }] : []),
        ];

    if (keyCandidates.length === 0) {
      throw Object.assign(
        new Error(
          'No Gemini API key configured. Enter your Gemini API key (AIza...) in Settings or configure GEMINI_API_KEY.',
        ),
        { statusCode: 401 },
      );
    }

    let lastErr: Error | null = null;
    for (const candidate of keyCandidates) {
      try {
        const ai = getGeminiClient(candidate.key);
        const parts: Array<
          { text: string } | { inlineData: { mimeType: string; data: string } }
        > = [];
        if (req.audioBase64) {
          parts.push({ inlineData: req.audioBase64 });
        }
        parts.push({ text: req.prompt });

        const response = await ai.models.generateContent({
          model: modelId || 'gemini-4-hydrogen',
          contents: { parts },
          config: {
            ...(req.systemInstruction
              ? { systemInstruction: req.systemInstruction }
              : {}),
            ...(req.jsonMode ? { responseMimeType: 'application/json' } : {}),
            maxOutputTokens: effectiveMaxTokens ?? 16384,
          },
        });
        const text = response.text;
        if (!text) {
          throw new Error('Gemini returned an empty response.');
        }
        const geminiFinishReason = (
          response as unknown as {
            candidates?: Array<{ finishReason?: string }>;
          }
        ).candidates?.[0]?.finishReason;
        const truncated = geminiFinishReason === 'MAX_TOKENS';
        if (candidate.id) {
          const store = loadStore();
          const pool = store.encryptedProviderKeys[provider.id];
          const target = pool?.find((k) => k.id === candidate.id);
          if (target) {
            target.status = 'active';
            target.lastUsedAt = new Date().toISOString();
            target.lastError = undefined;
            saveStore(store);
          }
        }
        return { text, retriedWithoutJsonFormat: false, truncated };
      } catch (err) {
        lastErr = err instanceof Error ? err : new Error(String(err));
        const status =
          (err as { statusCode?: number; status?: number }).statusCode ??
          (err as { status?: number }).status ??
          0;
        const errClass = classifyHttpError(status, lastErr.message);
        if (candidate.id) {
          const store = loadStore();
          const pool = store.encryptedProviderKeys[provider.id];
          const target = pool?.find((k) => k.id === candidate.id);
          if (target) {
            target.lastUsedAt = new Date().toISOString();
            target.lastError = redactSecretsFromText(lastErr.message);
            if (errClass === '429_rate_limit') target.status = 'rate_limited';
            else if (errClass === '401_403_auth' || errClass === 'permission_denied') target.status = 'auth_error';
            else if (errClass === '402_quota') target.status = 'quota_exceeded';
            saveStore(store);
          }
        }
        if (keyCandidates.length > 1) continue;
        throw Object.assign(lastErr, { statusCode: status || undefined });
      }
    }
    throw lastErr ?? new Error('Gemini API call failed.');
  }

  // Third-party provider using centralized encrypted key vault
  const keys = apiKeyOverride?.trim()
    ? [{ id: '__override__', key: apiKeyOverride.trim(), priority: 0 }]
    : getDecryptedProviderKeys(provider.id);

  if (keys.length === 0) {
    throw Object.assign(
      new Error(`No active decryptable API key configured for ${provider.name}.`),
      { statusCode: 401 },
    );
  }

  let lastErr: Error | null = null;
  for (const keyEntry of keys) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const baseUrl = validateExternalHttpsUrl(provider.baseUrl).toString().replace(/\/+$/, '');

      if (provider.protocol === 'anthropic-compatible') {
        const isOfficialAnthropic = baseUrl.includes('api.anthropic.com');
        const anthropicHeaders: Record<string, string> = {
          'Content-Type': 'application/json',
          'x-api-key': keyEntry.key,
          'anthropic-version': provider.apiVersion || '2023-06-01',
          ...(isOfficialAnthropic ? {} : { Authorization: `Bearer ${keyEntry.key}` }),
          ...(provider.customHeaders ?? {}),
        };
        const endpoint = baseUrl.endsWith('/messages') ? baseUrl : `${baseUrl}/messages`;
        let res = await fetch(endpoint, {
          method: 'POST',
          signal: controller.signal,
          headers: anthropicHeaders,
          body: JSON.stringify({
            model: modelId || provider.modelId,
            max_tokens: effectiveMaxTokens ?? 16000,
            ...(req.systemInstruction ? { system: req.systemInstruction } : {}),
            messages: [{ role: 'user', content: req.prompt }],
          }),
        });

        // Some third-party anthropic-compatible gateways also expose /chat/completions
        if (!res.ok && !isOfficialAnthropic && (res.status === 404 || res.status === 405)) {
          const fallbackChatEndpoint = baseUrl.endsWith('/chat/completions')
            ? baseUrl
            : `${baseUrl}/chat/completions`;
          res = await fetch(fallbackChatEndpoint, {
            method: 'POST',
            signal: controller.signal,
            headers: anthropicHeaders,
            body: JSON.stringify({
              model: modelId || provider.modelId,
              messages: [
                ...(req.systemInstruction ? [{ role: 'system', content: req.systemInstruction }] : []),
                { role: 'user', content: req.prompt },
              ],
            }),
          });
        }

        const rawBody = await res.text();
        if (!res.ok) {
          throw Object.assign(
            new Error(redactSecretsFromText(`HTTP ${res.status}: ${rawBody.slice(0, 260)}`)),
            { statusCode: res.status },
          );
        }
        let data: {
          stop_reason?: string;
          content?: Array<{ type?: string; text?: string }>;
          choices?: Array<{ message?: { content?: string | Array<{ type?: string; text?: string }>; reasoning_content?: string }; text?: string }>;
        };
        try {
          data = JSON.parse(rawBody);
        } catch {
          throw new Error(
            redactSecretsFromText(
              `Provider returned non-JSON response: ${rawBody.replace(/\s+/g, ' ').slice(0, 160)}`,
            ),
          );
        }
        const text = extractOpenAITextContent(data);
        if (!text) throw new Error('Anthropic-compatible endpoint returned empty content.');

        if (keyEntry.id !== '__override__') {
          const store = loadStore();
          const target = store.encryptedProviderKeys[provider.id]?.find((k) => k.id === keyEntry.id);
          if (target) {
            target.status = 'active';
            target.lastUsedAt = new Date().toISOString();
            target.lastError = undefined;
            saveStore(store);
          }
        }
        return { text, retriedWithoutJsonFormat: false, truncated: data.stop_reason === 'max_tokens' };
      }

      // OpenAI-compatible & custom chat/completions
      const endpoint = baseUrl.endsWith('/chat/completions')
        ? baseUrl
        : `${baseUrl}/chat/completions`;
      const messages: Array<{ role: string; content: string }> = [];
      if (req.systemInstruction) {
        messages.push({ role: 'system', content: req.systemInstruction });
      }
      messages.push({ role: 'user', content: req.prompt });

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${keyEntry.key}`,
        ...(provider.id === 'openrouter'
          ? {
              'HTTP-Referer': process.env.APP_URL?.trim() || 'https://bornomotion.studio',
              'X-Title': 'BornoMotion Studio',
            }
          : {}),
        ...(provider.customHeaders ?? {}),
      };

      const sendChatRequest = async (includeResponseFormat: boolean) => {
        return fetch(endpoint, {
          method: 'POST',
          signal: controller.signal,
          headers,
          body: JSON.stringify({
            model: modelId || provider.modelId,
            messages,
            ...(effectiveMaxTokens ? { max_tokens: effectiveMaxTokens } : {}),
            ...(includeResponseFormat ? { response_format: { type: 'json_object' } } : {}),
          }),
        });
      };

      let retriedWithoutJsonFormat = false;
      let res = await sendChatRequest(Boolean(req.jsonMode));
      let rawBody = await res.text();

      // Critical OpenAI-compatible resilience:
      // Many OpenRouter free models, FreeModel routes, and third-party gateways reject
      // `response_format: { type: 'json_object' }` with HTTP 400/422 even when the model
      // happily outputs strict JSON from the system prompt. Retry ONCE without response_format.
      if (!res.ok && req.jsonMode && shouldRetryWithoutResponseFormat(res.status, rawBody)) {
        retriedWithoutJsonFormat = true;
        res = await sendChatRequest(false);
        rawBody = await res.text();
      }

      if (!res.ok) {
        throw Object.assign(
          new Error(redactSecretsFromText(`HTTP ${res.status}: ${rawBody.slice(0, 260)}`)),
          { statusCode: res.status },
        );
      }

      let data: {
        choices?: Array<{
          finish_reason?: string;
          message?: {
            content?: string | Array<{ type?: string; text?: string }>;
            reasoning_content?: string;
          };
          text?: string;
        }>;
        content?: Array<{ type?: string; text?: string }>;
      };
      try {
        data = JSON.parse(rawBody);
      } catch {
        throw new Error(
          redactSecretsFromText(
            `Provider returned non-JSON response: ${rawBody.replace(/\s+/g, ' ').slice(0, 160)}`,
          ),
        );
      }

      const text = extractOpenAITextContent(data);
      if (!text) throw new Error('Provider returned empty choices content.');

      if (keyEntry.id !== '__override__') {
        const store = loadStore();
        const target = store.encryptedProviderKeys[provider.id]?.find((k) => k.id === keyEntry.id);
        if (target) {
          target.status = 'active';
          target.lastUsedAt = new Date().toISOString();
          target.lastError = undefined;
          saveStore(store);
        }
      }
      return { text, retriedWithoutJsonFormat, truncated: data.choices?.[0]?.finish_reason === 'length' };
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error(String(err));
      const status = (err as { statusCode?: number }).statusCode ?? 0;
      const errClass = classifyHttpError(status, lastErr.message);

      if (keyEntry.id !== '__override__') {
        const store = loadStore();
        const pool = store.encryptedProviderKeys[provider.id];
        const target = pool?.find((k) => k.id === keyEntry.id);
        if (target) {
          target.lastUsedAt = new Date().toISOString();
          target.lastError = redactSecretsFromText(lastErr.message);
          if (errClass === '429_rate_limit') target.status = 'rate_limited';
          else if (errClass === '401_403_auth' || errClass === 'permission_denied') target.status = 'auth_error';
          else if (errClass === '402_quota') target.status = 'quota_exceeded';
          saveStore(store);
        }
      }
      if (keys.length > 1) continue;
      throw Object.assign(lastErr, { statusCode: status || undefined });
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr ?? new Error(`All keys failed for ${provider.name}.`);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** A 429 rate-limit mark is transient, not a dead key: after this cooldown
 * the key is usable again. Without a cooldown a single quota storm marked
 * every key of a provider 'rate_limited' and `hasReadyKey` then excluded
 * that provider from execution FOREVER — a key only returns to 'active'
 * on a later success (which can never happen while the provider is
 * excluded) or on a manual re-verification. That is exactly how FreeModel,
 * selected in settings on 2026-12-08, never got a single generation
 * attempt while the UI still showed it AGENT READY. */
export const RATE_LIMIT_COOLDOWN_MS = 15 * 60 * 1000;

/**
 * Per-provider TPM (tokens-per-minute) ceilings for free tiers that enforce
 * a request-size admission check. Groq's free tier charges prompt tokens +
 * DECLARED max_tokens against an 8,000 TPM budget (verified by probe:
 * a 20-token prompt with max_tokens 8192 → HTTP 413 "Requested 8271";
 * the same model with max_tokens 16 and a 4,078-token prompt → 200).
 * The app used to declare max_tokens 16000 on EVERY generation call, so
 * the 16,000 declaration alone was 2× the whole budget — every Groq
 * generation call was rejected at admission before the model saw it,
 * chat and video alike, while "verify" passed because it declares NO
 * max_tokens (a false positive). Providers not listed here have no known
 * ceiling and are uncapped. The ceiling covers Groq's working free
 * models (gpt-oss-20b, gpt-oss-120b, qwen/qwen3.8-27b) — the free tier is
 * account-wide, not per-model.
 */
export const PROVIDER_TPM_CEILINGS: Record<string, number> = {
  groq: 8000,
};

export function getProviderTpmCeiling(providerId: string): number | undefined {
  return PROVIDER_TPM_CEILINGS[providerId];
}

/** Rough prompt-token estimate (chars/4) — the same estimator Groq's
 * admission check effectively uses for budgeting. */
export function estimatePromptTokens(prompt: string, systemInstruction?: string): number {
  return Math.ceil(((prompt?.length ?? 0) + (systemInstruction?.length ?? 0)) / 4);
}

/**
 * The max_tokens value a single provider call may declare. With a TPM
 * ceiling, the declaration must fit inside (ceiling − prompt − headroom):
 * the declared value is what the provider charges against the budget, so
 * declaring more than the budget admits rejects the call outright.
 * Without a ceiling the requested value passes through unchanged (and
 * stays undefined when the caller set none — verify calls declare no
 * max_tokens). The 512 floor keeps tiny budgets usable instead of
 * collapsing to zero when the prompt alone nearly fills the ceiling.
 */
export function computeEffectiveMaxTokens(
  providerId: string,
  req: { prompt: string; systemInstruction?: string; maxOutputTokens?: number },
): number | undefined {
  const ceiling = getProviderTpmCeiling(providerId);
  const requested = req.maxOutputTokens;
  if (!ceiling) return requested;
  const estPrompt = estimatePromptTokens(req.prompt, req.systemInstruction);
  const declared = requested ?? 16000;
  return Math.max(512, Math.min(declared, ceiling - estPrompt - 256));
}

export function isProviderKeyUsableNow(key: {
  enabled?: boolean;
  status?: string;
  lastUsedAt?: string;
}): boolean {
  if (!key.enabled || key.status === 'disabled') return false;
  // A key that failed with 401 is dead, not cooling down: the account or
  // key behind it is gone ("User not found"), so no amount of waiting
  // revives it. Treating it as usable kept a dead-key provider (OpenRouter
  // flint, 2026-12-08) in `ordered` first on every request, burning the
  // first attempt on a 401 forever. Only a manual re-verification (which
  // sets the key back to 'active' on success) returns it.
  if (key.status === 'auth_error') return false;
  if (key.status === 'rate_limited') {
    const last = key.lastUsedAt ? Date.parse(key.lastUsedAt) : NaN;
    if (Number.isNaN(last)) return true;
    return Date.now() - last >= RATE_LIMIT_COOLDOWN_MS;
  }
  return true;
}

/** Unlike getDecryptedProviderKeys (which returns every non-disabled key so
 *  callers can try each one), this checks whether at least one key is
 *  actually usable RIGHT NOW. A pool where every key is 'rate_limited'
 *  used to count as "ready" here because getDecryptedProviderKeys only excludes
 *  'disabled' — so a fully-rate-limited provider was offered as a failover
 *  candidate, immediately failed with 429, and burned the failover attempt.
 *  Keys inside the rate-limit cooldown still do NOT count here; they are
 *  offered as a last resort instead (see resolveCompatibleProvidersForRequest
 *  and hasCoolingDownKeys), so a cooling-down provider is tried after the
 *  healthy ones instead of being silently skipped forever. */
function hasReadyKey(providerId: string): boolean {
  const store = loadStore();
  const pool = store.encryptedProviderKeys[providerId] ?? [];
  return pool.some((k) => isProviderKeyUsableNow(k));
}

/** True when the provider HAS credentials but every live key is still
 * inside the rate-limit cooldown. Such a provider is not "ready" right
 * now, but it is still attemptable as a last resort: a quota window may
 * have reopened, and a fast 429 costs nothing because the executor tries
 * every provider in `ordered` anyway. */
function hasCoolingDownKeys(providerId: string): boolean {
  const store = loadStore();
  const pool = store.encryptedProviderKeys[providerId] ?? [];
  const live = pool.filter((k) => k.enabled && k.status !== 'disabled');
  // Only a provider with at least one RATE-LIMITED key is cooling down.
  // An all-auth_error pool is not cooling down — its keys are dead, and
  // counting it here would keep it in `ordered` (tried last on every
  // request) instead of dropping it out entirely.
  return (
    live.length > 0 &&
    live.some((k) => k.status === 'rate_limited') &&
    live.every((k) => !isProviderKeyUsableNow(k))
  );
}

export function isProviderReadyWithCredentials(provider: ProviderConfig): boolean {
  if (provider.protocol === 'gemini-native' || provider.isServerManaged) {
    return (
      Boolean(process.env.GEMINI_API_KEY?.trim()) ||
      hasReadyKey(provider.id)
    );
  }
  return hasReadyKey(provider.id);
}

function scoreProviderForRequest(provider: ProviderConfig, req: UnifiedLLMRequest): number {
  let score = 0;
  const store = loadStore();
  const status = computeProviderRuntimeStatus(store, provider);

  if (status.agentReady) score += 1200;
  else if (status.keyDecryptable && provider.enabled) score += 900;

  if (provider.health === 'healthy') score += 200;
  else if (provider.health === 'unknown') score += 50;
  else if (provider.health === 'degraded') score += 15;
  else if (provider.health === 'error') score -= 120;

  if (store.settings.primaryProviderId === provider.id) score += 100;

  const agentDef = req.agentRole ? BUILT_IN_AGENTS[req.agentRole] : undefined;
  const reqCaps = req.requiredCapabilities ?? agentDef?.requiredCapabilities ?? ['text'];

  if ((req.jsonMode || reqCaps.includes('jsonOutput')) && provider.capabilities.jsonOutput) {
    score += 40;
  }
  if (req.audioBase64 || reqCaps.includes('audioInput')) {
    if (provider.capabilities.imageAudioVideo) score += 350;
    else score -= 800;
  }
  if ((agentDef?.preferReasoning || reqCaps.includes('reasoning') || reqCaps.includes('coding')) && provider.capabilities.reasoning) {
    score += 35;
  }
  score -= Math.min(50, provider.priority);
  return score;
}

// Set once the first resolution after server start has reconciled stale
// provider state (see reconcileStaleProviderState). Module state resets
// on every restart, which is exactly the "once per boot" semantics the
// reconciliation needs — no settings change required to fix a stale pin.
let staleProviderStateReconciled = false;

/**
 * Central Provider Registry + Automatic Model Resolver:
 * Resolves ordered ACTIVE & compatible providers for an agent request.
 * Strictly respects `provider.enabled === true` (disabled providers are NEVER used in AUTO or failover).
 */
export function resolveCompatibleProvidersForRequest(req: UnifiedLLMRequest): {
  ordered: ProviderConfig[];
  activeWithCredentialsCount: number;
  isAutoMode: boolean;
  requestedProviderId?: string;
} {
  const store = loadStore();
  // First resolution after boot: fix stale pins/keys left by a switch
  // that predates this deploy (the switch hook only runs on a settings
  // change). Runs once per process; the store is persisted only if
  // something actually changed.
  if (!staleProviderStateReconciled) {
    staleProviderStateReconciled = true;
    if (reconcileStaleProviderState(store)) saveStore(store);
  }
  const requestedId = req.preferredProviderId?.trim();
  const isAutoMode = !requestedId || requestedId.toLowerCase() === 'auto';
  const primaryId = isAutoMode ? store.settings.primaryProviderId : requestedId;
  const failoverEnabled = store.settings.failoverEnabled;

  // STRICT: Only enabled providers with decryptable credentials are eligible in the central pool
  const activeProviders = store.providers
    .filter((p) => p.enabled && isProviderReadyWithCredentials(p))
    .sort((a, b) => a.priority - b.priority);

  // Providers whose keys exist but are ALL still inside the rate-limit
  // cooldown: not "ready" right now, but attemptable as a last resort —
  // a quota window may have reopened, and a fast 429 costs nothing
  // because the executor tries every provider in `ordered` anyway.
  // Without this tier a provider whose keys were all marked
  // 'rate_limited' by one quota storm (FreeModel, 2026-12-08) vanished
  // from `ordered` entirely — even when the user had just selected it —
  // so the request failed on the old provider instead of failing over.
  const coolingDownProviders = store.providers
    .filter(
      (p) =>
        p.enabled &&
        !activeProviders.some((a) => a.id === p.id) &&
        hasCoolingDownKeys(p.id),
    )
    .sort((a, b) => a.priority - b.priority);

  const candidateModelsFor = (p: ProviderConfig) =>
    selectCandidateModelsForTask(p, { ...req, preferredModelId: p.id === primaryId ? req.preferredModelId : undefined });

  const compatibleActive = activeProviders.filter(
    (p) => candidateModelsFor(p).length > 0,
  );
  const compatibleCoolingDown = coolingDownProviders.filter(
    (p) => candidateModelsFor(p).length > 0,
  );

  const sortByScore = (list: ProviderConfig[]) =>
    list.slice().sort((a, b) => {
      const diff = scoreProviderForRequest(b, req) - scoreProviderForRequest(a, req);
      if (diff !== 0) return diff;
      if (a.id === primaryId) return -1;
      if (b.id === primaryId) return 1;
      return a.priority - b.priority;
    });

  const ordered: ProviderConfig[] = [];
  if (isAutoMode) {
    for (const p of sortByScore(compatibleActive)) {
      ordered.push(p);
    }
    for (const p of sortByScore(compatibleCoolingDown)) {
      ordered.push(p);
    }
  } else {
    const preferred = store.providers.find((p) => p.id === primaryId);
    if (
      preferred &&
      preferred.enabled &&
      (isProviderReadyWithCredentials(preferred) || hasCoolingDownKeys(preferred.id)) &&
      selectCandidateModelsForTask(preferred, req).length > 0
    ) {
      ordered.push(preferred);
    }
    if (failoverEnabled) {
      const sortedFallbacks = [...sortByScore(compatibleActive), ...sortByScore(compatibleCoolingDown)].filter(
        (p) => !ordered.some((o) => o.id === p.id),
      );
      for (const p of sortedFallbacks) {
        ordered.push(p);
      }
    }
  }

  return {
    ordered: req.excludeProviderIds?.length
      ? ordered.filter((p) => !req.excludeProviderIds!.includes(p.id))
      : ordered,
    activeWithCredentialsCount: activeProviders.length,
    isAutoMode,
    requestedProviderId: isAutoMode ? undefined : requestedId,
  };
}

/**
 * A provider switch in settings must take effect at generation time
 * without an app restart or a manual store edit. Call this when
 * `settings.primaryProviderId` changes (PUT /api/settings): the new
 * primary's transient rate-limit marks are cleared — a deliberate user
 * switch is an explicit "try this provider now" — its stale health
 * verdict is dropped so the next readiness check re-verifies instead of
 * trusting a pre-switch 'degraded'/'error', and a stored model the
 * provider can no longer serve is repointed at its first verified
 * catalog model so a stale pin cannot override the switch.
 * Auth/quota errors are NOT cleared: a bad key stays bad. The default
 * provider is never changed here.
 */
export function applyPrimaryProviderSwitch(store: StoredData, newPrimaryId: string): void {
  const provider = store.providers.find((p) => p.id === newPrimaryId);
  if (!provider) return;
  for (const k of store.encryptedProviderKeys[newPrimaryId] ?? []) {
    if (k.status === 'rate_limited') {
      k.status = 'active';
      k.lastError = undefined;
    }
  }
  if (provider.health === 'degraded' || provider.health === 'error') {
    provider.health = 'unknown';
  }
  const available = provider.availableModels ?? [];
  const catalog = VERIFIED_PROVIDER_MODEL_CATALOG[newPrimaryId] ?? [];
  // A stored pin on a KNOWN-DEAD model is unservable even when it still
  // sits in availableModels (live discovery listed it before it died) —
  // the old condition only repointed pins missing from BOTH lists, so
  // qwen-qwq-32b (in the old catalog AND in availableModels) was never
  // repointed. The dead list is explicit and verified, never guessed.
  const deadPin = (DECOMMISSIONED_PROVIDER_MODELS[newPrimaryId] ?? []).includes(
    provider.modelId,
  );
  const unlistedPin =
    available.length > 0 &&
    !available.includes(provider.modelId) &&
    !catalog.includes(provider.modelId);
  if ((deadPin || unlistedPin) && catalog.length > 0) {
    provider.modelId = catalog[0];
  }
}

/**
 * Real Agent Runtime Readiness Check:
 * Verifies that the centralized provider access layer holds decryptable, active credentials
 * and resolves the exact provider + model each built-in agent will automatically use.
 */
export function getCentralAgentReadiness(): AgentReadinessSnapshot {
  const store = loadStore();
  const providerRows = store.providers
    .slice()
    .sort((a, b) => a.priority - b.priority)
    .map((p) => ({
      id: p.id,
      name: p.name,
      enabled: p.enabled,
      modelId: p.modelId,
      runtimeStatus: computeProviderRuntimeStatus(store, p),
    }));

  const activeProvidersCount = providerRows.filter((p) => p.runtimeStatus.providerActive).length;
  const readyProvidersCount = providerRows.filter((p) => p.runtimeStatus.agentReady).length;

  const agents: BuiltInAgentReadiness[] = BUILT_IN_AGENT_LIST.map((def) => {
    const resolution = resolveCompatibleProvidersForRequest({
      agentRole: def.role,
      requiredCapabilities: def.requiredCapabilities,
      jsonMode: def.preferJson,
      prompt: '',
    });

    // Prefer a verified healthy provider; if none verified yet, clearly mark NOT_READY
    const verifiedCompatible = resolution.ordered.filter((p) => {
      const st = computeProviderRuntimeStatus(store, p);
      return st.agentReady;
    });
    const best = verifiedCompatible[0] ?? null;
    const bestModel = best
      ? selectCandidateModelsForTask(best, {
          agentRole: def.role,
          requiredCapabilities: def.requiredCapabilities,
          jsonMode: def.preferJson,
          prompt: '',
        })[0] ?? best.modelId
      : null;

    if (best && bestModel) {
      return {
        role: def.role,
        name: def.name,
        nameBn: def.nameBn,
        ready: true,
        status: 'AGENT_READY',
        requiredCapabilities: def.requiredCapabilities,
        selectedProviderId: best.id,
        selectedProviderName: best.name,
        selectedModelId: bestModel,
        compatibleProvidersCount: verifiedCompatible.length,
      };
    }

    const unverifiedCount = resolution.ordered.length;
    return {
      role: def.role,
      name: def.name,
      nameBn: def.nameBn,
      ready: false,
      status: 'NOT_READY',
      requiredCapabilities: def.requiredCapabilities,
      selectedProviderId: resolution.ordered[0]?.id ?? null,
      selectedProviderName: resolution.ordered[0]?.name ?? null,
      selectedModelId: resolution.ordered[0]?.modelId ?? null,
      compatibleProvidersCount: 0,
      reason:
        unverifiedCount > 0
          ? 'API কী সার্ভারে সেভ আছে, কিন্তু সংযোগ এখনো যাচাই হয়নি। প্রোভাইডার ম্যানেজারে গিয়ে সংযোগ যাচাই করুন।'
          : 'প্রোভাইডার ম্যানেজারে কোনো সক্রিয় ও যাচাইকৃত প্রোভাইডার নেই।',
    };
  });

  return {
    checkedAt: new Date().toISOString(),
    centralServiceOnline: true,
    activeProvidersCount,
    readyProvidersCount,
    anyAgentReady: agents.some((a) => a.ready),
    primaryProviderId: store.settings.primaryProviderId,
    failoverEnabled: store.settings.failoverEnabled,
    providers: providerRows,
    agents,
  };
}

/**
 * Single Central AI Execution Service for ALL built-in agents.
 * Handles automatic provider selection, model resolution, capability checks,
 * OpenAI-compatible format fallback, bounded automatic failover, and structured diagnostics.
 */
export async function executeAgentAIRequest(
  req: UnifiedLLMRequest,
): Promise<UnifiedLLMResponse> {
  const agentRole: AgentRole = req.agentRole ?? 'orchestrator';
  const agentDef = BUILT_IN_AGENTS[agentRole] ?? BUILT_IN_AGENTS.orchestrator;
  const store = loadStore();

  const { ordered, activeWithCredentialsCount, isAutoMode, requestedProviderId } =
    resolveCompatibleProvidersForRequest(req);

  if (ordered.length === 0) {
    const requestedProvider = requestedProviderId
      ? store.providers.find((p) => p.id === requestedProviderId)
      : undefined;

    if (requestedProvider && !requestedProvider.enabled && !store.settings.failoverEnabled) {
      throw new AgentExecutionError(
        {
          agent: agentRole,
          agentName: agentDef.name,
          providerId: requestedProvider.id,
          providerName: requestedProvider.name,
          modelId: requestedProvider.modelId,
          errorCategory: 'no_active_provider',
          message: `${agentDef.name}: Selected provider "${requestedProvider.name}" is disabled and automatic failover is turned off.`,
          failoverAttempted: false,
          compatibleProviderAvailable: activeWithCredentialsCount > 0,
          compatibleProvidersCount: activeWithCredentialsCount,
          attempts: [],
        },
        400,
      );
    }

    if (activeWithCredentialsCount > 0) {
      const reqCaps = (req.requiredCapabilities ?? agentDef.requiredCapabilities).join(', ');
      throw new AgentExecutionError(
        {
          agent: agentRole,
          agentName: agentDef.name,
          providerId: requestedProvider?.id ?? 'auto',
          providerName: requestedProvider?.name ?? 'AUTO',
          modelId: 'none',
          errorCategory: 'no_compatible_provider',
          message: `${agentDef.name}: No active provider supports the required capability (${req.audioBase64 ? 'audioInput' : reqCaps}). Enable a compatible provider in Provider Manager.`,
          failoverAttempted: false,
          compatibleProviderAvailable: false,
          compatibleProvidersCount: 0,
          attempts: [],
        },
        400,
      );
    }

    throw new AgentExecutionError(
      {
        agent: agentRole,
        agentName: agentDef.name,
        providerId: requestedProvider?.id ?? (isAutoMode ? 'auto' : requestedProviderId ?? 'none'),
        providerName: requestedProvider?.name ?? 'No Active Provider',
        modelId: 'none',
        errorCategory: 'no_active_provider',
        message: `${agentDef.name}: No enabled AI provider with a valid API key is available. Enter and verify an API key in Settings → Provider Manager.`,
        failoverAttempted: false,
        compatibleProviderAvailable: false,
        compatibleProvidersCount: 0,
        attempts: [],
      },
      400,
    );
  }

  const attempts: AgentAttemptDiagnostic[] = [];
  const providersTried = new Set<string>();

  for (let providerIdx = 0; providerIdx < ordered.length; providerIdx++) {
    const provider = ordered[providerIdx];
    providersTried.add(provider.id);

    const candidateModels = selectCandidateModelsForTask(
      provider,
      providerIdx === 0 ? req : { ...req, preferredModelId: undefined },
    );
    const modelsToTry =
      candidateModels.length > 0 ? candidateModels.slice(0, 3) : [provider.modelId];

    const isMultiModelRouter =
      provider.id === 'openrouter' ||
      provider.id === 'freemodel' ||
      provider.id === 'llmsrelay' ||
      provider.id === 'aihubmix' ||
      provider.id === 'agentrouter';

    for (let mIdx = 0; mIdx < modelsToTry.length; mIdx++) {
      const modelToUse = modelsToTry[mIdx];
      let stopTryingThisProvider = false;

      // Bounded retries: max 2 attempts (initial + 1 backoff retry for 429/5xx only). Never loops infinitely.
      for (let retry = 0; retry < 2; retry++) {
        const start = Date.now();
        try {
          const callRes = await callSingleProvider(provider, modelToUse, req);
          const latencyMs = Date.now() - start;

          const latest = loadStore();
          const found = latest.providers.find((p) => p.id === provider.id);
          if (found) {
            found.health = 'healthy';
            found.modelId = modelToUse;
            found.capabilities = inferModelCapabilities(found, modelToUse);
            found.lastLatencyMs = latencyMs;
            found.lastCheckedAt = new Date().toISOString();
            found.lastError = undefined;
            found.lastErrorClass = undefined;
          }
          latest.settings.lastUsedProviderId = provider.id;
          saveStore(latest);

          return {
            text: callRes.text,
            agentRole,
            agentName: agentDef.name,
            providerId: provider.id,
            providerName: provider.name,
            modelId: modelToUse,
            latencyMs,
            failoverAttempted: providersTried.size > 1,
            attempts,
            truncated: callRes.truncated ?? false,
          };
        } catch (err) {
          const msg = redactSecretsFromText(
            err instanceof Error ? err.message : String(err),
          );
          const status = (err as { statusCode?: number; status?: number }).statusCode ??
            (err as { status?: number }).status ??
            0;
          const errClass = classifyHttpError(status, msg);

          attempts.push({
            providerId: provider.id,
            providerName: provider.name,
            modelId: modelToUse,
            ...(status ? { httpStatus: status } : {}),
            errorClass: errClass,
            message: msg,
          });

          // A 404 "model does not exist" means the model is gone for good.
          // Retire it immediately: drop it from the provider's discovered
          // list, and if it was the provider's stored modelId (the top pick
          // on every request — +120/+260 scoring), replace it with the
          // provider's first verified catalog model that has not already
          // failed in this request. Without this, a dead model kept ranking
          // first and burned the first attempt of every generation until
          // some other model happened to succeed. The loop below already
          // advances to the next candidate on 404 — this makes sure the dead
          // model is never the first candidate again.
          if (errClass === 'model_unavailable') {
            const latest = loadStore();
            const found = latest.providers.find((p) => p.id === provider.id);
            if (found) {
              if (Array.isArray(found.availableModels)) {
                found.availableModels = found.availableModels.filter(
                  (m) => m !== modelToUse,
                );
              }
              if (found.modelId === modelToUse) {
                const failedThisRequest = new Set(
                  attempts.map((a) => a.modelId),
                );
                const replacement = (
                  VERIFIED_PROVIDER_MODEL_CATALOG[provider.id] ?? []
                ).find(
                  (m) => m !== modelToUse && !failedThisRequest.has(m),
                );
                if (replacement) found.modelId = replacement;
              }
              saveStore(latest);
            }
          }

          // Never retry invalid API key (401) indefinitely — stop this provider immediately and fail over to next ACTIVE provider if available
          if (errClass === '401_403_auth') {
            const latest = loadStore();
            const found = latest.providers.find((p) => p.id === provider.id);
            if (found) {
              found.health = 'error';
              found.lastCheckedAt = new Date().toISOString();
              found.lastError = msg;
              found.lastErrorClass = errClass;
              saveStore(latest);
            }
            stopTryingThisProvider = true;
            break;
          }

          // On HTTP 402 (credits/billing): on multi-model routers like OpenRouter, if remaining candidates include a `:free` route, try it before failing over!
          if (errClass === '402_quota') {
            const hasRemainingFreeCandidate =
              isMultiModelRouter &&
              modelsToTry
                .slice(mIdx + 1)
                .some((m) => m.toLowerCase().endsWith(':free') || m.toLowerCase().includes('/free'));
            if (hasRemainingFreeCandidate) {
              break; // advance to next free candidate model
            }
            const latest = loadStore();
            const found = latest.providers.find((p) => p.id === provider.id);
            if (found) {
              found.health = 'degraded';
              found.lastCheckedAt = new Date().toISOString();
              found.lastError = msg;
              found.lastErrorClass = errClass;
              saveStore(latest);
            }
            stopTryingThisProvider = true;
            break;
          }

          // Transient 429, 5xx, or timeout: 1 short backoff retry, then try next model or failover provider.
          // A full multi-scene JSON plan can legitimately take longer than one model's first attempt;
          // without this, any abort on the first try skipped straight to failover with zero retries.
          if ((errClass === '429_rate_limit' || errClass === '5xx_server' || errClass === 'timeout') && retry === 0) {
            await sleep(500);
            continue;
          }

          // Update provider health only if this was the last model candidate for this provider
          if (mIdx === modelsToTry.length - 1) {
            const latest = loadStore();
            const found = latest.providers.find((p) => p.id === provider.id);
            if (found) {
              found.health = errClass === '429_rate_limit' ? 'degraded' : 'error';
              found.lastCheckedAt = new Date().toISOString();
              found.lastError = msg;
              found.lastErrorClass = errClass;
              saveStore(latest);
            }
          }
          break;
        }
      }

      if (stopTryingThisProvider) {
        break;
      }
    }
  }

  const lastAttempt = attempts[attempts.length - 1];
  const primaryAttempt = attempts[0];
  const failoverAttempted = providersTried.size > 1;
  const remainingCompatible = Math.max(0, ordered.length - providersTried.size);

  const summaryParts = attempts.map(
    (a) =>
      `${a.providerName}/${a.modelId} [${a.errorClass}${a.httpStatus ? ` HTTP ${a.httpStatus}` : ''}]: ${a.message}`,
  );

  const diagnostics: AgentErrorDiagnostics = {
    agent: agentRole,
    agentName: agentDef.name,
    providerId: lastAttempt?.providerId ?? ordered[0].id,
    providerName: lastAttempt?.providerName ?? ordered[0].name,
    modelId: lastAttempt?.modelId ?? ordered[0].modelId,
    errorCategory: lastAttempt?.errorClass ?? primaryAttempt?.errorClass ?? 'network',
    ...(lastAttempt?.httpStatus ? { httpStatus: lastAttempt.httpStatus } : {}),
    message: `${agentDef.name} failed (${lastAttempt?.providerName ?? ordered[0].name} / ${lastAttempt?.modelId ?? ordered[0].modelId}): ${lastAttempt?.message || summaryParts.join(' | ')}`,
    failoverAttempted,
    compatibleProviderAvailable: remainingCompatible > 0,
    compatibleProvidersCount: ordered.length,
    attempts,
  };

  throw new AgentExecutionError(diagnostics, lastAttempt?.httpStatus && lastAttempt.httpStatus >= 400 && lastAttempt.httpStatus < 600 ? lastAttempt.httpStatus : 400);
}

/**
 * Backward-compatible wrapper around the single Central AI Execution Service.
 */
export async function generateWithUnifiedProvider(
  req: UnifiedLLMRequest,
): Promise<UnifiedLLMResponse> {
  return executeAgentAIRequest(req);
}

export async function discoverProviderModels(
  providerId: string,
  apiKeyOverride?: string,
): Promise<string[]> {
  const result = await discoverProviderModelsDetailed(providerId, apiKeyOverride);
  return result.models;
}

export async function discoverProviderModelsDetailed(
  providerId: string,
  apiKeyOverride?: string,
): Promise<{
  models: string[];
  discoveryMethod: 'live_api' | 'verified_catalog';
}> {
  const store = loadStore();
  const provider = store.providers.find((p) => p.id === providerId);
  if (!provider) throw new Error('Provider not found.');

  if (provider.protocol === 'gemini-native') {
    const catalog = VERIFIED_PROVIDER_MODEL_CATALOG['gemini-server'];
    try {
      const ai = getGeminiClient(apiKeyOverride);
      const pager = await ai.models.list();
      const liveIds: string[] = [];
      for await (const item of pager) {
        const rawName = String(item.name ?? '').replace(/^models\//, '').trim();
        if (
          rawName &&
          rawName.startsWith('gemini-') &&
          !isNonGenerationModelId(rawName) &&
          !isDeprecatedGeminiModelId(rawName)
        ) {
          liveIds.push(rawName);
        }
        if (liveIds.length >= 25) break;
      }
      const merged = Array.from(new Set([...catalog, ...liveIds]));
      provider.availableModels = merged;
      saveStore(store);
      return { models: merged, discoveryMethod: 'live_api' };
    } catch (err) {
      const msg = redactSecretsFromText(err instanceof Error ? err.message : String(err));
      const status = (err as { statusCode?: number; status?: number })?.statusCode ??
        (err as { status?: number })?.status ??
        0;
      if (classifyHttpError(status, msg) === '401_403_auth') {
        throw Object.assign(new Error(msg), { statusCode: status || 401 });
      }
      provider.availableModels = catalog;
      saveStore(store);
      return { models: catalog, discoveryMethod: 'verified_catalog' };
    }
  }

  const keys = getDecryptedProviderKeys(provider.id);
  const activeKey = apiKeyOverride?.trim() || keys[0]?.key;
  if (!activeKey) {
    throw Object.assign(
      new Error(
        `আগে ${provider.name}-এর API key বক্সে আপনার Key পেস্ট করে সেভ করে সংযোগ করুন চাপুন (${provider.name}-এর জন্য এখনো কোনো API key সেভ হয়নি)।`,
      ),
      { statusCode: 400 },
    );
  }
  const baseUrl = validateExternalHttpsUrl(provider.baseUrl).toString().replace(/\/+$/, '');
  const endpoint = baseUrl.endsWith('/models') ? baseUrl : `${baseUrl}/models`;

  const headers: Record<string, string> = {
    ...(provider.id === 'openrouter'
      ? {
          'HTTP-Referer': process.env.APP_URL?.trim() || 'https://bornomotion.studio',
          'X-Title': 'BornoMotion Studio',
        }
      : {}),
    ...(provider.customHeaders ?? {}),
  };
  if (activeKey) {
    if (provider.protocol === 'anthropic-compatible') {
      headers['x-api-key'] = activeKey;
      headers['anthropic-version'] = provider.apiVersion || '2023-06-01';
      if (!baseUrl.includes('api.anthropic.com')) {
        headers['Authorization'] = `Bearer ${activeKey}`;
      }
    } else {
      headers['Authorization'] = `Bearer ${activeKey}`;
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(endpoint, { headers, signal: controller.signal });
    const rawText = await res.text();
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        throw Object.assign(
          new Error(
            redactSecretsFromText(
              `Authentication rejected by ${provider.name} (HTTP ${res.status}): ${rawText.slice(0, 180)}`,
            ),
          ),
          { statusCode: res.status },
        );
      }
      const fallback = VERIFIED_PROVIDER_MODEL_CATALOG[provider.id] ?? [provider.modelId];
      provider.availableModels = fallback;
      saveStore(store);
      return { models: fallback, discoveryMethod: 'verified_catalog' };
    }

    let payload: {
      data?: Array<{ id?: string; name?: string }>;
      models?: Array<{ id?: string; name?: string }>;
    };
    try {
      payload = JSON.parse(rawText);
    } catch {
      const fallback = VERIFIED_PROVIDER_MODEL_CATALOG[provider.id] ?? [provider.modelId];
      provider.availableModels = fallback;
      saveStore(store);
      return { models: fallback, discoveryMethod: 'verified_catalog' };
    }

    const rawList: Array<{ id?: string; name?: string }> =
      payload.data ?? payload.models ?? [];
    const ids: string[] = rawList
      .map((m) => String(m.id ?? m.name ?? '').trim())
      .filter((s): s is string => s.length > 0 && !isNonGenerationModelId(s))
      .slice(0, 120);

    if (ids.length > 0) {
      // On OpenRouter, sort :free models near the front so free-tier keys discover usable models fast
      const orderedIds =
        provider.id === 'openrouter'
          ? [
              ...ids.filter((id) => id.endsWith(':free') || id === 'openrouter/free'),
              ...ids.filter((id) => !id.endsWith(':free') && id !== 'openrouter/free'),
            ].slice(0, 80)
          : ids.slice(0, 80);

      provider.availableModels = orderedIds;
      saveStore(store);
      return { models: orderedIds, discoveryMethod: 'live_api' };
    }

    const fallback = VERIFIED_PROVIDER_MODEL_CATALOG[provider.id] ?? [provider.modelId];
    provider.availableModels = fallback;
    saveStore(store);
    return { models: fallback, discoveryMethod: 'verified_catalog' };
  } finally {
    clearTimeout(timer);
  }
}

export interface AutoConnectKeyResult {
  ok: boolean;
  ready: boolean;
  keySaved: boolean;
  connectionVerified: boolean;
  providerActive: boolean;
  modelAvailable: boolean;
  agentReady: boolean;
  keyId?: string;
  providerId: string;
  providerName: string;
  selectedModelId: string;
  discoveredModels: string[];
  discoveryMethod: 'live_api' | 'verified_catalog';
  capabilities: ProviderConfig['capabilities'];
  latencyMs?: number;
  httpStatus?: number;
  error?: string;
  errorClass?: ErrorClassification;
}

/**
 * Key status after a failed verification. Only auth/quota failures say
 * something about the KEY itself. A 404 (unknown model), 5xx or network
 * failure must NOT stamp the key 'auth_error' — the key may be fine and
 * the model/endpoint is the problem. Keep the previous status instead.
 */
export function keyStatusAfterVerifyFailure(
  errClass: ErrorClassification,
  previous: StoredKeySecret['status'],
): StoredKeySecret['status'] {
  if (errClass === '429_rate_limit') return 'rate_limited';
  if (errClass === '402_quota') return 'quota_exceeded';
  if (errClass === '401_403_auth' || errClass === 'permission_denied')
    return 'auth_error';
  return previous;
}

export async function connectAndVerifyProviderKey(params: {
  providerId?: string;
  apiKey?: string;
  label?: string;
  baseUrl?: string;
}): Promise<AutoConnectKeyResult> {
  const rawApiKey = params.apiKey?.trim() ?? '';
  const resolvedProviderId = rawApiKey
    ? detectProviderFromApiKey(rawApiKey, params.providerId)
    : (params.providerId?.trim() || 'gemini-server');

  const store = loadStore();
  const provider = store.providers.find((p) => p.id === resolvedProviderId);
  if (!provider) {
    throw new Error(`Provider '${resolvedProviderId}' is not registered.`);
  }

  if (params.baseUrl?.trim()) {
    provider.baseUrl = validateExternalHttpsUrl(params.baseUrl.trim()).toString();
  }

  let keyId: string | undefined;
  let keySaved = false;

  if (rawApiKey) {
    if (rawApiKey.length < 8) {
      throw new Error('API Key is too short. Please paste a valid API Key.');
    }
    // Step 1 & 2: Save encrypted key immediately with status 'unverified'.
    // Saving a key does NOT mark the provider ACTIVE or READY until live verification passes.
    provider.health = 'unknown';
    provider.lastError = undefined;
    provider.lastErrorClass = undefined;
    saveStore(store);

    const { addEncryptedProviderKey } = await import('./storage.ts');
    keyId = addEncryptedProviderKey(
      provider.id,
      params.label?.trim() || `${provider.name} Auto-Key`,
      rawApiKey,
      'unverified',
    );
    keySaved = true;
  } else {
    keySaved = isProviderReadyWithCredentials(provider);
    if (!keySaved) {
      throw new Error(
        `আগে ${provider.name}-এর API key বক্সে আপনার Key পেস্ট করে সেভ করে সংযোগ করুন চাপুন (${provider.name}-এর জন্য এখনো কোনো API key সেভ হয়নি)।`,
      );
    }
  }

  // Step 3: Discover available models when supported
  let discoveredModels: string[] = provider.availableModels ?? [];
  let discoveryMethod: 'live_api' | 'verified_catalog' = 'verified_catalog';
  try {
    const disc = await discoverProviderModelsDetailed(
      provider.id,
      rawApiKey || undefined,
    );
    discoveredModels = disc.models;
    discoveryMethod = disc.discoveryMethod;
  } catch (discErr) {
    const msg = redactSecretsFromText(
      discErr instanceof Error ? discErr.message : String(discErr),
    );
    const status = (discErr as { statusCode?: number }).statusCode ?? 0;
    const errClass = classifyHttpError(status, msg);
    if (errClass === '401_403_auth') {
      const formattedErr = formatHumanReadableConnectError(provider.name, errClass, msg);
      const latest = loadStore();
      const targetProvider = latest.providers.find((p) => p.id === provider.id);
      if (targetProvider) {
        targetProvider.health = 'error';
        targetProvider.lastCheckedAt = new Date().toISOString();
        targetProvider.lastError = formattedErr;
        targetProvider.lastErrorClass = errClass;
      }
      if (keyId) {
        const keyRecord = latest.encryptedProviderKeys[provider.id]?.find(
          (k) => k.id === keyId,
        );
        if (keyRecord) {
          keyRecord.status = 'auth_error';
          keyRecord.lastError = formattedErr;
          keyRecord.lastUsedAt = new Date().toISOString();
        }
      }
      saveStore(latest);
      return {
        ok: false,
        ready: false,
        keySaved,
        connectionVerified: false,
        providerActive: false,
        modelAvailable: false,
        agentReady: false,
        keyId,
        providerId: provider.id,
        providerName: provider.name,
        selectedModelId: provider.modelId,
        discoveredModels: provider.availableModels,
        discoveryMethod: 'verified_catalog',
        capabilities: provider.capabilities,
        ...(status ? { httpStatus: status } : {}),
        error: formattedErr,
        errorClass: errClass,
      };
    }
    discoveredModels =
      VERIFIED_PROVIDER_MODEL_CATALOG[provider.id] ?? [provider.modelId];
  }

  // Step 4: Identify model capabilities and select best verification candidates
  const refreshedStore = loadStore();
  const refreshedProvider =
    refreshedStore.providers.find((p) => p.id === provider.id) ?? provider;
  refreshedProvider.availableModels = discoveredModels;

  const candidates = selectCandidateModelsForTask(refreshedProvider, {
    prompt: 'Verification check',
    jsonMode: false,
  });
  const livePriorityModels =
    discoveryMethod === 'live_api' && discoveredModels.length > 0
      ? Array.from(new Set([...candidates, ...discoveredModels.slice(0, 4)]))
      : candidates;
  const modelsToTry =
    livePriorityModels.length > 0
      ? livePriorityModels.slice(0, 5)
      : [refreshedProvider.modelId];

  // Step 5: Verify ACTUAL live inference before marking CONNECTION VERIFIED / ACTIVE / AGENT READY
  let lastErrorMsg = 'Connection verification failed.';
  let lastErrorClass: ErrorClassification = 'network';
  let lastHttpStatus = 0;

  const isMultiModelRouter =
    provider.id === 'openrouter' ||
    provider.id === 'freemodel' ||
    provider.id === 'llmsrelay' ||
    provider.id === 'aihubmix' ||
    provider.id === 'agentrouter';

  for (let i = 0; i < modelsToTry.length; i++) {
    const candidateModel = modelsToTry[i];
    const start = Date.now();
    try {
      await callSingleProvider(
        refreshedProvider,
        candidateModel,
        {
          prompt: 'Reply with the single word: READY',
          timeoutMs: 20000,
        },
        rawApiKey || undefined,
      );
      const latencyMs = Date.now() - start;
      const inferredCaps = inferModelCapabilities(refreshedProvider, candidateModel);

      const finalStore = loadStore();
      const targetProvider = finalStore.providers.find((p) => p.id === provider.id);
      if (targetProvider) {
        targetProvider.enabled = true;
        targetProvider.health = 'healthy';
        targetProvider.modelId = candidateModel;
        targetProvider.availableModels = Array.from(
          new Set([candidateModel, ...discoveredModels]),
        );
        targetProvider.capabilities = inferredCaps;
        targetProvider.lastLatencyMs = latencyMs;
        targetProvider.lastCheckedAt = new Date().toISOString();
        targetProvider.lastError = undefined;
        targetProvider.lastErrorClass = undefined;
      }

      if (keyId) {
        const keyRecord = finalStore.encryptedProviderKeys[provider.id]?.find(
          (k) => k.id === keyId,
        );
        if (keyRecord) {
          keyRecord.status = 'active';
          keyRecord.lastUsedAt = new Date().toISOString();
          keyRecord.lastError = undefined;
        }
      } else {
        // Re-verifying existing saved key(s)
        const existingKey = finalStore.encryptedProviderKeys[provider.id]?.find(
          (k) => k.enabled && k.status !== 'disabled',
        );
        if (existingKey) {
          existingKey.status = 'active';
          existingKey.lastUsedAt = new Date().toISOString();
          existingKey.lastError = undefined;
        }
      }

      const currentPrimary = finalStore.providers.find(
        (p) => p.id === finalStore.settings.primaryProviderId,
      );
      if (!currentPrimary || !computeProviderRuntimeStatus(finalStore, currentPrimary).agentReady) {
        finalStore.settings.primaryProviderId = provider.id;
      }
      finalStore.settings.lastUsedProviderId = provider.id;
      saveStore(finalStore);

      return {
        ok: true,
        ready: true,
        keySaved,
        connectionVerified: true,
        providerActive: true,
        modelAvailable: true,
        agentReady: true,
        keyId,
        providerId: provider.id,
        providerName: provider.name,
        selectedModelId: candidateModel,
        discoveredModels: Array.from(new Set([candidateModel, ...discoveredModels])),
        discoveryMethod,
        capabilities: inferredCaps,
        latencyMs,
      };
    } catch (err) {
      lastErrorMsg = redactSecretsFromText(
        err instanceof Error ? err.message : String(err),
      );
      lastHttpStatus = (err as { statusCode?: number; status?: number }).statusCode ??
        (err as { status?: number }).status ??
        0;
      lastErrorClass = classifyHttpError(lastHttpStatus, lastErrorMsg);

      // On true HTTP 401 invalid API key, abort immediately — never retry invalid keys
      if (lastHttpStatus === 401 || lastErrorClass === '401_403_auth') {
        break;
      }
      // On HTTP 402 credits error, only continue if multi-model router has a `:free` candidate left
      if (lastErrorClass === '402_quota') {
        const hasMoreFree =
          isMultiModelRouter &&
          modelsToTry
            .slice(i + 1)
            .some((m) => m.toLowerCase().endsWith(':free') || m.toLowerCase().includes('/free'));
        if (!hasMoreFree) break;
      }
    }
  }

  // Real inference verification FAILED:
  // Preserve saved key securely, do NOT mark provider Ready or Active, report truthful error.
  const formattedFailMsg = formatHumanReadableConnectError(
    provider.name,
    lastErrorClass,
    lastErrorMsg,
  );
  const failStore = loadStore();
  const failProvider = failStore.providers.find((p) => p.id === provider.id);
  if (failProvider) {
    failProvider.health = 'error';
    failProvider.lastCheckedAt = new Date().toISOString();
    failProvider.lastError = formattedFailMsg;
    failProvider.lastErrorClass = lastErrorClass;
  }
  if (keyId) {
    const keyRecord = failStore.encryptedProviderKeys[provider.id]?.find(
      (k) => k.id === keyId,
    );
    if (keyRecord) {
      // Only auth/quota failures describe the key itself; a 404/5xx/network
      // failure must not mislabel a good key as an auth error.
      keyRecord.status = keyStatusAfterVerifyFailure(
        lastErrorClass,
        keyRecord.status,
      );
      keyRecord.lastError = formattedFailMsg;
      keyRecord.lastUsedAt = new Date().toISOString();
    }
  }
  saveStore(failStore);

  return {
    ok: false,
    ready: false,
    keySaved,
    connectionVerified: false,
    providerActive: false,
    modelAvailable: discoveredModels.length > 0,
    agentReady: false,
    keyId,
    providerId: provider.id,
    providerName: provider.name,
    selectedModelId: refreshedProvider.modelId,
    discoveredModels,
    discoveryMethod,
    capabilities: refreshedProvider.capabilities,
    ...(lastHttpStatus ? { httpStatus: lastHttpStatus } : {}),
    error: formattedFailMsg,
    errorClass: lastErrorClass,
  };
}
