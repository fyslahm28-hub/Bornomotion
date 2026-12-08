// Tests for the TPM-aware video-generation fix (feature/tpm-aware-video-generation):
// live failure 2026-12-08 14:48–14:55 — after PR #41 merged + deployed, Groq
// was re-saved as primary ("ACTIVE · AGENT READY", 10/10 agents ready) yet the
// video "একটা মজার বিড়ালের ভিডিও বানাও, ২০ সেকেন্ডের" failed 4/4 with
// Master Orchestrator → OpenRouter / ~recursive/flint-latest:free → HTTP 401
// "User not found", "উপযুক্ত প্রোভাইডার আছে কি: না".
// Root causes fixed here (proven in code 2026-12-08 15:02):
//   1. EVERY generation call declared max_tokens: 16000 (jsonRecovery.ts:35).
//      Groq free tier is 8,000 TPM, charged against prompt tokens + DECLARED
//      max_tokens — the 16,000 declaration alone is 2x the whole budget, so
//      every Groq generation call was rejected at admission. Verify passed
//      only because it declares NO maxOutputTokens (false positive).
//   2. The Master Orchestrator prompt was ~6,800 input tokens (skill fence
//      12,302 chars incl. the 8,568-char BORNO_AGENT_CATALOG_INSTRUCTIONS
//      block) — requested ~22,000 vs the 8,000 limit.
//   3. A 401 only set provider health='error' and left the stored flint
//      modelId untouched, so the dead-key provider was tried first on every
//      request forever; the error card never rendered diagnostics.attempts,
//      so only the LAST attempt (OpenRouter) was ever shown.
// Run: npx tsx --test tests/tpm-aware-video-generation.test.ts
//
// NOTE: the on-disk store is isolated to a temp dir. storage.ts resolves its
// data dir at import time, so the cwd MUST change before the dynamic imports
// below. No live provider is hit — global fetch is stubbed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'borno-tpm-video-'));
process.chdir(tmp);

const {
  computeEffectiveMaxTokens,
  connectAndVerifyProviderKey,
  estimatePromptTokens,
  executeAgentAIRequest,
  getProviderTpmCeiling,
  resolveCompatibleProvidersForRequest,
} = await import('../server/providerManager.ts');
const { loadStore, saveStore } = await import('../server/storage.ts');
const { encryptSecret } = await import('../server/cryptoVault.ts');
const { buildMasterOrchestratorPrompt } = await import('../server/orchestrator.ts');
const {
  BORNO_AGENT_CATALOG_COMPACT,
  CAMERAS,
  COMPACT_CATALOG_CAMERAS,
  COMPACT_CATALOG_ELEMENT_ANIMS,
  COMPACT_CATALOG_ELEMENTS,
  COMPACT_CATALOG_FX,
  COMPACT_CATALOG_LOOKS,
  COMPACT_CATALOG_SFX,
  COMPACT_CATALOG_TEXT_ANIMS,
  COMPACT_CATALOG_TRANSITIONS,
  EL_ANIMS,
  EL_TYPES,
  FX_TYPES,
  LOOKS,
  SFX_TYPES,
  TEXT_ANIMS,
  TRANSITIONS,
  normalizeCameraId,
  normalizeElementAnimId,
  normalizeElementId,
  normalizeFxId,
  normalizeSceneLookId,
  normalizeSfxId,
  normalizeTextAnimId,
  normalizeTransitionId,
} = await import('../src/utils/bornoCatalog.ts');
const { AgentErrorBanner } = await import('../src/components/ui/AgentErrorBanner.tsx');

const FLINT = '~recursive/flint-latest:free';
const HAIKU = 'claude-haiku-5.5';
const GPT_OSS_20B = 'gpt-oss-20b';

function makeKey(id: string, status: string, lastUsedAt?: string) {
  return {
    id,
    label: id,
    encryptedKey: encryptSecret(`test-key-${id}`),
    priority: 1,
    enabled: true,
    status,
    ...(lastUsedAt ? { lastUsedAt } : {}),
  };
}

/** Groq-only store: the 2026-12-08 live state (Groq primary, verified). */
function seedGroqOnly() {
  const store: any = loadStore();
  for (const p of store.providers) p.enabled = false;
  const groq = store.providers.find((p: any) => p.id === 'groq');
  groq.enabled = true;
  groq.modelId = GPT_OSS_20B;
  groq.health = 'healthy';
  groq.availableModels = [GPT_OSS_20B];
  store.encryptedProviderKeys = { groq: [makeKey('gq1', 'active')] };
  store.settings.failoverEnabled = true;
  store.settings.primaryProviderId = 'groq';
  saveStore(store);
}

