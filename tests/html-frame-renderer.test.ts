import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import {
  renderHtmlProject,
  resolveHtmlRenderDimensions,
  shouldUseHtmlRenderer,
  writeHtmlProjectFiles,
} from '../server/htmlFrameRenderer.ts';

const here = path.dirname(fileURLToPath(import.meta.url));

test('resolveHtmlRenderDimensions: full-HD per aspect ratio', () => {
  assert.deepEqual(resolveHtmlRenderDimensions('9:16'), { width: 1080, height: 1920 });
  assert.deepEqual(resolveHtmlRenderDimensions('16:9'), { width: 1920, height: 1080 });
  assert.deepEqual(resolveHtmlRenderDimensions('1:1'), { width: 1080, height: 1080 });
  assert.deepEqual(resolveHtmlRenderDimensions('4:5'), { width: 1080, height: 1350 });
  assert.deepEqual(resolveHtmlRenderDimensions('weird'), { width: 1920, height: 1080 });
});

test('shouldUseHtmlRenderer: only html-css-js projects', () => {
  assert.equal(shouldUseHtmlRenderer({ projectType: 'html-css-js' } as never), true);
  assert.equal(shouldUseHtmlRenderer({ projectType: 'bornomotion-scenes' } as never), false);
  assert.equal(shouldUseHtmlRenderer(undefined), false);
  assert.equal(shouldUseHtmlRenderer(null), false);
});

