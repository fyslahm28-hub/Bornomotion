#!/usr/bin/env python3
"""scripts/apply-visual-upgrade.py — applies the Visual Upgrade edits to videoExporter.ts and the SceneItem type.
Run from the repo root:  python3 scripts/apply-visual-upgrade.py
Idempotent (safe to run twice). Stops with a clear message if an anchor is missing."""
import re, sys, pathlib
VE = pathlib.Path('src/utils/videoExporter.ts'); TY = pathlib.Path('src/types/bornomotion.ts')
def die(m): print('FAILED:', m); sys.exit(1)
ve = VE.read_text(encoding='utf8'); ty = TY.read_text(encoding='utf8')

def once(text, old, new, label):
    if new.strip() in text: print('skip (already):', label); return text
    if old not in text: die('anchor not found: ' + label)
    print('ok:', label); return text.replace(old, new, 1)

ve = once(ve, "import { idleDrift } from './motionKit.ts';",
 "import { idleDrift } from './motionKit.ts';\nimport { drawLibraryIcon } from './iconLibrary.ts';\nimport { drawLibraryFx } from './fxLibrary.ts';\nimport { drawSceneBackground, pickBgStyle } from './backgrounds.ts';\nimport { drawSceneImage, preloadSceneImages } from './sceneImages.ts';", 'imports')

ve = once(ve, "  if (!fxName) return;\n  const u = Math.min(W, H) / 1080;\n  const rnd = mulberry32(seed);",
 "  if (!fxName) return;\n  if (drawLibraryFx(ctx, fxName, W, H, t, accent, intensity, seed)) return;\n  const u = Math.min(W, H) / 1080;\n  const rnd = mulberry32(seed);", 'fx hook')

ve = once(ve, "    } else {\n      // Universal vector badge for all 127 catalog elements",
 "    } else if (drawLibraryIcon(ctx, ty, r, e, String(el.text || el.label || ''))) {\n      // drawn by iconLibrary.ts\n    } else {\n      // Universal vector badge for all 127 catalog elements", 'icon hook')

m = re.search(r"  const grad = ctx\.createLinearGradient\(0, 0, width, height\);\n  grad\.addColorStop\(0, bg\);.*?  ctx\.fillStyle = orb;\n  ctx\.fillRect\(0, 0, width, height\);\n", ve, re.S)
if m:
    new_bg = ("  // Visual Upgrade: varied backgrounds + optional scene picture/illustration\n"
              "  drawSceneBackground(ctx, width, height, localTime, bg, accent, pickBgStyle((scene as any).backgroundStyle, sceneIdx, hashStr(scene.id) % 8), sceneIdx);\n"
              "  drawSceneImage(ctx, scene as any, width, height, localTime, dur);\n")
    ve = ve[:m.start()] + new_bg + ve[m.end():]; print('ok: background block')
elif 'drawSceneBackground(ctx, width, height' in ve: print('skip (already): background block')
else: die('background block not found (gradient + orb)')

pat = re.compile(r"  const fontSize = Math\.round\(\s*Math\.min\(W, H\) \* \(hasArabic \? 0\.052 : 0\.066\)( \* \(scene\.fontScale \?\? 1\))?,?\s*\);")
mm = pat.search(ve)
if mm:
    fs = mm.group(1) or ''
    rep = ("  const mainLen = String(scene.onScreenText || scene.title || '').replace(/\\s+/g, ' ').length;\n"
           "  const sizeK = hasArabic ? 0.052 : mainLen <= 14 ? 0.118 : mainLen <= 30 ? 0.092 : mainLen <= 60 ? 0.072 : 0.058;\n"
           "  const fontSize = Math.round(Math.min(W, H) * sizeK" + fs + ");")
    ve = ve[:mm.start()] + rep + ve[mm.end():]; print('ok: bigger text')
elif 'const sizeK' in ve: print('skip (already): bigger text')
else: die('anchor not found: font size line')

ve = once(ve, "  ctx.fillStyle = visual.textColor || '#ECFDF5';\n\n  const mainText = scene.onScreenText || scene.title;",
 "  ctx.fillStyle = visual.textColor || '#ECFDF5';\n  ctx.shadowColor = 'rgba(0,0,0,0.5)';\n  ctx.shadowBlur = 18 * u;\n\n  const mainText = scene.onScreenText || scene.title;", 'text shadow')

