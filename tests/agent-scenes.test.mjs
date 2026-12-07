// tests/agent-scenes.test.mjs — per-line scenes + real subject visuals.
// চালাও: node --experimental-strip-types tests/agent-scenes.test.mjs
// Proves the 2026-12-07 live failure is fixed in code: a model that packs a
// whole multi-sentence story into ONE scene (one "?" for 45s) is split into
// one scene per sentence, and every scene gets a real picture + element.
import { splitScenesPerLine, enforceOneScenePerLine, buildScriptUnits, checkScriptCoverage } from '../server/scriptMapping.ts';
import { assignSceneVisuals, matchSubject, subjectSvg } from '../server/subjectVisuals.ts';
import { findAdviceMode } from '../server/executionGuard.ts';
import { applyRecipes } from '../server/sceneRecipes.ts';
import { sanitizeSvg } from '../src/utils/sceneImages.ts';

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

// 7. Every subject SVG is valid, short, and sanitizes clean.
for (const key of ['banana', 'mango', 'apple', 'fish', 'bird', 'cat', 'dog', 'child', 'man', 'woman', 'mosque', 'river', 'sea', 'tree', 'flower', 'sun', 'moon', 'star', 'book', 'phone', 'charger', 'car', 'house', 'rain', 'fire', 'heart', 'coin', 'key', 'clock', 'lamp', 'rice', 'school', 'prayer', 'mountain', 'butterfly']) {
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

console.log(bad ? 'FAILED ' + bad : 'ALL PASS');
