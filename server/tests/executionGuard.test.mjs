// server/tests/executionGuard.test.mjs — চালাও: node --experimental-strip-types server/tests/executionGuard.test.mjs
import { findAdviceMode, guardAdvice } from '../executionGuard.ts';
let bad=0; const ok=(c,m)=>{if(!c){bad++;console.log('FAIL',m)}};
const advice={summary:'তুমি যদি ফানি ভিডিও বানাতে চাও তাহলে তোমার ৩টি বিষয় লাগবে',scenes:[{narration:'প্রথমত একটি মজার বিষয় লাগবে। দ্বিতীয়ত একটি চরিত্র।'}]};
const h=findAdviceMode(advice); console.log(h); ok(h.length>=3,'advice detected');
const en={summary:'To make a funny video, you need three things.',scenes:[{narration:'Please provide the topic.'}]}; ok(findAdviceMode(en).length>=2,'en');
const good={summary:'রিকশাওয়ালা ও GPS-এর মজার তর্কের ৬০ সেকেন্ডের ভিডিও।',scenes:[{narration:'রিকশাওয়ালা বলল, "মামা, GPS বলছে সোজা যান, সামনে তো পুকুর!"',onScreenText:'পুকুর!'},{narration:'তোমার ভাগ্য ভালো, আজ বৃষ্টি হয়নি।'},{narration:'এই গল্পে আপনার চোখে জল আসবে, তবু হাসবেন।'}]};
ok(findAdviceMode(good).length===0,'no false positive: '+findAdviceMode(good));
let n=0; const r=await guardAdvice(async x=>{n++; return x?good:advice;},t=>t,()=>{}); ok(r.retried&&r.result===good&&n===2,'retry flow');
const r2=await guardAdvice(async()=>{n++;return good},t=>t); ok(!r2.retried,'no retry when good');
console.log(bad?'FAILED '+bad:'ALL PASS');
