// tests/agent-scenes.test.mjs — per-line scenes + real subject visuals.
// চালাও: node --experimental-strip-types tests/agent-scenes.test.mjs
// Proves the 2026-12-07 live failure is fixed in code: a model that packs a
// whole multi-sentence story into ONE scene (one "?" for 45s) is split into
// one scene per sentence, and every scene gets a real picture + element.
import { splitScenesPerLine, enforceOneScenePerLine, buildScriptUnits, checkScriptCoverage } from '../server/scriptMapping.ts';
import { assignSceneVisuals, matchSubject, matchAllSubjects, subjectSvg, diversifyAdjacentScenes } from '../server/subjectVisuals.ts';
import { findAdviceMode, guardAdvice, RETRY_NOTE } from '../server/executionGuard.ts';
import { applyRecipes } from '../server/sceneRecipes.ts';
import { sanitizeSvg } from '../src/utils/sceneImages.ts';
import { hydrateBornoSceneProjectIfNeeded, normalizeImportedSceneItem } from '../src/utils/bornoCatalog.ts';

let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } };

const S = (over) => ({
  id: 'sc-1', title: 'Scene 1', durationSec: 45,
  narration: 'রাহাত বলল, "একটা ফানি ভিডিও বানাও!" সহকারী বলল, "ঠিক আছে—কাউকে গোপনে রেকর্ড নয়, আগে সম্মতি!" তারপর মজার বিষয় খুঁজতে সে জিজ্ঞেস করল, "এই বাড়িতে সবচেয়ে জোরে শব্দ কে করেন?" সবাই বাবার দিকে তাকালেন। বাবা হেসে বললেন, "আমার নাকডাকার অভিনয় নিতে পারো—তবে পারিশ্রমিক হিসেবে আগে চার্জার দে!"',
  onScreenText: 'ফানি ভিডিও বানাও!', subtitleText: '', sourceText: '',
  camera: 'zoom_in', visualPrompt: '', backgroundType: 'gradient',
  backgroundColor: '#062018', accentColor: '#34D399', transition: 'fade',
  textAnimation: 'fade_up', elements: [{ type: 'question_mark', animation: 'overshoot_pop', x: 0.5, y: 0.15, size: 0.2 }],
  ...over,
});

// 1. THE live failure: one 5-sentence scene -> five one-sentence scenes.
const split = splitScenesPerLine([S({})], { generatedMode: true });
ok(split.scenes.length === 5, 'split 1 scene into 5, got ' + split.scenes.length);
ok(split.scenes.every((s) => (s.narration.match(/[।.!?…]/g) || []).length <= 1), 'each split scene holds one sentence');
ok(split.scenes[0].narration.startsWith('রাহাত বলল'), 'first sentence first, got: ' + split.scenes[0].narration.slice(0, 20));
ok(split.scenes[4].narration.includes('চার্জার দে'), 'last sentence last');
ok(split.scenes.every((s) => s.durationSec >= 2), 'split durations >= 2s');
ok(new Set(split.scenes.map((s) => s.id)).size === 5, 'split ids distinct');
ok(split.scenes.every((s) => /^sen-line-\d+$/.test(s.sourceUnitId || '')), 'split sourceUnitId set');
ok(split.report.split === 1 && split.report.lines === 5, 'split report ' + JSON.stringify(split.report));
ok(split.addedUnits.length === 5, 'split addedUnits 5');

// 2. SRT mode never splits or invents.
const srtSplit = splitScenesPerLine([S({})], { generatedMode: false });
ok(srtSplit.scenes.length === 1 && srtSplit.report.split === 0, 'SRT mode untouched');

// 3. Single-sentence narration stays one scene.
const one = splitScenesPerLine([S({ narration: 'রাহিম মসজিদ থেকে ফিরছিল।' })], { generatedMode: true });
ok(one.scenes.length === 1, 'one sentence stays one scene');