test('writeHtmlProjectFiles: writes files, rejects traversal, decodes data URLs', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'html-render-test-'));
  try {
    const written = writeHtmlProjectFiles(
      [
        { path: 'index.html', language: 'html', content: '<h1>x</h1>' },
        { path: 'css/styles.css', language: 'css', content: 'h1{}' },
        { path: '../evil.txt', language: 'text', content: 'nope' },
        { path: '/abs.txt', language: 'text', content: 'nope' },
        {
          path: 'img/logo.png',
          language: 'asset',
          content: 'data:image/png;base64,aGk=',
          isBinaryDataUrl: true,
        },
      ] as never,
      dir,
    );
    assert.equal(written.length, 4);
    assert.equal(fs.readFileSync(path.join(dir, 'index.html'), 'utf8'), '<h1>x</h1>');
    assert.equal(fs.readFileSync(path.join(dir, 'css', 'styles.css'), 'utf8'), 'h1{}');
    assert.equal(fs.readFileSync(path.join(dir, 'img', 'logo.png'), 'utf8'), 'hi');
    // An absolute path is contained under the render dir, never written outside it.
    assert.equal(fs.readFileSync(path.join(dir, 'abs.txt'), 'utf8'), 'nope');
    assert.equal(fs.existsSync(path.join(os.tmpdir(), 'evil.txt')), false);
    assert.equal(fs.existsSync(path.join(dir, 'evil.txt')), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('renderHtmlProject: clear error when no Chrome is configured', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'html-render-nochrome-'));
  try {
    fs.writeFileSync(
      path.join(dir, 'index.html'),
      '<html><body><script>window.__bornoDuration=1;window.__bornoSeek=()=>{};</script></body></html>',
    );
    const prevExe = process.env.PUPPETEER_EXECUTABLE_PATH;
    const prevChrome = process.env.CHROME_PATH;
    process.env.PUPPETEER_EXECUTABLE_PATH = path.join(dir, 'no-such-chrome');
    delete process.env.CHROME_PATH;
    try {
      await assert.rejects(
        renderHtmlProject({ dir, out: path.join(dir, 'out.mp4') }),
        /Chrome/,
      );
    } finally {
      if (prevExe === undefined) delete process.env.PUPPETEER_EXECUTABLE_PATH;
      else process.env.PUPPETEER_EXECUTABLE_PATH = prevExe;
      if (prevChrome !== undefined) process.env.CHROME_PATH = prevChrome;
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// --- Eid ad v2 seek timeline (fake-DOM sandbox, capture mode) -------------
// Runs the REAL v2 script (tests/fixtures/eid-ad-v2-script.js, kept in sync
// with ~/workspace/bornomotion-ad-eid-sale-v2.json) with __bornoCapture set,
// then drives window.__bornoSeek(t) and checks what the frames would show.

type StubEl = {
  style: Record<string, string> & { setProperty: (k: string, v: unknown) => void };
  textContent: string;
  width: number;
  height: number;
  getContext: () => unknown;
};

function makeStubEl(isCanvas: boolean, calls: Array<Record<string, unknown>>): StubEl {
  const props: Record<string, string> = {};
  const el = {
    style: {
      setProperty: (k: string, v: unknown) => {
        props[k] = String(v);
      },
    } as StubEl['style'],
    textContent: '',
    width: 0,
    height: 0,
    getContext: () => {
      if (!isCanvas) return null;
      return {
        clearRect: () => {},
        fillRect: (x: number, y: number, w: number, h: number) => {
          calls.push({ x, y, w, h });
        },
        set fillStyle(v: string) {
          calls.push({ fillStyle: v });
        },
      };
    },
  };
  (el.style as unknown as Record<string, unknown>).__props = props;
  return el as StubEl;
}

function runV2Script() {
  const script = fs.readFileSync(
    path.join(here, 'fixtures', 'eid-ad-v2-script.js'),
    'utf8',
  );
  const calls: Array<Record<string, unknown>> = [];
  const els = new Map<string, StubEl>();
  const getEl = (sel: string): StubEl => {
    if (!els.has(sel)) els.set(sel, makeStubEl(sel === '#confetti', calls));
    return els.get(sel)!;
  };
  const sandbox: Record<string, unknown> = {
    document: { querySelector: (sel: string) => getEl(sel) },
    performance: { now: () => 0 },
    requestAnimationFrame: () => 0,
    console,
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  // Capture mode: the script must not start its own rAF clock.
  sandbox.__bornoCapture = true;
  vm.runInContext(script, sandbox);
  const win = sandbox as unknown as {
    __bornoSeek: (t: number) => void;
    __bornoDuration: number;
  };
  assert.equal(typeof win.__bornoSeek, 'function');
  assert.equal(win.__bornoDuration, 12);
  return { win, els, calls };
}

function opacity(els: Map<string, StubEl>, sel: string): number {
  return Number(els.get(sel)?.style.opacity ?? NaN);
}

test('eid ad v2 seek: scenes show at the right times', () => {
  const { win, els } = runV2Script();
  win.__bornoSeek(1);
  assert.equal(opacity(els, '.scene-hook'), 1);
  assert.equal(opacity(els, '.scene-offer'), 0);
  assert.equal(opacity(els, '.scene-cta'), 0);
  win.__bornoSeek(5);
  assert.equal(opacity(els, '.scene-hook'), 0);
  assert.equal(opacity(els, '.scene-offer'), 1);
  assert.equal(opacity(els, '.scene-cta'), 0);
  win.__bornoSeek(10);
  assert.equal(opacity(els, '.scene-hook'), 0);
  assert.equal(opacity(els, '.scene-offer'), 0);
  assert.equal(opacity(els, '.scene-cta'), 1);
});

test('eid ad v2 seek: counter counts ০→৫০ in Bengali digits', () => {
  const { win, els } = runV2Script();
  win.__bornoSeek(4.2);
  assert.equal(els.get('#percent')?.textContent, '০');
  win.__bornoSeek(4.7);
  const mid = els.get('#percent')?.textContent ?? '';
  assert.match(mid, /^[০-৯]+$/);
  assert.ok(Number(mid.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))) > 0);
  win.__bornoSeek(5.2);
  assert.equal(els.get('#percent')?.textContent, '৫০');
  win.__bornoSeek(6);
  assert.equal(els.get('#percent')?.textContent, '৫০');
});

test('eid ad v2 seek: price strike draws 0→full between 3.7s and 4.1s', () => {
  const { win, els } = runV2Script();
  win.__bornoSeek(3.7);
  const props = (els.get('.price-old')?.style as unknown as Record<string, unknown>)
    .__props as Record<string, string>;
  assert.equal(Number(props['--strike']), 0);
  win.__bornoSeek(4.1);
  assert.equal(Number(props['--strike']), 1);
});

test('eid ad v2 seek: confetti is identical across two fresh renders', () => {
  const a = runV2Script();
  a.win.__bornoSeek(5);
  const b = runV2Script();
  b.win.__bornoSeek(5);
  assert.ok(a.calls.length > 0, 'confetti draws in the offer scene');
  assert.deepEqual(a.calls, b.calls);
  const c = runV2Script();
  c.win.__bornoSeek(1);
  assert.equal(c.calls.length, 0, 'no confetti outside the offer scene');
});
