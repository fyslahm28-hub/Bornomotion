// server/tests/handSpec.test.mjs — "আপনার হাত" spec gap-fill tests.
// Run: node --experimental-strip-types server/tests/handSpec.test.mjs
import * as C from '../../src/utils/bornoCatalog.ts';
import { SFX_SYNTH } from '../../src/utils/audioEngine.ts';
import { EMERALD_GOLD_THEME, SPRING_PRESETS, PALETTES } from '../designDirector.ts';
import { canvasGrid, BN_LINE_HEIGHT } from '../../src/utils/canvasGrid.ts';
import { runFullQa, findBrokenConjuncts } from '../qaChecks.ts';
import { renderSceneFrameToCanvas } from '../../src/utils/videoExporter.ts';

let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } };

// ---- 1. New SFX in catalog + synth + labels ----
for (const s of ['bead', 'air', 'leaf', 'wood', 'hush']) {
  ok(C.SFX_TYPES.includes(s), 'sfx missing ' + s);
  ok(typeof C.SFX_LABELS[s] === 'string', 'sfx label missing ' + s);
  ok(typeof SFX_SYNTH[s] === 'function', 'sfx synth missing ' + s);
  ok(C.normalizeSfxId(s) === s, 'sfx normalize ' + s);
}
ok(typeof SFX_SYNTH.drop === 'function', 'drop synth');
ok(C.normalizeSfxId('drop') === 'drop', 'drop normalize');

// ---- 2. New elements in catalog + labels ----
for (const e of ['hand_open', 'hammer', 'pen', 'sparkle', 'arrow_up', 'ripple_rings']) {
  ok(C.EL_TYPES.includes(e), 'element missing ' + e);
  ok(typeof C.EL_LABELS[e] === 'string', 'element label missing ' + e);
  ok(C.normalizeElementId(e) === e, 'element normalize ' + e);
}
// Existing names now really drawn (not generic badge): hands_dua, book.
for (const e of ['hands_dua', 'book', 'crescent', 'star']) {
  ok(C.EL_TYPES.includes(e), 'element missing ' + e);
}

// ---- 3. New transitions in catalog + labels ----
for (const t of ['ripple_dissolve', 'gold_flash_then_fade', 'slow_crossfade', 'slide_left_fade']) {
  ok(C.TRANSITIONS.includes(t), 'transition missing ' + t);
  ok(typeof C.TRANSITION_LABELS[t] === 'string', 'transition label missing ' + t);
  ok(C.normalizeTransitionId(t) === t, 'transition normalize ' + t);
}

// ---- 4. New text anims in catalog + labels; alias ----
for (const a of ['gradient_shimmer', 'gradient_keyword']) {
  ok(C.TEXT_ANIMS.includes(a), 'text anim missing ' + a);
  ok(typeof C.TEXT_ANIM_LABELS[a] === 'string', 'text anim label missing ' + a);
}
ok(C.normalizeTextAnimId('line_mask_reveal') === 'mask_reveal', 'line_mask_reveal alias');
ok(C.normalizeTextAnimId('gradient_shimmer') === 'gradient_shimmer', 'gradient_shimmer normalize');
ok(C.TEXT_ANIMS.includes('highlight_sweep'), 'highlight_sweep present');
ok(C.TEXT_ANIMS.includes('mask_reveal'), 'mask_reveal present');