// 4. enforce: 5 brief units, model returns 2 scenes -> 3 auto-created, coverage complete.
const units = buildScriptUnits({ topic: 'কলা খেল রাহিম। আম খেল করিম। মসজিদে গেল সবাই। নদীতে নৌকা চলল। শিশুটি হাসল।' });
ok(units.length === 5, '5 units from 5 sentences, got ' + units.length);
const two = [
  S({ id: 'sc-1', narration: units[0].text, sourceUnitId: 'sen-1' }),
  S({ id: 'sc-2', narration: units[1].text, sourceUnitId: 'sen-2' }),
];
const enf = enforceOneScenePerLine(two, units, { generatedMode: true });
ok(enf.scenes.length === 5, 'enforce auto-creates missing scenes, got ' + enf.scenes.length);
ok(enf.report.created === 3, 'enforce created 3, got ' + enf.report.created);
ok(enf.report.unmappedAfter.length === 0, 'enforce unmappedAfter empty');
const cov = checkScriptCoverage(units, enf.scenes.map((s) => ({ sceneId: s.id, sourceUnitId: s.sourceUnitId, narration: s.narration, subtitleText: s.subtitleText || '' })));
ok(cov.complete, 'coverage complete after enforce');

// 5b. REGRESSION (caught by the render check): a brief unit that merely
// appears INSIDE a longer invented narration must NOT overwrite the story.
// The topic "একটা ফানি ভিডিও বানাও" sits inside sentence 1 — the whole
// 5-sentence story must survive enforce, word for word.
const topicUnits = buildScriptUnits({ topic: 'একটা ফানি ভিডিও বানাও' });
ok(topicUnits.length === 1, 'topic gives 1 unit');
const keptStory = enforceOneScenePerLine([S({})], topicUnits, { generatedMode: true });
ok(keptStory.scenes.length === 1, 'enforce keeps the 1 story scene, got ' + keptStory.scenes.length);
ok(keptStory.scenes[0].narration.includes('চার্জার দে'), 'story narration NOT overwritten by the unit text');
ok(keptStory.scenes[0].narration.length > 200, 'full story kept, len ' + keptStory.scenes[0].narration.length);
ok(keptStory.report.created === 0, 'no bogus scene auto-created for the topic command');
ok(keptStory.report.unmappedAfter.length === 0, 'topic unit claimed by the story scene');

// 8b. First element is always the subject/neutral accent — a diversifier
// pool pick (check/rect/burst) never stays in the primary slot.
const acc = assignSceneVisuals([
  S({ id: 'sc-1', narration: 'রাহাত কলা খেল।', elements: [{ type: 'check', animation: 'pop', x: 0.5, y: 0.15, size: 0.14 }] }),
  S({ id: 'sc-2', narration: 'সবাই মসজিদে গেল।', elements: [{ type: 'burst', animation: 'pop', x: 0.5, y: 0.15, size: 0.14 }] }),
]);
ok(['sparkle', 'star', 'heart', 'circle'].includes(acc[0].elements[0].type), 'banana scene primary is a neutral accent, got ' + acc[0].elements[0].type);
ok(acc[1].elements[0].type === 'mosque', 'mosque scene primary is mosque, got ' + acc[1].elements[0].type);

// 5. enforce in SRT mode: unmapped cue gets an auto-created scene.
const srtUnits = buildScriptUnits({ srtOrNotes: '1\n00:00:01,000 --> 00:00:04,000\nকলা খেল রাহিম।\n\n2\n00:00:05,000 --> 00:00:08,000\nআম খেল করিম।', topic: 'x' });
ok(srtUnits.length === 2 && srtUnits[0].kind === 'srt', 'SRT units parsed');
const srtEnf = enforceOneScenePerLine([S({ id: 'sc-1', narration: srtUnits[0].text, sourceUnitId: 'srt-1' })], srtUnits, { generatedMode: false });
ok(srtEnf.scenes.length === 2 && srtEnf.report.created === 1, 'SRT enforce creates missing cue scene');

// 6. Subject matching (Bengali + English).
ok(matchSubject('রাহাত কলা খেল।') === 'banana', 'banana bn');
ok(matchSubject('He ate a mango.') === 'mango', 'mango en');
ok(matchSubject('মাগরিবের নামাজ শেষে মসজিদ থেকে ফিরছিল রাহিম।') === 'mosque', 'mosque wins over man');
ok(matchSubject('নদীতে নৌকা চলল।') === 'river', 'river');
ok(matchSubject('শিশুটি হাসল।') === 'child', 'child');
ok(matchSubject('আকাশ নীল।') === null, 'unknown subject -> null');
ok(matchSubject('আমি কলা খেলাম।') === 'banana', 'আম inside আমি must not win over কলা');
ok(matchSubject('Many people walked.') === null, 'man inside many must not match');
ok(matchSubject('ফোনে কল করল রাহাত।') === 'phone', 'কল as its own word still matches phone');

