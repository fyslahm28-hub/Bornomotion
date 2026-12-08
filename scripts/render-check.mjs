#!/usr/bin/env node
// scripts/render-check.mjs — draws REAL frames with the app's own renderer in headless Chromium and fails if videos look broken.
// Catches what unit tests cannot: every scene looking the same, empty frames, collapsed stories.
// Run:  node --experimental-strip-types scripts/render-check.mjs      (needs: npm i --no-save playwright && npx playwright install chromium)
// Output: qa-report/contact-sheet.png and qa-report/report.json. Exit code 1 on failure.
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { createRequire } from 'node:module'; import { execSync } from 'node:child_process';
import { stripTypeScriptTypes } from 'node:module';

const ROOT = process.cwd(), BUILD = path.join(ROOT, '.qa/build'), OUT = path.join(ROOT, 'qa-report');
const MIN_ADJ_DIFF = Number(process.env.QA_MIN_ADJ_DIFF || 18);   // of 256 hash bits between neighbouring scenes
const MIN_EDGE = Number(process.env.QA_MIN_EDGE || 0.008);         // share of pixels that are "detail" (not blank)
const W = 360, H = 640;

// ---------- 1. transpile browser code ----------
export function build() {
  fs.rmSync(BUILD, { recursive: true, force: true });
  for (const dir of ['src/utils', 'src/types']) {
    fs.mkdirSync(path.join(BUILD, dir), { recursive: true });
    for (const f of fs.readdirSync(path.join(ROOT, dir))) {
      if (!f.endsWith('.ts')) continue;
      let s = stripTypeScriptTypes(fs.readFileSync(path.join(ROOT, dir, f), 'utf8'), { mode: 'strip' });
      s = s.replace(/(from\s+|import\s*\(\s*)(['"])(\.{1,2}\/[^'"]+?)(\.ts)?\2/g, (m, a, q, p) => `${a}${q}${p}.js${q}`);
      fs.writeFileSync(path.join(BUILD, dir, f.replace(/\.ts$/, '.js')), s);
    }
  }
  fs.writeFileSync(path.join(BUILD, 'index.html'), `<!doctype html><meta charset=utf-8><script type="importmap">{"imports":{"jszip":"data:text/javascript,export default class J{}"}}</script><canvas id=c></canvas>
<script type=module>
import { renderSceneFrameToCanvas } from './src/utils/videoExporter.js';
import { preloadSceneImages } from './src/utils/sceneImages.js';
const ahash=(src)=>{const c=document.createElement('canvas');c.width=16;c.height=16;const x=c.getContext('2d');x.drawImage(src,0,0,16,16);const d=x.getImageData(0,0,16,16).data;const g=[];let m=0;for(let i=0;i<256;i++){const v=0.3*d[i*4]+0.59*d[i*4+1]+0.11*d[i*4+2];g.push(v);m+=v;}m/=256;return g.map(v=>v>m?1:0).join('');};
const edge=(src)=>{const c=document.createElement('canvas');c.width=90;c.height=160;const x=c.getContext('2d');x.drawImage(src,0,0,90,160);const d=x.getImageData(0,0,90,160).data;let n=0;for(let y=1;y<159;y++)for(let i=1;i<89;i++){const p=(y*90+i)*4,l=(k)=>0.3*d[k]+0.59*d[k+1]+0.11*d[k+2];const gx=Math.abs(l(p+4)-l(p-4)),gy=Math.abs(l(p+360)-l(p-360));if(gx+gy>40)n++;}return n/(88*158);};
window.run=async(project,times,w,h)=>{await preloadSceneImages(project.scenes);const c=document.getElementById('c');c.width=w;c.height=h;const ctx=c.getContext('2d');const r=[];
 for(const t of times){renderSceneFrameToCanvas(ctx,project,t,w,h,null);r.push({hash:ahash(c),edge:edge(c)});}
 const cols=Math.min(times.length,6),rows=Math.ceil(times.length/cols),s=document.createElement('canvas');s.width=cols*w;s.height=rows*h;const sx=s.getContext('2d');
 for(let i=0;i<times.length;i++){renderSceneFrameToCanvas(ctx,project,times[i],w,h,null);sx.drawImage(c,(i%cols)*w,Math.floor(i/cols)*h);}
 return {frames:r,sheet:s.toDataURL('image/png')};};
window.ready=true;</script>`);
}

// ---------- 2. sample projects through the REAL server pipeline ----------
async function samples() {
  const { splitScenesPerLine } = await import(path.join(ROOT, 'server/scriptMapping.ts'));
  const { assignSceneVisuals, diversifyAdjacentScenes } = await import(path.join(ROOT, 'server/subjectVisuals.ts'));
  const { applyRecipes, enforceRhythm } = await import(path.join(ROOT, 'server/sceneRecipes.ts'));
  const base = { title: 'Scene', durationSec: 4, subtitleText: '', camera: 'zoom_in', backgroundColor: '#062018', accentColor: '#34D399', transition: 'fade', textAnimation: 'fade_up', elements: [{ type: 'question_mark', animation: 'overshoot_pop', x: 0.5, y: 0.15, size: 0.2 }] };
  const story = 'রাহাত রিকশায় উঠে বলল, মামা, GPS বলছে সোজা যান। রিকশাওয়ালা হেসে বলল, সামনে তো পুকুর! রাহাত ফোনের দিকে তাকিয়ে রইল। পুকুরের পানিতে চাঁদের ছায়া দেখা যাচ্ছিল। শেষে দুজনেই নৌকা ভাড়া করল।';
  // adversarial model output #1: the whole story packed into ONE scene
  let a = splitScenesPerLine([{ ...base, id: 'sc-1', durationSec: 30, narration: story, onScreenText: 'GPS বলছে সোজা' }], { generatedMode: true }).scenes;
  a = assignSceneVisuals(diversifyAdjacentScenes(enforceRhythm(a)));
  // model output #2: recipe-driven mixed video
  const mk = (i, recipe, slots, narration) => ({ ...base, id: 's' + i, narration, onScreenText: slots.headline || slots.label || '', recipe, slots });
  let b = applyRecipes([
    mk(1, 'hook_question', { headline: 'আপনি কি জানেন?' }, 'আপনি কি জানেন, ঘুম কম হলে কী হয়?'),
    mk(2, 'stat_reveal', { value: 70, suffix: '%', label: 'মানুষ কম ঘুমায়' }, 'প্রায় সত্তর শতাংশ মানুষ প্রয়োজনের চেয়ে কম ঘুমায়।'),
    mk(3, 'list_stagger', { items: ['মনোযোগ কমে', 'মেজাজ খিটখিটে', 'রোগ বাড়ে'] }, 'কম ঘুমে মনোযোগ কমে, মেজাজ খিটখিটে হয় আর রোগ বাড়ে।'),
    mk(4, 'quote_card', { quote: 'ঘুম হলো শরীরের মেরামত', source: 'প্রবাদ' }, 'ঘুম হলো শরীরের মেরামত।'),
    mk(5, 'versus', { left: 'রাত ১১টা', right: 'রাত ৩টা' }, 'রাত এগারোটায় শোয়া আর রাত তিনটায় শোয়ার পার্থক্য বিশাল।'),
    mk(6, 'end_card', { headline: 'আজ থেকেই শুরু করুন' }, 'আজ থেকেই আট ঘণ্টা ঘুমের অভ্যাস শুরু করুন।'),
  ]);
  b = assignSceneVisuals(b);
  const proj = (name, scenes) => ({ name, minScenes: name === 'collapsed-story' ? 4 : 5, uniq: new Set(scenes.map((s) => s.illustrationSvg || '')).size / scenes.length, project: { id: name, name, visual: { title: name, topic: name, aspectRatio: '9:16', fps: 30, backgroundColor: '#062018', textColor: '#ECFDF5', accentColor: '#34D399', secondaryGoldColor: '#E5B84B', fontFamily: 'Hind Siliguri', captionEnabled: true, captionStyle: 'karaoke', endCardEnabled: false }, audio: {}, scenes: scenes.map((s) => ({ ...s, durationSec: Math.max(3, Math.min(6, s.durationSec || 4)) })) } });
  return [proj('collapsed-story', a), proj('recipe-mixed', b)];
}

// ---------- 3. browser ----------
export async function loadPlaywright() {
  try { return await import('playwright'); } catch { /* fall through */ }
  const root = execSync('npm root -g').toString().trim(); return createRequire(path.join(root, 'x.js'))('playwright');
}
const ham = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; };
export function judge(name, frames, minScenes) {
  const fails = [];
  if (frames.length < minScenes) fails.push(`only ${frames.length} scenes (need ≥ ${minScenes})`);
  frames.forEach((f, i) => { if (f.edge < MIN_EDGE) fails.push(`scene ${i + 1} looks empty (detail ${(f.edge * 100).toFixed(2)}%)`); });
  const diffs = []; for (let i = 1; i < frames.length; i++) { const d = ham(frames[i - 1].hash, frames[i].hash); diffs.push(d); if (d < MIN_ADJ_DIFF) fails.push(`scenes ${i} and ${i + 1} look almost identical (difference ${d}/256 < ${MIN_ADJ_DIFF})`); }
  return { name, scenes: frames.length, adjacentDiff: diffs, minEdge: Math.min(...frames.map((f) => f.edge)), fails };
}

async function main() {
  build();
  const srv = http.createServer((q, r) => { const p = path.join(BUILD, decodeURIComponent(q.url.split('?')[0])); const f = fs.existsSync(p) && fs.statSync(p).isFile() ? p : path.join(BUILD, 'index.html'); r.setHeader('content-type', f.endsWith('.js') ? 'text/javascript' : 'text/html'); r.end(fs.readFileSync(f)); });
  await new Promise((res) => srv.listen(0, res)); const port = srv.address().port;
  const { chromium } = await loadPlaywright(); const browser = await chromium.launch(); const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('pageerror:', e.message)); await page.goto(`http://127.0.0.1:${port}/index.html`); await page.waitForFunction('window.ready', null, { timeout: 15000 });
  fs.mkdirSync(OUT, { recursive: true }); const results = [];
  for (const s of await samples()) {
    let t = 0; const times = s.project.scenes.map((sc) => { const x = t + sc.durationSec * 0.7; t += sc.durationSec; return x; });
    const { frames, sheet } = await page.evaluate(([p, ts, w, h]) => window.run(p, ts, w, h), [s.project, times, W, H]);
    fs.writeFileSync(path.join(OUT, `sheet-${s.name}.png`), Buffer.from(sheet.split(',')[1], 'base64'));
    const jr = judge(s.name, frames, s.minScenes);
    if (s.uniq < 0.7) jr.fails.push(`only ${Math.round(s.uniq * 100)}% of scene pictures are different (need ≥ 70%) — generic fallback overused`);
    results.push(jr);
  }
  // self-test: the judge must flag identical frames
  const same = judge('selftest', Array.from({ length: 4 }, () => ({ hash: '0101'.repeat(64), edge: 0.2 })), 4);
  if (!same.fails.length) { console.log('SELFTEST FAILED: judge did not flag identical scenes'); process.exitCode = 1; }
  await browser.close(); srv.close();
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(results, null, 2));
  for (const r of results) console.log(`${r.fails.length ? 'FAIL' : 'PASS'} ${r.name}: ${r.scenes} scenes, neighbour differences [${r.adjacentDiff.join(', ')}], min detail ${(r.minEdge * 100).toFixed(1)}%${r.fails.length ? '\n   - ' + r.fails.join('\n   - ') : ''}`);
  if (results.some((r) => r.fails.length)) process.exitCode = 1; else console.log('RENDER CHECK: ALL PASS');
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
