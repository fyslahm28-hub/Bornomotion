#!/usr/bin/env python3
"""scripts/apply-permanent-fixes.py — idempotent; run from repo root: python3 scripts/apply-permanent-fixes.py
Wires qualityGate / sceneArtist / genericPictures into the pipeline, adds tests + CI. Prints OK/SKIP/WARN per step."""
import json, os, re, sys
ROOT = os.getcwd()
warn = 0
def rd(p):
    with open(os.path.join(ROOT, p), encoding='utf-8') as f: return f.read()
def wr(p, s):
    with open(os.path.join(ROOT, p), 'w', encoding='utf-8') as f: f.write(s)
def patch(path, marker, old, new, label, count=1):
    global warn
    if not os.path.exists(os.path.join(ROOT, path)):
        print(f'WARN {label}: {path} missing'); warn += 1; return
    s = rd(path)
    if marker in s: print(f'SKIP {label} (already applied)'); return
    if s.count(old) < 1:
        print(f'WARN {label}: anchor not found in {path} — apply by hand'); warn += 1; return
    wr(path, s.replace(old, new, count)); print(f'OK   {label}')

# 1 subjectVisuals: varied generic pictures + keep recipe elements
patch('server/subjectVisuals.ts', 'pickGenericSvg',
      "// server/subjectVisuals.ts", "import { pickGenericSvg } from './genericPictures.ts';\n// server/subjectVisuals.ts", 'subjectVisuals import')
patch('server/subjectVisuals.ts', 'pickGenericSvg(i, hay)',
      "      s.illustrationSvg = GENERIC_SVG;\n    }\n    s.backgroundStyle",
      "      s.illustrationSvg = pickGenericSvg(i, hay);\n    }\n    s.backgroundStyle", 'varied generic picture')
patch('server/subjectVisuals.ts', 'hasRealElements',
      "    s.elements = assignElements(s.elements, subject, i);",
      """    // hasRealElements: a recipe scene keeps its real elements (counter/checklist/VS); a lone '?' placeholder is still replaced.
    const hasRealElements = !!(s as any).recipe && Array.isArray(s.elements) && s.elements.some((e: any) => e && typeof e.type === 'string' && !PLACEHOLDERS.has(e.type));
    if (!hasRealElements) s.elements = assignElements(s.elements, subject, i);""", 'keep real recipe elements')

# 2 videoExporter: no double text (caption == on-screen text)
patch('src/utils/videoExporter.ts', 'captionDuplicatesOnScreen',
      "  if (!cleanText) return;\n\n  const u = Math.min(W, H) / 1080;",
      """  if (!cleanText) return;
  // captionDuplicatesOnScreen: the same words must not be shown twice (big title + caption).
  {
    const norm = (t: string) => t.toLowerCase().replace(/[^\\p{L}\\p{N}\\s]/gu, ' ').split(/\\s+/).filter(Boolean);
    const on = new Set(norm(scene.onScreenText || ''));
    const cw = norm(cleanText);
    if (on.size > 0 && cw.length > 0 && cw.filter((w) => on.has(w)).length / cw.length >= 0.8) return;
  }

  const u = Math.min(W, H) / 1080;""", 'caption de-dup')

# 3 orchestrator
patch('server/orchestrator.ts', "from './sceneArtist.ts'",
      "import { assignSceneVisuals } from './subjectVisuals.ts';",
      "import { assignSceneVisuals } from './subjectVisuals.ts';\nimport { paintScenes } from './sceneArtist.ts';\nimport { scoreScenes } from './qualityGate.ts';", 'orchestrator imports')
patch('server/orchestrator.ts', 'paintScenes(scenes',
      "  scenes = assignSceneVisuals(scenes);\n",
      """  scenes = assignSceneVisuals(scenes);

  // Stage 2: one small focused model call per scene draws a picture of what the
  // line says (artSource:'ai'); any failure keeps the deterministic template.
  if (process.env.BORNO_AI_ART !== '0') {
    try {
      scenes = await paintScenes(scenes as any, {
        concurrency: 2,
        maxScenes: 8,
        call: async ({ system, prompt }) =>
          (await executeAgentAIRequest({
            agentRole: 'qa',
            requiredCapabilities: ['text'],
            systemInstruction: system,
            prompt,
            jsonMode: false,
            preferredProviderId: params.providerId,
            preferredModelId: params.modelId,
          })).text,
      }) as any;
    } catch (e) {
      console.warn('[sceneArtist] skipped:', (e as Error)?.message);
    }
  }
""", 'orchestrator paintScenes')
patch('server/orchestrator.ts', 'const qualityReport',
      "  const planExecutionId = newExecutionId();",
      "  const qualityReport = scoreScenes(scenes as any, { scriptUnits: scriptUnits.length, summary: parsed.summary, skillReason: parsed.skillReason });\n  const planExecutionId = newExecutionId();", 'orchestrator qualityReport')
patch('server/orchestrator.ts', '      qualityReport,',
      "      scriptCoverage,\n", "      scriptCoverage,\n      qualityReport,\n", 'plan.qualityReport')
patch('src/types/bornomotion.ts', 'qualityReport?: unknown',
      "  /** Script-to-scene coverage (server/scriptMapping.ts). */",
      "  /** Deterministic quality score (server/qualityGate.ts). */\n  qualityReport?: unknown;\n  /** Script-to-scene coverage (server/scriptMapping.ts). */", 'type field')

# 4 package.json test script
pj = json.loads(rd('package.json'))
if pj['scripts'].get('test') == 'node scripts/run-tests.mjs': print('SKIP package.json test')
else:
    pj['scripts']['test'] = 'node scripts/run-tests.mjs'; wr('package.json', json.dumps(pj, indent=2, ensure_ascii=False) + '\n'); print('OK   package.json test script')

# 5 ci.yml unit-test step
patch('.github/workflows/ci.yml', 'Unit tests',
      "      - name: TypeScript typecheck\n        run: npm run lint\n",
      "      - name: TypeScript typecheck\n        run: npm run lint\n\n      - name: Unit tests\n        # these older tests were not run in CI before; remove them from SKIP_TESTS once you confirm they pass\n        env:\n          SKIP_TESTS: handSpec,agent-intelligence,app-release-persist-smoke,provider-display,provider-persist-smoke\n        run: npm test\n", 'ci unit tests')

print('\nDONE' + (f' with {warn} WARN' if warn else ' — all steps applied'))
print('Next: npm run lint && npm test, then commit. Workflows visual-qa.yml / agent-eval.yml are separate files.')
sys.exit(1 if warn else 0)
