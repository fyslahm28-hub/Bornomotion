// Tests for the BornoMotion web search (free, no-key Wikipedia default).
// The live search service is never hit here — global fetch is stubbed.
// Run: npx tsx --test tests/web-search.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatSearchResultsForPrompt,
  getWebSearchProviderId,
  needsWebSearch,
  searchWeb,
  toSearchQuery,
  type WebSearchOutcome,
} from '../server/webSearch.ts';

type FetchStub = (url: string, opts?: { signal?: AbortSignal }) => Promise<unknown>;

async function withMockFetch<T>(stub: FetchStub, fn: () => Promise<T>): Promise<T> {
  const original = globalThis.fetch;
  (globalThis as { fetch: FetchStub }).fetch = stub;
  try {
    return await fn();
  } finally {
    globalThis.fetch = original;
  }
}

function jsonResponse(status: number, body: unknown): unknown {
  return {
    status,
    text: async () => JSON.stringify(body),
  };
}

test('toSearchQuery strips question words from both ends', () => {
  assert.equal(toSearchQuery('বাংলাদেশের রাজধানী কোথায়?'), 'বাংলাদেশের রাজধানী');
  assert.equal(toSearchQuery('What is the capital of France?'), 'capital of France');
  assert.equal(toSearchQuery('পদ্মা সেতুর দৈর্ঘ্য কত?'), 'পদ্মা সেতুর দৈর্ঘ্য');
  assert.equal(toSearchQuery('How many people live in Dhaka?'), 'people live in Dhaka');
  assert.equal(toSearchQuery('কী?'), 'কী?');
});

test('needsWebSearch: factual and current questions need a search', () => {
  for (const q of [
    'বাংলাদেশের রাজধানী কোথায়?',
    'আজকের খবর কী?',
    'পদ্মা সেতুর দৈর্ঘ্য কত?',
    'বাংলাদেশের জনসংখ্যা কত?',
    'What is the capital of France?',
    'Who wrote Hamlet?',
    'latest news about AI',
    'ঢাকার আবহাওয়া কেমন?',
  ]) {
    assert.equal(needsWebSearch(q), true, q);
  }
});

test('needsWebSearch: greetings, self-questions, how-to and video asks do not', () => {
  for (const q of [
    'হ্যালো',
    'কেমন আছ?',
    'তুমি কে?',
    'who are you?',
    'ভিডিও বানাও',
    'কিভাবে ভিডিও বানাবো',
    'How to make a video',
    'ধন্যবাদ',
    'কী?',
  ]) {
    assert.equal(needsWebSearch(q), false, q);
  }
});

test('searchWeb: Wikipedia happy path parses titles, URLs and snippets', async () => {
  const stub: FetchStub = async (url) => {
    if (url.includes('action=opensearch')) {
      return jsonResponse(200, [
        'Bangladesh economy',
        ['Bangladesh economy'],
        [''],
        ['https://en.wikipedia.org/wiki/Bangladesh_economy'],
      ]);
    }
    if (url.includes('/page/summary/')) {
      return jsonResponse(200, { extract: 'Bangladesh has a mixed economy.' });
    }
    throw new Error(`unexpected url ${url}`);
  };
  const outcome = await withMockFetch(stub, () => searchWeb('Bangladesh economy'));
  assert.equal(outcome.attempted, true);
  assert.equal(outcome.ok, true);
  assert.equal(outcome.provider, 'wikipedia');
  assert.equal(outcome.results.length, 1);
  assert.equal(outcome.results[0].title, 'Bangladesh economy');
  assert.equal(outcome.results[0].url, 'https://en.wikipedia.org/wiki/Bangladesh_economy');
  assert.match(outcome.results[0].snippet, /mixed economy/);
});

test('searchWeb: empty Bengali results fall back to English Wikipedia', async () => {
  const stub: FetchStub = async (url) => {
    if (url.includes('bn.wikipedia.org') && url.includes('action=opensearch')) {
      return jsonResponse(200, ['q', [], [], []]);
    }
    if (url.includes('en.wikipedia.org') && url.includes('action=opensearch')) {
      return jsonResponse(200, [
        'q',
        ['Photosynthesis'],
        [''],
        ['https://en.wikipedia.org/wiki/Photosynthesis'],
      ]);
    }
    if (url.includes('/page/summary/')) {
      return jsonResponse(200, { extract: 'Photosynthesis is a process.' });
    }
    throw new Error(`unexpected url ${url}`);
  };
  const outcome = await withMockFetch(stub, () => searchWeb('সালোকসংশ্লেষণ কী?'));
  assert.equal(outcome.ok, true);
  assert.equal(outcome.results[0].title, 'Photosynthesis');
});

test('searchWeb: network failure never throws, reports honestly', async () => {
  const stub: FetchStub = async () => {
    throw new Error('boom');
  };
  const outcome = await withMockFetch(stub, () => searchWeb('কিছু একটা'));
  assert.equal(outcome.attempted, true);
  assert.equal(outcome.ok, false);
  assert.deepEqual(outcome.results, []);
  assert.equal(outcome.error, 'boom');
});