/** Live-failure store: OpenRouter/flint ranked first, Groq + FreeModel behind it. */
function seedLiveFailure() {
  const store: any = loadStore();
  for (const p of store.providers) p.enabled = false;
  const or = store.providers.find((p: any) => p.id === 'openrouter');
  or.enabled = true;
  or.modelId = FLINT;
  or.health = 'healthy';
  or.availableModels = [FLINT];
  const groq = store.providers.find((p: any) => p.id === 'groq');
  groq.enabled = true;
  groq.modelId = GPT_OSS_20B;
  groq.health = 'healthy';
  groq.availableModels = [GPT_OSS_20B];
  const fm = store.providers.find((p: any) => p.id === 'freemodel');
  fm.enabled = true;
  fm.modelId = HAIKU;
  fm.health = 'healthy';
  fm.availableModels = [HAIKU];
  store.encryptedProviderKeys = {
    openrouter: [makeKey('or1', 'active')],
    groq: [makeKey('gq1', 'active')],
    freemodel: [makeKey('fm1', 'active')],
  };
  store.settings.failoverEnabled = true;
  // OpenRouter primary here so it is tried first — reproducing the live
  // failure shape (flint first, 401, fail over to Groq).
  store.settings.primaryProviderId = 'openrouter';
  saveStore(store);
}

