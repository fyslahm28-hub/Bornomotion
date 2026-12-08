// Tests for the provider-switch fix (feature/orchestrator-honor-provider-switch):
// live failure 2026-12-08 — FreeModel was selected in settings at BOTH
// levels, yet the Master Orchestrator request still failed on
// OpenRouter/recursive/flint-v1.1:free with HTTP 429 and never tried
// FreeModel. Root causes fixed here:
//   1. a 429 marked every key of a provider 'rate_limited' and
//      hasReadyKey then excluded that provider from execution FOREVER
//      (no recovery path);
//   2. a provider switch in settings never touched the stored key/model
//      state, so the switch changed nothing at generation time;
//   3. a pinned model id leaked into OTHER providers' candidate pools
//      (OpenRouter tried 'claude-haiku-5.5' first).
// Run: npx tsx --test tests/provider-switch-honored.test.ts
//
// NOTE: the on-disk store is isolated to a temp dir. storage.ts resolves its
// data dir at import time, so the cwd MUST change before the dynamic imports
// below. No live provider is hit — global fetch is stubbed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'borno-provider-switch-'));
process.chdir(tmp);

const {
  applyPrimaryProviderSwitch,
  executeAgentAIRequest,
  getCentralAgentReadiness,
  resolveCompatibleProvidersForRequest,
} = await import('../server/providerManager.ts');
const { loadStore, saveStore } = await import('../server/storage.ts');
const { encryptSecret } = await import('../server/cryptoVault.ts');

const FLINT = 'recursive/flint-v1.1:free';
const HAIKU = 'claude-haiku-5.5';
const GEMMA_31B = 'google/gemma-4-31b-it:free';
const GEMMA_26B = 'google/gemma-4-26b-a4b-it:free';
const DEAD_LLAMA = 'meta-llama/llama-3.3-70b-instruct:free';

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

/** Store mirroring the 2026-12-08 live failure state. */
function seedStore(opts: {
  primary: string;
  freeModelKeyStatus: string;
  freeModelKeyAgeMs?: number;
  freeModelHealth?: string;
  openRouterHealth?: string;
}) {
  const store: any = loadStore();
  for (const p of store.providers) p.enabled = false;
  const fm = store.providers.find((p: any) => p.id === 'freemodel');
  fm.enabled = true;
  fm.modelId = HAIKU;
  fm.health = opts.freeModelHealth ?? 'healthy';
  fm.availableModels = [HAIKU, 'gpt-6-luna'];
  const or = store.providers.find((p: any) => p.id === 'openrouter');
  or.enabled = true;
  or.modelId = FLINT;
  or.health = opts.openRouterHealth ?? 'healthy';
  or.availableModels = [FLINT];
  const fmLastUsed =
    opts.freeModelKeyAgeMs === undefined
      ? undefined
      : new Date(Date.now() - opts.freeModelKeyAgeMs).toISOString();
  store.encryptedProviderKeys = {
    freemodel: [
      makeKey('fm1', opts.freeModelKeyStatus, fmLastUsed),
      makeKey('fm2', opts.freeModelKeyStatus, fmLastUsed),
    ],
    openrouter: [makeKey('or1', 'active')],
  };
  store.settings.failoverEnabled = true;
  store.settings.primaryProviderId = opts.primary;
  saveStore(store);
}

function jsonResponse(status: number, body: unknown): unknown {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  };
}

type FetchStub = (url: string, opts?: any) => Promise<unknown>;

/** Stub fetch: behaviour keyed by provider (URL) then model. Records every call. */
function stubFetch(
  behavior: Record<string, Record<string, 'ok' | number>>,
  calls: Array<{ provider: string; model: string }>,
): FetchStub {
  return async (url: string, opts: any) => {
    const model = JSON.parse(opts?.body ?? '{}').model as string;
    const provider = String(url).includes('freemodel') ? 'freemodel' : 'openrouter';
    calls.push({ provider, model });
    const b = behavior[provider]?.[model] ?? behavior[provider]?.['*'] ?? 404;
    if (b === 'ok') {
      return jsonResponse(200, {
        choices: [{ message: { content: '{"reply":"ok"}' }, finish_reason: 'stop' }],
      });
    }
    // Realistic OpenRouter 404 body ("No endpoints found for model: …")
    // so classifyHttpError yields 'model_unavailable', exactly as live.
    return jsonResponse(b, { error: { message: `No endpoints found for model: ${model}`, code: b } });
  };
}