// 6b. Round-2 subject matching: fridge + cake (the live failure), traps.
ok(matchSubject('রাতের ডায়েটে ফ্রিজ খুলতেই কেকটা ফিসফিস করে বলল।') === 'fridge', 'fridge wins over cake in the live cake story');
ok(matchSubject('কেকটা বলল, "আমাকে খেয়ে ফেলো!"') === 'cake', 'cake bn');
ok(matchSubject('He opened the fridge.') === 'fridge', 'fridge en');
ok(matchSubject('রাহাত বাসায় গেল।') === 'house', 'বাসা is home, not bus');
ok(matchSubject('বাস আসলো।') === 'bus', 'bus bn');
ok(matchSubject('রাহাত বলল, "খেলো!"') === null, 'বলল must not match ball (বল is exact-only)');
ok(matchSubject('বলটা গড়িয়ে গেল।') === 'ball', 'ball bn');
ok(matchSubject('গরু মাঠে ঘাস খেল।') === 'cow', 'cow wins over field');
ok(matchSubject('শিক্ষক বই পড়ালেন।') === 'teacher', 'teacher wins over book');
ok(matchSubject('আকাশে মেঘ জমেছে।') === 'cloud', 'cloud bn');
ok(matchSubject('নৌকা চলল।') === 'boat', 'boat bn');
ok(matchSubject('চা খেল রাহিম।') === 'tea', 'tea bn');
ok(matchSubject('চাঁদ উঠেছে।') === 'moon', 'চাঁদ is moon, not tea');

// 7. Every subject SVG is valid, short, and sanitizes clean.
for (const key of ['banana', 'mango', 'apple', 'fish', 'bird', 'cat', 'dog', 'child', 'man', 'woman', 'mosque', 'river', 'sea', 'tree', 'flower', 'sun', 'moon', 'star', 'book', 'phone', 'charger', 'car', 'house', 'rain', 'fire', 'heart', 'coin', 'key', 'clock', 'lamp', 'rice', 'school', 'prayer', 'mountain', 'butterfly', 'fridge', 'cake', 'bread', 'egg', 'milk', 'tea', 'pot', 'stove', 'bed', 'chair', 'table', 'door', 'window', 'fan', 'tv', 'cow', 'goat', 'duck', 'chicken', 'elephant', 'monkey', 'bus', 'train', 'boat', 'bicycle', 'rickshaw', 'airplane', 'cloud', 'garden', 'field', 'market', 'shop', 'gift', 'king', 'teacher', 'farmer', 'ball']) {
  const raw = subjectSvg(key);
  ok(raw.length <= 1800, key + ' svg too long: ' + raw.length);
  ok(sanitizeSvg(raw).length > 0, key + ' svg must survive sanitizeSvg');
  ok(!/<(script|image|text|style)/i.test(raw), key + ' svg uses only flat shapes');
}

// 8. assignSceneVisuals: picture + subject element + rotating backgrounds, no "?" anywhere.
const five = assignSceneVisuals([
  S({ id: 'sc-1', narration: 'রাহাত কলা খেল।', elements: [{ type: 'question_mark', animation: 'pop', x: 0.5, y: 0.15, size: 0.2 }] }),
  S({ id: 'sc-2', narration: 'করিম আম খেল।' }),
  S({ id: 'sc-3', narration: 'সবাই মসজিদে গেল।' }),
  S({ id: 'sc-4', narration: 'নদীতে নৌকা চলল।' }),
  S({ id: 'sc-5', narration: 'শিশুটি হাসল।' }),
]);
ok(five.every((s) => typeof s.illustrationSvg === 'string' && sanitizeSvg(s.illustrationSvg).length > 0), 'every scene has a valid illustrationSvg');
ok(five[0].illustrationSvg.includes('#F7C948'), 'banana scene picture is the banana (yellow crescent)');
ok(five[1].illustrationSvg.includes('#FF9F1C'), 'mango scene picture is the mango');
ok(five[2].elements.some((e) => e.type === 'mosque'), 'mosque scene gets the mosque element');
ok(five.every((s) => Array.isArray(s.elements) && s.elements.length >= 1), 'every scene has >= 1 element');
ok(five.every((s) => !s.elements.some((e) => e.type === 'question_mark')), 'no scene keeps question_mark');
ok(new Set(five.map((s) => s.backgroundStyle)).size === 5, '5 scenes get 5 different background styles: ' + five.map((s) => s.backgroundStyle).join(','));
ok(five.every((s) => s.illustrationSvg !== five[0].illustrationSvg || s.id === 'sc-1'), 'pictures differ per scene');
// Model's own valid SVG is kept, not overwritten.
const kept = assignSceneVisuals([S({ id: 'sc-1', narration: 'কলা খেল।', illustrationSvg: '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="20" fill="#123456"/></svg>' })]);
ok(kept[0].illustrationSvg.includes('#123456'), 'model illustrationSvg kept when valid');

