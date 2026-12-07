#!/usr/bin/env node
// scripts/run-tests.mjs — runs every tests/*.test.* and server/tests/*.test.* file and fails if any fails.
// Rule: a test passes only if exit code is 0 AND its output has no line starting with "FAIL" (and, if it prints a verdict, "ALL PASS"/"PASS").
import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
const dirs = ['tests', 'server/tests'], files = [];
for (const d of dirs) if (fs.existsSync(d)) for (const f of fs.readdirSync(d)) if (/\.test\.(mjs|ts|js)$/.test(f)) files.push(path.join(d, f));
const skip = (process.env.SKIP_TESTS || '').split(',').filter(Boolean);
let failed = 0;
for (const f of files.sort()) {
  if (skip.some((s) => f.includes(s))) { console.log(`SKIP  ${f}`); continue; }
  const r = spawnSync('npx', ['tsx', f], { encoding: 'utf8', timeout: 180000, env: process.env });
  const out = (r.stdout || '') + (r.stderr || '');
  const bad = r.status !== 0 || /^FAIL\b/m.test(out) || /FAILED\s*\d*\s*$/m.test(out);
  console.log(`${bad ? 'FAIL' : 'ok  '}  ${f}`);
  if (bad) { failed++; console.log(out.split('\n').slice(-25).join('\n')); }
}
console.log(failed ? `\n${failed} test file(s) failed` : `\nall ${files.length} test files passed`);
process.exit(failed ? 1 : 0);
