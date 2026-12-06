// tests/provider-display.test.mjs — run: npx tsx --test tests/provider-display.test.mjs
// Covers the fix/provider-display root causes:
//  1. FreeModel model catalog must list only models freemodel.in serves.
//  2. Firestore hydration must restore provider enabled/health/modelId
//     (not just keys) or every restart silently disables providers.
//  3. A failed verification must not stamp a good key 'auth_error'.
//  4. A rate_limited key still proves a valid key exists.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  VERIFIED_PROVIDER_MODEL_CATALOG,
  keyStatusAfterVerifyFailure,
} from '../server/providerManager.ts';
import { DEFAULT_PROVIDERS } from '../server/defaults.ts';
import { mergeRemoteProviderState } from '../server/providerFirestore.ts';
import { computeProviderRuntimeStatus } from '../server/storage.ts';
import { encryptSecret } from '../server/cryptoVault.ts';

const FREE_MODELS = [
  'claude-haiku-5.5',
  'gpt-6-luna',
  'gpt-6.2-astra',
  'glm-5.3-flash',
  'deepseek-v4.1-flash-1017',
];

describe('FreeModel catalog (freemodel.in free plan)', () => {
  it('lists exactly the 5 free-plan models', () => {
    assert.deepEqual(
      [...VERIFIED_PROVIDER_MODEL_CATALOG.freemodel].sort(),
      [...FREE_MODELS].sort(),
    );
  });

  it('contains no model freemodel.in 404s on', () => {
    for (const bad of ['llama-3.3-70b-instruct', 'freemodel/auto', 'deepseek-v3', 'qwen-2.5-72b-instruct']) {
      assert.ok(
        !VERIFIED_PROVIDER_MODEL_CATALOG.freemodel.includes(bad),
        `catalog must not contain ${bad}`,
      );
    }
  });

  it('defaults to claude-haiku-5.5 (the model Foysal already uses)', () => {
    const fm = DEFAULT_PROVIDERS.find((p) => p.id === 'freemodel');
    assert.ok(fm);
    assert.equal(fm.modelId, 'claude-haiku-5.5');
    for (const m of FREE_MODELS) assert.ok(fm.availableModels.includes(m));
  });
});

describe('mergeRemoteProviderState (Firestore hydration)', () => {
  const local = {
    id: 'xpiki',
    name: 'XPIKI',
    protocol: 'anthropic-compatible',
    baseUrl: 'https://api.xpiki.com/v1',
    modelId: 'claude-sonnet-5-5',
    availableModels: ['claude-sonnet-5-5'],
    enabled: false,
    priority: 13,
    health: 'unknown',
    capabilities: { text: true },
  };

  it('restores enabled/health/modelId from the mirror over local defaults', () => {
    const merged = mergeRemoteProviderState(local, {
      enabled: true,
      health: 'healthy',
      modelId: 'claude-haiku-5-5',
      lastCheckedAt: '2026-12-06T15:18:45.000Z',
    });
    assert.equal(merged.enabled, true);
    assert.equal(merged.health, 'healthy');
    assert.equal(merged.modelId, 'claude-haiku-5-5');
    assert.equal(merged.lastCheckedAt, '2026-12-06T15:18:45.000Z');
  });

  it('keeps local identity fields and does not wipe fields the mirror omits', () => {
    const withError = { ...local, lastError: 'previous error' };
    const merged = mergeRemoteProviderState(withError, { enabled: true });
    assert.equal(merged.name, 'XPIKI');
    assert.equal(merged.protocol, 'anthropic-compatible');
    assert.equal(merged.priority, 13);
    assert.equal(merged.lastError, 'previous error');
    assert.equal(merged.enabled, true);
  });

  it('does not mutate the local entry', () => {
    const before = JSON.stringify(local);
    mergeRemoteProviderState(local, { enabled: true, health: 'error' });
    assert.equal(JSON.stringify(local), before);
  });
});

describe('keyStatusAfterVerifyFailure', () => {
  it('keeps the previous status for model/network/server failures', () => {
    for (const errClass of ['network', '5xx_server', 'timeout', 'invalid_request', 'model_unavailable', 'invalid_json', 'no_compatible_provider']) {
      assert.equal(keyStatusAfterVerifyFailure(errClass, 'active'), 'active');
      assert.equal(keyStatusAfterVerifyFailure(errClass, 'unverified'), 'unverified');
    }
  });

  it('stamps rate/quota/auth failures', () => {
    assert.equal(keyStatusAfterVerifyFailure('429_rate_limit', 'active'), 'rate_limited');
    assert.equal(keyStatusAfterVerifyFailure('402_quota', 'active'), 'quota_exceeded');
    assert.equal(keyStatusAfterVerifyFailure('401_403_auth', 'unverified'), 'auth_error');
    assert.equal(keyStatusAfterVerifyFailure('permission_denied', 'unverified'), 'auth_error');
  });
});

describe('computeProviderRuntimeStatus with rate_limited keys', () => {
  function runtimeFor(keyStatus, health) {
    const provider = {
      ...DEFAULT_PROVIDERS.find((p) => p.id === 'freemodel'),
      enabled: true,
      health,
    };
    const store = {
      encryptedProviderKeys: {
        freemodel: [
          {
            id: 'key-test-1',
            label: 'FreeModel Auto-Key',
            encryptedKey: encryptSecret('fm_live_testkey1234567890'),
            priority: 1,
            enabled: true,
            status: keyStatus,
          },
        ],
      },
    };
    return computeProviderRuntimeStatus(store, provider);
  }

  it('treats a rate_limited key as a verified key', () => {
    const rt = runtimeFor('rate_limited', 'healthy');
    assert.equal(rt.keySaved, true);
    assert.equal(rt.keyDecryptable, true);
    assert.equal(rt.connectionVerified, true);
    assert.equal(rt.agentReady, true);
    assert.equal(rt.stage, 'AGENT_READY');
  });

  it('still requires a verified key when the key was never verified', () => {
    const rt = runtimeFor('unverified', 'healthy');
    assert.equal(rt.connectionVerified, false);
    assert.equal(rt.agentReady, false);
  });

  it('a provider in health error is still not ready', () => {
    const rt = runtimeFor('rate_limited', 'error');
    assert.equal(rt.connectionVerified, false);
    assert.equal(rt.stage, 'CONNECTION_FAILED');
  });
});