// 9. applyRecipes never overwrites existing elements with the recipe's.
const withEl = applyRecipes([{ id: 'sc-1', recipe: 'hook_question', onScreenText: 'কলা', title: 'কলা', durationSec: 5, elements: [{ type: 'book', animation: 'pop', x: 0.5, y: 0.15, size: 0.14 }] }]);
ok(withEl[0].elements.some((e) => e.type === 'book'), 'recipe keeps existing book element');
ok(!withEl[0].elements.some((e) => e.type === 'question_mark'), 'recipe does not inject question_mark over existing elements');

// 10. Guard: one scene + many sentences is a failure; many scenes is fine.
const oneSceneBad = { summary: 'মজার ভিডিও।', scenes: [{ narration: 'প্রথম কথা। দ্বিতীয় কথা। তৃতীয় কথা। চতুর্থ কথা।' }] };
ok(findAdviceMode(oneSceneBad).includes('single_scene_multi_sentence'), 'guard flags single-scene multi-sentence');
const manyScenesOk = { summary: 'মজার ভিডিও।', scenes: [{ narration: 'প্রথম কথা।' }, { narration: 'দ্বিতীয় কথা।' }, { narration: 'তৃতীয় কথা।' }, { narration: 'চতুর্থ কথা।' }] };
ok(!findAdviceMode(manyScenesOk).includes('single_scene_multi_sentence'), 'guard passes multi-scene');

// 11. sanitizeSvg pins a square intrinsic size (viewBox-only SVG used to decode as 300x150 and stretch 2x tall).
const pinned = sanitizeSvg('<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="10" fill="red"/></svg>');
ok(/width="100" height="100"/.test(pinned), 'sanitizeSvg adds width/height, got: ' + pinned.slice(0, 60));

// 12. ROUND 2 — Guard: a too-short generated story is a failure and retries.
// The live failure: 1 scene, 1 sentence ("...কেকটা ফিসফিস করে বলল...").
// Splitting cannot fix it (1 sentence = 1 scene, correctly) — the guard must
// catch the short story and demand a longer one.
const shortGen = { summary: 'মজার ভিডিও।', scenes: [{ narration: 'রাতের ডায়েটে ফ্রিজ খুলতেই কেকটা ফিসফিস করে বলল, "আমাকে খেয়ে ফেলো, অন্ধকারে আমি ভয় পাই!"' }], generatedMode: true };
ok(findAdviceMode(shortGen).includes('too_short_story'), 'guard flags 1-sentence generated story');
const twoGen = { summary: 'মজার ভিডিও।', scenes: [{ narration: 'প্রথম কথা।' }, { narration: 'দ্বিতীয় কথা।' }], generatedMode: true };
ok(findAdviceMode(twoGen).includes('too_short_story'), 'guard flags 2-scene generated story');
const fiveGen = { summary: 'মজার ভিডিও।', scenes: [{ narration: 'প্রথম কথা।' }, { narration: 'দ্বিতীয় কথা।' }, { narration: 'তৃতীয় কথা।' }, { narration: 'চতুর্থ কথা।' }, { narration: 'পঞ্চম কথা।' }], generatedMode: true };
ok(!findAdviceMode(fiveGen).includes('too_short_story'), 'guard passes 5-sentence generated story');
const shortSrt = { summary: 'মজার ভিডিও।', scenes: [{ narration: 'একটাই লাইন।' }], generatedMode: false };
ok(!findAdviceMode(shortSrt).includes('too_short_story'), 'guard never flags user-supplied script/SRT (generatedMode false)');
const shortNoFlag = { summary: 'মজার ভিডিও।', scenes: [{ narration: 'একটাই লাইন।' }] };
ok(!findAdviceMode(shortNoFlag).includes('too_short_story'), 'guard defaults off when mode unknown (no false positives on old callers)');
ok(/at least 5 sentences/.test(RETRY_NOTE), 'RETRY_NOTE demands a longer story');
// Retry flow: short first, long second -> retried, long kept.
let n12 = 0;
const r12 = await guardAdvice(async (x) => { n12++; return x ? fiveGen : shortGen; }, (t) => t, () => {});
ok(r12.retried && r12.result === fiveGen && n12 === 2, 'guard retries short story once and keeps the long one');

