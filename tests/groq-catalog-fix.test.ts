// Tests for the Groq catalog fix (feature/groq-catalog-fix):
// live failure 2026-12-08 14:28 — after PR #40 merged + deployed, chat
// "কি করো?" worked but the video "একটা মজার বিড়ালের ভিডিও বানাও,
// ২০ সেকেন্ডের" failed twice:
//   attempt 1: Master Orchestrator STILL called OpenRouter /
//     ~recursive/flint-latest:free first → HTTP 401 "User not found";
//   attempt 2: Groq / qwen-qwq-32b → HTTP 400 "The model qwen-qwq-32b
//     has been decommissioned and is no longer supported."
// Root causes fixed here:
//   1. the Groq catalog listed only dead models (qwq-32b, llama-3.3-70b,
//      llama-3.1-8b-instant, mixtral-8x7b) — the switch hook treats a
//      catalog-listed model as servable, so a stored qwq-32b pin was
//      never repointed;
//   2. the switch hook only runs when primaryProviderId CHANGES in PUT
//      /api/settings — Foysal switched to Groq BEFORE the fix deployed,
//      so it never ran for that switch, and nothing reconciles stale
//      state on server start / first resolution;
//   3. a 400 "model decommissioned" was classified 'invalid_request',
//      so the executor's dead-model retire logic never fired and
//      qwq-32b stayed the first Groq candidate forever.
// Run: npx tsx --test tests/groq-catalog-fix.test.ts
//
// NOTE: the on-disk store is isolated to a temp dir. storage.ts resolves its
// data dir at import time, so the cwd MUST change before the dynamic imports
// below. No live provider is hit — global fetch is stubbed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'borno-groq-catalog-'));
process.chdir(tmp);

const {
  VERIFIED_PROVIDER_MODEL_CATALOG,
  DECOMMISSIONED_PROVIDER_MODELS,
  applyPrimaryProviderSwitch,
  classifyHttpError,
  executeAgentAIRequest,
  reconcileStaleProviderState,
  resolveCompatibleProvidersForRequest,
  selectCandidateModelsForTask,
} = await import('../server/providerManager.ts');
const { loadStore, saveStore } = await import('../server/storage.ts');
const { encryptSecret } = await import('../server/cryptoVault.ts');

const QWQ = 'qwen-qwq-32b';
const DEAD_LLAMA_VERSATILE = 'llama-3.3-70b-versatile';
const DEAD_LLAMA_INSTANT = 'llama-3.1-8b-instant';
const DEAD_MIXTRAL = 'mixtral-8x7b-32768';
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

