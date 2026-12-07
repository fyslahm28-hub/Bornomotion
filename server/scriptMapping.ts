/**
 * Script-to-scene mapping (pure functions, no provider calls).
 *
 * The orchestrator used to only COUNT SRT cues for duration and then trust
 * the model to "never drop lines". Nothing enforced per-cue / per-sentence
 * coverage, so narration could silently disappear from the scene plan.
 *
 * This module gives the pipeline deterministic script units:
 *  - SRT input  -> one unit per subtitle cue (with start/end timing)
 *  - plain text -> one unit per complete sentence
 * plus a coverage check that reports exactly which units have no scene,
 * which scenes map to nothing, and which units were duplicated.
 */
export interface SrtCue {
  index: number;
  startSec: number;
  endSec: number;
  text: string;
}

export type ScriptUnitKind = 'srt' | 'sentence';

export interface ScriptUnit {
  /** Stable id: "srt-1" / "sen-1" — scenes reference it via SceneItem.sourceUnitId. */
  id: string;
  kind: ScriptUnitKind;
  /** Verbatim source text (tags stripped, wording preserved). */
  text: string;
  startSec: number;
  endSec: number;
  durationSec: number;
}

function parseSrtTimestamp(raw: string): number | null {
  const m = raw.trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{1,3})$/);
  if (!m) return null;
  const hours = m[1] ? Number(m[1]) : 0;
  const minutes = Number(m[2]);
  const seconds = Number(m[3]);
  const millis = Number((m[4] + '000').slice(0, 3));
  if (minutes >= 60 || seconds >= 60) return null;
  return hours * 3600 + minutes * 60 + seconds + millis / 1000;
}

/**
 * Parse SRT text into cues. Malformed blocks are skipped (never crash);
 * returns [] when the text is not SRT at all.
 */
export function parseSrt(text: string): SrtCue[] {
  if (!text || !text.includes('-->')) return [];
  const cues: SrtCue[] = [];
  const blocks = text.replace(/\r\n?/g, '\n').split(/\n\s*\n/);
  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) continue;
    let idx = 0;
    let timeLine = lines[0];
    // Optional numeric index line.
    if (/^\d+$/.test(lines[0]) && lines.length >= 2 && lines[1].includes('-->')) {
      idx = Number(lines[0]);
      timeLine = lines[1];
    }
    const parts = timeLine.split('-->');
    if (parts.length !== 2) continue;
    const start = parseSrtTimestamp(parts[0]);
    const end = parseSrtTimestamp(parts[1]);
    if (start === null || end === null || end <= start) continue;
    const body = lines
      .slice(/^\d+$/.test(lines[0]) ? 2 : 1)
      .join(' ')
      .replace(/<[^>]*>/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!body) continue;
    cues.push({ index: idx || cues.length + 1, startSec: start, endSec: end, text: body });
  }
  return cues.sort((a, b) => a.startSec - b.startSec);
}