// 13. ROUND 2 — REGRESSION: illustrationSvg survives the save/load round-trip.
// Root cause of the live failure: normalizeImportedSceneItem rebuilt every
// scene from a field list that omitted illustrationSvg/imageDataUrl/
// backgroundStyle, so hydrateBornoSceneProjectIfNeeded stripped the picture
// on every save/load — while the "Initial Save" checkpoint (a raw clone taken
// BEFORE hydration) still had it. The preview then showed only gradient.
const picScene = {
  id: 'sc-1', title: 'কেক', durationSec: 8,
  narration: 'রাতের ডায়েটে ফ্রিজ খুলতেই কেকটা ফিসফিস করে বলল।',
  onScreenText: 'কেক', subtitleText: '', camera: 'zoom_in', visualPrompt: '',
  backgroundType: 'gradient', backgroundColor: '#062018', accentColor: '#34D399',
  transition: 'fade', textAnimation: 'fade_up',
  illustrationSvg: '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="20" fill="#F472B6"/></svg>',
  imageDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
  backgroundStyle: 'grid',
  elements: [{ type: 'sparkle', animation: 'pop', x: 0.5, y: 0.13, size: 0.14 }],
};
const norm = normalizeImportedSceneItem(picScene, 0);
ok(typeof norm.illustrationSvg === 'string' && norm.illustrationSvg.includes('#F472B6'), 'normalize keeps illustrationSvg');
ok(norm.imageDataUrl === 'data:image/png;base64,iVBORw0KGgo=', 'normalize keeps imageDataUrl');
ok(norm.backgroundStyle === 'grid', 'normalize keeps backgroundStyle');
const badSvgScene = { ...picScene, illustrationSvg: 'hello, not an svg at all' };
ok(!normalizeImportedSceneItem(badSvgScene, 0).illustrationSvg, 'normalize drops an unusable illustrationSvg instead of keeping poison');
// Full project round-trip: assign visuals (as the orchestrator does) then
// hydrate (as POST /api/projects + Editor load + export do) — picture stays.
const assigned = assignSceneVisuals([picScene]);
const hydrated = hydrateBornoSceneProjectIfNeeded({ id: 'p1', scenes: assigned });
ok(typeof hydrated.scenes[0].illustrationSvg === 'string' && hydrated.scenes[0].illustrationSvg.includes('#F472B6'), 'illustrationSvg survives assign -> hydrate round-trip');
ok(hydrated.scenes[0].backgroundStyle === assigned[0].backgroundStyle, 'backgroundStyle survives assign -> hydrate round-trip');
// No-subject scene: the model's own illustrationSvg still wins over the
// generic picture — the fallback never replaces a real picture with sparkles.
const unknownKept = assignSceneVisuals([S({ id: 'sc-1', narration: 'আকাশ নীল।', illustrationSvg: '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="20" fill="#123456"/></svg>' })]);
ok(unknownKept[0].illustrationSvg.includes('#123456'), 'unknown subject + model SVG keeps the model picture');

