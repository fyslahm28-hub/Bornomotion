/**
 * BornoMotion web search — lets the Studio agent answer from current /
 * external facts instead of only what the AI model already knows.
 *
 * Free-first default: Wikipedia (OpenSearch + REST summary extracts).
 * Verified working from this machine in English and Bengali, no API key,
 * no account. Honest limitation: Wikipedia covers encyclopedic facts
 * (people, places, history, definitions, science) — it is NOT live news,
 * prices, or weather. When the question needs those, the agent answers
 * from model knowledge and the caller can add a full web provider later.
 *
 * Why not DuckDuckGo: its HTML/lite endpoints are unusable from this
 * server — GET returns the homepage with zero results and POST fails to
 * connect (datacentre IP is flagged). Do not switch the default to it
 * without re-verifying from the Render host.
 *
 * Provider switch (code-level only, no Settings UI yet, no keys stored):
 *   BORNOMOTION_SEARCH_PROVIDER=google  -> Google Custom Search, needs
 *   GOOGLE_SEARCH_API_KEY + GOOGLE_SEARCH_CX env vars. Without them the
 *   google provider reports "not configured" and the turn falls back to
 *   model knowledge — it never blocks the chat.
 *
 * searchWeb() never throws: every failure is reported in the outcome
 * ({ ok: false, error }) so the caller can answer honestly instead of
 * faking search results.
 */

export interface WebSearchResult {
  title: string;
  url: string;
  snippet: string;
  /** e.g. 'wikipedia' | 'google' */
  source: string;
}

export interface WebSearchOutcome {
  attempted: boolean;
  ok: boolean;
  provider: WebSearchProviderId;
  query: string;
  results: WebSearchResult[];
  /** Short machine-safe reason when ok is false (never a fake result). */
  error?: string;
}

export type WebSearchProviderId = 'wikipedia' | 'google';

export const WEB_SEARCH_PROVIDERS: Array<{
  id: WebSearchProviderId;
  label: string;
  needsKey: boolean;
}> = [
  { id: 'wikipedia', label: 'Wikipedia (free, no key)', needsKey: false },
  { id: 'google', label: 'Google Custom Search (needs API key)', needsKey: true },
];

const USER_AGENT =
  'BornoMotionStudio/1.0 (web search; +https://github.com/fyslahm28-hub/Bornomotion)';

/** Default 8s total budget for one search (all fetches share it). */
export const WEB_SEARCH_TIMEOUT_MS = 8000;
const MAX_RESULTS = 3;
const SNIPPET_MAX_CHARS = 300;

export function getWebSearchProviderId(): WebSearchProviderId {
  return process.env.BORNOMOTION_SEARCH_PROVIDER === 'google' ? 'google' : 'wikipedia';
}

function hasBengali(text: string): boolean {
  return /[\u0980-\u09FF]/.test(text);
}

function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length <= max ? clean : `${clean.slice(0, max).trimEnd()}…`;
}

async function fetchJson(
  url: string,
  signal: AbortSignal,
): Promise<{ status: number; json: unknown }> {
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    signal,
  });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json };
}

/**
 * Turns a user question into a short search query: strips trailing
 * punctuation and question words from both ends (Bengali question
 * words usually sit at the end — "…কোথায়?" — English ones at the
 * start), plus a leading English auxiliary verb. Keeps content words.
 * Falls back to the raw message when nothing is left.
 */
