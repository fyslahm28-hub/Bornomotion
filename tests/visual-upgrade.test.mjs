// tests/visual-upgrade.test.mjs — চালাও: node --experimental-strip-types tests/visual-upgrade.test.mjs
import { planTimeline, encodeWav, buildSyncedVoiceover } from '../src/utils/syncedVoice.ts';
import { sanitizeSvg } from '../src/utils/sceneImages.ts';
import { LIBRARY_ICON_IDS } from '../src/utils/iconLibrary.ts';
import { LIBRARY_FX_IDS } from '../src/utils/fxLibrary.ts';
import { EL_TYPES, FX_TYPES } from '../src/utils/bornoCatalog.ts';
import { RECIPES } from '../server/sceneRecipes.ts';
let bad=0; const ok=(c,m)=>{if(!c){bad++;console.log('FAIL',m)}};
const p=planTimeline([3.1,0,5.5],[4,4,4]); ok(p.durations[0]===3.45&&p.durations[1]===4&&p.durations[2]===5.85,'durations '+p.durations); ok(p.starts[1]===3.45&&p.total===13.3,'starts/total '+p.total);
const w=new Uint8Array(encodeWav(new Float32Array(100),24000)); ok(String.fromCharCode(...w.slice(0,4))==='RIFF'&&w.length===244,'wav header');
const r=await buildSyncedVoiceover([{id:'a',narration:'এক',durationSec:2},{id:'b',narration:'',durationSec:3},{id:'c',narration:'তিন [laugh]',durationSec:2}],{tts:async t=>new ArrayBuffer(4),decode:async()=>({sampleRate:1000,channel:new Float32Array(4000).fill(0.5)})});
ok(r.scenes[0].durationSec===4.35&&r.scenes[1].durationSec===3&&r.scenes[2].durationSec===4.35,'scene lengths follow voice '+r.scenes.map(s=>s.durationSec)); ok(Math.abs(r.totalSec-11.7)<0.01,'total '+r.totalSec);
const bad1=sanitizeSvg('<svg viewBox="0 0 10 10"><script>alert(1)</script><circle onclick="x()" cx="5" cy="5" r="3" fill="red"/><image href="http://x/y.png"/><rect style="fill:url(http://e.com/a)" width="3" height="3"/></svg>');
ok(!/script|onclick|<image|e\.com/i.test(bad1),'sanitize '+bad1); ok(/<circle/.test(bad1),'keeps shapes');
ok(sanitizeSvg('hello')==='' ,'no svg'); ok(sanitizeSvg('<svg>'+'<circle/>'.repeat(3000)+'</svg>')==='','too long');
LIBRARY_ICON_IDS.forEach(i=>ok(EL_TYPES.includes(i),'icon id not in catalog: '+i));
LIBRARY_FX_IDS.forEach(i=>ok(FX_TYPES.includes(i),'fx id not in catalog: '+i));
// every element a recipe uses must now have a real drawing (built-in or library)
const BUILTIN=['circle','ring','percentage_ring','countdown_ring','star','star5','burst','rub_el_hizb','crescent','hilal_phase','heart','mosque','dome','madinah_dome_silhouette','mihrab_arch','check','green_tick_badge','counter','big_number_reveal','stick_figure','hand_open','hands_dua','book','hammer','pen','sparkle','arrow_up','ripple_rings','text'];
for(const r of RECIPES){ for(const e of r.build({headline:'x',items:['a','b'],value:5,left:'a',right:'b',quote:'q'},5).elements) ok(BUILTIN.includes(e.type)||LIBRARY_ICON_IDS.includes(e.type),'recipe '+r.id+' uses undrawn element '+e.type); }
// FULL COVERAGE: every catalog element id has a real drawing (built-in branch or library painter)
for(const id of EL_TYPES) ok(BUILTIN.includes(id)||LIBRARY_ICON_IDS.includes(id),'catalog element with no real drawing: '+id);
ok(new Set([...BUILTIN,...LIBRARY_ICON_IDS]).size===EL_TYPES.length,'icon coverage set size '+new Set([...BUILTIN,...LIBRARY_ICON_IDS]).size+' vs catalog '+EL_TYPES.length);
// FULL COVERAGE: every catalog FX id has a real drawing (explicit drawProceduralFx branch or library effect)
const BUILTIN_FX=['rain','digital_rain','snow','snow_storm','rays','god_rays','light_beams_window','spotlight_sweep','neon_grid','retro_sun_grid','hud_overlay','waves','wave_lines','flowing_lines','confetti','confetti_cannon','petals','falling_leaves','stars','ripples'];
for(const id of FX_TYPES) ok(BUILTIN_FX.includes(id)||LIBRARY_FX_IDS.includes(id),'catalog FX with no real drawing: '+id);
ok(new Set([...BUILTIN_FX,...LIBRARY_FX_IDS]).size===FX_TYPES.length,'fx coverage set size '+new Set([...BUILTIN_FX,...LIBRARY_FX_IDS]).size+' vs catalog '+FX_TYPES.length);
console.log(bad?'FAILED '+bad:'ALL PASS');