// 14. ROUND 2 — enforce orphan-split: only the first part keeps the picture.
// (Same rule as splitScenesPerLine: one picture on every sentence is as
// wrong as no picture — the rest get their subject picture from
// assignSceneVisuals.)
const orphanPic = S({ id: 'sc-9', narration: 'রাহাত কলা খেল। করিম আম খেল।', illustrationSvg: '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="20" fill="#123456"/></svg>' });
const orphanUnits = buildScriptUnits({ topic: 'একদম অন্য বিষয়' });
const orphanEnf = enforceOneScenePerLine([orphanPic], orphanUnits, { generatedMode: true });
// 3 scenes: the 2 orphan-split parts + 1 auto-created scene for the unit.
ok(orphanEnf.scenes.length === 3, 'orphan + unmapped unit gives 3 scenes, got ' + orphanEnf.scenes.length);
const op1 = orphanEnf.scenes.find((s) => s.narration === 'রাহাত কলা খেল।');
const op2 = orphanEnf.scenes.find((s) => s.narration === 'করিম আম খেল।');
ok(op1 && typeof op1.illustrationSvg === 'string', 'orphan split part 1 keeps the picture');
ok(op2 && !op2.illustrationSvg, 'orphan split part 2 does not copy the picture');

// 15. ROUND 3 — the exact live ending (Foysal's phone video): 3 tasbih/prayer
// scenes with the SAME model title must come out pairwise different —
// picture, headline and background. Otherwise the cut between them is
// invisible and the ending reads as one frozen frame.
const REPEAT_TITLE = 'মন শান্ত থাকুক, সব সহজ হোক আল্লাহ আমাদের সহায় হোন';
const tasbihConcept = 'তাসবিহ হাতে দোয়া, রাতের শান্তি';
const ending = assignSceneVisuals([
  S({ id: 'sc-1', title: REPEAT_TITLE, onScreenText: REPEAT_TITLE, narration: 'সেই ঘুম না আসা রাতটির কথা ভাবুন।', visualConcept: tasbihConcept }),
  S({ id: 'sc-2', title: REPEAT_TITLE, onScreenText: REPEAT_TITLE, narration: 'বিছানায় যাওয়ার আগে আয়াতুল কুরসি পড়ার কথা হাদীসে বর্ণিত আছে, এবং অনেকে এটিকে রাতের আশ্রয় হিসেবে পড়েন।', visualConcept: tasbihConcept }),
  S({ id: 'sc-3', title: REPEAT_TITLE, onScreenText: REPEAT_TITLE, narration: 'হয়তো আজ রাতে চিন্তাগুলো থামবে না, তবু মন শান্ত থাকে।', visualConcept: tasbihConcept }),
]);
ok(ending.length === 3, 'ending stays 3 scenes');
ok(new Set(ending.map((s) => s.illustrationSvg)).size === 3, 'ending pictures pairwise different');
ok(new Set(ending.map((s) => s.title)).size === 3, 'ending titles pairwise different: ' + ending.map((s) => s.title).join(' | '));
ok(new Set(ending.map((s) => s.onScreenText)).size === 3, 'ending headlines pairwise different');
ok(new Set(ending.map((s) => s.backgroundStyle)).size === 3, 'ending backgrounds pairwise different: ' + ending.map((s) => s.backgroundStyle).join(','));
ok(ending[0].illustrationSvg === subjectSvg('prayer'), 'first scene keeps the plain tasbih picture');
ok(ending[1].illustrationSvg === subjectSvg('bed'), 'second scene falls back to its secondary subject (bed)');
ok(ending[2].illustrationSvg.includes('#F7C948') && ending[2].illustrationSvg.includes('<g transform='), 'third scene is a gold, shifted tasbih variant, got: ' + ending[2].illustrationSvg.slice(0, 140));
ok(ending.every((s) => !s.elements.some((e) => e.type === 'question_mark')), 'ending has no question_mark');
ok(ending.every((s) => sanitizeSvg(s.illustrationSvg).length > 0), 'ending pictures all valid');
ok(sanitizeSvg(ending[2].illustrationSvg).includes('#F7C948'), 'variant picture survives sanitizeSvg');
const endingHydrated = hydrateBornoSceneProjectIfNeeded({ id: 'p1', scenes: ending });
ok(endingHydrated.scenes[2].illustrationSvg.includes('#F7C948'), 'variant picture survives hydrate round-trip');
ok(endingHydrated.scenes[1].illustrationSvg === subjectSvg('bed'), 'bed picture survives hydrate round-trip');