export function toSearchQuery(message: string): string {
  const questionWords = new Set([
    'কী', 'কি', 'কে', 'কখন', 'কোথায়', 'কোথায়', 'কত', 'কেন', 'কোন', 'কোনটি',
    'কিভাবে', 'কীভাবে', 'what', 'who', 'when', 'where', 'how', 'why', 'which', 'whose',
  ]);
  const auxWords = new Set(['is', 'are', 'was', 'were', 'does', 'do', 'did', 'the', 'a', 'an']);
  const tokens = message
    .split(/\s+/u)
    .map((t) => t.replace(/^[?؟।!.,;:()"'“”‘’]+|[?؟।!.,;:()"'“”‘’]+$/gu, ''))
    .filter(Boolean);
  let start = 0;
  let end = tokens.length;
  while (start < end && questionWords.has(tokens[start].toLowerCase())) start += 1;
  while (end > start && questionWords.has(tokens[end - 1].toLowerCase())) end -= 1;
  // "how many / how much" leaves "many/much" behind — drop it too.
  if (start < end && /^(many|much)$/i.test(tokens[start])) start += 1;
  while (start < end && auxWords.has(tokens[start].toLowerCase())) start += 1;
  const query = tokens.slice(start, end).join(' ');
  return query.length > 0 ? query : message.trim();
}

const BN_FACTUAL = new Set([
  'কী', 'কি', 'কে', 'কখন', 'কোথায়', 'কোথায়', 'কত', 'কেন', 'কোন', 'কোনটি',
]);
const EN_FACTUAL = new Set(['what', 'who', 'when', 'where', 'which', 'whose', 'why']);
const BN_CURRENT = new Set([
  'খবর', 'সর্বশেষ', 'সাম্প্রতিক', 'আজ', 'এখন', 'দাম', 'আবহাওয়া', 'আবহাওয়া', 'ফলাফল',
]);
const EN_CURRENT = new Set([
  'news', 'latest', 'recent', 'today', 'current', 'price', 'weather', 'score',
  'update', 'breaking',
]);
const BN_STOP = new Set([
  'কর', 'করে', 'হয়', 'হবে', 'আছে', 'ছিল', 'দাও', 'দিন', 'বলো', 'বলুন', 'জানতে',
  'চাই', 'একটু', 'আমাকে', 'আমার', 'এর', 'এই', 'সেই', 'টা', 'টি', 'গুলো',
]);
const EN_STOP = new Set([
  'is', 'are', 'was', 'were', 'the', 'a', 'an', 'of', 'in', 'on', 'to', 'for',
  'me', 'my', 'please', 'tell',
]);
const BN_GREETING = new Set([
  'হ্যালো', 'হাই', 'সালাম', 'আসসালামু', 'ধন্যবাদ', 'শুভ', 'ওকে', 'ঠিক',
]);
const EN_GREETING = new Set(['hello', 'hi', 'hey', 'thanks', 'thank', 'ok', 'okay', 'good']);

function messageTokens(message: string): string[] {
  return message
    .toLowerCase()
    .split(/[\s?।!.,;:()"'“”‘’]+/u)
    .filter(Boolean);
}

/** Cheap heuristic, no model call: does this turn need external facts? */
export function needsWebSearch(message: string): boolean {
  const trimmed = message.trim();
  if (trimmed.length < 2) return false;
  const lower = trimmed.toLowerCase();
  const tokens = messageTokens(trimmed);
  if (tokens.length === 0) return false;

  // Questions about the agent itself are answered from knowledge, never searched.
  const selfAsked =
    (['তুমি', 'আপনি', 'তোমার', 'আপনার'].includes(tokens[0]) &&
      tokens.some((t) => ['কে', 'কী', 'কি', 'কেমন'].includes(t))) ||
    /who are you|what are you|how are you/i.test(lower);
  if (selfAsked) return false;

  // Short greetings / thanks never need a search.
  if (
    tokens.length <= 4 &&
    (BN_GREETING.has(tokens[0]) || EN_GREETING.has(tokens[0]))
  ) {
    return false;
  }

  // "How to" / app-help questions are answered from knowledge, not the web.
  const howTo =
    tokens.includes('কিভাবে') ||
    tokens.includes('কীভাবে') ||
    /how to|how do i|how can i/i.test(lower);

  // Factual question words (who/what/when/where/how much/which/why).
  const factualCue =
    tokens.some((t) => BN_FACTUAL.has(t) || EN_FACTUAL.has(t)) ||
    /how many|how much/i.test(lower);

  // Current / external-fact cues (news, price, weather, today, latest...).
  const currentCue = tokens.some((t) => BN_CURRENT.has(t) || EN_CURRENT.has(t));

  if (howTo && !currentCue) return false;
  if (!factualCue && !currentCue) return false;

  // The question must carry at least one content word besides the cue.
  const content = tokens
    .filter(
      (t) =>
        !BN_FACTUAL.has(t) &&
        !EN_FACTUAL.has(t) &&
        !BN_CURRENT.has(t) &&
        !EN_CURRENT.has(t) &&
        !BN_STOP.has(t) &&
        !EN_STOP.has(t) &&
        t !== 'many' &&
        t !== 'much',
    )
    .join('');
  return content.length >= 2;
}

async function searchWikipedia(
  query: string,
  signal: AbortSignal,
): Promise<WebSearchResult[]> {
  const langs = hasBengali(query) ? ['bn', 'en'] : ['en', 'bn'];
  for (const lang of langs) {
    const opensearchUrl =
      `https://${lang}.wikipedia.org/w/api.php?action=opensearch` +
      `&search=${encodeURIComponent(query)}&limit=5&namespace=0&format=json`;
    const { status, json } = await fetchJson(opensearchUrl, signal);
    if (status !== 200 || !Array.isArray(json) || !Array.isArray(json[1])) {
      continue;
    }
    const titles = (json[1] as unknown[]).filter(
      (t): t is string => typeof t === 'string' && t.length > 0,
    );
    const urls = Array.isArray(json[3])
      ? (json[3] as unknown[]).filter((u): u is string => typeof u === 'string')
      : [];
    const results: WebSearchResult[] = [];
    for (let i = 0; i < Math.min(titles.length, MAX_RESULTS); i += 1) {
      const title = titles[i];
      const url = urls[i] ?? `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title)}`;
      let snippet = '';
      try {
        const { status: sumStatus, json: sumJson } = await fetchJson(
          `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`,
          signal,
        );
        if (sumStatus === 200 && sumJson && typeof sumJson === 'object') {
          const extract = (sumJson as { extract?: unknown }).extract;
          if (typeof extract === 'string' && extract.trim()) {
            snippet = truncate(extract, SNIPPET_MAX_CHARS);
          }
        }
      } catch {
        // Snippet fetch is best-effort; the title + URL still stand.
      }
      results.push({ title, url, snippet, source: 'wikipedia' });
    }
    if (results.length > 0) return results;
  }
  return [];
}

async function searchGoogle(
  query: string,
  signal: AbortSignal,
): Promise<WebSearchResult[]> {
  const apiKey = process.env.GOOGLE_SEARCH_API_KEY?.trim();
  const cx = process.env.GOOGLE_SEARCH_CX?.trim();
  if (!apiKey || !cx) {
    throw new Error(
      'Google search is not configured (needs GOOGLE_SEARCH_API_KEY + GOOGLE_SEARCH_CX).',
    );
  }
  const url =
    `https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(apiKey)}` +
    `&cx=${encodeURIComponent(cx)}&q=${encodeURIComponent(query)}&num=${MAX_RESULTS}`;
  const { status, json } = await fetchJson(url, signal);
  if (status !== 200 || !json || typeof json !== 'object') {
    throw new Error(`Google search failed (HTTP ${status}).`);
  }
  const items = (json as { items?: unknown }).items;
  if (!Array.isArray(items)) return [];
  return items
    .filter((it): it is Record<string, unknown> => typeof it === 'object' && it !== null)
    .slice(0, MAX_RESULTS)
    .map((it) => ({
      title: typeof it.title === 'string' ? it.title : '',
      url: typeof it.link === 'string' ? it.link : '',
      snippet:
        typeof it.snippet === 'string' ? truncate(it.snippet, SNIPPET_MAX_CHARS) : '',
      source: 'google',
    }))
    .filter((r) => r.title && r.url);
}

/**
 * Runs a web search for a user question. Never throws — failures are
 * reported in the returned outcome so the caller can answer honestly.
 */
export async function searchWeb(
  message: string,
  opts?: { maxResults?: number; timeoutMs?: number },
): Promise<WebSearchOutcome> {
  const provider = getWebSearchProviderId();
  const query = toSearchQuery(message);
  const timeoutMs = opts?.timeoutMs ?? WEB_SEARCH_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const results =
      provider === 'google'
        ? await searchGoogle(query, controller.signal)
        : await searchWikipedia(query, controller.signal);
    const limited = results.slice(0, opts?.maxResults ?? MAX_RESULTS);
    if (limited.length === 0) {
      return {
        attempted: true,
        ok: false,
        provider,
        query,
        results: [],
        error: 'Search returned no usable results.',
      };
    }
    return { attempted: true, ok: true, provider, query, results: limited };
  } catch (err) {
    const reason =
      err instanceof Error
        ? err.name === 'AbortError'
          ? 'Search timed out.'
          : err.message
        : 'Search failed.';
    return {
      attempted: true,
      ok: false,
      provider,
      query,
      results: [],
      error: reason,
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Renders the outcome as a prompt block for the model. On failure the
 * block says plainly that search did not work, so the model answers
 * from its own knowledge and says so instead of inventing results.
 */
export function formatSearchResultsForPrompt(outcome: WebSearchOutcome): string {
  if (!outcome.attempted) return '';
  if (!outcome.ok || outcome.results.length === 0) {
    return (
      `Web search (${outcome.provider}) was attempted for "${outcome.query}" ` +
      `but did not work (${outcome.error ?? 'no results'}). ` +
      `Answer from your own knowledge and mention briefly, in the user's language, ` +
      `that the web search did not work — do not invent search results.`
    );
  }
  const lines = outcome.results.map(
    (r, i) =>
      `${i + 1}. ${r.title}${r.snippet ? ` — ${r.snippet}` : ''} (${r.url})`,
  );
  return (
    `Web search results (${outcome.provider}) for "${outcome.query}":\n` +
    `${lines.join('\n')}\n` +
    `Use these results where they answer the question and cite the source title ` +
    `and URL briefly at the end of your reply. If the results do not cover the ` +
    `question, say so honestly and answer from your own knowledge.`
  );
}
