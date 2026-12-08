import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractBornoSceneJsonAttempt,
  isBornoSceneJsonObject,
  normalizeImportedHtmlCssJsProject,
} from '../src/utils/bornoCatalog.ts';
import {
  buildHtmlCssJsSandboxHtml,
  htmlCssJsTotalDurationSec,
  isHtmlCssJsProjectJsonObject,
  normalizeHtmlCssJsProjectFiles,
  parseHtmlCssJsProjectJsonText,
  resolveHtmlCssJsEntryFile,
} from '../src/utils/htmlCssJsRunner.ts';
import {
  bundleProjectForSandbox,
  detectProjectStructure,
  parseRawPastedCodeToFiles,
} from '../server/codeEngine.ts';

// Compact fixtures mirroring the two real example envelopes
// (proj-motion-001 intro: 1 scene x 10s, 16:9; proj-ad-eid-sale-001 ad:
// 3 scenes 3s/5s/4s, 9:16). The real files are verified separately through
// the same code path in local headless verification — never read from disk
// here, so the test stays self-contained in CI.
const INTRO_ENVELOPE = {
  id: 'proj-motion-001',
  name: 'Code-to-Video Motion Graphics Intro',
  projectType: 'html-css-js',
  entryFile: 'index.html',
  visual: {
    title: 'BornoMotion — Code to Video',
    aspectRatio: '16:9',
    fps: 30,
    backgroundColor: '#06140F',
    fontFamily: 'Anek Bangla',
  },
  audio: { narrationProvider: 'none', musicStyle: 'ambient-pad', autoSfx: false },
  scenes: [
    {
      id: 'scene-1',
      title: 'Motion Graphics Intro (code-driven)',
      durationSec: 10,
      narration: '',
      onScreenText: 'BornoMotion',
      subtitleText: '',
      transition: 'fade',
      textAnimation: 'soft-slide-up',
    },
  ],
  files: [
    {
      path: 'index.html',
      language: 'html',
      content:
        "<!DOCTYPE html><html><head><link rel=\"stylesheet\" href=\"styles.css\" /></head><body><div class=\"stage\"><h1 class=\"title\">BornoMotion</h1><p class=\"subtitle\">কোড থেকে ভিডিও — এক ক্লিকে</p></div><script src=\"script.js\"></script></body></html>",
    },
    {
      path: 'styles.css',
      language: 'css',
      content:
        '.title { animation: letterIn 0.5s ease forwards; } @keyframes letterIn { to { opacity: 1; } }',
    },
    {
      path: 'script.js',
      language: 'javascript',
      content: 'const canvas = document.createElement("canvas"); document.body.appendChild(canvas);',
    },
  ],
};

const AD_ENVELOPE = {
  id: 'proj-ad-eid-sale-001',
  name: 'Eid Special Sale Ad — 50% Off',
  projectType: 'html-css-js',
  entryFile: 'index.html',
  visual: { title: 'Eid Special Sale — 50% Off', aspectRatio: '9:16', fps: 30 },
  audio: { narrationProvider: 'none', musicStyle: 'cinematic-drone', autoSfx: false },
  scenes: [
    { id: 'scene-hook', title: 'Hook', durationSec: 3, onScreenText: 'ঈদ মোবারক!', subtitleText: '' },
    { id: 'scene-offer', title: 'Offer', durationSec: 5, onScreenText: '৫০% পর্যন্ত ছাড়!', subtitleText: '' },
    { id: 'scene-cta', title: 'CTA', durationSec: 4, onScreenText: 'এখনই অর্ডার করুন', subtitleText: '' },
  ],
  files: [
    {
      path: 'index.html',
      language: 'html',
      content:
        '<!DOCTYPE html><html><head><link rel="stylesheet" href="styles.css" /></head><body><section class="scene-hook">ঈদ মোবারক!</section><section class="scene-offer"><span id="percent">0</span>% ছাড়</section><section class="scene-cta"><button>এখনই অর্ডার করুন</button></section><script src="script.js"></script></body></html>',
    },
    { path: 'styles.css', language: 'css', content: '.scene-hook { animation: popIn 0.6s ease forwards; }' },
    {
      path: 'script.js',
      language: 'javascript',
      content: 'setTimeout(() => { document.getElementById("percent").textContent = "50"; }, 4200);',
    },
  ],
};

const SCENE_JSON = {
  projectType: 'bornomotion-scenes',
  title: 'বিড়াল মিনির গল্প',
  scenes: [
    { id: 'scene-1', title: 'মিনির সকাল', durationSec: 3.5, narration: 'সকালে মিনি উঠল।', onScreenText: 'ঘুম ভাঙল', subtitleText: 'সকালে ছোট্ট বিড়াল মিনি ঘুম থেকে উঠল।' },
    { id: 'scene-2', title: 'দুধের বাটি', durationSec: 3.5, narration: 'মিনি লাফ দিল।', onScreenText: 'খুশির লাফ', subtitleText: 'মিনি দুধের বাটি দেখে খুশিতে লাফ দিল।' },
  ],
};