// 16. ROUND 3 — pure same-subject chain (no secondary subject anywhere):
// 3 prayer sentences -> plain tasbih, gold variant, teal variant.
const purePrayer = assignSceneVisuals([
  S({ id: 'sc-1', title: 'দোয়ার রাত', onScreenText: 'দোয়ার রাত', narration: 'দোয়া করলে মন শান্ত হয়।', visualConcept: '' }),
  S({ id: 'sc-2', title: 'দোয়ার রাত', onScreenText: 'দোয়ার রাত', narration: 'তাসবিহ পড়তে পড়তে রাত কাটে।', visualConcept: '' }),
  S({ id: 'sc-3', title: 'দোয়ার রাত', onScreenText: 'দোয়ার রাত', narration: 'নামাজের পর মন হালকা লাগে।', visualConcept: '' }),
]);
ok(new Set(purePrayer.map((s) => s.illustrationSvg)).size === 3, 'pure-prayer pictures pairwise different');
ok(purePrayer[0].illustrationSvg === subjectSvg('prayer'), 'pure-prayer first is plain tasbih');
ok(purePrayer[1].illustrationSvg.includes('#F7C948'), 'pure-prayer second is the gold variant');
ok(purePrayer[2].illustrationSvg.includes('#34D399'), 'pure-prayer third is the teal variant, got: ' + purePrayer[2].illustrationSvg.slice(0, 120));
ok(new Set(purePrayer.map((s) => s.title)).size === 3, 'pure-prayer titles pairwise different: ' + purePrayer.map((s) => s.title).join(' | '));
ok(purePrayer.every((s) => !s.elements.some((e) => e.type === 'question_mark')), 'pure-prayer has no question_mark');

// 17. ROUND 3 — matchAllSubjects + the model's own picture is varied, never replaced.
ok(JSON.stringify(matchAllSubjects('বিছানায় যাওয়ার আগে তাসবিহ পড়ল।')) === JSON.stringify(['prayer', 'bed']), 'matchAllSubjects returns rule order: ' + JSON.stringify(matchAllSubjects('বিছানায় যাওয়ার আগে তাসবিহ পড়ল।')));
ok(matchSubject('বিছানায় যাওয়ার আগে তাসবিহ পড়ল।') === 'prayer', 'matchSubject still returns the first (primary) subject');
const modelSvg = '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="20" fill="#123456"/></svg>';
const modelRepeat = assignSceneVisuals([
  S({ id: 'sc-1', title: 'এক', onScreenText: 'এক', narration: 'আকাশ নীল।', illustrationSvg: modelSvg }),
  S({ id: 'sc-2', title: 'এক', onScreenText: 'এক', narration: 'আকাশ নীল।', illustrationSvg: modelSvg }),
]);
ok(modelRepeat[0].illustrationSvg.includes('#123456'), 'model picture kept on first scene');
ok(modelRepeat[1].illustrationSvg.includes('circle cx="50" cy="50" r="20"') && modelRepeat[1].illustrationSvg.includes('<g transform=') && modelRepeat[1].illustrationSvg !== modelRepeat[0].illustrationSvg, 'repeated model picture is varied in-SVG, not replaced by a template');
ok(modelRepeat[0].title !== modelRepeat[1].title, 'repeated model titles rewritten from their sentences');

// 18. ROUND 3 — background insurance + single-scene no-op.
const bgSame = diversifyAdjacentScenes([
  { ...S({ id: 'sc-1', narration: 'কলা খেল।' }), backgroundStyle: 'rays', illustrationSvg: subjectSvg('banana') },
  { ...S({ id: 'sc-2', narration: 'আম খেল।' }), backgroundStyle: 'rays', illustrationSvg: subjectSvg('mango') },
]);
ok(bgSame[0].backgroundStyle !== bgSame[1].backgroundStyle, 'forced background differs: ' + bgSame.map((s) => s.backgroundStyle).join(','));
const single = diversifyAdjacentScenes([{ ...S({ id: 'sc-1', narration: 'কলা খেল।' }), illustrationSvg: subjectSvg('banana') }]);
ok(single.length === 1 && single[0].illustrationSvg === subjectSvg('banana') && single[0].title === 'Scene 1', 'single scene untouched by the post-pass');

console.log(bad ? 'FAILED ' + bad : 'ALL PASS');
