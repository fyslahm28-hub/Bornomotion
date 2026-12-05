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

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured in server secrets. Configure it in Settings > Secrets.',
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

async function callSingleProvider(
  provider: ProviderConfig,
  modelId: string,
  req: UnifiedLLMRequest,
): Promise<string> {
  const timeoutMs = req.timeoutMs ?? 45000;

  if (provider.protocol === 'gemini-native') {
    const ai = getGeminiClient();
    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
    if (req.audioBase64) {
      parts.push({ inlineData: req.audioBase64 });
    }
    parts.push({ text: req.prompt });

    const response = await ai.models.generateContent({
      model: modelId || 'gemini-4-hydrogen',
      contents: { parts },
      config: {
        ...(req.systemInstruction ? { systemInstruction: req.systemInstruction } : {}),
        ...(req.jsonMode ? { responseMimeType: 'application/json' } : {}),
      },
    });
    const text = response.text;
    if (!text) {
      throw new Error('Gemini returned an empty response.');
    }
    return text;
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
        const endpoint = baseUrl.endsWith('/messages') ? baseUrl : `${baseUrl}/messages`;
        const res = await fetch(endpoint, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': keyEntry.key,
            'anthropic-version': provider.apiVersion || '2023-06-01',
            ...(provider.customHeaders ?? {}),
          },
          body: JSON.stringify({
            model: modelId || provider.modelId,
            max_tokens: 4096,
            ...(req.systemInstruction ? { system: req.systemInstruction } : {}),
            messages: [{ role: 'user', content: req.prompt }],
          }),
        });
        if (!res.ok) {
          const bodyText = await res.text();
          throw Object.assign(
            new Error(redactSecretsFromText(`HTTP ${res.status}: ${bodyText.slice(0, 240)}`)),
            { statusCode: res.status },
          );
        }
        const data = (await res.json()) as {
          content?: Array<{ type?: string; text?: string }>;
        };
        const text = data.content?.find((c) => c.type === 'text')?.text ?? '';
        if (!text) throw new Error('Anthropic-compatible endpoint returned empty content.');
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
      if (!res.ok) {
        const bodyText = await res.text();
        throw Object.assign(
          new Error(redactSecretsFromText(`HTTP ${res.status}: ${bodyText.slice(0, 240)}`)),
          { statusCode: res.status },
        );
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content ?? '';
      if (!text) throw new Error('Provider returned empty choices content.');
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
    return Boolean(process.env.GEMINI_API_KEY?.trim());
  }
  return getDecryptedProviderKeys(provider.id).length > 0;
}

function scoreProviderForRequest(provider: ProviderConfig, req: UnifiedLLMRequest): number {
  let score = 0;
  if (isProviderReadyWithCredentials(provider)) score += 1000;
  if (provider.health === 'healthy') score += 120;
  else if (provider.health === 'unknown') score += 60;
  else if (provider.health === 'degraded') score += 20;
  else if (provider.health === 'error') score -= 40;

  if (req.jsonMode && provider.capabilities.jsonOutput) score += 40;
  if (req.audioBase64 && provider.capabilities.imageAudioVideo) score += 200;
  if (!req.audioBase64 && provider.capabilities.reasoning) score += 15;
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
    .filter((p) => p.enabled)
    .sort((a, b) => a.priority - b.priority);

  const ordered: ProviderConfig[] = [];
  if (isAutoMode) {
    // Intelligent AUTO routing: prioritize configured & capable providers, then primary preference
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
        ordered.push(p);
      }
    }
    if (ordered.length === 0 && sortedAuto.length > 0) {
      // Fail honestly by trying configured primary/enabled rather than silently masking missing keys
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
          ordered.push(p);
        }
      }
    }
  }

  if (ordered.length === 0) {
    throw new Error(
      'No configured & enabled AI provider found. Add an API key or enable a configured provider in Settings.',
    );
  }

  const attempts: UnifiedLLMResponse['attempts'] = [];

  for (const provider of ordered) {
    const modelToUse =
      provider.id === primaryId && req.preferredModelId
        ? req.preferredModelId
        : provider.modelId;

    // Up to 2 attempts per provider with exponential backoff on transient 429/5xx
    for (let retry = 0; retry < 2; retry++) {
      const start = Date.now();
      try {
        const text = await callSingleProvider(provider, modelToUse, req);
        const latencyMs = Date.now() - start;

        // Update provider health in store
        const latest = loadStore();
        const found = latest.providers.find((p) => p.id === provider.id);
        if (found) {
          found.health = 'healthy';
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
        const msg = redactSecretsFromText(err instanceof Error ? err.message : String(err));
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

        if ((errClass === '429_rate_limit' || errClass === '5xx_server') && retry === 0) {
          await sleep(600);
          continue;
        }
        break;
      }
    }
  }

  const summary = attempts
    .map((a) => `${a.providerId} (${a.errorClass}): ${a.message}`)
    .join(' | ');
  throw new Error(`All configured providers failed: ${summary}`);
}

export async function discoverProviderModels(providerId: string): Promise<string[]> {
  const store = loadStore();
  const provider = store.providers.find((p) => p.id === providerId);
  if (!provider) throw new Error('Provider not found.');

  if (provider.protocol === 'gemini-native') {
    const models = [
      'gemini-4-hydrogen',
      'gemini-3.1-flash-lite',
      'gemini-4-neon',
      'gemini-4-carbon',
      'gemini-4-argon',
    ];
    provider.availableModels = models;
    saveStore(store);
    return models;
  }

  const keys = getDecryptedProviderKeys(provider.id);
  const baseUrl = validateExternalHttpsUrl(provider.baseUrl).toString().replace(/\/+$/, '');
  const endpoint = baseUrl.endsWith('/models') ? baseUrl : `${baseUrl}/models`;

  const headers: Record<string, string> = {
    ...(provider.customHeaders ?? {}),
  };
  if (keys[0]?.key) {
    if (provider.protocol === 'anthropic-compatible') {
      headers['x-api-key'] = keys[0].key;
      headers['anthropic-version'] = provider.apiVersion || '2023-06-01';
    } else {
      headers['Authorization'] = `Bearer ${keys[0].key}`;
    }
  }

  const res = await fetch(endpoint, { headers });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(redactSecretsFromText(`Model discovery failed (HTTP ${res.status}): ${txt.slice(0, 180)}`));
  }
  const payload = (await res.json()) as {
    data?: Array<{ id?: string; name?: string }>;
    models?: Array<{ id?: string; name?: string }>;
  };
  const rawList: Array<{ id?: string; name?: string }> = payload.data ?? payload.models ?? [];
  const ids: string[] = rawList
    .map((m) => String(m.id ?? m.name ?? '').trim())
    .filter((s): s is string => s.length > 0)
    .slice(0, 80);

  if (ids.length > 0) {
    provider.availableModels = ids;
    saveStore(store);
  }
  return ids;
}
