#!/usr/bin/env node
// scripts/audio-check.mjs — renders the REAL audio engine in headless Chromium and checks:
//  1) every catalog sound effect is audible, not clipping, not absurdly long, and different from the others
//  2) planned SFX really start on the spoken word (onset measured in the rendered audio, ±60 ms)
// Exit code 1 on failure. Output: qa-report/audio-report.json
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http';
import { build, loadPlaywright } from './render-check.mjs';
const ROOT = process.cwd(), BUILD = path.join(ROOT, '.qa/build'), OUT = path.join(ROOT, 'qa-report');

async function main() {
  build();
  fs.writeFileSync(path.join(BUILD, 'audio.html'), `<!doctype html><meta charset=utf-8><script type="importmap">{"imports":{"jszip":"data:text/javascript,export default class J{}"}}</script>
<script type=module>
import { SFX_SYNTH, renderProjectSfxBuffer } from './src/utils/audioEngine.js';
import { SFX_TYPES, SFX_BEDS } from './src/utils/bornoCatalog.js';
const sr=44100;
function stats(d){let peak=0,sum=0,clip=0;for(let i=0;i<d.length;i++){const a=Math.abs(d[i]);if(a>peak)peak=a;sum+=a*a;if(a>0.985)clip++;}
 const rms=Math.sqrt(sum/d.length);let last=0;const th=Math.max(0.004,peak*0.04);for(let i=d.length-1;i>=0;i--){if(Math.abs(d[i])>th){last=i;break;}}
 // 16-band coarse spectrum fingerprint via zero-crossing + energy envelope
 const bands=[];const n=Math.floor(d.length/32);for(let b=0;b<32;b++){let e=0;for(let i=b*n;i<(b+1)*n;i++)e+=d[i]*d[i];bands.push(Math.sqrt(e/n));}
 let zc=0;for(let i=1;i<d.length;i++)if((d[i]>=0)!==(d[i-1]>=0))zc++;
 return {peak,rms,clipPct:clip/d.length*100,lenSec:last/sr,zc:zc/(d.length/sr),env:bands.map(v=>v/(peak||1))};}
window.allSfx=async()=>{const out={};
 for(const id of Object.keys(SFX_SYNTH)){const len=SFX_BEDS.has(id)?3:2.5;const ctx=new OfflineAudioContext(1,Math.ceil(len*sr),sr);const g=ctx.createGain();g.gain.value=0.65;g.connect(ctx.destination);
  const n=ctx.createBuffer(1,sr,sr);const nd=n.getChannelData(0);let s=42;for(let i=0;i<nd.length;i++){s=(s*1664525+1013904223)>>>0;nd[i]=(s/4294967296)*2-1;}
  try{SFX_SYNTH[id]({octx:ctx,master:g,noise:n},0.05,0.65,SFX_BEDS.has(id)?2.2:0,42);const b=await ctx.startRendering();out[id]=stats(b.getChannelData(0));}catch(e){out[id]={error:String(e)};}}
 return {out,catalog:[...SFX_TYPES]};};
window.onsets=async(scenes)=>{const b=await renderProjectSfxBuffer(scenes,30,{musicStyle:'none',sfxVolume:0.65});const d=b.getChannelData(0);const hop=Math.round(sr*0.005);const env=[];
 for(let i=0;i<d.length;i+=hop){let m=0;for(let j=i;j<Math.min(d.length,i+hop);j++)m=Math.max(m,Math.abs(d[j]));env.push(m);}
 const on=[];let quiet=true;const th=0.012;for(let i=0;i<env.length;i++){if(env[i]>th&&quiet){on.push(i*0.005);quiet=false;}if(env[i]<th*0.4){let q=true;for(let k=i;k<Math.min(env.length,i+20);k++)if(env[k]>th*0.4){q=false;break;}if(q)quiet=true;}}
 return on;};
window.ready=true;</script>`);
  const srv = http.createServer((q, r) => { const p = path.join(BUILD, decodeURIComponent(q.url.split('?')[0])); const f = fs.existsSync(p) && fs.statSync(p).isFile() ? p : path.join(BUILD, 'audio.html'); r.setHeader('content-type', f.endsWith('.js') ? 'text/javascript' : 'text/html'); r.end(fs.readFileSync(f)); });
  await new Promise((res) => srv.listen(0, res)); const port = srv.address().port;
  const { chromium } = await loadPlaywright(); const browser = await chromium.launch(); const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('pageerror:', e.message)); await page.goto(`http://127.0.0.1:${port}/audio.html`); await page.waitForFunction('window.ready', null, { timeout: 15000 });
  const fails = [], warns = [];
  const { out, catalog } = await page.evaluate(() => window.allSfx());
  const missing = catalog.filter((id) => id !== 'custom' && !(id in out)); if (missing.length) fails.push(`no synth for: ${missing.join(', ')}`);
  for (const [id, s] of Object.entries(out)) {
    if (id === 'custom') continue; // placeholder in the catalog, intentionally silent
    if (s.error) { fails.push(`${id}: synth crashed (${s.error})`); continue; }
    if (s.peak < 0.02) fails.push(`${id}: silent (peak ${s.peak.toFixed(3)})`);
    else if (s.clipPct > 0.5) fails.push(`${id}: clipping (${s.clipPct.toFixed(2)}% of samples)`);
    if (!/^(rain|wind|water|birds|fire|stream|ocean_waves|crickets|crowd_murmur|heartbeat|heartbeat_fast|rumble|wind_chime)$/.test(id) && s.lenSec > 2.0) warns.push(`${id}: long (${s.lenSec.toFixed(2)}s) for a one-shot`);
  }
  const ids = Object.keys(out).filter((i) => !out[i].error);
  const dupes = []; for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) { const A = out[ids[a]], B = out[ids[b]]; let d = 0; for (let k = 0; k < 32; k++) d += Math.abs(A.env[k] - B.env[k]); d /= 32; const zr = Math.abs(A.zc - B.zc) / Math.max(1, A.zc, B.zc); if (d < 0.01 && zr < 0.02 && Math.abs(A.lenSec - B.lenSec) < 0.03) dupes.push(`${ids[a]} ≈ ${ids[b]}`); }
  if (dupes.length) warns.push(`sounds that are practically identical: ${dupes.join('; ')}`);
  // ---- word-lock check
  const { planSfx } = await import(path.join(ROOT, 'src/utils/sfxPlanner.ts')); const { wordTimeline, splitPhrases } = await import(path.join(ROOT, 'src/utils/speechTiming.ts'));
  const mk = (id, narration, dur, transition) => ({ id, narration, durationSec: dur, transition, sfx: [{ type: 'impact', at: 0.1, volume: 0.6 }] });
  const planned = planSfx([mk('a', 'আজ আমি দেখলাম একটা অবিশ্বাস্য ব্যাপার, ৫০০ টাকা পড়ে আছে!', 7, 'fade'), mk('b', 'কিন্তু হঠাৎ কেউ ছুটে এসে সেটা নিয়ে গেল।', 6, 'cut'), mk('c', 'শেষে সবাই হাসতে হাসতে বাড়ি ফিরল।', 6, 'slide')]);
  const rep = []; let base = 0; planned.forEach((s) => { const w = splitPhrases(s.narration, 99).flat(); const sl = wordTimeline(w, s.durationSec); (s.sfx || []).forEach((c) => rep.push({ scene: s.id, type: c.type, at: +(base + c.at).toFixed(3), nearestWordStart: +Math.min(...sl.map((x) => Math.abs(x.start - c.at))).toFixed(3) })); base += s.durationSec; });
  const onsets = await page.evaluate((sc) => window.onsets(sc), planned);
  for (const r of rep) { const near = Math.min(...onsets.map((o) => Math.abs(o - r.at))); r.audioOnsetError = +near.toFixed(3); if (!(near < 0.06)) fails.push(`${r.type} planned at ${r.at}s but no audio onset within 60 ms (nearest ${near.toFixed(3)}s)`); }
  const offWord = rep.filter((r) => r.nearestWordStart > 0.2 && !/whoosh|swipe|page_flip|swoosh/.test(r.type) && !/^(wind|rain|water|birds|fire|stream)$/.test(r.type)); if (offWord.length) fails.push(`hits not on a spoken word: ${offWord.map((r) => r.type + '@' + r.at).join(', ')}`);
  if (!rep.length) fails.push('planner produced no cues');
  await browser.close(); srv.close();
  fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, 'audio-report.json'), JSON.stringify({ sfx: Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.error ? v : { peak: +v.peak.toFixed(3), lenSec: +v.lenSec.toFixed(2), clipPct: +v.clipPct.toFixed(3) }])), wordLock: rep, warns, fails }, null, 2));
  console.log(`checked ${ids.length} sound effects, ${rep.length} word-locked cues`); rep.forEach((r) => console.log(`  ${r.type.padEnd(14)} planned ${r.at}s  word-start gap ${r.nearestWordStart}s  audio onset error ${r.audioOnsetError}s`));
  warns.forEach((w) => console.log('WARN', w)); fails.forEach((f) => console.log('FAIL', f));
  console.log(fails.length ? 'AUDIO CHECK: FAILED' : 'AUDIO CHECK: ALL PASS'); process.exitCode = fails.length ? 1 : 0;
}
main().catch((e) => { console.error(e); process.exit(1); });