async function withMockFetch<T>(stub: FetchStub, fn: () => Promise<T>): Promise<T> {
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

function orchestratorReadiness() {
  const snap: any = getCentralAgentReadiness();
  return snap.agents.find((a: any) => a.role === 'orchestrator');
}

/** Simulates PUT /api/settings changing the primary provider. */
function switchPrimaryTo(providerId: string) {
  const store: any = loadStore();
  store.settings.primaryProviderId = providerId;
  applyPrimaryProviderSwitch(store, providerId);
  saveStore(store);
}

test('provider switch changes the orchestrator resolved model (auto mode)', async () => {
  seedStore({ primary: 'openrouter', freeModelKeyStatus: 'active' });
  // Before the switch the orchestrator resolves to OpenRouter/flint.
  assert.equal(orchestratorReadiness().selectedProviderId, 'openrouter');
  assert.equal(orchestratorReadiness().selectedModelId, FLINT);
  assert.equal(resolveCompatibleProvidersForRequest(orchestratorRequest() as any).ordered[0].id, 'openrouter');

  switchPrimaryTo('freemodel');

  // After the switch the orchestrator resolves to FreeModel/haiku — the
  // stale stored flint must not override the fresh switch.
  const ready = orchestratorReadiness();
  assert.equal(ready.selectedProviderId, 'freemodel');
  assert.equal(ready.selectedModelId, HAIKU);
  assert.equal(
    resolveCompatibleProvidersForRequest(orchestratorRequest() as any).ordered[0].id,
    'freemodel',
  );
  const calls: Array<{ provider: string; model: string }> = [];
  const res = await withMockFetch(
    stubFetch({ freemodel: { '*': 'ok' }, openrouter: { '*': 429 } }, calls),
    () =>
      executeAgentAIRequest(
        orchestratorRequest({ preferredProviderId: 'freemodel', preferredModelId: HAIKU }) as any,
      ),
  );
  assert.equal(res.providerId, 'freemodel');
  assert.equal(res.modelId, HAIKU);
  assert.ok(calls.every((c) => c.provider === 'freemodel'), 'FreeModel must be the only provider tried');
});

test('stale stored modelId does not override a fresh switch (keys rate_limited days ago)', async () => {
  // Exact live state 2026-12-08: FreeModel keys all 'rate_limited' since
  // an earlier quota storm, OpenRouter stored model flint, primary switched
  // to FreeModel in settings.
  seedStore({
    primary: 'openrouter',
    freeModelKeyStatus: 'rate_limited',
    freeModelKeyAgeMs: 2 * 24 * 60 * 60 * 1000,
  });
  // Before the switch the orchestrator still resolves to OpenRouter/flint.
  assert.equal(orchestratorReadiness().selectedProviderId, 'openrouter');

  switchPrimaryTo('freemodel');

  // The switch itself revives the rate-limited keys — no restart and no
  // manual re-verification needed.
  const after: any = loadStore();
  assert.ok(
    after.encryptedProviderKeys.freemodel.every((k: any) => k.status === 'active'),
    'switch must clear transient rate_limited marks on the new primary',
  );
  const ready = orchestratorReadiness();
  assert.equal(ready.selectedProviderId, 'freemodel');
  assert.equal(ready.selectedModelId, HAIKU);
  const calls: Array<{ provider: string; model: string }> = [];
  const res = await withMockFetch(
    stubFetch({ freemodel: { '*': 'ok' }, openrouter: { '*': 429 } }, calls),
    () => executeAgentAIRequest(orchestratorRequest() as any),
  );
  assert.equal(res.providerId, 'freemodel');
  assert.equal(res.modelId, HAIKU);
});

test('failover picks FreeModel when OpenRouter returns 429', async () => {
  seedStore({
    primary: 'openrouter',
    freeModelKeyStatus: 'active',
    freeModelHealth: 'degraded',
  });
  // OpenRouter scores first here (healthy vs degraded FreeModel).
  assert.equal(resolveCompatibleProvidersForRequest(orchestratorRequest() as any).ordered[0].id, 'openrouter');
  const calls: Array<{ provider: string; model: string }> = [];
  const res = await withMockFetch(
    stubFetch({ openrouter: { '*': 429 }, freemodel: { '*': 'ok' } }, calls),
    () => executeAgentAIRequest(orchestratorRequest() as any),
  );
  assert.equal(res.providerId, 'freemodel');
  assert.equal(res.modelId, HAIKU);
  assert.ok(calls.some((c) => c.provider === 'openrouter'), 'OpenRouter must be tried first');
  assert.ok(calls.some((c) => c.provider === 'freemodel'), 'FreeModel must be tried on 429 failover');
  assert.equal(calls.find((c) => c.provider === 'freemodel')?.model, HAIKU);
});

test('a cooling-down provider is tried last, not skipped', async () => {
  // FreeModel keys were rate-limited 1 minute ago (inside the cooldown):
  // not "ready" right now, but still attemptable as a last resort.
  seedStore({
    primary: 'openrouter',
    freeModelKeyStatus: 'rate_limited',
    freeModelKeyAgeMs: 60 * 1000,
  });
  const ordered = resolveCompatibleProvidersForRequest(orchestratorRequest() as any).ordered;
  assert.deepEqual(
    ordered.map((p: any) => p.id),
    ['openrouter', 'freemodel'],
    'cooling-down FreeModel must stay in the order, after healthy providers',
  );
  const calls: Array<{ provider: string; model: string }> = [];
  const res = await withMockFetch(
    stubFetch({ openrouter: { '*': 429 }, freemodel: { '*': 'ok' } }, calls),
    () => executeAgentAIRequest(orchestratorRequest() as any),
  );
  assert.equal(res.providerId, 'freemodel');
  assert.equal(res.modelId, HAIKU);
});

test('a pinned model does not leak into other providers (no haiku on OpenRouter)', async () => {
  // Pinned to FreeModel/haiku, but FreeModel is cooling down right now.
  seedStore({
    primary: 'freemodel',
    freeModelKeyStatus: 'rate_limited',
    freeModelKeyAgeMs: 60 * 1000,
  });
  const ordered = resolveCompatibleProvidersForRequest(
    orchestratorRequest({ preferredProviderId: 'freemodel', preferredModelId: HAIKU }) as any,
  ).ordered;
  assert.deepEqual(ordered.map((p: any) => p.id), ['freemodel', 'openrouter']);
  const calls: Array<{ provider: string; model: string }> = [];
  const res = await withMockFetch(
    stubFetch({ freemodel: { '*': 429 }, openrouter: { '*': 'ok' } }, calls),
    () =>
      executeAgentAIRequest(
        orchestratorRequest({ preferredProviderId: 'freemodel', preferredModelId: HAIKU }) as any,
      ),
  );
  assert.equal(res.providerId, 'openrouter');
  const openRouterModels = calls.filter((c) => c.provider === 'openrouter').map((c) => c.model);
  assert.ok(openRouterModels.length > 0, 'OpenRouter must be tried as failover');
  assert.ok(
    !openRouterModels.includes(HAIKU),
    `OpenRouter must never be asked for the FreeModel model ${HAIKU} (got ${openRouterModels.join(', ')})`,
  );
  assert.equal(openRouterModels[0], FLINT, 'OpenRouter must start with its own stored model');
});

test('HTTP 404 still retires the dead model and failover saves the request', async () => {
  seedStore({
    primary: 'openrouter',
    freeModelKeyStatus: 'rate_limited',
    freeModelKeyAgeMs: 60 * 1000,
  });
  // OpenRouter stored model is the dead llama; every OpenRouter model 404s.
  const store: any = loadStore();
  const or = store.providers.find((p: any) => p.id === 'openrouter');
  or.modelId = DEAD_LLAMA;
  or.availableModels = [DEAD_LLAMA];
  saveStore(store);
  const calls: Array<{ provider: string; model: string }> = [];
  const res = await withMockFetch(
    stubFetch({ openrouter: { '*': 404 }, freemodel: { '*': 'ok' } }, calls),
    () => executeAgentAIRequest(orchestratorRequest() as any),
  );
  // 429 is transient (failover), 404 is a dead model (retire) — the
  // request still succeeds via FreeModel.
  assert.equal(res.providerId, 'freemodel');
  assert.equal(res.modelId, HAIKU);
  const after: any = loadStore();
  const orAfter = after.providers.find((p: any) => p.id === 'openrouter');
  assert.ok(!orAfter.availableModels.includes(DEAD_LLAMA), 'dead model must be retired');
  assert.notEqual(orAfter.modelId, DEAD_LLAMA, 'stored modelId must move off the dead model');
  assert.ok(
    calls.some((c) => c.provider === 'openrouter' && c.model === DEAD_LLAMA),
    'dead model must have been attempted once before retiring',
  );
});
