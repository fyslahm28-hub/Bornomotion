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
