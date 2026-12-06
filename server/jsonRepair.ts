/**
 * Loose JSON parsing for agent responses.
 * Agent output is sometimes truncated (max_tokens) or wrapped in markdown.
 * parseJsonLoose tries strict parsing first, then falls back to repairing
 * a truncated document by closing open strings/objects/arrays at the last
 * safe boundary.
 */

/** Scans from the first `{`, string-aware, and returns the root object slice
 *  (up to its matching `}`), or null if the root object never closes. */
function extractBalancedJson(s: string): string | null {
  const start = s.indexOf('{');
  if (start === -1) return null;
  let depth = 0;
  let inStr: string | null = null;
  let escaped = false;
  for (let i = start; i < s.length; i++) {
    const ch = s[i];
    if (inStr) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '"' || ch === "'") inStr = ch;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return s.slice(start, i + 1);
    }
  }
  return null;
}

export function parseJsonLoose(raw: unknown): any {
  let s = String(raw ?? '')
    .trim()
    .replace(/^﻿/, '');
  s = s
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();
  const a = s.indexOf('{');
  if (a < 0) throw new Error('উত্তরে JSON অবজেক্ট পাওয়া যায়নি');
  s = s.slice(a);
  try {
    return JSON.parse(s);
  } catch {
    /* repair below */
  }
  // Trailing junk after the complete object (e.g. "]}} garbage") must not
  // break parsing — use only the balanced root object.
  const balanced = extractBalancedJson(s);
  if (balanced) {
    try {
      return JSON.parse(balanced);
    } catch {
      /* repair the balanced slice below */
    }
    try {
      return JSON.parse(repairTruncatedJson(balanced));
    } catch {
      /* fall through */
    }
  }
  return JSON.parse(repairTruncatedJson(s));
}

export function repairTruncatedJson(src: string): string {
  let out = '',
    inStr = false,
    esc = false;
  const stack: string[] = [];
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inStr) {
      // Raw control characters inside a string are invalid JSON — escape them.
      if (c === '\n') {
        out += '\\n';
        continue;
      }
      if (c === '\r') {
        out += '\\r';
        continue;
      }
      if (c === '\t') {
        out += '\\t';
        continue;
      }
      out += c;
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    out += c;
    if (c === '"') {
      inStr = true;
      continue;
    }
    if (c === '{' || c === '[') stack.push(c === '{' ? '}' : ']');
    else if (c === '}' || c === ']') stack.pop();
  }
  let base = out,
    st = stack.slice();
  if (inStr || esc) {
    // Unterminated string at the cut point: close the quote and keep the
    // partial value (the regexes below strip it if it was a half-written key).
    base = out.replace(/\\$/, '') + '"';
  }
  base = base.replace(/,\s*$/, '');
  base = base.replace(/,\s*"[^"]*"\s*:\s*$/, '').replace(/"[^"]*"\s*:\s*$/, '');
  base = base.replace(/([{,])\s*"[^"]*"\s*$/, '$1');
  base = base.replace(/,\s*$/, '');
  // Trailing commas before ] or } are invalid JSON.
  base = base.replace(/,\s*([}\]])/g, '$1');
  const repaired = base + st.reverse().join('');
  try {
    JSON.parse(repaired);
    return repaired;
  } catch {
    /* last-resort transforms below */
  }
  // Single-quoted strings -> double-quoted.
  const doubleQuoted = repaired.replace(
    /'([^'\\]*(?:\\.[^'\\]*)*)'/g,
    (_m, inner: string) => '"' + inner.replace(/"/g, '\\"') + '"',
  );
  if (doubleQuoted !== repaired) {
    try {
      JSON.parse(doubleQuoted);
      return doubleQuoted;
    } catch {
      /* keep going */
    }
  }
  // Unquoted keys -> quoted keys ({a: 1} -> {"a": 1}).
  const quotedKeys = repaired.replace(/([{,]\s*)([A-Za-z_$][\w$]*)(\s*:)/g, '$1"$2"$3');
  if (quotedKeys !== repaired) {
    try {
      JSON.parse(quotedKeys);
      return quotedKeys;
    } catch {
      /* keep going */
    }
  }
  return repaired;
}