test('isHtmlCssJsProjectJsonObject: envelopes detected, scene JSON rejected', () => {
  assert.equal(isHtmlCssJsProjectJsonObject(INTRO_ENVELOPE), true);
  assert.equal(isHtmlCssJsProjectJsonObject(AD_ENVELOPE), true);
  assert.equal(isHtmlCssJsProjectJsonObject(SCENE_JSON), false);
  assert.equal(isHtmlCssJsProjectJsonObject({}), false);
  assert.equal(isHtmlCssJsProjectJsonObject({ projectType: 'html-css-js' }), false);
  assert.equal(
    isHtmlCssJsProjectJsonObject({ projectType: 'html-css-js', files: [{ path: 'notes.txt', content: 'x' }] }),
    false,
  );
  assert.equal(isBornoSceneJsonObject(INTRO_ENVELOPE), false);
  assert.equal(isBornoSceneJsonObject(SCENE_JSON), true);
});

test('parseHtmlCssJsProjectJsonText: raw and fenced JSON, null otherwise', () => {
  assert.equal(parseHtmlCssJsProjectJsonText(JSON.stringify(INTRO_ENVELOPE))?.id, 'proj-motion-001');
  assert.equal(
    parseHtmlCssJsProjectJsonText('```json\n' + JSON.stringify(AD_ENVELOPE) + '\n```')?.id,
    'proj-ad-eid-sale-001',
  );
  assert.equal(parseHtmlCssJsProjectJsonText(JSON.stringify(SCENE_JSON)), null);
  assert.equal(parseHtmlCssJsProjectJsonText('{not json'), null);
  assert.equal(parseHtmlCssJsProjectJsonText(''), null);
});

test('extractBornoSceneJsonAttempt: html-css-js envelopes are not scene attempts', () => {
  const intro = extractBornoSceneJsonAttempt(JSON.stringify(INTRO_ENVELOPE));
  assert.equal(intro.isSceneJsonAttempt, false);
  assert.equal(intro.errorBn, undefined);
  assert.equal(intro.parsed?.id, 'proj-motion-001');
  const scene = extractBornoSceneJsonAttempt(JSON.stringify(SCENE_JSON));
  assert.equal(scene.isSceneJsonAttempt, true);
  assert.equal(scene.errorBn, undefined);
});

test('normalizeImportedHtmlCssJsProject: intro keeps files, entry, scenes, duration', () => {
  const proj = normalizeImportedHtmlCssJsProject(INTRO_ENVELOPE as any, { sourceType: 'paste' });
  assert.equal(proj.projectType, 'html-css-js');
  assert.equal(proj.entryFile, 'index.html');
  assert.equal(proj.name, 'Code-to-Video Motion Graphics Intro');
  assert.deepEqual(
    proj.files.map((f) => f.path),
    ['index.html', 'styles.css', 'script.js'],
  );
  assert.equal(proj.files.some((f) => f.path === 'project.json'), false);
  assert.equal(proj.scenes.length, 1);
  assert.equal(proj.scenes[0].durationSec, 10);
  assert.equal(htmlCssJsTotalDurationSec(proj.scenes), 10);
  assert.equal(proj.visual.aspectRatio, '16:9');
  assert.equal(proj.visual.fps, 30);
  assert.equal(proj.checkpoints[0].snapshot.projectType, 'html-css-js');
});

test('normalizeImportedHtmlCssJsProject: ad keeps 3 scenes totalling 12s, 9:16', () => {
  const proj = normalizeImportedHtmlCssJsProject(AD_ENVELOPE as any, { sourceType: 'paste' });
  assert.equal(proj.projectType, 'html-css-js');
  assert.equal(proj.scenes.length, 3);
  assert.equal(htmlCssJsTotalDurationSec(proj.scenes), 12);
  assert.equal(proj.visual.aspectRatio, '9:16');
  assert.deepEqual(
    proj.scenes.map((s) => s.onScreenText),
    ['ঈদ মোবারক!', '৫০% পর্যন্ত ছাড়!', 'এখনই অর্ডার করুন'],
  );
});

test('resolveHtmlCssJsEntryFile: entryFile, index.html, first html, first file fallbacks', () => {
  const files = normalizeHtmlCssJsProjectFiles(INTRO_ENVELOPE.files);
  assert.equal(resolveHtmlCssJsEntryFile(INTRO_ENVELOPE as any, files), 'index.html');
  assert.equal(resolveHtmlCssJsEntryFile({ entryFile: 'missing.html' }, files), 'index.html');
  assert.equal(resolveHtmlCssJsEntryFile({}, files), 'index.html');
  const noIndex = normalizeHtmlCssJsProjectFiles([
    { path: 'styles.css', content: 'x' },
    { path: 'page.html', content: '<html/>' },
  ]);
  assert.equal(resolveHtmlCssJsEntryFile({}, noIndex), 'page.html');
  const jsOnly = normalizeHtmlCssJsProjectFiles([{ path: 'sketch.js', content: 'x' }]);
  assert.equal(resolveHtmlCssJsEntryFile({}, jsOnly), 'sketch.js');
  assert.equal(resolveHtmlCssJsEntryFile({}, []), 'index.html');
  assert.equal(htmlCssJsTotalDurationSec([]), 8);
});