// ---- 5. Emerald-gold theme + spring presets + palette pool ----
ok(EMERALD_GOLD_THEME.bg === '#033328' && EMERALD_GOLD_THEME.accent === '#D9A82E', 'theme colors');
ok(/^#[0-9A-Fa-f]{6}$/.test(EMERALD_GOLD_THEME.hero) && /^#[0-9A-Fa-f]{6}$/.test(EMERALD_GOLD_THEME.text), 'theme hex');
ok(typeof EMERALD_GOLD_THEME.singleHeroRule === 'string' && EMERALD_GOLD_THEME.singleHeroRule.length > 0, 'single hero rule');
for (const p of ['snappy', 'smooth', 'bouncy']) {
  ok(SPRING_PRESETS[p] && SPRING_PRESETS[p].damping > 0 && SPRING_PRESETS[p].stiffness > 0, 'spring preset ' + p);
}
ok(PALETTES.default.some(([bg, ac]) => bg === '#033328' && ac === '#D9A82E'), 'emerald-gold in default palette pool');

// ---- 6. Canvas grid helper ----
const g = canvasGrid(1920, 1080);
ok(g.margin === 120 && g.columns === 12, 'grid 1920 margin/columns');
ok(g.titleSafe.left === 96 && g.titleSafe.right === 1824 && g.titleSafe.top === 96 && g.titleSafe.bottom === 984, 'grid title safe area');
ok(g.colCenterX(0) < g.colCenterX(11), 'grid columns increase');
ok(g.centerX === 960 && g.centerY === 540, 'grid centre');
const gp = canvasGrid(608, 1080);
ok(gp.margin === 38 && gp.titleSafe.left === 30, 'grid portrait scales');
ok(BN_LINE_HEIGHT === 1.32, 'bengali line height');

// ---- 7. QA: new checks pass on a good plan, fail on a bad one ----
const goodScenes = [0, 1, 2].map((i) => ({
  id: `sc-${i + 1}`, durationSec: 4,
  onScreenText: `দৃশ্য ${i + 1} লেখা`, narration: `এই দৃশ্যে কথা বলা হচ্ছে ${i + 1}`,
  subtitleText: `এই দৃশ্যে কথা বলা হচ্ছে ${i + 1}`,
  visualPrompt: 'A detailed visual prompt describing the subject, action, location, composition, camera movement and lighting for this scene in full.',
  camera: ['zoom_in', 'pan_left_to_right', 'drift'][i],
  transition: ['fade', 'slide_left', 'dissolve'][i],
  textAnimation: ['word_by_word', 'fade_up', 'mask_reveal'][i],
  elements: [{ type: 'star', x: 0.5, y: 0.2, size: 0.12 }],
  fx: 'stars',
}));
const good = runFullQa({ scenes: goodScenes, units: [], totalDurationSec: 12, skillIds: ['motion-graphics'], executionAllDone: true });
for (const id of ['main-visual', 'adjacent-layout', 'conjunct-integrity', 'static-stretch']) {
  const c = good.checks.find((x) => x.id === id);
  ok(c && c.passed, 'qa good plan ' + id + ' :: ' + (c ? c.detail : 'missing'));
}
const badScenes = [
  { ...goodScenes[0], id: 'sc-1', elements: [], fx: undefined, camera: 'static' },
  { ...goodScenes[1], id: 'sc-2', camera: 'static', transition: 'fade', textAnimation: 'word_by_word', onScreenText: 'ভাঙা স্ কথা' },
  { ...goodScenes[2], id: 'sc-3', durationSec: 7, elements: [], fx: undefined, camera: 'static' },
];
const badQa = runFullQa({ scenes: badScenes, units: [], totalDurationSec: 15, skillIds: ['motion-graphics'], executionAllDone: true });
for (const id of ['main-visual', 'adjacent-layout', 'conjunct-integrity', 'static-stretch']) {
  const c = badQa.checks.find((x) => x.id === id);
  ok(c && !c.passed, 'qa bad plan should fail ' + id);
}
ok(findBrokenConjuncts([{ id: 's1', onScreenText: 'ভাঙা স্ কথা', narration: '', subtitleText: '' }]).length === 1, 'broken conjunct found');
ok(findBrokenConjuncts([{ id: 's1', onScreenText: 'সুন্দর দিন', narration: 'আজকের দিনটি ভালো', subtitleText: '' }]).length === 0, 'clean text passes');

// ---- 8. Render: new elements / anims / transitions / FX do not throw ----
function mockCtx() {
  const grad = { addColorStop() {} };
  return new Proxy({}, {
    get(_t, k) {
      if (k === 'measureText') return () => ({ width: 120 });
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => grad;
      return () => {};
    },
    set() { return true; },
  });
}
const visual = {
  backgroundColor: '#033328', accentColor: '#D9A82E', secondaryGoldColor: '#E5B84B',
  textColor: '#F6FAF8', fontFamily: 'Hind Siliguri', captionEnabled: false,
  endCardEnabled: false, title: 'Test',
};
const renderScenes = [
  { id: 'sc-1', durationSec: 3, title: 'হাত', onScreenText: 'আপনার হাত', narration: 'আপনার হাত', subtitleText: 'আপনার হাত',
    camera: 'zoom_in', transition: 'fade', textAnimation: 'gradient_shimmer', highlightedKeyword: 'হাত',
    elements: [{ type: 'hand_open', x: 0.5, y: 0.3, size: 0.2 }, { type: 'ripple_rings', x: 0.5, y: 0.3, size: 0.2 }], fx: 'stars' },
  { id: 'sc-2', durationSec: 3, title: 'দান', onScreenText: 'উপরের হাত', narration: 'উপরের হাত উত্তম', subtitleText: 'উপরের হাত উত্তম',
    camera: 'drift', transition: 'ripple_dissolve', textAnimation: 'gradient_keyword', highlightedKeyword: 'হাত',
    elements: [{ type: 'hands_dua', x: 0.5, y: 0.3, size: 0.2 }, { type: 'hammer', x: 0.2, y: 0.3, size: 0.12 }], fx: 'ripples' },
  { id: 'sc-3', durationSec: 3, title: 'দুআ', onScreenText: 'আল্লাহর কাছে', narration: 'দুআয় ওঠে', subtitleText: 'দুআয় ওঠে',
    camera: 'pan_left_to_right', transition: 'gold_flash_then_fade', textAnimation: 'line_mask_reveal',
    elements: [{ type: 'book', x: 0.5, y: 0.3, size: 0.15 }, { type: 'pen', x: 0.7, y: 0.3, size: 0.1 }, { type: 'sparkle', x: 0.3, y: 0.2, size: 0.1 }, { type: 'arrow_up', x: 0.5, y: 0.7, size: 0.1 }], fx: 'dust' },
  { id: 'sc-4', durationSec: 3, title: 'শেষ', onScreenText: 'আজ কী করছে', narration: 'আজ কী করছে', subtitleText: 'আজ কী করছে',
    camera: 'slow_mo_push', transition: 'slide_left_fade', textAnimation: 'word_by_word',
    elements: [{ type: 'star', x: 0.5, y: 0.2, size: 0.12 }], fx: 'bokeh' },
  { id: 'sc-5', durationSec: 3, title: 'ধীর', onScreenText: 'ধীরে ধীরে', narration: 'ধীরে ধীরে', subtitleText: 'ধীরে ধীরে',
    camera: 'ken_burns', transition: 'slow_crossfade', textAnimation: 'fade_up',
    elements: [{ type: 'crescent', x: 0.5, y: 0.2, size: 0.12 }], fx: 'stars' },
];
const project = { visual, scenes: renderScenes };
for (const t of [0.2, 1.5, 2.9, 3.5, 6.5, 9.5, 12.5, 14.5]) {
  try {
    renderSceneFrameToCanvas(mockCtx(), project, t, 608, 1080);
  } catch (e) {
    ok(false, 'render threw at t=' + t + ': ' + (e && e.message));
  }
}
console.log(bad ? ('FAILED ' + bad) : 'ALL PASS');
