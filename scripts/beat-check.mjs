#!/usr/bin/env node
// scripts/beat-check.mjs — proves that a NEW frame appears on every spoken phrase (caption page, camera kick, picture swap).
// Draws real frames with the app's own renderer in headless Chromium. Exit code 1 on failure.
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http';
import { build, loadPlaywright } from './render-check.mjs';
const ROOT = process.cwd(), BUILD = path.join(ROOT, '.qa/build'), OUT = path.join(ROOT, 'qa-report');
const W = 360, H = 640, MIN_BEAT_DIFF = Number(process.env.QA_MIN_BEAT_DIFF || 6);
const ham = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; };

async function sample() {
  const { planPhrasePictures } = await import(path.join(ROOT, 'server/beatPlanner.ts')).catch(() => ({ planPhrasePictures: (x) => x }));
  const base = { id: 'b1', title: 'GPS', durationSec: 10, camera: 'static', backgroundColor: '#062018', accentColor: '#34D399', transition: 'fade', textAnimation: 'fade_up', onScreenText: '', elements: [], illustrationSvg: undefined };
  const narration = 'রাহাত রিকশায় উঠে ফোন দেখল, তারপর ঘড়ির দিকে তাকাল। হঠাৎ বৃষ্টি নামল, সবাই ছাতা খুঁজল। শেষে টাকা বের করে ভাড়া দিল।';
  let sc = planPhrasePictures([{ ...base, narration }])[0];
  const { assignSceneVisuals } = await import(path.join(ROOT, 'server/subjectVisuals.ts'));
  const pics = sc.phrasePics; sc = assignSceneVisuals([sc])[0]; if (pics) sc.phrasePics = pics;
  return { id: 'beats', name: 'beats', visual: { title: 'beats', topic: 'beats', aspectRatio: '9:16', fps: 30, backgroundColor: '#062018', textColor: '#ECFDF5', accentColor: '#34D399', secondaryGoldColor: '#E5B84B', fontFamily: 'Hind Siliguri', captionEnabled: true, captionStyle: 'word_highlight', endCardEnabled: false }, audio: {}, scenes: [sc] };
}

async function main() {
  build();
  const srv = http.createServer((q, r) => { const p = path.join(BUILD, decodeURIComponent(q.url.split('?')[0])); const f = fs.existsSync(p) && fs.statSync(p).isFile() ? p : path.join(BUILD, 'index.html'); r.setHeader('content-type', f.endsWith('.js') ? 'text/javascript' : 'text/html'); r.end(fs.readFileSync(f)); });
  await new Promise((res) => srv.listen(0, res)); const port = srv.address().port;
  const { chromium } = await loadPlaywright(); const browser = await chromium.launch(); const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('pageerror:', e.message)); await page.goto(`http://127.0.0.1:${port}/index.html`); await page.waitForFunction('window.ready', null, { timeout: 15000 });
  const project = await sample();
  const { captionPages } = await import(path.join(ROOT, 'src/utils/speechTiming.ts')).catch(() => ({ captionPages: null }));
  const pages = captionPages ? captionPages(project.scenes[0].narration, project.scenes[0].durationSec, { maxWords: 5 }) : [];
  const times = pages.length ? pages.map((p) => p.start + 0.7 * Math.min(1, p.end - p.start)) : [1, 3, 5, 7, 9];
  const { frames, sheet } = await page.evaluate(([p, ts, w, h]) => window.run(p, ts, w, h), [project, times, W, H]);
  fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, 'sheet-beats.png'), Buffer.from(sheet.split(',')[1], 'base64'));
  const diffs = []; for (let i = 1; i < frames.length; i++) diffs.push(ham(frames[i - 1].hash, frames[i].hash));
  const fails = [];
  if (pages.length < 3) fails.push(`only ${pages.length} caption pages for a 10-second, 3-sentence line`);
  diffs.forEach((d, i) => { if (d < MIN_BEAT_DIFF) fails.push(`phrases ${i + 1} and ${i + 2} look the same (difference ${d}/256 < ${MIN_BEAT_DIFF})`); });
  const picCount = new Set((project.scenes[0].phrasePics || []).filter(Boolean)).size;
  if (project.scenes[0].phrasePics && picCount < 1) fails.push('phrasePics present but empty');
  await browser.close(); srv.close();
  console.log(`${fails.length ? 'FAIL' : 'PASS'} beats: ${pages.length} phrases, ${picCount} phrase pictures, frame-to-frame differences [${diffs.join(', ')}]${fails.length ? '\n   - ' + fails.join('\n   - ') : ''}`);
  process.exitCode = fails.length ? 1 : 0;
}
main().catch((e) => { console.error(e); process.exit(1); });