test('searchWeb: timeout is reported as a timeout, not a hang', async () => {
  const stub: FetchStub = (_url, opts) =>
    new Promise((_resolve, reject) => {
      opts?.signal?.addEventListener('abort', () => {
        const err = new Error('aborted');
        err.name = 'AbortError';
        reject(err);
      });
    });
  const outcome = await withMockFetch(stub, () =>
    searchWeb('কিছু একটা', { timeoutMs: 30 }),
  );
  assert.equal(outcome.ok, false);
  assert.equal(outcome.error, 'Search timed out.');
});

test('searchWeb: google provider without keys reports not-configured', async () => {
  const savedProvider = process.env.BORNOMOTION_SEARCH_PROVIDER;
  const savedKey = process.env.GOOGLE_SEARCH_API_KEY;
  const savedCx = process.env.GOOGLE_SEARCH_CX;
  process.env.BORNOMOTION_SEARCH_PROVIDER = 'google';
  delete process.env.GOOGLE_SEARCH_API_KEY;
  delete process.env.GOOGLE_SEARCH_CX;
  try {
    assert.equal(getWebSearchProviderId(), 'google');
    const stub: FetchStub = async () => {
      throw new Error('must not be called without keys');
    };
    const outcome = await withMockFetch(stub, () => searchWeb('test query'));
    assert.equal(outcome.ok, false);
    assert.match(outcome.error ?? '', /not configured/);
  } finally {
    if (savedProvider === undefined) delete process.env.BORNOMOTION_SEARCH_PROVIDER;
    else process.env.BORNOMOTION_SEARCH_PROVIDER = savedProvider;
    if (savedKey === undefined) delete process.env.GOOGLE_SEARCH_API_KEY;
    else process.env.GOOGLE_SEARCH_API_KEY = savedKey;
    if (savedCx === undefined) delete process.env.GOOGLE_SEARCH_CX;
    else process.env.GOOGLE_SEARCH_CX = savedCx;
  }
});

test('searchWeb: google provider with keys maps items to results', async () => {
  const savedProvider = process.env.BORNOMOTION_SEARCH_PROVIDER;
  const savedKey = process.env.GOOGLE_SEARCH_API_KEY;
  const savedCx = process.env.GOOGLE_SEARCH_CX;
  process.env.BORNOMOTION_SEARCH_PROVIDER = 'google';
  process.env.GOOGLE_SEARCH_API_KEY = 'fake-key';
  process.env.GOOGLE_SEARCH_CX = 'fake-cx';
  try {
    const stub: FetchStub = async (url) => {
      assert.match(url, /customsearch\/v1/);
      assert.match(url, /key=fake-key/);
      return jsonResponse(200, {
        items: [
          { title: 'Example', link: 'https://example.com/a', snippet: 'An example result.' },
        ],
      });
    };
    const outcome = await withMockFetch(stub, () => searchWeb('example'));
    assert.equal(outcome.ok, true);
    assert.equal(outcome.provider, 'google');
    assert.equal(outcome.results[0].title, 'Example');
    assert.equal(outcome.results[0].url, 'https://example.com/a');
  } finally {
    if (savedProvider === undefined) delete process.env.BORNOMOTION_SEARCH_PROVIDER;
    else process.env.BORNOMOTION_SEARCH_PROVIDER = savedProvider;
    if (savedKey === undefined) delete process.env.GOOGLE_SEARCH_API_KEY;
    else process.env.GOOGLE_SEARCH_API_KEY = savedKey;
    if (savedCx === undefined) delete process.env.GOOGLE_SEARCH_CX;
    else process.env.GOOGLE_SEARCH_CX = savedCx;
  }
});

test('formatSearchResultsForPrompt: success cites titles and URLs', () => {
  const outcome: WebSearchOutcome = {
    attempted: true,
    ok: true,
    provider: 'wikipedia',
    query: 'Bangladesh economy',
    results: [
      {
        title: 'Bangladesh economy',
        url: 'https://en.wikipedia.org/wiki/Bangladesh_economy',
        snippet: 'Bangladesh has a mixed economy.',
        source: 'wikipedia',
      },
    ],
  };
  const block = formatSearchResultsForPrompt(outcome);
  assert.match(block, /Bangladesh economy/);
  assert.match(block, /https:\/\/en\.wikipedia\.org\/wiki\/Bangladesh_economy/);
  assert.match(block, /cite the source/);
});

test('formatSearchResultsForPrompt: failure says so and forbids inventing results', () => {
  const outcome: WebSearchOutcome = {
    attempted: true,
    ok: false,
    provider: 'wikipedia',
    query: 'latest news',
    results: [],
    error: 'Search timed out.',
  };
  const block = formatSearchResultsForPrompt(outcome);
  assert.match(block, /did not work/);
  assert.match(block, /do not invent search results/);
});
