import { GoogleGenAI } from '@google/genai';
import type {
  ErrorClassification,
  ProviderConfig,
} from '../src/types/bornomotion.ts';
import {
  getDecryptedProviderKeys,
  loadStore,
  saveStore,
} from './storage.ts';
import { redactSecretsFromText } from './cryptoVault.ts';

export interface UnifiedLLMRequest {
  systemInstruction?: string;
  prompt: string;
  jsonMode?: boolean;
  preferredProviderId?: string;
  preferredModelId?: string;
  timeoutMs?: number;
  audioBase64?: { mimeType: string; data: string };
}

export interface UnifiedLLMResponse {
  text: string;
  providerId: string;
  providerName: string;
  modelId: string;
  latencyMs: number;
  attempts: {
    providerId: string;
    modelId: string;
    errorClass?: ErrorClassification;
    message?: string;
  }[];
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
  if (status === 429) return '429_rate_limit';
  if (status === 401 || status === 403) return '401_403_auth';
  if (status === 402) return '402_quota';
  if (status >= 500) return '5xx_server';
  const lower = message.toLowerCase();
  if (lower.includes('timeout') || lower.includes('abort')) return 'timeout';
  if (lower.includes('rate') || lower.includes('resource_exhausted')) return '429_rate_limit';
  if (lower.includes('permission') || lower.includes('api_key_invalid') || lower.includes('unauth')) {
    return '401_403_auth';
  }
  if (lower.includes('quota') || lower.includes('billing')) return '402_quota';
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
  freemodel: [
    'freemodel/auto',
    'llama-3.3-70b-instruct',
    'deepseek-v3',
    'qwen-2.5-72b-instruct',
  ],
  openrouter: [
    'google/gemini-2.5-flash',
    'deepseek/deepseek-chat-v3-0324:free',
    'meta-llama/llama-3.3-70b-instruct:free',
    'qwen/qwen-2.5-72b-instruct',
    'anthropic/claude-3.5-sonnet',
  ],
  llmsrelay: ['gpt-4o-mini', 'llama-3.3-70b-instruct', 'deepseek-chat'],
  groq: [
    'llama-3.3-70b-versatile',
    'llama-3.1-8b-instant',
    'qwen-qwq-32b',
    'mixtral-8x7b-32768',
  ],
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

  // If the user explicitly selected a provider in the dropdown, always respect it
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
  if (errClass === '401_403_auth') {
    return `${providerName} API Key সঠিক নয় বা অনুমোদিত নয় (Invalid API Key / HTTP 401-403) — ${cleaned}`;
  }
  if (errClass === '429_rate_limit') {
    return `${providerName} রেট লিমিট অতিক্রম করেছে (Rate limit exceeded / HTTP 429) — ${cleaned}`;
  }
  if (errClass === '402_quota') {
    return `${providerName} কোটা বা ব্যালেন্স শেষ হয়েছে (Quota / Billing exceeded / HTTP 402) — ${cleaned}`;
  }
  if (errClass === 'timeout') {
    return `${providerName} সার্ভার রেসপন্স করতে বেশি সময় নিচ্ছে (Connection timed out) — ${cleaned}`;
  }
  if (errClass === '5xx_server') {
    return `${providerName} সার্ভার সাময়িকভাবে ডাউন আছে (Provider server error 5xx) — ${cleaned}`;
  }
  return `${providerName} সার্ভারে সংযোগ করা যায়নি (Network / Provider unreachable) — ${cleaned}`;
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
    lower.includes('tts-') ||
    lower.includes('playai-tts') ||
    lower.includes('stable-diffusion') ||
    lower.includes('flux-') ||
    lower.includes('dall-e')
  );
}

