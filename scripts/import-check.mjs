#!/usr/bin/env node
// scripts/import-check.mjs — a pasted, un-styled scene JSON must come out as a VARIED video (different camera,
// transition, colour, picture per scene). Renders real frames before/after enrichment. Exit 1 on failure.
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http';
import { build, loadPlaywright } from './render-check.mjs';
const ROOT = process.cwd(), BUILD = path.join(ROOT, '.qa/build'), OUT = path.join(ROOT, 'qa-report');
const W = 360, H = 640, MIN_AVG = Number(process.env.QA_MIN_SCENE_DIFF || 40);
const ham = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; };
const avg = (fr) => { const d = []; for (let i = 0; i < fr.length; i++) for (let j = i + 1; j < fr.length; j++) d.push(ham(fr[i].hash, fr[j].hash)); return d.reduce((a, b) => a + b, 0) / Math.max(1, d.length); };
const lines = ['আজ আমরা জানব কীভাবে ফোনের ব্যাটারি বাঁচাবেন', 'প্রথমে স্ক্রিনের উজ্জ্বলতা কমিয়ে দিন, তাতে অনেক চার্জ বাঁচে', 'তারপর অপ্রয়োজনীয় অ্যাপ বন্ধ রাখুন', 'রাতে ফোন চার্জে দিয়ে ঘুমাবেন না', 'শেষে মনে রাখুন, ছোট অভ্যাসেই বড় পরিবর্তন'];
const raw = { scenes: lines.map((t, i) => ({ id: 's' + i, title: 'দৃশ্য ' + (i + 1), durationSec: 5, narration: t, onScreenText: t.split(' ').slice(0, 3).join(' ') })) };

async function main() {
  build();
  const { normalizeImportedBornoSceneProject } = await import(path.join(ROOT, 'src/utils/bornoCatalog.ts'));
  const { enrichImportedProject } = await import(path.join(ROOT, 'src/utils/importEnrich.ts'));
  const before = normalizeImportedBornoSceneProject(raw), after = enrichImportedProject(normalizeImportedBornoSceneProject(raw));
  const srv = http.createServer((q, r) => { const p = path.join(BUILD, decodeURIComponent(q.url.split('?')[0])); const f = fs.existsSync(p) && fs.statSync(p).isFile() ? p : null; if (!f) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : 'application/octet-stream'); r.end(fs.readFileSync(f)); });
  await new Promise((res) => srv.listen(0, res)); const port = srv.address().port;
  const { chromium } = await loadPlaywright(); const browser = await chromium.launch(); const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('pageerror:', e.message)); await page.goto(`http://127.0.0.1:${port}/index.html`); await page.waitForFunction('window.ready', null, { timeout: 60000 });
  const shoot = async (proj, name) => { const ts = proj.scenes.map((_, i) => i * 5 + 2.2); const r = await page.evaluate(([p, t, w, h]) => window.run(p, t, w, h), [proj, ts, W, H]); fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, name), Buffer.from(r.sheet.split(',')[1], 'base64')); return r.frames; };
  const fb = await shoot(before, 'sheet-import-before.png'), fa = await shoot(after, 'sheet-import-after.png');
  const db = avg(fb), da = avg(fa);
  const sc = after.scenes, cams = new Set(sc.map((s) => s.camera)).size, trs = new Set(sc.map((s) => s.transition)).size, cols = new Set(sc.map((s) => s.backgroundColor)).size;
  const fails = [];
  if (!sc.every((s) => s.illustrationSvg)) fails.push('a scene has no picture');
  if (cams < 3) fails.push(`only ${cams} different cameras`); if (trs < 3) fails.push(`only ${trs} different transitions`); if (cols < 3) fails.push(`only ${cols} different colours`);
  for (let i = 1; i < sc.length; i++) if (sc[i].camera === sc[i - 1].camera) fails.push(`scenes ${i} and ${i + 1} use the same camera`);
  if (da < MIN_AVG) fails.push(`scenes look alike (avg difference ${da.toFixed(1)}/256 < ${MIN_AVG})`);
  await browser.close(); srv.close();
  console.log(`${fails.length ? 'FAIL' : 'PASS'} import: scene-to-scene frame difference ${db.toFixed(1)} -> ${da.toFixed(1)} (of 256), ${cams} cameras, ${trs} transitions, ${cols} colours${fails.length ? ' :: ' + fails.join('; ') : ''}`);
  process.exitCode = fails.length ? 1 : 0;
}
main().catch((e) => { console.error(e); process.exit(1); });