test('buildHtmlCssJsSandboxHtml: inlines local CSS/JS, no external refs, bridge duration', () => {
  const files = normalizeHtmlCssJsProjectFiles(INTRO_ENVELOPE.files);
  const html = buildHtmlCssJsSandboxHtml(files, 'index.html', 10);
  assert.ok(html.includes('@keyframes letterIn'), 'CSS inlined');
  assert.ok(html.includes('document.createElement("canvas")'), 'JS inlined');
  assert.ok(!html.includes('href="styles.css"'), 'no external CSS ref remains');
  assert.ok(!html.includes('src="script.js"'), 'no external JS ref remains');
  assert.ok(html.includes('const totalDur = 10'), 'bridge carries the 10s timeline');
  assert.ok(html.includes("source: 'bornomotion-sandbox'"), 'bridge posts ticks');
  assert.ok(html.includes('BornoMotion'), 'entry HTML content present');
});

test('parseRawPastedCodeToFiles: envelopes yield code files, scene JSON yields project.json', () => {
  const introFiles = parseRawPastedCodeToFiles(JSON.stringify(INTRO_ENVELOPE));
  assert.deepEqual(
    introFiles.map((f) => f.path),
    ['index.html', 'styles.css', 'script.js'],
  );
  const adFiles = parseRawPastedCodeToFiles(JSON.stringify(AD_ENVELOPE));
  assert.equal(adFiles.length, 3);
  const sceneFiles = parseRawPastedCodeToFiles(JSON.stringify(SCENE_JSON));
  assert.deepEqual(
    sceneFiles.map((f) => f.path),
    ['project.json'],
  );
});

test('detectProjectStructure: code files are html-css-js, scene JSON unchanged', () => {
  const introFiles = parseRawPastedCodeToFiles(JSON.stringify(INTRO_ENVELOPE));
  const intro = detectProjectStructure(introFiles);
  assert.equal(intro.projectType, 'html-css-js');
  assert.equal(intro.entryFile, 'index.html');
  const sceneFiles = parseRawPastedCodeToFiles(JSON.stringify(SCENE_JSON));
  const scene = detectProjectStructure(sceneFiles);
  assert.equal(scene.projectType, 'bornomotion-scenes');
  assert.equal(scene.entryFile, 'project.json');
});

test('bundleProjectForSandbox: intro bundles as html-css-js, 10s, 16:9', async () => {
  const files = parseRawPastedCodeToFiles(JSON.stringify(INTRO_ENVELOPE));
  // Files alone carry no timeline — the import route passes the envelope's
  // scene sum as preferredDurationSec (mirrored here).
  const bundle = await bundleProjectForSandbox({ files, preferredDurationSec: 10 });
  assert.equal(bundle.ok, true);
  assert.equal(bundle.projectType, 'html-css-js');
  assert.equal(bundle.entryFile, 'index.html');
  assert.equal(bundle.durationSec, 10);
  assert.equal(bundle.width, 1280);
  assert.equal(bundle.height, 720);
  assert.ok(bundle.sandboxHtml.includes('BornoMotion'));
  assert.ok(bundle.sandboxHtml.includes('const totalDur = 10'));
});

test('bundleProjectForSandbox: ad bundles as html-css-js, 12s, 9:16', async () => {
  const files = parseRawPastedCodeToFiles(JSON.stringify(AD_ENVELOPE));
  const bundle = await bundleProjectForSandbox({
    files,
    preferredDurationSec: 12,
    preferredWidth: 720,
    preferredHeight: 1280,
  });
  assert.equal(bundle.ok, true);
  assert.equal(bundle.projectType, 'html-css-js');
  assert.equal(bundle.durationSec, 12);
  assert.equal(bundle.width, 720);
  assert.equal(bundle.height, 1280);
  assert.ok(bundle.sandboxHtml.includes('ঈদ মোবারক!'));
  assert.ok(bundle.sandboxHtml.includes('const totalDur = 12'));
});

test('bundleProjectForSandbox: zip-style set with project.json envelope expands to code files', async () => {
  const files = [
    { path: 'project.json', content: JSON.stringify(AD_ENVELOPE), language: 'json' as const },
  ];
  const bundle = await bundleProjectForSandbox({ files });
  assert.equal(bundle.ok, true);
  assert.equal(bundle.projectType, 'html-css-js');
  assert.equal(bundle.entryFile, 'index.html');
  assert.equal(bundle.durationSec, 12);
  assert.ok(bundle.sandboxHtml.includes('এখনই অর্ডার করুন'));
});

test('bundleProjectForSandbox: scene JSON still bundles as bornomotion-scenes', async () => {
  const files = parseRawPastedCodeToFiles(JSON.stringify(SCENE_JSON));
  const bundle = await bundleProjectForSandbox({ files });
  assert.equal(bundle.ok, true);
  assert.equal(bundle.projectType, 'bornomotion-scenes');
  assert.equal(bundle.durationSec, 7);
});
