// server/tests/motion.test.mjs — চালাও: node --experimental-strip-types server/tests/motion.test.mjs
// (বা npx tsx server/tests/motion.test.mjs)
import { RECIPES, applyRecipes, enforceRhythm, beatSync, recipePromptBlock } from '../sceneRecipes.ts';
import { drawKineticLine, KINETIC_ANIMS } from '../../src/utils/kineticText.ts';
import { spring, stagger, graphemes, snapToBeat, noise1D, renderWithMotionBlur } from '../../src/utils/motionKit.ts';
import { drawDepthLayers, drawVignetteGrain } from '../../src/utils/depthLayers.ts';
import * as C from '../../src/utils/bornoCatalog.ts';
let bad=0; const ok=(c,m)=>{ if(!c){bad++;console.log('FAIL',m);} };
// catalog validity
const slots={headline:'আজ কী হলো',sub:'দ্বিতীয়',value:90,suffix:'%',label:'লেবেল',items:['এক','দুই','তিন'],quote:'ক',source:'খ',left:'ক',right:'খ',keyword:'আজ'};
for(const r of RECIPES){ const o=r.build(slots,5);
 ok(C.TEXT_ANIMS.includes(o.textAnimation),r.id+' textAnim '+o.textAnimation);
 ok(C.CAMERAS.includes(o.camera),r.id+' camera '+o.camera);
 ok(C.TRANSITIONS.includes(o.transition),r.id+' transition '+o.transition);
 ok(C.FX_TYPES.includes(o.fx),r.id+' fx '+o.fx);
 if(o.look) ok(C.LOOKS.includes(o.look),r.id+' look');
 o.elements.forEach(e=>{ok(C.EL_TYPES.includes(e.type),r.id+' el '+e.type); if(e.animation) ok(C.EL_ANIMS.includes(e.animation),r.id+' elanim '+e.animation);});
 o.sfx.forEach(s=>ok(C.SFX_TYPES.includes(s.type),r.id+' sfx '+s.type));
 ok(o.elements.length<=2,r.id+' max2 elements');
}
KINETIC_ANIMS.forEach(a=>ok(C.TEXT_ANIMS.includes(a),'kinetic id not in catalog '+a));
// rhythm
const sc=Array.from({length:7},(_,i)=>({id:'s'+i,title:'t'+i,onScreenText:'লেখা '+i,durationSec:4+i%3,recipe:i==0?'hook_question':i==6?'end_card':'kinetic_title',sfx:[{at:0.37}]}));
const r2=enforceRhythm(sc); console.log(r2.map(s=>s.recipe).join(' '));
ok(!r2.some((s,i)=>i>1&&s.recipe===r2[i-1].recipe&&s.recipe===r2[i-2].recipe),'rhythm 3-in-row');
const b=beatSync(applyRecipes(sc),100); ok(Math.abs(b.reduce((a,s)=>a+s.durationSec,0)-sc.reduce((a,s)=>a+s.durationSec,0))<0.01,'beat total');
// mock canvas
function mock(){const calls=[];const ctx={calls,globalAlpha:1,filter:'',fillStyle:'',textAlign:'center',save(){},restore(){},translate(){},scale(){},beginPath(){},rect(){},clip(){},fillRect(){},measureText:s=>({width:String(s).length*20}),fillText(t,x,y){calls.push({t,x,y,a:ctx.globalAlpha});}};return ctx;}
for(const a of KINETIC_ANIMS){ for(const line of ['Hello big world','আজকের দিনটি সুন্দর']){
  const end=mock(); drawKineticLine(end,line,{anim:a,t:6,fontSize:60,lineH:80,lineIndex:0,lineCount:1,y:0,fill:'#fff',accent:'#0f0',u:1,keyword:'big'});
  const txt=end.calls.map(c=>c.t).join('').replace(/\s/g,'');
  if(a!=='text_scramble') ok(txt.includes(line.replace(/\s/g,''))||txt===line.replace(/\s/g,''),a+' final text '+line+' got '+txt);
  const start=mock(); drawKineticLine(start,line,{anim:a,t:0,fontSize:60,lineH:80,lineIndex:0,lineCount:1,y:0,fill:'#fff',accent:'#0f0',u:1});
  ok(start.calls.every(c=>c.a<0.05||c.t.trim()===''||['mask_reveal','split_reveal','redact_reveal','karaoke'].includes(a)),a+' visible at t=0 '+JSON.stringify(start.calls.slice(0,2)));
}}
// bengali char mode fallback to words
const m=mock(); drawKineticLine(m,'আজকের দিন',{anim:'rise_letters',t:6,fontSize:60,lineH:80,lineIndex:0,lineCount:1,y:0,fill:'#fff',accent:'#0f0',u:1});
ok(m.calls.some(c=>c.t==='আজকের'),'bengali word fallback');
const e=mock(); drawKineticLine(e,'Hi',{anim:'rise_letters',t:6,fontSize:60,lineH:80,lineIndex:0,lineCount:1,y:0,fill:'#fff',accent:'#0f0',u:1}); ok(e.calls.length===2,'latin char mode');
// motion kit
ok(spring(0)===0 && Math.abs(spring(3)-1)<0.01,'spring'); ok(Math.abs(snapToBeat(1.0,100)-0.6*Math.round(1/0.6))<1e-9,'snap'); ok(Math.abs(noise1D(3.3))<=1,'noise');
ok(graphemes('আজ').length>=1,'graphemes');
// depth layers w/ gradient mock
const g=mock(); g.createRadialGradient=()=>({addColorStop(){}}); drawDepthLayers(g,1080,1920,2,'#34D399',5); drawVignetteGrain(g,1080,1920,2); ok(true,'depth');
console.log(bad?('FAILED '+bad):'ALL PASS'); console.log(recipePromptBlock().length);
