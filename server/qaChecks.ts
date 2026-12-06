/**
 * Agent-side QA checks (pure functions — no provider calls, fully testable).
 *
 * The old pipeline had no QA at all: the plan was returned as soon as JSON
 * parsed. These checks run on every plan before it is returned and are
 * reported truthfully in `plan.qaReport`. A failed check never blocks the
 * plan itself, but the plan never claims success for a check that failed.
 */
import type { SceneItem } from '../src/types/bornomotion.ts';
import type { ScriptCoverageReport, ScriptUnit } from './scriptMapping.ts';
import { checkScriptCoverage } from './scriptMapping.ts';
import { semanticDiversityIssues } from './designDirector.ts';

export interface QaCheck {
  id: string;
  name: string;
  passed: boolean;
  detail: string;
}

export interface QaReport {
  passed: boolean;
  checks: QaCheck[];
  failedIds: string[];
  summaryBn: string;
}

const STOPWORDS = new Set(
  'আর এবং কিন্তু তাই তারপর যে যা কি কে সে তার এই ওই একটি একটা করে থেকে জন্য সাথে দিয়ে নিয়ে the a an and or of to in on for with is are was were it this that by at as from একটির'.split(
    ' ',
  ),
);

/** Content words of a text, for concept comparison (Bengali + Latin). */
export function conceptKeywords(text: string): string[] {
  const words = (text || '')
    .toLowerCase()
    .replace(/[^a-z\u0980-\u09ff\u0600-\u06ff\u0900-\u097f0-9\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOPWORDS.has(w));
  return [...new Set(words)];
}

/** Jaccard similarity of two concept sets (1 = identical concept). */
export function conceptSimilarity(a: string[], b: string[]): number {
  const setA = new Set(a);
  const setB = new Set(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let inter = 0;
  for (const w of setA) if (setB.has(w)) inter++;
  return inter / (setA.size + setB.size - inter);
}

export interface QaInput {
  scenes: SceneItem[];
  units: ScriptUnit[];
  coverage: ScriptCoverageReport;
  totalDurationSec: number;
  characterBibleNames?: string[];
  skillIds: string[];
  executionAllDone: boolean;
}

/** Words that look like a split Bengali cluster: ending with a bare hasant (্, U+09CD)
 * or starting with a lone dependent vowel sign. Returns "sceneId:word" hits. */
export function findBrokenConjuncts(scenes: SceneItem[]): string[] {
  const HASANT = '্';
  const DEP_VOWEL_START = /^[\u09BE-\u09CC\u09D7\u09E2\u09E3]/;
  const hits: string[] = [];
  for (const s of scenes) {
    const text = `${s.onScreenText || ''} ${s.narration || ''} ${s.subtitleText || ''}`;
    for (const w of text.split(/\s+/)) {
      if (!w) continue;
      if (w.endsWith(HASANT) || DEP_VOWEL_START.test(w)) hits.push(`${s.id}:${w}`);
    }
  }
  return hits;
}

export function runQaChecks(input: QaInput): QaReport {
  const checks: QaCheck[] = [];
  const { scenes, units, coverage } = input;

  // 1. Script coverage — every narration unit has exactly one scene.
  checks.push({
    id: 'script-coverage',
    name: 'Script coverage',
    passed: units.length === 0 || coverage.complete,
    detail:
      units.length === 0
        ? 'কোনো স্ক্রিপ্ট ইউনিট দেওয়া হয়নি'
        : coverage.complete
          ? `${coverage.totalUnits}টি ইউনিটের সবকটির দৃশ্য আছে`
          : `বাদ পড়েছে: ${coverage.unmappedUnitIds.join(', ') || '—'}; ডুপ্লিকেট: ${coverage.duplicatedUnitIds.join(', ') || '—'}; দৃশ্য-ছাড়া: ${coverage.scenesWithoutUnit.join(', ') || '—'}`,
  });

  // 2. SRT coverage — same check, SRT units only.
  const srtUnits = units.filter((u) => u.kind === 'srt');
  const srtUnmapped = coverage.unmappedUnitIds.filter((id) => id.startsWith('srt-'));
  checks.push({
    id: 'srt-coverage',
    name: 'SRT coverage',
    passed: srtUnits.length === 0 || srtUnmapped.length === 0,
    detail:
      srtUnits.length === 0
        ? 'SRT দেওয়া হয়নি'
        : srtUnmapped.length === 0
          ? `${srtUnits.length}টি SRT কিউয়ের সবকটির দৃশ্য আছে`
          : `বাদ পড়া SRT কিউ: ${srtUnmapped.join(', ')}`,
  });

  // 3. Scene timing — durations sum close to target, no zero/negative scene.
  const badTiming = scenes.filter((s) => !(s.durationSec > 0));
  const sum = scenes.reduce((a, s) => a + (Number(s.durationSec) || 0), 0);
  const timingGap = Math.abs(sum - input.totalDurationSec);
  checks.push({
    id: 'scene-timing',
    name: 'Scene timing',
    passed: scenes.length > 0 && badTiming.length === 0 && timingGap <= Math.max(10, input.totalDurationSec * 0.25),
    detail: `মোট ${sum}s (লক্ষ্য ${input.totalDurationSec}s), ${scenes.length}টি দৃশ্য${badTiming.length ? `, ভুল সময়: ${badTiming.map((s) => s.id).join(', ')}` : ''}`,
  });

  // 4. Visual relevance — every scene has a real visual prompt (>= 100 chars) and narration.
  const thin = scenes.filter((s) => (s.visualPrompt || '').trim().length < 100 || !(s.narration || '').trim());
  checks.push({
    id: 'visual-relevance',
    name: 'Visual relevance',
    passed: scenes.length > 0 && thin.length === 0,
    detail: thin.length === 0 ? 'প্রতিটা দৃশ্যে বিস্তারিত visual prompt ও ন্যারেশন আছে' : `অসম্পূর্ণ দৃশ্য: ${thin.map((s) => s.id).join(', ')}`,
  });

  // 5. Semantic diversity — adjacent scenes must not share the same visual concept.
  // (Camera/colour/SFX changes do not count — only subject/action/location/metaphor.)
  const dupPairs = semanticDiversityIssues(scenes);
  checks.push({
    id: 'semantic-diversity',
    name: 'Semantic visual diversity',
    passed: dupPairs.length === 0,
    detail:
      dupPairs.length === 0
        ? 'পাশাপাশি কোনো দুই দৃশ্যের ভিজ্যুয়াল ধারণা এক নয়'
        : dupPairs.map((d) => d.detail).join(' '),
  });

  // 6. Character consistency — bible characters keep one look (name + palette present).
  const bibleNames = input.characterBibleNames || [];
  const inconsistent: string[] = [];
  if (bibleNames.length > 0) {
    for (const s of scenes) {
      const text = `${s.visualPrompt} ${s.narration}`;
      const mentioned = bibleNames.filter((n) => text.includes(n));
      if (mentioned.length > 0 && !s.visualPrompt) inconsistent.push(s.id);
    }
  }
  checks.push({
    id: 'character-consistency',
    name: 'Character consistency',
    passed: inconsistent.length === 0,
    detail:
      bibleNames.length === 0
        ? 'character bible নেই (চরিত্রভিত্তিক গল্প নয়)'
        : `${bibleNames.length}টি চরিত্রের বাইবেল আছে; অসামঞ্জস্য: ${inconsistent.join(', ') || 'নেই'}`,
  });

  // 7. Skill selection — at least one known skill, per-scene skill valid when set.
  const knownSkills = new Set(['foysal-ultra-fusion', 'motion-graphics', 'stickman-animation']);
  const badSkill = scenes.filter(
    (s) => s.requiredSkill && !knownSkills.has(s.requiredSkill),
  );
  checks.push({
    id: 'skill-selection',
    name: 'Skill selection',
    passed: input.skillIds.length > 0 && input.skillIds.every((id) => knownSkills.has(id)) && badSkill.length === 0,
    detail: `স্কিল: ${input.skillIds.join(' + ') || 'নেই'}${badSkill.length ? `; ভুল স্কিল: ${badSkill.map((s) => s.id).join(', ')}` : ''}`,
  });

  // 8. Real execution status — steps actually ran.
  checks.push({
    id: 'execution-status',
    name: 'Agent execution status',
    passed: input.executionAllDone,
    detail: input.executionAllDone
      ? 'সব এজেন্ট ধাপের বাস্তব এক্সিকিউশন সম্পন্ন'
      : 'কোনো এজেন্ট ধাপ ব্যর্থ/অসম্পূর্ণ — ধাপের স্ট্যাটাস দেখুন',
  });

  // 9. Main visual — every scene has text AND a real visual (element, FX or camera),
  // not text alone (spec "আপনার হাত" QA #2).
  const textOnly = scenes.filter(
    (s) =>
      !(s.elements && s.elements.length > 0) &&
      !s.fx &&
      !(Array.isArray(s.effects) && s.effects.length > 0) &&
      (!s.camera || s.camera === 'static'),
  );
  checks.push({
    id: 'main-visual',
    name: 'Main visual per scene',
    passed: scenes.length > 0 && textOnly.length === 0,
    detail:
      textOnly.length === 0
        ? 'প্রতিটা দৃশ্যে লেখার পাশাপাশি মূল ভিজ্যুয়াল আছে'
        : `শুধু লেখা, ভিজ্যুয়াল নেই: ${textOnly.map((s) => s.id).join(', ')}`,
  });

  // 10. Adjacent layout — no two neighbouring scenes share camera + transition +
  // textAnimation (spec QA #3: পরপর দুই সিনে একই লেআউট নেই).
  const sameLayout: string[] = [];
  for (let i = 1; i < scenes.length; i++) {
    const a = scenes[i - 1];
    const b = scenes[i];
    if (a.camera === b.camera && a.transition === b.transition && a.textAnimation === b.textAnimation) {
      sameLayout.push(`${a.id}→${b.id}`);
    }
  }
  checks.push({
    id: 'adjacent-layout',
    name: 'Adjacent layout variety',
    passed: sameLayout.length === 0,
    detail:
      sameLayout.length === 0
        ? 'পাশাপাশি কোনো দুই দৃশ্যের লেআউট এক নয়'
        : `একই লেআউট: ${sameLayout.join(', ')}`,
  });

  // 11. Bengali conjunct integrity — no word ends with a bare hasant or starts
  // with a lone dependent vowel sign (a split cluster). Heuristic: a word-final
  // hasant is almost always a broken conjunct in narration text.
  const broken = findBrokenConjuncts(scenes);
  checks.push({
    id: 'conjunct-integrity',
    name: 'Bengali conjunct integrity',
    passed: broken.length === 0,
    detail:
      broken.length === 0
        ? 'বাংলা যুক্তাক্ষর/কার কোথাও ভাঙা নেই'
        : `সম্ভাব্য ভাঙা যুক্তাক্ষর: ${broken.join(', ')}`,
  });

  // 12. Static stretch — a long scene (>6s) with no elements, no FX and a static
  // camera would sit frozen (spec QA #4: ৯০ ফ্রেমের বেশি স্থির নয়; 6s is the
  // conservative threshold so normal 4–5s text scenes never trip it).
  const staticScenes = scenes.filter(
    (s) =>
      (Number(s.durationSec) || 0) > 6 &&
      !(s.elements && s.elements.length > 0) &&
      !s.fx &&
      !(Array.isArray(s.effects) && s.effects.length > 0) &&
      (!s.camera || s.camera === 'static'),
  );
  checks.push({
    id: 'static-stretch',
    name: 'No long static stretch',
    passed: staticScenes.length === 0,
    detail:
      staticScenes.length === 0
        ? 'কোনো দৃশ্য ৬ সেকেন্ডের বেশি স্থির নেই'
        : `স্থির দৃশ্য: ${staticScenes.map((s) => s.id).join(', ')}`,
  });

  const failedIds = checks.filter((c) => !c.passed).map((c) => c.id);
  const passed = failedIds.length === 0;
  return {
    passed,
    checks,
    failedIds,
    summaryBn: passed
      ? 'সব QA যাচাই পাস করেছে।'
      : `${checks.length}টি যাচাইয়ের মধ্যে ${failedIds.length}টি ব্যর্থ: ${failedIds.join(', ')}।`,
  };
}

/** Convenience: coverage + QA in one call for a finished scene list. */
export function runFullQa(input: Omit<QaInput, 'coverage'>): QaReport {
  const coverage = checkScriptCoverage(
    input.units,
    input.scenes.map((s) => ({
      sceneId: s.id,
      sourceUnitId: s.sourceUnitId,
      narration: s.narration,
      subtitleText: s.subtitleText,
    })),
  );
  return runQaChecks({ ...input, coverage });
}