/** Split narration into complete sentences (Bengali দাঁড়ি, ., ?, !, …). */
export function splitSentences(text: string): string[] {
  const clean = (text || '')
    .replace(/\r\n?/g, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return [];
  // Keep the terminator with the sentence. Bengali danda (।) is a terminator.
  const parts = clean.match(/[^.!?।…]+(?:[.!?।…]+["'”’)]?|$)/g) || [];
  return parts
    .map((p) => p.trim())
    .filter((p) => p.length > 0)
    .filter((p) => /[\p{L}\p{N}]/u.test(p));
}

/** Rough speech pacing used only for timing estimates (~2.2 words/sec). */
export function estimateSpeechDurationSec(text: string): number {
  const words = (text || '').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(2, Math.round((words / 2.2) * 10) / 10);
}

/**
 * Build deterministic script units from attached notes/SRT or from the topic.
 * SRT wins when it parses to >= 1 cue; otherwise sentences from notes+topic.
 * Long sentences (> ~22 words) are split at natural visual beats (commas /
 * conjunctions) so one scene never has to carry a whole paragraph.
 */
export function buildScriptUnits(input: {
  srtOrNotes?: string;
  topic: string;
}): ScriptUnit[] {
  const notes = (input.srtOrNotes || '').trim();
  const cues = parseSrt(notes);
  if (cues.length > 0) {
    return cues.map((c, i) => ({
      id: `srt-${i + 1}`,
      kind: 'srt' as const,
      text: c.text,
      startSec: c.startSec,
      endSec: c.endSec,
      durationSec: Math.max(1, Math.round((c.endSec - c.startSec) * 10) / 10),
    }));
  }
  const source = notes ? `${input.topic}\n${notes}` : input.topic;
  const sentences = splitSentences(source);
  const units: ScriptUnit[] = [];
  let t = 0;
  for (const sentence of sentences) {
    for (const piece of splitLongSentence(sentence)) {
      const dur = estimateSpeechDurationSec(piece);
      units.push({
        id: `sen-${units.length + 1}`,
        kind: 'sentence',
        text: piece,
        startSec: Math.round(t * 10) / 10,
        endSec: Math.round((t + dur) * 10) / 10,
        durationSec: dur,
      });
      t += dur;
    }
  }
  return units;
}

/** Split an over-long sentence at commas / Bengali-English conjunctions. */
export function splitLongSentence(sentence: string, maxWords = 22): string[] {
  const words = sentence.trim().split(/\s+/);
  if (words.length <= maxWords) return [sentence.trim()];
  const chunks: string[] = [];
  let cur: string[] = [];
  const breakAfter = /[,;ঃ]$|^(আর|এবং|কিন্তু|তাই|তারপর|then|and|but|so)$/i;
  for (const w of words) {
    cur.push(w);
    if (cur.length >= 10 && breakAfter.test(w)) {
      chunks.push(cur.join(' '));
      cur = [];
    }
  }
  if (cur.length > 0) chunks.push(cur.join(' '));
  // Merge a trailing fragment that is too short to stand alone.
  if (chunks.length > 1 && chunks[chunks.length - 1].split(/\s+/).length < 4) {
    const last = chunks.pop()!;
    chunks[chunks.length - 1] += ' ' + last;
  }
  return chunks;
}

export interface SceneCoverageRef {
  sceneId: string;
  sourceUnitId?: string;
  narration: string;
  subtitleText: string;
}

export interface ScriptCoverageReport {
  totalUnits: number;
  mappedUnits: number;
  unmappedUnitIds: string[];
  unmappedUnitTexts: string[];
  scenesWithoutUnit: string[];
  duplicatedUnitIds: string[];
  /** True only when every script unit has exactly one scene. */
  complete: boolean;
}

/**
 * Coverage QA: every script unit must map to exactly one scene, and every
 * scene must map to a unit. Reports the gaps instead of silently dropping.
 */
export function checkScriptCoverage(
  units: ScriptUnit[],
  scenes: SceneCoverageRef[],
): ScriptCoverageReport {
  const seen = new Map<string, number>();
  const scenesWithoutUnit: string[] = [];
  for (const s of scenes) {
    if (!s.sourceUnitId) {
      scenesWithoutUnit.push(s.sceneId);
      continue;
    }
    seen.set(s.sourceUnitId, (seen.get(s.sourceUnitId) || 0) + 1);
  }
  const unmapped = units.filter((u) => !seen.has(u.id));
  const duplicated = [...seen.entries()].filter(([, n]) => n > 1).map(([id]) => id);
  return {
    totalUnits: units.length,
    mappedUnits: units.length - unmapped.length,
    unmappedUnitIds: unmapped.map((u) => u.id),
    unmappedUnitTexts: unmapped.map((u) => u.text),
    scenesWithoutUnit,
    duplicatedUnitIds: duplicated,
    complete:
      units.length > 0 &&
      unmapped.length === 0 &&
      duplicated.length === 0 &&
      scenesWithoutUnit.length === 0,
  };
}

/** Fallback mapping when the model did not set sourceUnitId: match by text. */
export function matchSceneToUnit(
  scene: { narration: string; subtitleText: string; onScreenText?: string },
  units: ScriptUnit[],
): ScriptUnit | undefined {
  const hay = `${scene.narration} ${scene.subtitleText} ${scene.onScreenText || ''}`
    .replace(/\s+/g, ' ')
    .trim();
  if (!hay) return undefined;
  // Exact containment first (verbatim narration preserved).
  for (const u of units) {
    if (u.text.length >= 8 && hay.includes(u.text)) return u;
    if (hay.length >= 8 && u.text.includes(hay)) return u;
  }
  // Word-overlap fallback (>= 60% of the unit's words appear in the scene).
  let best: ScriptUnit | undefined;
  let bestScore = 0;
  for (const u of units) {
    const words = [...new Set(u.text.split(/\s+/).filter((w) => w.length > 1))];
    if (words.length === 0) continue;
    const hits = words.filter((w) => hay.includes(w)).length;
    const score = hits / words.length;
    if (score > bestScore) {
      bestScore = score;
      best = u;
    }
  }
  return bestScore >= 0.6 ? best : undefined;
}

/* ---------- Per-line enforcement: প্রত্যেক কথায় আলাদা দৃশ্য ---------- */

export interface EnforceReport {
  /** Scenes auto-created for spoken lines that had no scene. */
  created: number;
  /** Extra scenes produced by splitting one scene that carried several lines. */
  split: number;
  /** Exact-duplicate scenes removed (the line is still covered once). */
  dropped: number;
  /** New units created from orphan scenes (generated mode only). */
  addedUnits: number;
  /** Units STILL without a scene afterwards — must be [] or QA fails honestly. */
  unmappedAfter: string[];
  /** Scenes still without a unit (SRT mode only — never invent units there). */
  orphansLeft: string[];
}

export interface EnforceOptions {
  skillId?: string;
  skillStyleName?: string;
  /** Generated-script mode (no user SRT): orphan scenes may become new units.
   * SRT mode: never invent units — orphans stay and QA reports them. */
  generatedMode: boolean;
  /** Drop extra scenes whose narration exactly duplicates a kept scene. Default true. */
  dropExactDuplicates?: boolean;
}

const ENFORCE_CAMERAS = ['zoom_in', 'drift'];

function shortHook(text: string): string {
  return (text || '').trim().split(/\s+/).slice(0, 6).join(' ');
}

/** Shared by buildAutoScene AND splitScenesPerLine so every per-line scene
 *  (gap-filled or split from a multi-sentence narration) gets a real,
 *  line-specific prompt instead of inheriting a stale/shared one. Keeps
 *  qaChecks.ts's "visual relevance" check (>=100 chars) passing. */
function buildLineVisualPrompt(text: string, style: string): string {
  return `One clear scene for this exact spoken line: "${text}". ${style} composition with a single subject in frame, gentle camera movement, warm focused lighting, the visual action shows exactly what the line says, phone-first vertical framing, clean background, no extra text on screen.`;
}

function buildAutoScene(
  unit: ScriptUnit,
  unitIndex: number,
  donor: Record<string, any> | null,
  opts: EnforceOptions,
): Record<string, any> {
  const text = unit.text;
  const style = opts.skillStyleName || 'cinematic';
  const visualPrompt = buildLineVisualPrompt(text, style);
  return {
    id: `sc-gap-${unit.id}`,
    title: shortHook(text) || `Scene ${unitIndex + 1}`,
    durationSec: Math.max(2, unit.durationSec || estimateSpeechDurationSec(text)),
    narration: text,
    onScreenText: shortHook(text),
    subtitleText: text,
    camera: ENFORCE_CAMERAS[unitIndex % ENFORCE_CAMERAS.length],
    visualPrompt,
    backgroundType: 'gradient',
    backgroundColor: (donor?.backgroundColor as string) || '#062018',
    accentColor: (donor?.accentColor as string) || '#34D399',
    transition: 'fade',
    textAnimation: 'fade_up',
    sourceUnitId: unit.id,
    sourceText: text,
    requiredSkill: (donor?.requiredSkill as string) || opts.skillId,
    visualConcept: shortHook(text),
    ...(unit.kind === 'srt'
      ? { srtStartSec: unit.startSec, srtEndSec: unit.endSec }
      : {}),
    autoCreated: true,
  };
}

/**
 * Enforce "one scene per spoken line" on a finished scene list.
 *
 * The old pipeline only CHECKED coverage and reported gaps — a model that
 * put 5 spoken lines into 1 scene passed the plan through with a failed
 * QA check and nothing fixed. This enforces it instead:
 *  - a scene carrying several lines is SPLIT into one scene per line;
 *  - a line with no scene gets a scene AUTO-CREATED (verbatim line text);
 *  - duplicate claims on one line are de-duplicated (the line stays once);
 *  - in generated-script mode an orphan scene's own lines become units;
 *  - in SRT mode orphans are left alone so QA can fail honestly (never
 *    invent script units for user-supplied SRT).
 * Characters stay consistent: split/auto scenes clone the source scene's
 * visual fields, so the character bible still applies to every scene.
 */
export function enforceOneScenePerLine<S extends Record<string, any>>(
  scenes: S[],
  units: ScriptUnit[],
  opts: EnforceOptions,
): { scenes: S[]; report: EnforceReport; addedUnits: ScriptUnit[] } {
  const report: EnforceReport = {
    created: 0, split: 0, dropped: 0, addedUnits: 0, unmappedAfter: [], orphansLeft: [],
  };
  const addedUnits: ScriptUnit[] = [];
  if (units.length === 0) return { scenes: [...scenes], report, addedUnits };

  const unitById = new Map(units.map((u) => [u.id, u]));
  const unitIndex = new Map(units.map((u, i) => [u.id, i]));
  const claimed = new Set<string>();
  const donor = (scenes[0] as Record<string, any> | undefined) || null;

  const norm = (s: string) => (s || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const wordsOf = (s: string) => new Set(norm(s).split(' ').filter((w) => w.length > 1));
  const overlap = (a: string, b: string) => {
    const A = wordsOf(a), B = wordsOf(b);
    if (!A.size || !B.size) return 0;
    let n = 0;
    A.forEach((w) => { if (B.has(w)) n++; });
    return n / Math.min(A.size, B.size);
  };
  /** Units whose verbatim text appears inside this narration, in order. */
  const containedUnits = (narration: string): ScriptUnit[] => {
    const hay = norm(narration);
    const found: { u: ScriptUnit; at: number }[] = [];
    for (const u of units) {
      if (u.text.length < 8) continue;
      const at = hay.indexOf(norm(u.text));
      if (at >= 0) found.push({ u, at });
    }
    return found.sort((a, b) => a.at - b.at).map((f) => f.u);
  };

  type Out = { scene: S; key: number; sub: number; orig: number };
  const out: Out[] = [];
  const orphans: { scene: S; orig: number }[] = [];
  let autoUnitCounter = 0;

  scenes.forEach((scene, orig) => {
    const narration = String(scene.narration || '');
    let unitId: string | undefined =
      typeof scene.sourceUnitId === 'string' ? scene.sourceUnitId : undefined;
    if (!unitId || !unitById.has(unitId)) {
      const m = matchSceneToUnit(
        {
          narration,
          subtitleText: String(scene.subtitleText || ''),
          onScreenText: String(scene.onScreenText || ''),
        },
        units.filter((u) => !claimed.has(u.id)),
      );
      if (m) unitId = m.id;
    }
    if (!unitId || !unitById.has(unitId)) {
      orphans.push({ scene, orig });
      return;
    }
    if (claimed.has(unitId)) {
      // Duplicate claimant: reassign to an unclaimed unit in its narration.
      const reassigned = containedUnits(narration).find((u) => !claimed.has(u.id));
      if (reassigned) {
        unitId = reassigned.id;
      } else {
        const kept = out.find((o) => o.scene.sourceUnitId === unitId);
        if (
          opts.dropExactDuplicates !== false &&
          kept &&
          overlap(narration, String(kept.scene.narration || '')) >= 0.8
        ) {
          report.dropped++;
          return;
        }
        orphans.push({ scene, orig });
        return;
      }
    }
    // Split: this scene may carry several lines — one scene per line.
    // GUARD: only split by units when the units actually ARE the narration.
    // A brief unit (e.g. the user's one-line command "একটা ফানি ভিডিও
    // বানাও") can appear INSIDE a much longer invented story — overwriting
    // the scene's narration with the unit text would DELETE the story.
    // If the units cover <80% of the narration, the scene covers them as
    // part of a longer line: mark them claimed, keep the scene whole, and
    // let splitScenesPerLine split its real sentences afterwards.
    const owned = containedUnits(narration).filter((u) => !claimed.has(u.id));
    const coveredLen = owned.reduce((a, u) => a + u.text.length, 0);
    const coverage = narration.length > 0 ? coveredLen / narration.length : 0;
    if (owned.length > 0 && coverage < 0.8) {
      owned.forEach((u) => claimed.add(u.id));
      out.push({
        scene: {
          ...scene,
          sourceUnitId: unitId,
          sourceText: unitById.get(unitId)?.text,
        } as S,
        key: unitIndex.get(unitId) ?? orig,
        sub: 0,
        orig,
      });
      return;
    }
    const parts: ScriptUnit[] = owned.length > 0 ? owned : [unitById.get(unitId)!];
    if (!parts.some((u) => u.id === unitId)) parts.unshift(unitById.get(unitId)!);
    parts.forEach((u, pi) => {
      claimed.add(u.id);
      const part = { ...scene } as Record<string, any>;
      if (pi > 0) {
        part.id = `${scene.id}-${String.fromCharCode(96 + pi)}`;
        part.autoCreated = true;
        part.onScreenText = shortHook(u.text);
        report.split++;
      }
      part.narration = u.text;
      part.subtitleText = u.text;
      part.sourceText = u.text;
      part.sourceUnitId = u.id;
      part.durationSec = Math.max(2, u.durationSec || estimateSpeechDurationSec(u.text));
      if (u.kind === 'srt') {
        part.srtStartSec = u.startSec;
        part.srtEndSec = u.endSec;
      }
      out.push({
        scene: part as S,
        key: unitIndex.get(u.id) ?? orig,
        sub: pi,
        orig,
      });
    });
  });

  // Auto-create a scene for every line that still has none.
  units.forEach((u, i) => {
    if (claimed.has(u.id)) return;
    claimed.add(u.id);
    out.push({
      scene: buildAutoScene(u, i, donor, opts) as S,
      key: i,
      sub: 0,
      orig: scenes.length + i,
    });
    report.created++;
  });

  // Orphans: scenes whose narration matches no unit at all.
  for (const { scene, orig } of orphans) {
    const narration = String(scene.narration || '');
    if (opts.generatedMode) {
      const sentences = splitSentences(narration);
      if (sentences.length > 0) {
        // The scene's own lines become units — one scene per line.
        const prevKey = out
          .filter((o) => o.orig < orig)
          .reduce((acc, o) => Math.max(acc, o.key), -1);
        sentences.forEach((sentence, si) => {
          autoUnitCounter++;
          const newUnit: ScriptUnit = {
            id: `sen-auto-${autoUnitCounter}`,
            kind: 'sentence',
            text: sentence,
            startSec: 0,
            endSec: 0,
            durationSec: estimateSpeechDurationSec(sentence),
          };
          addedUnits.push(newUnit);
          const part = { ...scene } as Record<string, any>;
          if (si > 0) {
            part.id = `${scene.id}-${String.fromCharCode(96 + si)}`;
            part.autoCreated = true;
            part.onScreenText = shortHook(sentence);
            report.split++;
            // Only the first split keeps the model's picture; the rest get
            // their subject picture from assignSceneVisuals (same rule as
            // splitScenesPerLine — one picture on every sentence would be
            // as wrong as no picture).
            delete part.illustrationSvg;
            delete part.imageDataUrl;
          }
          part.narration = sentence;
          part.subtitleText = sentence;
          part.sourceText = sentence;
          part.sourceUnitId = newUnit.id;
          part.durationSec = Math.max(2, newUnit.durationSec);
          out.push({ scene: part as S, key: prevKey + 0.5, sub: si, orig });
        });
        continue;
      }
    }
    // SRT mode, or empty narration: leave as-is; QA reports it honestly.
    const prevKey = out
      .filter((o) => o.orig < orig)
      .reduce((acc, o) => Math.max(acc, o.key), -1);
    out.push({ scene, key: prevKey + 0.5, sub: 0, orig });
    report.orphansLeft.push(String(scene.id || `scene-${orig}`));
  }

  // Final order: unit order first, orphans interleaved by original position.
  out.sort((a, b) => a.key - b.key || a.sub - b.sub || a.orig - b.orig);
  const finalScenes = out.map((o) => o.scene);
  report.unmappedAfter = units.filter((u) => {
    const seen = new Set(finalScenes.map((s) => (s as Record<string, any>).sourceUnitId));
    return !seen.has(u.id);
  }).map((u) => u.id);
  return { scenes: finalScenes, report, addedUnits };
}

export interface SplitLineReport {
  scenesBefore: number;
  scenesAfter: number;
  /** Scenes replaced by 2+ one-sentence scenes. */
  split: number;
  /** Sentences that became scenes. */
  lines: number;
}

/**
 * Split every generated scene's narration into one scene per sentence.
 *
 * This is the fix for the live failure: the model writes a whole
 * multi-sentence story inside ONE scene's narration ("রাহাত বলল… বাবা
 * হেসে বললেন… তদন্ত শেষ?") and the phone then shows a single static
 * frame for 45 seconds. The topic units cannot catch this — the topic is
 * one short command ("একটা ফানি ভিডিও বানাও"), so one unit maps to one
 * scene and coverage looks complete while 8 sentences share 1 scene.
 *
 * Generated mode only: user-supplied SRT is never split or invented —
 * SRT cues are the script, and enforceOneScenePerLine covers them.
 * The first split keeps the scene's own picture; later splits get their
 * subject picture from assignSceneVisuals (same picture on every
 * sentence would be as wrong as no picture).
 */
export function splitScenesPerLine<S extends Record<string, any>>(
  scenes: S[],
  opts: { generatedMode: boolean; skillStyleName?: string },
): { scenes: S[]; addedUnits: ScriptUnit[]; report: SplitLineReport } {
  const report: SplitLineReport = {
    scenesBefore: scenes.length,
    scenesAfter: scenes.length,
    split: 0,
    lines: 0,
  };
  if (!opts.generatedMode) return { scenes: [...scenes], addedUnits: [], report };
  const style = opts.skillStyleName || 'cinematic';
  const addedUnits: ScriptUnit[] = [];
  const out: S[] = [];
  let autoCounter = 0;
  for (const scene of scenes) {
    const narration = String(scene.narration || '');
    const sentences = splitSentences(narration);
    if (sentences.length <= 1) {
      out.push(scene);
      continue;
    }
    report.split++;
    sentences.forEach((sentence, i) => {
      autoCounter++;
      const unit: ScriptUnit = {
        id: `sen-line-${autoCounter}`,
        kind: 'sentence',
        text: sentence,
        startSec: 0,
        endSec: 0,
        durationSec: estimateSpeechDurationSec(sentence),
      };
      addedUnits.push(unit);
      report.lines++;
      const part = { ...scene } as Record<string, any>;
      if (i > 0) {
        part.id = `${scene.id}-${String.fromCharCode(96 + i)}`;
        part.autoCreated = true;
        // Only the first split keeps the model's picture; the rest get a
        // subject picture assigned later (assignSceneVisuals).
        delete part.illustrationSvg;
        delete part.imageDataUrl;
      }
      part.narration = sentence;
      part.subtitleText = sentence;
      part.sourceText = sentence;
      part.sourceUnitId = unit.id;
      part.onScreenText = shortHook(sentence);
      part.durationSec = Math.max(2, unit.durationSec);
      // Every split part is now a DIFFERENT sentence — give it its own
      // visual prompt instead of inheriting the parent's (which described
      // the whole multi-sentence narration and was identical on every
      // part). visualConcept is deleted, not rebuilt here, so the existing
      // extractVisualConcept() fallback at orchestrator.ts:935 derives it
      // fresh from THIS part's new prompt/narration.
      part.visualPrompt = buildLineVisualPrompt(sentence, style);
      delete part.visualConcept;
      delete part.srtStartSec;
      delete part.srtEndSec;
      out.push(part as S);
    });
  }
  report.scenesAfter = out.length;
  return { scenes: out, addedUnits, report };
}

/**
 * Deterministic duration enforcement (Fix: video came out ~2x the requested
 * length). The model is only *asked* in the prompt to make scene durations
 * sum to the requested total, and splitScenesPerLine then gives every split
 * part its own full speech-time duration — so 10 scenes of ~6s total ~60s
 * for a 30s request. This shrinks scene durations proportionally so the
 * sum fits the requested total. Narration text is never touched (no line
 * is dropped or truncated); only display time shrinks. Only shrinks —
 * a too-short video is left alone (stretching would add dead air).
 * A scene never goes below the adaptive floor: the fixed 2s floor can
 * exceed the target when the plan has many scenes (per-line splitting
 * multiplies the count — 11 scenes × 2s = 22s for a 17.5s scene target,
 * so a 20s request came out 24.8s). The floor then drops toward the
 * target's per-scene share, never below MIN_RESCALED_SCENE_SEC_ABSOLUTE
 * (1s) — a scene shorter than that is not a readable cut. Per-line
 * scenes are kept; only display time shrinks.
 */
export const MIN_RESCALED_SCENE_SEC = 2;
export const MIN_RESCALED_SCENE_SEC_ABSOLUTE = 1;

export function rescaleScenesToTargetDuration<S extends Record<string, any>>(
  scenes: S[],
  targetSec: number,
): { scenes: S[]; rescaled: boolean; beforeSec: number; afterSec: number } {
  const durations = scenes.map((s) => Math.max(0, Number(s.durationSec) || 0));
  const beforeSec = durations.reduce((a, b) => a + b, 0);
  if (scenes.length === 0 || !(targetSec > 0) || beforeSec <= targetSec + 1) {
    return { scenes: [...scenes], rescaled: false, beforeSec, afterSec: beforeSec };
  }
  const scale = targetSec / beforeSec;
  // Adaptive floor: the fixed 2s floor alone can exceed the target when
  // the plan has many scenes, and the rescale would bottom out above the
  // requested total. Drop the floor toward the target's per-scene share
  // so the rescale can still reach the target — never below the absolute
  // 1s floor. The scene count is never reduced (per-line rule).
  const floorPerScene = Math.max(
    MIN_RESCALED_SCENE_SEC_ABSOLUTE,
    Math.min(MIN_RESCALED_SCENE_SEC, targetSec / scenes.length),
  );
  const scaled = durations.map((d) =>
    Math.max(floorPerScene, Math.round(d * scale * 10) / 10),
  );
  // Fix rounding/clamp drift so the sum lands on the target. Clamping
  // small scenes up to the floor inflates the sum, so shave the excess
  // off the longest scenes (never below the floor), re-picking the
  // longest each round so the cut spreads instead of gutting one scene.
  // If rounding left the sum short, grow the longest scene instead.
  // When every scene is already at the floor the loop stops — the sum
  // then stays at the floor total (absolute-floor bound, documented).
  const round1 = (n: number) => Math.round(n * 10) / 10;
  let afterSec = round1(scaled.reduce((a, b) => a + b, 0));
  let drift = round1(targetSec - afterSec);
  while (Math.abs(drift) >= 0.1) {
    let longest = 0;
    scaled.forEach((d, i) => {
      if (d > scaled[longest]) longest = i;
    });
    if (drift < 0) {
      const headroom = round1(scaled[longest] - floorPerScene);
      if (headroom < 0.1) break;
      const shave = Math.min(-drift, headroom);
      scaled[longest] = round1(scaled[longest] - shave);
      afterSec = round1(afterSec - shave);
    } else {
      scaled[longest] = round1(scaled[longest] + drift);
      afterSec = round1(afterSec + drift);
    }
    drift = round1(targetSec - afterSec);
  }
  const out = scenes.map((s, i) => ({ ...s, durationSec: scaled[i] }));
  return { scenes: out, rescaled: true, beforeSec, afterSec: Math.round(afterSec * 10) / 10 };
}