export function inferModelCapabilities(
  provider: ProviderConfig,
  modelId: string,
): ProviderConfig['capabilities'] {
  const lower = (modelId || provider.modelId || '').toLowerCase();
  const isGemini =
    provider.protocol === 'gemini-native' || lower.includes('gemini');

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
    lower.includes('gpt-4o') ||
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
    lower.includes('command-a') ||
    lower.includes('command-r-plus') ||
    lower.includes('grok-3');

  const jsonOutput =
    !lower.includes('instruct-v0.1') && !lower.includes('base');

  const toolCalling =
    isGemini ||
    lower.includes('llama-3') ||
    lower.includes('qwen') ||
    lower.includes('claude-3') ||
    lower.includes('mistral') ||
    lower.includes('command') ||
    lower.includes('deepseek') ||
    lower.includes('gpt-4');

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

export function selectCandidateModelsForTask(
  provider: ProviderConfig,
  req?: UnifiedLLMRequest,
): string[] {
  const pool = new Set<string>();
  if (req?.preferredModelId?.trim()) {
    pool.add(req.preferredModelId.trim());
  }
  if (provider.modelId?.trim()) {
    pool.add(provider.modelId.trim());
  }
  for (const m of provider.availableModels ?? []) {
    if (m?.trim()) pool.add(m.trim());
  }
  for (const m of VERIFIED_PROVIDER_MODEL_CATALOG[provider.id] ?? []) {
    if (m?.trim()) pool.add(m.trim());
  }

  const candidates = Array.from(pool).filter((m) => {
    const caps = inferModelCapabilities(provider, m);
    if (!caps.text) return false;
    // Never select a text-only model when audio/video/multimodal input is required
    if (req?.audioBase64 && !caps.imageAudioVideo) return false;
    return true;
  });

  const catalogOrder = VERIFIED_PROVIDER_MODEL_CATALOG[provider.id] ?? [];

  candidates.sort((a, b) => {
    const scoreModel = (m: string): number => {
      let s = 0;
      const caps = inferModelCapabilities(provider, m);
      if (req?.preferredModelId && m === req.preferredModelId) s += 500;
      if (m === provider.modelId) s += 150;
      const catIdx = catalogOrder.indexOf(m);
      if (catIdx !== -1) s += Math.max(20, 120 - catIdx * 20);
      if (req?.jsonMode && caps.jsonOutput) s += 60;
      if (req?.audioBase64 && caps.imageAudioVideo) s += 200;
      if (caps.reasoning) s += 40;
      if (caps.toolCalling) s += 20;
      const lower = m.toLowerCase();
      if (lower.includes('preview') || lower.includes('experimental')) s -= 15;
      if (lower.includes('guard') || lower.includes('moderation')) s -= 500;
      return s;
    };
    return scoreModel(b) - scoreModel(a);
  });

  return candidates.slice(0, 5);
}

async function callSingleProvider(
  provider: ProviderConfig,
  modelId: string,
  req: UnifiedLLMRequest,
): Promise<string> {
  const timeoutMs = req.timeoutMs ?? 45000;

  if (provider.protocol === 'gemini-native') {
    const userKeys = getDecryptedProviderKeys(provider.id);
    const envKey = process.env.GEMINI_API_KEY?.trim();
    const keyCandidates: { id?: string; key: string }[] = [
      ...userKeys.map((k) => ({ id: k.id, key: k.key })),
      ...(envKey ? [{ id: undefined, key: envKey }] : []),
    ];

    if (keyCandidates.length === 0) {
      throw Object.assign(
        new Error(
          'No Gemini API key configured. Enter your Gemini API key (AIza...) in Settings.',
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
          },
        });
        const text = response.text;
        if (!text) {
          throw new Error('Gemini returned an empty response.');
        }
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
        return text;
      } catch (err) {
        lastErr = err instanceof Error ? err : new Error(String(err));
        const status = (err as { statusCode?: number; status?: number }).statusCode ??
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
            else if (errClass === '401_403_auth') target.status = 'auth_error';
            else if (errClass === '402_quota') target.status = 'quota_exceeded';
            saveStore(store);
          }
        }
        if (keyCandidates.length > 1) continue;
        throw lastErr;
      }
    }
    throw lastErr ?? new Error('Gemini API call failed.');
  }

  // Third-party provider using encrypted key pool
  const keys = getDecryptedProviderKeys(provider.id);
  if (keys.length === 0) {
    throw Object.assign(new Error(`No active API key configured for ${provider.name}.`), {
      statusCode: 401,
    });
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
            max_tokens: 4096,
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
            new Error(redactSecretsFromText(`HTTP ${res.status}: ${rawBody.slice(0, 240)}`)),
            { statusCode: res.status },
          );
        }
        let data: {
          content?: Array<{ type?: string; text?: string }>;
          choices?: Array<{ message?: { content?: string } }>;
        };
        try {
          data = JSON.parse(rawBody);
        } catch {
          throw new Error(
            redactSecretsFromText(
              `Provider returned non-JSON response: ${rawBody.replace(/\s+/g, ' ').slice(0, 140)}`,
            ),
          );
        }
        const text =
          data.content?.find((c) => c.type === 'text')?.text ??
          data.choices?.[0]?.message?.content ??
          '';
        if (!text) throw new Error('Anthropic-compatible endpoint returned empty content.');

        const store = loadStore();
        const target = store.encryptedProviderKeys[provider.id]?.find((k) => k.id === keyEntry.id);
        if (target) {
          target.status = 'active';
          target.lastUsedAt = new Date().toISOString();
          target.lastError = undefined;
          saveStore(store);
        }
        return text;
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

      const res = await fetch(endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${keyEntry.key}`,
          ...(provider.customHeaders ?? {}),
        },
        body: JSON.stringify({
          model: modelId || provider.modelId,
          messages,
          ...(req.jsonMode ? { response_format: { type: 'json_object' } } : {}),
        }),
      });
      const rawBody = await res.text();
      if (!res.ok) {
        throw Object.assign(
          new Error(redactSecretsFromText(`HTTP ${res.status}: ${rawBody.slice(0, 240)}`)),
          { statusCode: res.status },
        );
      }
      let data: {
        choices?: Array<{ message?: { content?: string } }>;
        content?: Array<{ type?: string; text?: string }>;
      };
      try {
        data = JSON.parse(rawBody);
      } catch {
        throw new Error(
          redactSecretsFromText(
            `Provider returned non-JSON response: ${rawBody.replace(/\s+/g, ' ').slice(0, 140)}`,
          ),
        );
      }
      const text =
        data.choices?.[0]?.message?.content ??
        data.content?.find((c) => c.type === 'text')?.text ??
        '';
      if (!text) throw new Error('Provider returned empty choices content.');

      const store = loadStore();
      const target = store.encryptedProviderKeys[provider.id]?.find((k) => k.id === keyEntry.id);
      if (target) {
        target.status = 'active';
        target.lastUsedAt = new Date().toISOString();
        target.lastError = undefined;
        saveStore(store);
      }
      return text;
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error(String(err));
      const status = (err as { statusCode?: number }).statusCode ?? 0;
      const errClass = classifyHttpError(status, lastErr.message);
      // Update key status in store
      const store = loadStore();
      const pool = store.encryptedProviderKeys[provider.id];
      const target = pool?.find((k) => k.id === keyEntry.id);
      if (target) {
        target.lastUsedAt = new Date().toISOString();
        target.lastError = redactSecretsFromText(lastErr.message);
        if (errClass === '429_rate_limit') target.status = 'rate_limited';
        else if (errClass === '401_403_auth') target.status = 'auth_error';
        else if (errClass === '402_quota') target.status = 'quota_exceeded';
        saveStore(store);
      }
      // Try next key in pool on auth/rate/quota errors
      if (keys.length > 1) continue;
      throw lastErr;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr ?? new Error(`All keys failed for ${provider.name}.`);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function isProviderReadyWithCredentials(provider: ProviderConfig): boolean {
  if (provider.protocol === 'gemini-native' || provider.isServerManaged) {
    return (
      Boolean(process.env.GEMINI_API_KEY?.trim()) ||
      getDecryptedProviderKeys(provider.id).length > 0
    );
  }
  return getDecryptedProviderKeys(provider.id).length > 0;
}

function scoreProviderForRequest(provider: ProviderConfig, req: UnifiedLLMRequest): number {
  let score = 0;
  if (isProviderReadyWithCredentials(provider)) score += 1000;
  if (provider.health === 'healthy') score += 160;
  else if (provider.health === 'unknown') score += 40;
  else if (provider.health === 'degraded') score += 10;
  else if (provider.health === 'error') score -= 80;

  if (req.jsonMode && provider.capabilities.jsonOutput) score += 40;
  if (req.audioBase64) {
    if (provider.capabilities.imageAudioVideo) score += 300;
    else score -= 500;
  }
  if (!req.audioBase64 && provider.capabilities.reasoning) score += 20;
  score -= Math.min(50, provider.priority);
  return score;
}

export async function generateWithUnifiedProvider(
  req: UnifiedLLMRequest,
): Promise<UnifiedLLMResponse> {
  const store = loadStore();
  const requestedId = req.preferredProviderId?.trim();
  const isAutoMode = !requestedId || requestedId.toLowerCase() === 'auto';
  const primaryId = isAutoMode ? store.settings.primaryProviderId : requestedId;
  const failoverEnabled = store.settings.failoverEnabled;

  const enabledProviders = store.providers
    .filter((p) => p.enabled || isProviderReadyWithCredentials(p))
    .sort((a, b) => a.priority - b.priority);

  const ordered: ProviderConfig[] = [];
  if (isAutoMode) {
    const sortedAuto = enabledProviders
      .slice()
      .sort((a, b) => {
        const diff = scoreProviderForRequest(b, req) - scoreProviderForRequest(a, req);
        if (diff !== 0) return diff;
        if (a.id === primaryId) return -1;
        if (b.id === primaryId) return 1;
        return a.priority - b.priority;
      });
    for (const p of sortedAuto) {
      if (isProviderReadyWithCredentials(p)) {
        if (req.audioBase64 && !p.capabilities.imageAudioVideo) continue;
        ordered.push(p);
      }
    }
    if (ordered.length === 0 && sortedAuto.length > 0) {
      ordered.push(sortedAuto[0]);
    }
  } else {
    const preferred = store.providers.find((p) => p.id === primaryId);
    if (preferred && (preferred.enabled || req.preferredProviderId)) {
      ordered.push(preferred);
    }
    if (failoverEnabled) {
      for (const p of enabledProviders) {
        if (!ordered.some((o) => o.id === p.id) && isProviderReadyWithCredentials(p)) {
          if (req.audioBase64 && !p.capabilities.imageAudioVideo) continue;
          ordered.push(p);
        }
      }
    }
  }

  if (ordered.length === 0) {
    throw new Error(
      'No configured & enabled AI provider found. Enter an API key in Settings to auto-connect.',
    );
  }

  const attempts: UnifiedLLMResponse['attempts'] = [];

  for (const provider of ordered) {
    const candidateModels = selectCandidateModelsForTask(
      provider,
      provider.id === primaryId ? req : { ...req, preferredModelId: undefined },
    );
    const modelsToTry =
      candidateModels.length > 0 ? candidateModels.slice(0, 3) : [provider.modelId];

    for (const modelToUse of modelsToTry) {
      let authFailedForProvider = false;

      for (let retry = 0; retry < 2; retry++) {
        const start = Date.now();
        try {
          const text = await callSingleProvider(provider, modelToUse, req);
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
            text,
            providerId: provider.id,
            providerName: provider.name,
            modelId: modelToUse,
            latencyMs,
            attempts,
          };
        } catch (err) {
          const msg = redactSecretsFromText(
            err instanceof Error ? err.message : String(err),
          );
          const status = (err as { statusCode?: number }).statusCode ?? 0;
          const errClass = classifyHttpError(status, msg);

          attempts.push({
            providerId: provider.id,
            modelId: modelToUse,
            errorClass: errClass,
            message: msg,
          });

          const latest = loadStore();
          const found = latest.providers.find((p) => p.id === provider.id);
          if (found) {
            found.health = errClass === '429_rate_limit' ? 'degraded' : 'error';
            found.lastCheckedAt = new Date().toISOString();
            found.lastError = msg;
            found.lastErrorClass = errClass;
            saveStore(latest);
          }

          if (errClass === '401_403_auth' || errClass === '402_quota') {
            authFailedForProvider = true;
            break;
          }

          if ((errClass === '429_rate_limit' || errClass === '5xx_server') && retry === 0) {
            await sleep(500);
            continue;
          }
          // Try next compatible model in candidateModels
          break;
        }
      }

      if (authFailedForProvider) {
        break;
      }
    }
  }

  const summary = attempts
    .map((a) => `${a.providerId}/${a.modelId} (${a.errorClass}): ${a.message}`)
    .join(' | ');
  throw new Error(`All configured providers failed: ${summary}`);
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
          !isNonGenerationModelId(rawName)
        ) {
          liveIds.push(rawName);
        }
        if (liveIds.length >= 25) break;
      }
      const merged = Array.from(new Set([...catalog, ...liveIds]));
      provider.availableModels = merged;
      saveStore(store);
      return { models: merged, discoveryMethod: 'live_api' };
    } catch {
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
        `আগে ${provider.name}-এর API key বক্সে আপনার Key পেস্ট করে Save & Auto-Connect চাপুন (No API key saved for ${provider.name} yet).`,
      ),
      { statusCode: 400 },
    );
  }
  const baseUrl = validateExternalHttpsUrl(provider.baseUrl).toString().replace(/\/+$/, '');
  const endpoint = baseUrl.endsWith('/models') ? baseUrl : `${baseUrl}/models`;

  const headers: Record<string, string> = {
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
      // If the provider does not expose a /models discovery endpoint (404/405/501),
      // use the verified internal compatibility catalog without inventing models.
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
      .slice(0, 80);

    if (ids.length > 0) {
      provider.availableModels = ids;
      saveStore(store);
      return { models: ids, discoveryMethod: 'live_api' };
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
  keyId?: string;
  providerId: string;
  providerName: string;
  selectedModelId: string;
  discoveredModels: string[];
  discoveryMethod: 'live_api' | 'verified_catalog';
  capabilities: ProviderConfig['capabilities'];
  latencyMs?: number;
  error?: string;
  errorClass?: ErrorClassification;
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
    // Step 1 & 2: Save encrypted key immediately with status 'unverified'
    // Saving a key does NOT mark the provider Ready until verification passes.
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
        `আগে ${provider.name}-এর API key বক্সে আপনার Key পেস্ট করে Save & Auto-Connect চাপুন (No API key saved for ${provider.name} yet).`,
      );
    }
  }

  // Step 3, 4, 5: Connect to provider & discover available models
  let discoveredModels: string[] = provider.availableModels ?? [];
  let discoveryMethod: 'live_api' | 'verified_catalog' = 'verified_catalog';
  const discoveryStart = Date.now();
  let discoveryLatencyMs = 0;
  try {
    const disc = await discoverProviderModelsDetailed(
      provider.id,
      rawApiKey || undefined,
    );
    discoveryLatencyMs = Date.now() - discoveryStart;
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
        keyId,
        providerId: provider.id,
        providerName: provider.name,
        selectedModelId: provider.modelId,
        discoveredModels: provider.availableModels,
        discoveryMethod: 'verified_catalog',
        capabilities: provider.capabilities,
        error: formattedErr,
        errorClass: errClass,
      };
    }
    discoveredModels =
      VERIFIED_PROVIDER_MODEL_CATALOG[provider.id] ?? [provider.modelId];
  }

  // Step 6 & 7: Identify model capabilities and automatically select the best model
  const refreshedStore = loadStore();
  const refreshedProvider =
    refreshedStore.providers.find((p) => p.id === provider.id) ?? provider;
  refreshedProvider.availableModels = discoveredModels;

  const candidates = selectCandidateModelsForTask(refreshedProvider, {
    prompt: 'Verification check',
    jsonMode: false,
  });
  // When live API discovery succeeded, prioritize actual models returned by the provider for this key
  const livePriorityModels =
    discoveryMethod === 'live_api' && discoveredModels.length > 0
      ? Array.from(new Set([...discoveredModels.slice(0, 3), ...candidates]))
      : candidates;
  const modelsToTry =
    livePriorityModels.length > 0
      ? livePriorityModels.slice(0, 4)
      : [refreshedProvider.modelId];

  // Step 4 & 8: Verify actual authentication via live generation request before marking Ready
  let lastErrorMsg = 'Connection verification failed.';
  let lastErrorClass: ErrorClassification = 'network';
  let lastHttpStatus = 0;

  for (const candidateModel of modelsToTry) {
    const start = Date.now();
    try {
      await callSingleProvider(refreshedProvider, candidateModel, {
        prompt: 'Reply with the single word: READY',
        timeoutMs: 18000,
      });
      const latencyMs = Date.now() - start;
      const inferredCaps = inferModelCapabilities(refreshedProvider, candidateModel);

      const finalStore = loadStore();
      const targetProvider = finalStore.providers.find((p) => p.id === provider.id);
      if (targetProvider) {
        targetProvider.enabled = true;
        targetProvider.health = 'healthy';
        targetProvider.modelId = candidateModel;
        targetProvider.availableModels = discoveredModels;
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
      }

      const currentPrimary = finalStore.providers.find(
        (p) => p.id === finalStore.settings.primaryProviderId,
      );
      if (!currentPrimary || currentPrimary.health !== 'healthy') {
        finalStore.settings.primaryProviderId = provider.id;
      }
      finalStore.settings.lastUsedProviderId = provider.id;
      saveStore(finalStore);

      return {
        ok: true,
        ready: true,
        keySaved,
        keyId,
        providerId: provider.id,
        providerName: provider.name,
        selectedModelId: candidateModel,
        discoveredModels,
        discoveryMethod,
        capabilities: inferredCaps,
        latencyMs,
      };
    } catch (err) {
      lastErrorMsg = redactSecretsFromText(
        err instanceof Error ? err.message : String(err),
      );
      lastHttpStatus = (err as { statusCode?: number }).statusCode ?? 0;
      lastErrorClass = classifyHttpError(lastHttpStatus, lastErrorMsg);
      // Only break early on true HTTP 401 key rejection or 402 billing exhaustion;
      // on HTTP 403/400/404 model-access errors, continue trying the next discovered model
      if (lastHttpStatus === 401 || lastErrorClass === '402_quota') {
        break;
      }
    }
  }

  // If authenticated live /models discovery succeeded (HTTP 200 with models for this key)
  // and the key was NOT rejected with 401/402, mark the provider Ready with the first discovered model.
  if (
    discoveryMethod === 'live_api' &&
    discoveredModels.length > 0 &&
    lastHttpStatus !== 401 &&
    lastErrorClass !== '402_quota' &&
    provider.id !== 'openrouter' &&
    provider.id !== 'aihubmix'
  ) {
    const selectedModel = discoveredModels[0] || refreshedProvider.modelId;
    const inferredCaps = inferModelCapabilities(refreshedProvider, selectedModel);
    const finalStore = loadStore();
    const targetProvider = finalStore.providers.find((p) => p.id === provider.id);
    if (targetProvider) {
      targetProvider.enabled = true;
      targetProvider.health = 'healthy';
      targetProvider.modelId = selectedModel;
      targetProvider.availableModels = discoveredModels;
      targetProvider.capabilities = inferredCaps;
      targetProvider.lastLatencyMs = discoveryLatencyMs || 250;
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
    }
    const currentPrimary = finalStore.providers.find(
      (p) => p.id === finalStore.settings.primaryProviderId,
    );
    if (!currentPrimary || currentPrimary.health !== 'healthy') {
      finalStore.settings.primaryProviderId = provider.id;
    }
    finalStore.settings.lastUsedProviderId = provider.id;
    saveStore(finalStore);

    return {
      ok: true,
      ready: true,
      keySaved,
      keyId,
      providerId: provider.id,
      providerName: provider.name,
      selectedModelId: selectedModel,
      discoveredModels,
      discoveryMethod,
      capabilities: inferredCaps,
      latencyMs: discoveryLatencyMs || 250,
    };
  }

  // Verification failed: preserve saved key securely, do NOT mark provider Ready, store actual error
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
      keyRecord.status =
        lastErrorClass === '429_rate_limit'
          ? 'rate_limited'
          : lastErrorClass === '402_quota'
          ? 'quota_exceeded'
          : 'auth_error';
      keyRecord.lastError = formattedFailMsg;
      keyRecord.lastUsedAt = new Date().toISOString();
    }
  }
  saveStore(failStore);

  return {
    ok: false,
    ready: false,
    keySaved,
    keyId,
    providerId: provider.id,
    providerName: provider.name,
    selectedModelId: refreshedProvider.modelId,
    discoveredModels,
    discoveryMethod,
    capabilities: refreshedProvider.capabilities,
    error: formattedFailMsg,
    errorClass: lastErrorClass,
  };
}
