// Tests for the dead-OpenRouter-model fix (feature/fix-dead-llama-model):
// - the OpenRouter catalog contains no model OpenRouter removed (verified
//   alive 2026-12-08 via the public /api/v1/models list);
// - an HTTP 404 "model does not exist" advances to the next candidate model
//   instead of killing the generation;
// - a 404'd stored modelId is retired from the store so it is never the
//   first pick again.
// Run: npx tsx --test tests/provider-model-failover.test.ts
//
// NOTE: the on-disk store is isolated to a temp dir. storage.ts resolves its
// data dir at import time, so the cwd MUST change before the dynamic imports
// below. No live provider is hit — global fetch is stubbed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'borno-model-failover-'));
process.chdir(tmp);

const {
  VERIFIED_PROVIDER_MODEL_CATALOG,
  executeAgentAIRequest,
  AgentExecutionError,
  selectCandidateModelsForTask,
} = await import('../server/providerManager.ts');
const { loadStore, saveStore } = await import('../server/storage.ts');
const { encryptSecret } = await import('../server/cryptoVault.ts');
const { DEFAULT_PROVIDERS } = await import('../server/defaults.ts');

const DEAD_LLAMA = 'meta-llama/llama-3.3-70b-instruct:free';
const LIVE_GEMMA_31B = 'google/gemma-4-31b-it:free';
const LIVE_GEMMA_26B = 'google/gemma-4-26b-a4b-it:free';
const LIVE_NEMOTRON = 'nvidia/nemotron-3.5-lightning:free';

/** Store with ONLY OpenRouter enabled, its stored model the dead llama. */
function seedStore() {
  const store: any = loadStore();
  for (const p of store.providers) p.enabled = false;
  const or = store.providers.find((p: any) => p.id === 'openrouter');
  or.enabled = true;
  or.modelId = DEAD_LLAMA;
  or.health = 'healthy';
  or.availableModels = [DEAD_LLAMA];
  store.encryptedProviderKeys = {
    openrouter: [
      {
        id: 'k1',
        label: 'T',
        encryptedKey: encryptSecret('sk-or-v1-abcdefghijklmnop'),
        priority: 1,
        enabled: true,
        status: 'active',
      },
    ],
  };
  store.settings.failoverEnabled = true;
  store.settings.primaryProviderId = 'openrouter';
  saveStore(store);
}

type FetchStub = (url: string, opts?: any) => Promise<unknown>;

function jsonResponse(status: number, body: unknown): unknown {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  };
}

/** Stub fetch: each model id maps to an HTTP status ('ok' = valid chat reply). */
function stubFetch(behavior: Record<string, 'ok' | number>): FetchStub {
  return async (_url: string, opts: any) => {
    const model = JSON.parse(opts?.body ?? '{}').model as string;
    const b = behavior[model] ?? 404;
    if (b === 'ok') {
      return jsonResponse(200, {
        choices: [
          { message: { content: '{"reply":"ok"}' }, finish_reason: 'stop' },
        ],
      });
    }
    return jsonResponse(b, {
      error: {
        message: `No endpoints found for model: ${model}`,
        code: b,
      },
    });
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

function orchestratorRequest() {
  return {
    agentRole: 'orchestrator' as const,
    requiredCapabilities: ['text', 'jsonOutput'] as const,
    jsonMode: true,
    systemInstruction: 'You are a test.',
    prompt: 'Reply ok.',
  };
}

test('OpenRouter catalog: no removed model, first entry is the verified-alive default', () => {
  const catalog = VERIFIED_PROVIDER_MODEL_CATALOG.openrouter;
  for (const dead of [
    'meta-llama/llama-3.3-70b-instruct:free',
    'deepseek/deepseek-chat-v3-0324:free',
    'google/gemma-3-27b-it:free',
    'google/gemini-2.5-flash',
    'anthropic/claude-3.5-sonnet',
  ]) {
    assert.ok(!catalog.includes(dead), `catalog must not contain dead model ${dead}`);
  }
  assert.equal(catalog[0], LIVE_GEMMA_31B);
  assert.ok(catalog.includes(LIVE_GEMMA_26B));
  assert.ok(catalog.includes(LIVE_NEMOTRON));
  const def = (DEFAULT_PROVIDERS as any[]).find((p) => p.id === 'openrouter');
  assert.equal(def.modelId, LIVE_GEMMA_31B);
  const first = selectCandidateModelsForTask(def, {
    agentRole: 'orchestrator',
    requiredCapabilities: ['text', 'jsonOutput'],
    jsonMode: true,
    prompt: 'x',
  } as any)[0];
  assert.equal(first, LIVE_GEMMA_31B);
});

test('HTTP 404 on the dead stored model advances to the next candidate and succeeds', async () => {
  seedStore();
  const res = await withMockFetch(
    stubFetch({ [DEAD_LLAMA]: 404, [LIVE_GEMMA_31B]: 'ok' }),
    () => executeAgentAIRequest(orchestratorRequest() as any),
  );
  assert.equal(res.providerId, 'openrouter');
  assert.equal(res.modelId, LIVE_GEMMA_31B);
  assert.equal(res.attempts.length, 1);
  assert.equal(res.attempts[0].modelId, DEAD_LLAMA);
  assert.equal(res.attempts[0].httpStatus, 404);
  assert.equal(res.attempts[0].errorClass, 'model_unavailable');
  // The dead model is retired from the store: never the first pick again.
  const after: any = loadStore();
  const or = after.providers.find((p: any) => p.id === 'openrouter');
  assert.equal(or.modelId, LIVE_GEMMA_31B);
  assert.ok(!or.availableModels.includes(DEAD_LLAMA));
});

test('HTTP 404 on every candidate throws model_unavailable with all attempts', async () => {
  seedStore();
  let caught: unknown;
  try {
    await withMockFetch(stubFetch({}), () =>
      executeAgentAIRequest(orchestratorRequest() as any),
    );
  } catch (e) {
    caught = e;
  }
  assert.ok(caught instanceof AgentExecutionError, 'must throw AgentExecutionError');
  const err = caught as InstanceType<typeof AgentExecutionError>;
  assert.equal(err.diagnostics.errorCategory, 'model_unavailable');
  assert.equal(err.diagnostics.attempts.length, 3);
  assert.deepEqual(
    err.diagnostics.attempts.map((a) => a.modelId),
    [DEAD_LLAMA, LIVE_GEMMA_31B, LIVE_GEMMA_26B],
  );
  assert.ok(err.diagnostics.attempts.every((a) => a.httpStatus === 404));
  // With every catalog model dead, the stored modelId moves to the next
  // untried catalog entry instead of staying on the dead llama.
  const after: any = loadStore();
  const or = after.providers.find((p: any) => p.id === 'openrouter');
  assert.equal(or.modelId, LIVE_NEMOTRON);
  assert.ok(!or.availableModels.includes(DEAD_LLAMA));
});