/** Store mirroring the 2026-12-08 14:28 live failure state. */
function seedLiveStore() {
  const store: any = loadStore();
  for (const p of store.providers) p.enabled = false;
  const groq = store.providers.find((p: any) => p.id === 'groq');
  groq.enabled = true;
  groq.modelId = QWQ;
  groq.health = 'healthy';
  groq.availableModels = [QWQ, DEAD_LLAMA_VERSATILE];
  const or = store.providers.find((p: any) => p.id === 'openrouter');
  or.enabled = true;
  or.modelId = FLINT;
  or.health = 'healthy';
  or.availableModels = [FLINT];
  const fm = store.providers.find((p: any) => p.id === 'freemodel');
  fm.enabled = true;
  fm.modelId = HAIKU;
  fm.health = 'healthy';
  fm.availableModels = [HAIKU];
  store.encryptedProviderKeys = {
    groq: [makeKey('gq1', 'active')],
    openrouter: [makeKey('or1', 'active')],
    freemodel: [makeKey('fm1', 'active')],
  };
  store.settings.failoverEnabled = true;
  store.settings.primaryProviderId = 'groq';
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
  behavior: Record<string, Record<string, 'ok' | { status: number; message: string }>>,
  calls: Array<{ provider: string; model: string }>,
): FetchStub {
  return async (url: string, opts: any) => {
    const model = JSON.parse(opts?.body ?? '{}').model as string;
    const u = String(url);
    const provider = u.includes('groq')
      ? 'groq'
      : u.includes('freemodel')
        ? 'freemodel'
        : 'openrouter';
    calls.push({ provider, model });
    const b = behavior[provider]?.[model] ?? behavior[provider]?.['*'];
    if (b === 'ok') {
      return jsonResponse(200, {
        choices: [{ message: { content: '{"reply":"ok"}' }, finish_reason: 'stop' }],
      });
    }
    if (b) return jsonResponse(b.status, { error: { message: b.message, code: b.status } });
    return jsonResponse(404, { error: { message: `No endpoints found for model: ${model}`, code: 404 } });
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

/** The Master Orchestrator video-plan request shape (jsonMode, orchestrator role). */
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

test('first resolution after boot reconciles a dead Groq pin (lazy, no settings change)', () => {
  seedLiveStore();
  // Before any resolution the store still holds the dead live state.
  assert.equal((loadStore() as any).providers.find((p: any) => p.id === 'groq').modelId, QWQ);

  // The first resolution after server start must fix it — this is the
  // path that runs when Foysal's switch predates the deploy, so no PUT
  // /api/settings ever fires the switch hook for it.
  const ordered = resolveCompatibleProvidersForRequest(orchestratorRequest() as any).ordered;
  assert.equal(ordered[0].id, 'groq');

  const after: any = loadStore();
  const groq = after.providers.find((p: any) => p.id === 'groq');
  assert.equal(groq.modelId, GPT_OSS_20B, 'stored qwq-32b pin must move to gpt-oss-20b');
  assert.ok(!groq.availableModels.includes(QWQ), 'qwq-32b must leave availableModels');
  assert.ok(
    !groq.availableModels.includes(DEAD_LLAMA_VERSATILE),
    'dead llama must leave availableModels',
  );
});

test('Groq catalog contains only verified-working models', () => {
  const groq = VERIFIED_PROVIDER_MODEL_CATALOG.groq;
  assert.deepEqual(groq, ['gpt-oss-20b', 'gpt-oss-120b', 'qwen/qwen3.8-27b']);
  for (const dead of [QWQ, DEAD_LLAMA_VERSATILE, DEAD_LLAMA_INSTANT, DEAD_MIXTRAL]) {
    assert.ok(!groq.includes(dead), `catalog must not list dead model ${dead}`);
  }
  assert.equal(groq[0], GPT_OSS_20B, 'first catalog entry is the default Groq model');
  assert.deepEqual(DECOMMISSIONED_PROVIDER_MODELS.groq, [
    DEAD_LLAMA_VERSATILE,
    DEAD_LLAMA_INSTANT,
    QWQ,
    DEAD_MIXTRAL,
  ]);
});

test('reconcile revives a stale rate_limited key, leaves a fresh one alone', () => {
  const store: any = loadStore();
  const old = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const fresh = new Date(Date.now() - 60 * 1000).toISOString();
  store.encryptedProviderKeys = {
    freemodel: [makeKey('fm-old', 'rate_limited', old), makeKey('fm-fresh', 'rate_limited', fresh)],
  };
  const changed = reconcileStaleProviderState(store);
  assert.equal(changed, true);
  assert.equal(store.encryptedProviderKeys.freemodel[0].status, 'active');
  assert.equal(store.encryptedProviderKeys.freemodel[1].status, 'rate_limited');
});

test('switch hook repoints a dead Groq pin even when availableModels still lists it', () => {
  seedLiveStore();
  const store: any = loadStore();
  // Pre-fix the hook missed this: qwq-32b was in the old catalog AND in
  // availableModels, so the "missing from both lists" condition never fired.
  assert.ok(store.providers.find((p: any) => p.id === 'groq').availableModels.includes(QWQ));
  store.settings.primaryProviderId = 'groq';
  applyPrimaryProviderSwitch(store, 'groq');
  assert.equal(
    store.providers.find((p: any) => p.id === 'groq').modelId,
    GPT_OSS_20B,
  );
});

test('HTTP 400 "model decommissioned" classifies as model_unavailable', () => {
  assert.equal(
    classifyHttpError(
      400,
      'The model qwen-qwq-32b has been decommissioned and is no longer supported.',
    ),
    'model_unavailable',
  );
  // Unrelated 400s stay invalid_request.
  assert.equal(classifyHttpError(400, 'Bad request: unexpected field.'), 'invalid_request');
});

test('a 400 decommissioned Groq model is retired and failover saves the request', async () => {
  seedLiveStore();
  // Point Groq at a model that is NOT on the known-dead list, so the
  // retire path itself (not the reconcile) must handle its 400.
  const store: any = loadStore();
  const groq = store.providers.find((p: any) => p.id === 'groq');
  groq.modelId = 'qwen/qwen3.8-27b';
  groq.availableModels = ['qwen/qwen3.8-27b'];
  saveStore(store);

  const calls: Array<{ provider: string; model: string }> = [];
  const res = await withMockFetch(
    stubFetch(
      {
        groq: {
          '*': {
            status: 400,
            message: 'The model qwen/qwen3.8-27b has been decommissioned and is no longer supported.',
          },
        },
        freemodel: { '*': 'ok' },
        openrouter: { '*': { status: 401, message: 'User not found.' } },
      } as any,
      calls,
    ),
    () => executeAgentAIRequest(orchestratorRequest() as any),
  );
  assert.equal(res.providerId, 'freemodel');
  assert.equal(res.modelId, HAIKU);
  const after: any = loadStore();
  const groqAfter = after.providers.find((p: any) => p.id === 'groq');
  assert.ok(
    !groqAfter.availableModels.includes('qwen/qwen3.8-27b'),
    'decommissioned model must be retired from availableModels',
  );
  assert.notEqual(groqAfter.modelId, 'qwen/qwen3.8-27b', 'stored modelId must move off it');
});

test('video-generation resolution goes to Groq gpt-oss-20b first — never OpenRouter flint', async () => {
  seedLiveStore();
  // Simulate the first resolution after boot (the lazy trigger already
  // ran in the first test of this file, so reconcile explicitly here).
  const store: any = loadStore();
  assert.equal(reconcileStaleProviderState(store), true);
  saveStore(store);

  const req = orchestratorRequest() as any;
  const ordered = resolveCompatibleProvidersForRequest(req).ordered;
  assert.equal(ordered[0].id, 'groq', 'Groq (primary, healthy) must order first');
  const groq = ordered[0];
  const candidates = selectCandidateModelsForTask(groq, req);
  assert.equal(candidates[0], GPT_OSS_20B);
  assert.ok(!candidates.includes(QWQ), 'qwq-32b must never be a Groq candidate');
  assert.ok(!candidates.includes(FLINT), 'flint must never be a Groq candidate');

  // End to end: the Master Orchestrator video request succeeds on Groq
  // gpt-oss-20b as its FIRST call — OpenRouter flint is never attempted.
  const calls: Array<{ provider: string; model: string }> = [];
  const res = await withMockFetch(
    stubFetch(
      {
        groq: { [GPT_OSS_20B]: 'ok' },
        openrouter: { '*': { status: 401, message: 'User not found.' } },
        freemodel: { '*': 'ok' },
      },
      calls,
    ),
    () => executeAgentAIRequest(req),
  );
  assert.equal(res.providerId, 'groq');
  assert.equal(res.modelId, GPT_OSS_20B);
  assert.equal(calls[0].provider, 'groq');
  assert.equal(calls[0].model, GPT_OSS_20B);
  assert.ok(
    !calls.some((c) => c.model === FLINT),
    `OpenRouter flint must never be called (calls: ${JSON.stringify(calls)})`,
  );
});
