// scripts/agentEval.ts — LIVE check of the real agent with a real API key. Run: npx tsx scripts/agentEval.ts
// Writes agent-eval/report.md + report.json and exits 1 if the average quality score < 70 or any run collapses.
import fs from 'node:fs';
import { runMasterOrchestratorPlan } from '../server/orchestrator.ts';
import { scoreScenes } from '../server/qualityGate.ts';

const PROMPTS: Array<{ topic: string; language: 'Bengali' | 'English' }> = [
  { topic: 'বাংলায় ৬০ সেকেন্ডের একটি বাস্তব জীবনের পরিস্থিতিভিত্তিক ফানি ভিডিও বানাও।', language: 'Bengali' },
  { topic: 'একটি ঐতিহাসিক ঘটনা নিয়ে ৯০ সেকেন্ডের তথ্যভিত্তিক ডকুমেন্টারি তৈরি করো।', language: 'Bengali' },
  { topic: 'সাধারণ মানুষের জন্য একটি জটিল বিষয় সহজ ভাষায় বুঝিয়ে ৬০ সেকেন্ডের ভিডিও তৈরি করো।', language: 'Bengali' },
  { topic: 'পরিবারের সম্পর্ক নিয়ে একটি আবেগপূর্ণ ছোট গল্প তৈরি করো।', language: 'Bengali' },
  { topic: 'একটা ফানি ভিডিও বানাও', language: 'Bengali' },
  { topic: 'মোশন গ্রাফিক্সে কফির উপকারিতা', language: 'Bengali' },
  { topic: 'Make a 60-second funny video about a man arguing with his GPS.', language: 'English' },
  { topic: 'Explain in 60 seconds how vaccines work, for ordinary people.', language: 'English' },
];

const rows: any[] = [];
for (const p of PROMPTS) {
  const t0 = Date.now();
  try {
    const r: any = await runMasterOrchestratorPlan({ topic: p.topic, duration: '60s', aspectRatio: '9:16', language: p.language, theme: 'Auto' } as any);
    const scenes = r.plan.proposedScenes || [];
    const q = r.plan.qualityReport || scoreScenes(scenes, { summary: r.plan.summary, skillReason: r.plan.skillReason });
    rows.push({ topic: p.topic, ok: true, ms: Date.now() - t0, provider: r.providerName, model: r.modelId, score: q.score, grade: q.grade, issues: q.issues.map((i: any) => i.code), scenes: scenes.length, firstLine: scenes[0]?.narration, summary: r.plan.summary });
  } catch (e: any) { rows.push({ topic: p.topic, ok: false, ms: Date.now() - t0, error: String(e?.message || e).slice(0, 300), score: 0 }); }
  console.log(rows[rows.length - 1].ok ? `score ${rows[rows.length - 1].score} (${rows[rows.length - 1].scenes} scenes) — ${p.topic.slice(0, 40)}` : `ERROR ${rows[rows.length - 1].error}`);
}
const avg = rows.reduce((a, r) => a + r.score, 0) / rows.length;
fs.mkdirSync('agent-eval', { recursive: true });
fs.writeFileSync('agent-eval/report.json', JSON.stringify(rows, null, 2));
fs.writeFileSync('agent-eval/report.md', `# Agent eval\n\nAverage score: **${avg.toFixed(1)}**\n\n| # | topic | scenes | score | issues | first line |\n|---|---|---|---|---|---|\n` + rows.map((r, i) => `| ${i + 1} | ${r.topic.slice(0, 45)} | ${r.scenes ?? '-'} | ${r.score} | ${(r.issues || [r.error || '']).join(', ')} | ${(r.firstLine || '').slice(0, 60)} |`).join('\n') + '\n');
console.log(`AVERAGE ${avg.toFixed(1)}`);
process.exit(avg < 70 || rows.some((r) => !r.ok) ? 1 : 0);