ve = once(ve, "  const { width, height } = getAspectDimensions(project.visual.aspectRatio, quality);\n  const fps = project.visual.fps || 30;",
 "  const { width, height } = getAspectDimensions(project.visual.aspectRatio, quality);\n  await preloadSceneImages(project.scenes as any);\n  const fps = project.visual.fps || 30;", 'preload before export')

ve = once(ve, "textY !== null ? H * textY : visual.captionEnabled", "textY !== null ? H * textY : (scene as any).illustrationSvg ? H * 0.6 : visual.captionEnabled", 'text below illustration') if 'textY !== null ? H * textY : visual.captionEnabled' in ve or '(scene as any).illustrationSvg ? H * 0.6' in ve else (print('WARN: textY anchor not found, skipping text-below-illustration') or ve)

OR = pathlib.Path('server/orchestrator.ts')
if OR.exists():
    og = OR.read_text(encoding='utf8')
    og = once(og, "import { recipePromptBlock, enforceRhythm, beatSync } from './sceneRecipes.ts';", "import { recipePromptBlock, enforceRhythm, beatSync } from './sceneRecipes.ts';\nimport { ILLUSTRATION_PROMPT } from './illustrationPrompt.ts';\nimport { sanitizeSvg } from '../src/utils/sceneImages.ts';", 'orchestrator imports')
    og = once(og, "${recipePromptBlock()}", "${recipePromptBlock()}\n${ILLUSTRATION_PROMPT}", 'illustration prompt')
    og = once(og, '      "recipe": "one id from SCENE RECIPES",', '      "recipe": "one id from SCENE RECIPES",\n      "illustrationSvg": "<svg viewBox=\'0 0 100 100\'>…</svg> (optional hero picture of this scene, see ILLUSTRATIONS)",', 'schema line')
    og = once(og, "      ...(s.audioCue ? { audioCue: s.audioCue } : {}),", "      ...(s.audioCue ? { audioCue: s.audioCue } : {}),\n      ...(typeof (s as any).illustrationSvg === 'string' && sanitizeSvg((s as any).illustrationSvg) ? { illustrationSvg: sanitizeSvg((s as any).illustrationSvg) } : {}),", 'scene mapping')
    OR.write_text(og, encoding='utf8')
else: print('WARN: server/orchestrator.ts not found')

SL = pathlib.Path('src/utils/sceneLayout.ts')
if SL.exists():
    sl = SL.read_text(encoding='utf8')
    if 'info ? 0.3 : 0.24' in sl: print('skip (already): bigger icon cap')
    elif 'info ? 0.2 : 0.15' in sl: SL.write_text(sl.replace('info ? 0.2 : 0.15', 'info ? 0.3 : 0.24', 1), encoding='utf8'); print('ok: bigger icon cap')
    else: print('WARN: sceneLayout size cap not found, skipped')
SR = pathlib.Path('server/sceneRecipes.ts')
if SR.exists():
    sr = SR.read_text(encoding='utf8'); n0 = sr
    sr = sr.replace("question_mark', animation: 'overshoot_pop', x: 0.5, y: 0.14, size: 0.12", "question_mark', animation: 'overshoot_pop', x: 0.5, y: 0.15, size: 0.2")
    sr = sr.replace("type: 'counter', animation: 'pop', x: 0.5, y: 0.15, size: 0.15", "type: 'counter', animation: 'pop', x: 0.5, y: 0.2, size: 0.28")
    sr = sr.replace("exclamation_mark', animation: 'stomp_in', x: 0.5, y: 0.14, size: 0.12", "exclamation_mark', animation: 'stomp_in', x: 0.5, y: 0.15, size: 0.2")
    if sr != n0: SR.write_text(sr, encoding='utf8'); print('ok: bigger recipe icons')
    else: print('skip (already or not found): bigger recipe icons')

if 'illustrationSvg' not in ty:
    ty, n = re.subn(r"(export interface SceneItem \{\n)", r"\1  illustrationSvg?: string;\n  imageDataUrl?: string;\n  imagePrompt?: string;\n  backgroundStyle?: string;\n", ty, count=1)
    if not n: die('SceneItem interface not found')
    print('ok: SceneItem fields')
else: print('skip (already): SceneItem fields')
VE.write_text(ve, encoding='utf8'); TY.write_text(ty, encoding='utf8'); print('DONE')