function jsonResponse(status: number, body: unknown): unknown {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

type CallRecord = { provider: string; model: string; maxTokens?: number };

/**
 * Stub fetch. `behavior` maps provider -> 'ok' | { status, message }.
 * Groq/OpenRouter chat completions record the declared max_tokens; the
 * /models discovery endpoint returns a small model list.
 */
function stubFetch(
  behavior: Record<string, 'ok' | { status: number; message: string }>,
  calls: CallRecord[],
) {
  return async (url: string, opts: any) => {
    const u = String(url);
    const provider = u.includes('groq')
      ? 'groq'
      : u.includes('freemodel')
        ? 'freemodel'
        : 'openrouter';
    if (u.includes('/models')) {
      return jsonResponse(200, {
        data: [{ id: 'openai/gpt-4o-mini' }, { id: 'anthropic/claude-3.5-sonnet' }],
      });
    }
    const body = JSON.parse(opts?.body ?? '{}');
    calls.push({ provider, model: body.model as string, maxTokens: body.max_tokens });
    const b = behavior[provider];
    if (b === 'ok') {
      return jsonResponse(200, {
        choices: [{ message: { content: '{"reply":"ok"}' }, finish_reason: 'stop' }],
      });
    }
    if (b) return jsonResponse(b.status, { error: { message: b.message, code: b.status } });
    return jsonResponse(404, { error: { message: `No endpoints found for model: ${body.model}`, code: 404 } });
  };
}

async function withMockFetch<T>(stub: (url: string, opts?: any) => Promise<unknown>, fn: () => Promise<T>): Promise<T> {
  const original = globalThis.fetch;
  (globalThis as any).fetch = stub;
  try {
    return await fn();
  } finally {
    globalThis.fetch = original;
  }
}

function orchestratorRequest(extra: Record<string, unknown> = {}) {
  return {
    agentRole: 'orchestrator' as const,
    requiredCapabilities: ['text', 'jsonOutput'] as const,
    jsonMode: true,
    systemInstruction: 'You are a test.',
    prompt: 'Reply ok.',
    ...extra,
  };
}

/** The representative live-failing request: cat video, 20s, motion-graphics. */
function videoPrompt() {
  return buildMasterOrchestratorPrompt({
    topic: 'একটা মজার বিড়ালের ভিডিও বানাও, ২০ সেকেন্ডের',
    duration: 'Auto',
    aspectRatio: 'Auto',
    language: 'Auto',
    theme: 'Auto',
  });
}

// ---------------------------------------------------------------- (a) + (b)

test('(a) a Groq video-size request declares prompt + max_tokens ≤ 8,000 TPM', async () => {
  seedGroqOnly();
  const built = videoPrompt();
  const req = orchestratorRequest({
    systemInstruction: built.systemInstruction,
    prompt: built.prompt,
    maxOutputTokens: 16000,
  });
  const estPrompt = estimatePromptTokens(req.prompt, req.systemInstruction);
  assert.ok(estPrompt > 3000, `video prompt must be video-size, got ~${estPrompt} tokens`);
  assert.equal(getProviderTpmCeiling('groq'), 8000);

  const calls: CallRecord[] = [];
  const res = await withMockFetch(stubFetch({ groq: 'ok' }, calls), () =>
    executeAgentAIRequest(req as any),
  );
  assert.equal(res.providerId, 'groq', 'video request must be served by Groq');
  assert.equal(calls.length, 1, 'exactly one Groq call');
  const declared = calls[0].maxTokens;
  assert.ok(typeof declared === 'number', 'max_tokens must be declared');
  assert.equal(
    declared,
    computeEffectiveMaxTokens('groq', req),
    'declared max_tokens must be the TPM-capped value',
  );
  assert.ok(
    estPrompt + (declared as number) <= 8000,
    `prompt (~${estPrompt}) + declared max_tokens (${declared}) must fit the 8,000 TPM budget`,
  );
  // Before the fix this declared 16,000 on top of a ~6,800-token prompt
  // (~22,800 requested) — rejected at admission by Groq every time.
  assert.ok((declared as number) < 16000, 'must not declare the old raw 16,000');
});

test('(b) a chat-size request is admitted with a near-full output budget', async () => {
  seedGroqOnly();
  const req = orchestratorRequest({
    systemInstruction: 'You are a helpful assistant.',
    prompt: 'কি করো?',
    maxOutputTokens: 16000,
  });
  const estPrompt = estimatePromptTokens(req.prompt, req.systemInstruction);
  assert.ok(estPrompt < 100, `chat prompt must be small, got ~${estPrompt} tokens`);

  const calls: CallRecord[] = [];
  const res = await withMockFetch(stubFetch({ groq: 'ok' }, calls), () =>
    executeAgentAIRequest(req as any),
  );
  assert.equal(res.providerId, 'groq');
  const declared = calls[0].maxTokens as number;
  assert.ok(declared > 7000, `chat request keeps a large output budget, got ${declared}`);
  assert.ok(estPrompt + declared <= 8000, 'chat prompt + max_tokens must fit 8,000 TPM');
});

test('no TPM ceiling: a provider without a known ceiling passes max_tokens through unchanged', () => {
  assert.equal(getProviderTpmCeiling('freemodel'), undefined);
  assert.equal(
    computeEffectiveMaxTokens('freemodel', { prompt: 'x'.repeat(4000), maxOutputTokens: 16000 }),
    16000,
  );
  assert.equal(
    computeEffectiveMaxTokens('groq', { prompt: 'hi', maxOutputTokens: undefined }),
    8000 - 1 - 256,
    'undefined request still gets a capped declaration on a ceilinged provider',
  );
});

// ---------------------------------------------------------------- (c)

test('(c) the orchestrator prompt after shrink is ≤ ~4,000 tokens (real builders)', () => {
  const built = videoPrompt();
  assert.equal(built.activeSkill.id, 'motion-graphics');
  const estSystem = estimatePromptTokens('', built.systemInstruction);
  const estTotal = estimatePromptTokens(built.prompt, built.systemInstruction);
  // Measured before the shrink (same builders, same request): system
  // 26,412 chars / ~6,603 tokens; total 27,244 chars / ~6,811 tokens.
  // After: system 15,945 chars / ~3,986 tokens; total 16,559 chars /
  // ~4,140 tokens. Output budget at the Groq ceiling: 8,000 − 4,140 − 256
  // = ~3,604 tokens.
  assert.ok(!built.systemInstruction.includes('BORNO_AGENT_CATALOG_INSTRUCTIONS'),
    'the 8,568-char full catalog block must be gone from the orchestrator prompt');
  assert.ok(built.systemInstruction.includes('COMPACT CATALOG'),
    'the compact ID list must replace the full catalog block');
  assert.ok(estSystem <= 4100, `systemInstruction must be ≤ ~4,000 tokens, got ~${estSystem}`);
  assert.ok(estTotal <= 4250, `total prompt must be ≤ ~4,250 tokens, got ~${estTotal}`);
  const budget = computeEffectiveMaxTokens('groq', {
    prompt: built.prompt,
    systemInstruction: built.systemInstruction,
    maxOutputTokens: 16000,
  }) as number;
  assert.ok(budget >= 3000, `output budget must stay ≥ 3,000 tokens, got ${budget}`);
});

test('(c) prompt stays in the same band for the other skills', () => {
  const cases: Array<[string, string]> = [
    ['একটি শিক্ষামূলক গল্প বলো, নবীজীর জীবন থেকে', 'foysal-ultra-fusion'],
    ['ভূতের বাড়িতে স্টিকম্যানের মজার গল্প', 'stickman-animation'],
  ];
  for (const [topic, skillId] of cases) {
    const built = buildMasterOrchestratorPrompt({
      topic, duration: 'Auto', aspectRatio: 'Auto', language: 'Auto', theme: 'Auto',
    });
    assert.equal(built.activeSkill.id, skillId);
    const estTotal = estimatePromptTokens(built.prompt, built.systemInstruction);
    assert.ok(!built.systemInstruction.includes('BORNO_AGENT_CATALOG_INSTRUCTIONS'));
    assert.ok(estTotal <= 4600, `${skillId} prompt must be ≤ ~4,600 tokens, got ~${estTotal}`);
  }
});

// ---------------------------------------------------------------- (d)

test('(d) invented catalog IDs never survive the orchestrator post-pass normalizers', () => {
  // Coercing normalizers: an invented ID becomes a valid default.
  assert.equal(normalizeCameraId('mega_zoom_9000'), 'zoom_in');
  assert.ok((CAMERAS as readonly string[]).includes(normalizeCameraId('mega_zoom_9000')));
  assert.ok((TRANSITIONS as readonly string[]).includes(normalizeTransitionId('spinny_wipe_x')));
  assert.notEqual(normalizeTransitionId('spinny_wipe_x'), 'spinny_wipe_x');
  assert.ok((TEXT_ANIMS as readonly string[]).includes(normalizeTextAnimId('text_explode_rainbow')));
  assert.ok((EL_ANIMS as readonly string[]).includes(normalizeElementAnimId('anim_wobble_9000')));
  const look = normalizeSceneLookId('look_neon_dreams');
  assert.ok(look === undefined || (LOOKS as readonly string[]).includes(look));
  // Known IDs still pass through unchanged.
  assert.equal(normalizeCameraId('zoom_in'), 'zoom_in');
  assert.equal(normalizeTransitionId('fade'), 'fade');
  assert.equal(normalizeTextAnimId('text_slam'), 'text_slam');

  // Dropping normalizers: an invented element/sfx/fx ID returns null, so
  // the orchestrator post-pass drops that entry instead of rendering it.
  assert.equal(normalizeElementId('element_dragon_xyz'), null);
  assert.equal(normalizeSfxId('sfx_thunder_roar'), null);
  assert.equal(normalizeFxId('fx_supernova'), null);
  assert.equal(normalizeElementId('mosque'), 'mosque');
});

test('(d) every compact-catalog ID exists in the full catalog', () => {
  const pairs: Array<[readonly string[], readonly string[], string]> = [
    [COMPACT_CATALOG_CAMERAS, CAMERAS, 'cameras'],
    [COMPACT_CATALOG_TRANSITIONS, TRANSITIONS, 'transitions'],
    [COMPACT_CATALOG_TEXT_ANIMS, TEXT_ANIMS, 'text anims'],
    [COMPACT_CATALOG_FX, FX_TYPES, 'fx'],
    [COMPACT_CATALOG_LOOKS, LOOKS, 'looks'],
    [COMPACT_CATALOG_ELEMENTS, EL_TYPES, 'elements'],
    [COMPACT_CATALOG_ELEMENT_ANIMS, EL_ANIMS, 'element anims'],
    [COMPACT_CATALOG_SFX, SFX_TYPES, 'sfx'],
  ];
  for (const [compact, full, label] of pairs) {
    assert.ok(compact.length > 0, `compact ${label} must not be empty`);
    assert.ok(compact.length <= full.length, `compact ${label} must not exceed the full list`);
    for (const id of compact) {
      assert.ok((full as readonly string[]).includes(id), `compact ${label} id ${id} must exist in the full catalog`);
    }
  }
  // The compact catalog as a whole is much smaller than the full one
  // (the looks list is the one exception: all 9 looks fit in the prompt).
  const compactTotal = pairs.reduce((n, [c]) => n + c.length, 0);
  const fullTotal = pairs.reduce((n, [, f]) => n + f.length, 0);
  assert.ok(compactTotal < fullTotal, `compact catalog (${compactTotal}) must be smaller than the full catalog (${fullTotal})`);
  assert.ok(BORNO_AGENT_CATALOG_COMPACT.includes('COMPACT CATALOG'));
  for (const id of COMPACT_CATALOG_CAMERAS) {
    assert.ok(BORNO_AGENT_CATALOG_COMPACT.includes(id), `compact fence must list camera ${id}`);
  }
});

// ---------------------------------------------------------------- (e)

test('(e) a 401’d provider drops out of the next resolution and returns after re-verify', async () => {
  seedLiveFailure();
  const req = orchestratorRequest();
  const before = resolveCompatibleProvidersForRequest(req as any).ordered.map((p) => p.id);
  assert.equal(before[0], 'openrouter', 'OpenRouter/flint must be tried first (live shape)');

  const calls: CallRecord[] = [];
  const behavior: Record<string, 'ok' | { status: number; message: string }> = {
    openrouter: { status: 401, message: 'User not found' },
    groq: 'ok',
    freemodel: 'ok',
  };
  const res = await withMockFetch(stubFetch(behavior, calls), () =>
    executeAgentAIRequest(req as any),
  );
  // Failover must still serve the request via a healthy provider (Groq or
  // FreeModel — both are healthy here; either is a correct failover).
  assert.notEqual(res.providerId, 'openrouter', 'request must not be served by the dead-key provider');
  assert.ok(['groq', 'freemodel'].includes(res.providerId), `failover must serve via Groq or FreeModel, got ${res.providerId}`);
  assert.equal(res.attempts[0].providerId, 'openrouter');
  assert.equal(res.attempts[0].httpStatus, 401);
  assert.equal(res.attempts[0].errorClass, '401_403_auth');
  assert.equal(calls.filter((c) => c.provider === 'openrouter').length, 1,
    'a dead key must be tried once, never retried');
  assert.ok(calls.some((c) => c.provider === 'groq' || c.provider === 'freemodel'),
    'a healthy provider must be tried after the 401');

  // The dead key is now marked auth_error — and the provider must drop out
  // of `ordered` entirely (not sit last and burn the first attempt forever).
  const afterStore: any = loadStore();
  assert.equal(afterStore.encryptedProviderKeys.openrouter[0].status, 'auth_error');
  const after = resolveCompatibleProvidersForRequest(req as any).ordered.map((p) => p.id);
  assert.ok(!after.includes('openrouter'), 'OpenRouter must leave ordered after its 401');
  assert.ok(after.includes('groq'), 'Groq must stay in ordered');

  // Re-verify with a fresh key (what Foysal does in Settings) brings it back.
  const verifyCalls: CallRecord[] = [];
  const verified = await withMockFetch(stubFetch({ openrouter: 'ok', groq: 'ok', freemodel: 'ok' }, verifyCalls), () =>
    connectAndVerifyProviderKey({ providerId: 'openrouter', apiKey: 'sk-or-v1-testkey-1234567890' }),
  );
  assert.equal(verified.ok, true, 're-verify with a live key must succeed');
  assert.equal(verified.ready, true);
  const revived = resolveCompatibleProvidersForRequest(req as any).ordered.map((p) => p.id);
  assert.ok(revived.includes('openrouter'), 'OpenRouter must return to ordered after re-verify');
});

// ---------------------------------------------------------------- (f)

test('(f) the error card renders every attempt (provider / model / class / HTTP / message)', () => {
  const diagnostics: any = {
    agent: 'orchestrator',
    agentName: 'Master Orchestrator',
    providerId: 'openrouter',
    providerName: 'OpenRouter',
    modelId: FLINT,
    errorCategory: '401_403_auth',
    httpStatus: 401,
    message: 'Master Orchestrator failed (OpenRouter / ~recursive/flint-latest:free): User not found',
    failoverAttempted: true,
    compatibleProviderAvailable: false,
    compatibleProvidersCount: 3,
    attempts: [
      {
        providerId: 'openrouter',
        providerName: 'OpenRouter',
        modelId: FLINT,
        httpStatus: 401,
        errorClass: '401_403_auth',
        message: 'User not found',
      },
      {
        providerId: 'groq',
        providerName: 'Groq',
        modelId: GPT_OSS_20B,
        httpStatus: 429,
        errorClass: '429_rate_limit',
        message: 'Rate limit exceeded. Try again in 1s.',
      },
    ],
  };
  const html = renderToString(
    React.createElement(AgentErrorBanner, {
      message: diagnostics.message,
      diagnostics,
    }),
  );
  assert.ok(html.includes('চেষ্টাগুলো'), 'attempts heading must render');
  assert.ok(html.includes('OpenRouter'), 'first attempt provider must render');
  assert.ok(html.includes('flint-latest'), 'first attempt model must render');
  assert.ok(html.includes('401_403_auth'), 'first attempt error class must render');
  assert.ok(html.includes('401'), 'first attempt HTTP status must render');
  assert.ok(html.includes('User not found'), 'first attempt message must render');
  assert.ok(html.includes('Groq'), 'second attempt provider must render');
  assert.ok(html.includes(GPT_OSS_20B), 'second attempt model must render');
  assert.ok(html.includes('429'), 'second attempt HTTP status must render');
});
