// server/scripts/scriptEval.ts  — run: npx tsx server/scripts/scriptEval.ts
// Needs a real API key. Match return shape and params to your repo.
import { runMasterOrchestratorPlan } from '../orchestrator.ts';
import { lintScript, detectGenre } from '../scriptEngine.ts';

const PROMPTS = [
  'বাংলায় ৬০ সেকেন্ডের একটি বাস্তব জীবনের পরিস্থিতিভিত্তিক ফানি ভিডিও বানাও।',
  'একটি ঐতিহাসিক ঘটনা নিয়ে ৯০ সেকেন্ডের তথ্যভিত্তিক ডকুমেন্টারি তৈরি করো।',
  'সাধারণ মানুষের জন্য একটি জটিল বিষয় সহজ ভাষায় বুঝিয়ে ৬০ সেকেন্ডের ভিডিও তৈরি করো।',
  'পরিবারের সম্পর্ক নিয়ে একটি আবেগপূর্ণ ছোট গল্প তৈরি করো।',
  'একটি রহস্যময় ঘটনার ওপর ছোট ভিডিও তৈরি করো।',
  'একটি নির্দিষ্ট পণ্যের জন্য দর্শকের সমস্যাভিত্তিক প্রচারণামূলক ভিডিও তৈরি করো।',
  'Make a 60-second funny video about a man arguing with his GPS.',
  'Explain in 60 seconds how vaccines work, for ordinary people.',
];

for (const topic of PROMPTS) {
  const plan: any = await runMasterOrchestratorPlan({ topic } as any);
  const scenes = plan.proposedScenes || [];
  console.log('\n=====', topic, '\ngenre:', detectGenre(topic));
  scenes.forEach((s: any, i: number) => console.log(`#${i + 1}`, s.narration));
  console.log('lint:', lintScript(scenes, detectGenre(topic)).map((l) => l.code));
  console.log('review:', JSON.stringify(plan.scriptReview));
}
// Pass condition: lint empty + review.approved=true; and read as a human — is it really funny/informative/emotional?
