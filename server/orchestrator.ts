import type {
  AgentTaskPlan,
  AspectRatio,
  AutoAspectRatio,
  AutoDecisionRecord,
  BornoProject,
  ContentLanguage,
  DurationPreset,
  MusicSfxMode,
  MusicStyle,
  NarrationProviderId,
  ProjectCheckpoint,
  ProjectTheme,
  ProjectVisualSettings,
  SceneItem,
  SkillBeatEntry,
  SkillCharacterBibleEntry,
  SkillPosePlanEntry,
  SubtitlesMode,
  TransitionsMode,
  UILanguage,
  VisualAssetsMode,
  VisualStylePreset,
  VoiceSelectionMode,
} from '../src/types/bornomotion.ts';
import {
  normalizeCameraId,
  normalizeElementAnimId,
  normalizeElementId,
  normalizeFxId,
  normalizeSceneLookId,
  normalizeSfxId,
  normalizeTextAnimId,
  normalizeTransitionId,
  SFX_NOT_ISLAMIC,
  stripVoiceTags,
} from '../src/utils/bornoCatalog.ts';
import {
  BUILT_IN_AGENTS,
  executeAgentAIRequest,
  type AgentRequiredCapability,
} from './providerManager.ts';
import { generateJsonWithRecovery } from './jsonRecovery.ts';
import {
  formatSearchResultsForPrompt,
  needsWebSearch,
  searchWeb,
  type WebSearchOutcome,
} from './webSearch.ts';
import { detectGenre, buildScriptDirective, reviewAndRevise, lintScript } from './scriptEngine.ts';
import { layoutElements, dedupeScreenText } from '../src/utils/sceneLayout.ts';
import type { AgentAttemptDiagnostic, AgentRole } from '../src/types/bornomotion.ts';
import {
  buildSkillPromptFence,
  getPublicSkillList,
  getSkillById,
  isKnownSkillId,
  selectSkillForTopic,
  selectSkillsForTopic,
  type AgentSkillDefinition,
} from './skills.ts';
import { BUILTIN_TEMPLATES } from './defaults.ts';
import { getNarrationCredentialsState, loadStore, saveStore } from './storage.ts';
import {
  buildScriptUnits,
  checkScriptCoverage,
  enforceOneScenePerLine,
  matchSceneToUnit,
  rescaleScenesToTargetDuration,
  splitScenesPerLine,
  type ScriptUnit,
} from './scriptMapping.ts';
import {
  bindStepsToExecution,
  newExecutionId,
  runWithRetry,
  summarizeExecution,
} from './agentExecution.ts';
import { runFullQa } from './qaChecks.ts';
import { diversifyScenes, extractVisualConcept, profileFor } from './designDirector.ts';
import { recipePromptBlock, enforceRhythm, beatSync } from './sceneRecipes.ts';
import { ILLUSTRATION_PROMPT } from './illustrationPrompt.ts';
import { assignSceneVisuals, enforceGlobalTitleUniqueness } from './subjectVisuals.ts';
import { uniquifyScreenText } from './screenText.ts';
import { paintScenes } from './sceneArtist.ts';
import { planPhrasePictures } from './beatPlanner.ts';
import { planSfx } from '../src/utils/sfxPlanner.ts';
import { scoreScenes } from './qualityGate.ts';
import { sanitizeSvg } from '../src/utils/sceneImages.ts';
import { EXECUTION_CONTRACT, guardAdvice } from './executionGuard.ts';

function parseDurationPresetToSec(preset: DurationPreset): number | null {
  if (preset === 'Auto') return null;
  const map: Record<Exclude<DurationPreset, 'Auto'>, number> = {
    '15s': 15,
    '30s': 30,
    '45s': 45,
    '60s': 60,
    '90s': 90,
    '2m': 120,
    '3m': 180,
    '5m': 300,
    '10m': 600,
  };
  return map[preset] ?? null;
}

// Bengali/Devanagari/Arabic-Indic/full-width digits are NOT matched by \d,
// so a brief like "৩০ সেকেন্ড" used to fall through to the 45s default and
// the video came out 45s+ for a 30s request. Normalize them to ASCII digits
// before any duration parsing. Generic: works for any number the user asks.
function normalizeDigits(s: string): string {
  return s.replace(/[\u09E6-\u09EF\u0966-\u096F\u0660-\u0669\u06F0-\u06F9\uFF10-\uFF19]/g, (ch) => {
    const code = ch.codePointAt(0)!;
    if (code >= 0x09e6 && code <= 0x09ef) return String(code - 0x09e6);
    if (code >= 0x0966 && code <= 0x096f) return String(code - 0x0966);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
    return String(code - 0xff10);
  });
}

export function resolveAutoDuration(
  preset: DurationPreset,
  topic: string,
  srtOrNotes?: string,
): { durationSec: number; mode: 'auto' | 'manual'; reason: string } {
  const fixed = parseDurationPresetToSec(preset);
  if (fixed !== null) {
    return { durationSec: fixed, mode: 'manual', reason: `User selected ${preset}` };
  }

  // Never silently truncate SRT or attached script lines
  if (srtOrNotes && srtOrNotes.trim().length > 0) {
    const srtMatches = srtOrNotes.match(/^\d+\s*$/gm);
    if (srtMatches && srtMatches.length >= 2) {
      const est = Math.max(15, Math.min(600, srtMatches.length * 4));
      return {
        durationSec: est,
        mode: 'auto',
        reason: `Calculated ~${est}s from ${srtMatches.length} SRT cues without truncation`,
      };
    }
    const wordCount = srtOrNotes.trim().split(/\s+/).length;
    const est = Math.max(20, Math.min(600, Math.round((wordCount / 2.2) + 4)));
    return {
      durationSec: est,
      mode: 'auto',
      reason: `Calculated ~${est}s for ${wordCount} script words (~2.2 words/sec pacing)`,
    };
  }

  // Check explicit duration mention in prompt (e.g. "60 sec", "2 min", "৩০ সেকেন্ড").
  // The brief may use Bengali/Devanagari/Arabic digits — normalize first so
  // any requested length is detected, never just the ASCII form.
  const durationText = normalizeDigits(topic);
  const minMatch = durationText.match(/(\d+)\s*(min|minute|minutes|মিনিট)/i);
  if (minMatch) {
    const secs = Math.max(30, Math.min(600, Number(minMatch[1]) * 60));
    return {
      durationSec: secs,
      mode: 'auto',
      reason: `Detected ${minMatch[1]} min target from brief`,
    };
  }
  const secMatch = durationText.match(/(\d+)\s*(s|sec|second|seconds|সেকেন্ড)/i);
  if (secMatch) {
    const secs = Math.max(10, Math.min(600, Number(secMatch[1])));
    return {
      durationSec: secs,
      mode: 'auto',
      reason: `Detected ${secs}s target from brief`,
    };
  }

  const lower = topic.toLowerCase();
  const wordCount = topic.trim().split(/\s+/).length;
  if (/reel|short|tiktok|hook|quote|teaser|দ্রুত|রিল|শর্টস/.test(lower)) {
    return {
      durationSec: 25,
      mode: 'auto',
      reason: 'Short-form punchy pacing (~25s) inferred from brief',
    };
  }
  if (/documentary|history|full|deep|explained|tutorial|গল্প|ইতিহাস|বিস্তারিত/.test(lower) || wordCount > 35) {
    return {
      durationSec: 75,
      mode: 'auto',
      reason: 'Story/explainer depth (~75s) inferred from brief complexity',
    };
  }
  return {
    durationSec: 45,
    mode: 'auto',
    reason: 'Balanced ~45s pacing selected automatically for topic scope',
  };
}

function resolveAutoAspectRatio(
  aspectRatio: AutoAspectRatio,
  topic: string,
  skill: AgentSkillDefinition,
): { aspectRatio: AspectRatio; mode: 'auto' | 'manual'; reason: string } {
  if (aspectRatio !== 'Auto') {
    return { aspectRatio, mode: 'manual', reason: `User selected ${aspectRatio}` };
  }
  const lower = topic.toLowerCase();
  if (/16:9|youtube|landscape|widescreen|tutorial|presentation|documentary|ইউটিউব|ল্যান্ডস্কেপ/.test(lower)) {
    return { aspectRatio: '16:9', mode: 'auto', reason: '16:9 widescreen inferred for YouTube/explainer topic' };
  }
  if (/1:1|square|carousel|instagram post|স্কয়ার/.test(lower)) {
    return { aspectRatio: '1:1', mode: 'auto', reason: '1:1 square inferred from brief' };
  }
  if (/4:5|portrait feed|পোর্ট্রেট/.test(lower)) {
    return { aspectRatio: '4:5', mode: 'auto', reason: '4:5 social portrait inferred from brief' };
  }
  if (/9:16|reel|shorts|tiktok|vertical|mobile|রিল|শর্টস/.test(lower)) {
    return { aspectRatio: '9:16', mode: 'auto', reason: '9:16 vertical mobile format inferred' };
  }
  const skillAr = skill.styleDefaults.aspectRatio || '9:16';
  return {
    aspectRatio: skillAr,
    mode: 'auto',
    reason: `Matched ${skillAr} to ${skill.nameEn} composition`,
  };
}

function resolveAutoLanguage(
  language: ContentLanguage,
  uiLanguage: UILanguage | undefined,
  topic: string,
  srtOrNotes?: string,
): { language: Exclude<ContentLanguage, 'Auto'>; mode: 'auto' | 'manual'; reason: string } {
  if (language !== 'Auto') {
    return { language, mode: 'manual', reason: `User selected ${language}` };
  }
  const combined = `${topic} ${srtOrNotes || ''}`;
  const hasBengali = /[\u0980-\u09FF]/.test(combined);
  const hasArabicUrdu = /[\u0600-\u06FF]/.test(combined);
  const hasDevanagari = /[\u0900-\u097F]/.test(combined);
  const hasEnglishWords = /[a-zA-Z]{4,}/.test(combined);

  if (hasBengali && hasEnglishWords) {
    return { language: 'Bengali+English', mode: 'auto', reason: 'Detected mixed Bengali & English brief' };
  }
  if (hasBengali) {
    return { language: 'Bengali', mode: 'auto', reason: 'Detected Bengali script in brief' };
  }
  if (hasArabicUrdu) {
    return { language: 'Urdu', mode: 'auto', reason: 'Detected Urdu script in brief' };
  }
  if (hasDevanagari) {
    return {
      language: uiLanguage === 'ne' ? 'Nepali' : 'Hindi',
      mode: 'auto',
      reason: `Detected Devanagari script (${uiLanguage === 'ne' ? 'Nepali' : 'Hindi'})`,
    };
  }
  const uiMap: Record<UILanguage, Exclude<ContentLanguage, 'Auto'>> = {
    bn: 'Bengali',
    en: 'English',
    hi: 'Hindi',
    ur: 'Urdu',
    ne: 'Nepali',
  };
  const fallback = uiLanguage ? uiMap[uiLanguage] : 'English';
  return {
    language: fallback,
    mode: 'auto',
    reason: `Smart default matched app language (${fallback})`,
  };
}

function resolveAutoTheme(
  theme: ProjectTheme,
  topic: string,
): { theme: Exclude<ProjectTheme, 'Auto'>; mode: 'auto' | 'manual'; reason: string } {
  if (theme !== 'Auto') {
    return { theme, mode: 'manual', reason: `User selected ${theme}` };
  }
  const lower = topic.toLowerCase();
  if (/islam|quran|hadith|dua|allah|prayer|নবী|কুরআন|দোয়া|ইসলাম|নামাজ|হাদিস/.test(lower)) {
    return { theme: 'Religious', mode: 'auto', reason: 'Religious/spiritual context detected' };
  }
  if (/code|ai|software|tech|react|remotion|app|কোড|টেক|সফটওয়্যার|অ্যাপ/.test(lower)) {
    return { theme: 'Tech', mode: 'auto', reason: 'Technology & software cues detected' };
  }
  if (/food|recipe|cook|biryani|kitchen|রান্না|রেসিপি|খাবার/.test(lower)) {
    return { theme: 'Food', mode: 'auto', reason: 'Culinary/food cues detected' };
  }
  if (/learn|explain|science|history|lesson|tutorial|শিক্ষা|বিজ্ঞান|ইতিহাস/.test(lower)) {
    return { theme: 'Education', mode: 'auto', reason: 'Educational/explainer cues detected' };
  }
  if (/product|launch|sale|offer|brand|promo|ad|বিজ্ঞাপন|অফার|প্রোডাক্ট/.test(lower)) {
    return { theme: 'Advertisement', mode: 'auto', reason: 'Promotional/commercial cues detected' };
  }
  if (/health|fitness|diet|medical|sleep|স্বাস্থ্য|ফিটনেস/.test(lower)) {
    return { theme: 'Health', mode: 'auto', reason: 'Health & wellness cues detected' };
  }
  if (/motivat|success|mindset|goal|dream|অনুপ্রেরণা|সফলতা|লক্ষ্য/.test(lower)) {
    return { theme: 'Motivational', mode: 'auto', reason: 'Motivational theme cues detected' };
  }
  if (/story|tale|character|village|boy|girl|গল্প|কাহিনী|চরিত্র/.test(lower)) {
    return { theme: 'Story', mode: 'auto', reason: 'Narrative storytelling cues detected' };
  }
  if (/sad|miss|love|heart|emotional|কষ্ট|ভালোবাসা|আবেগ/.test(lower)) {
    return { theme: 'Emotional', mode: 'auto', reason: 'Emotional tone cues detected' };
  }
  return { theme: 'Creative', mode: 'auto', reason: 'Balanced creative visual theme selected' };
}

function resolveAutoVisualStyle(
  visualStyle: VisualStylePreset | undefined,
  skill: AgentSkillDefinition,
  topic: string,
): { style: Exclude<VisualStylePreset, 'Auto'>; mode: 'auto' | 'manual'; reason: string } {
  if (visualStyle && visualStyle !== 'Auto') {
    return { style: visualStyle, mode: 'manual', reason: `User selected ${visualStyle}` };
  }
  if (skill.id === 'stickman-animation') {
    return { style: 'Stickman Story', mode: 'auto', reason: 'Aligned with Stickman Animation skill' };
  }
  if (skill.id === 'motion-graphics') {
    return { style: 'Motion Graphics', mode: 'auto', reason: 'Aligned with Motion Graphics skill' };
  }
  const lower = topic.toLowerCase();
  if (/documentary|history|fact|biography|তথ্যচিত্র|ইতিহাস/.test(lower)) {
    return { style: 'Documentary', mode: 'auto', reason: 'Documentary visual pacing inferred' };
  }
  if (/explain|how|guide|steps|tutorial|ব্যাখ্যা/.test(lower)) {
    return { style: 'Explainer', mode: 'auto', reason: 'Clear explainer visual structure inferred' };
  }
  if (/quote|poetry|typography|বাণী|কবিতা/.test(lower)) {
    return { style: 'Typography Storytelling', mode: 'auto', reason: 'Typography-forward layout inferred' };
  }
  if (/cartoon|3d|2d|character|কার্টুন|অ্যানিমেশন/.test(lower)) {
    return { style: '2D/3D Cartoon', mode: 'auto', reason: 'Character/cartoon styling inferred' };
  }
  return { style: 'Cinematic', mode: 'auto', reason: 'Cinematic emerald/gold storytelling style selected' };
}

function resolveAutoAudioAndEffects(params: {
  voiceMode?: VoiceSelectionMode;
  visualAssetsMode?: VisualAssetsMode;
  musicSfxMode?: MusicSfxMode;
  subtitlesMode?: SubtitlesMode;
  transitionsMode?: TransitionsMode;
  resolvedTheme: Exclude<ProjectTheme, 'Auto'>;
  skill: AgentSkillDefinition;
}) {
  const store = loadStore();
  const narrationState = getNarrationCredentialsState(store);

  // Voice & Narration: strictly verify real configured credentials
  let resolvedVoice: NarrationProviderId = 'none';
  let voiceModeType: 'auto' | 'manual' = 'auto';
  let voiceReason = 'Narration script & audio cue prepared; connect ElevenLabs/Cartesia in Settings for AI voice TTS';

  if (params.voiceMode && params.voiceMode !== 'Auto') {
    voiceModeType = 'manual';
    resolvedVoice = params.voiceMode;
    voiceReason = `User selected ${params.voiceMode}`;
  } else if (narrationState.elevenlabs.configured && narrationState.elevenlabs.status !== 'error') {
    resolvedVoice = 'elevenlabs';
    voiceReason = 'Auto-selected configured ElevenLabs voice synthesis';
  } else if (narrationState.cartesia.configured && narrationState.cartesia.status !== 'error') {
    resolvedVoice = 'cartesia';
    voiceReason = 'Auto-selected configured Cartesia voice synthesis';
  }

  // Visual Assets Mode
  const resolvedAssets: Exclude<VisualAssetsMode, 'Auto'> =
    params.visualAssetsMode && params.visualAssetsMode !== 'Auto'
      ? params.visualAssetsMode
      : params.skill.id === 'motion-graphics'
        ? 'Vector & Kinetic'
        : params.skill.id === 'foysal-ultra-fusion' || params.skill.id === 'stickman-animation'
          ? 'Character & Scene'
          : 'Gradient & Typography';

  // Music & SFX Mode
  const themeMusicMap: Record<Exclude<ProjectTheme, 'Auto'>, MusicStyle> = {
    Religious: 'calm-strings-pad',
    Tech: 'cinematic-drone',
    Motivational: 'ambient-pad',
    Creative: 'deep-space',
    Emotional: 'rain',
    Food: 'soft-hum',
    Education: 'ambient-pad',
    Story: 'nature',
    Health: 'ocean',
    Advertisement: 'cinematic-drone',
  };
  const resolvedMusic: MusicStyle =
    params.musicSfxMode && params.musicSfxMode !== 'Auto'
      ? params.musicSfxMode
      : themeMusicMap[params.resolvedTheme] ?? 'ambient-pad';

  // Subtitles Mode
  const resolvedSubtitles =
    params.subtitlesMode && params.subtitlesMode !== 'Auto'
      ? params.subtitlesMode === 'enabled'
      : true;

  // Transitions Mode
  const resolvedTransition: 'fade' | 'slide' | 'cut' | 'zoom' =
    params.transitionsMode && params.transitionsMode !== 'Auto'
      ? params.transitionsMode
      : params.skill.id === 'motion-graphics'
        ? 'cut'
        : params.skill.id === 'foysal-ultra-fusion'
          ? 'fade'
          : 'slide';

  return {
    resolvedVoice,
    voiceModeType,
    voiceReason,
    resolvedAssets,
    assetsModeType: (params.visualAssetsMode && params.visualAssetsMode !== 'Auto' ? 'manual' : 'auto') as 'auto' | 'manual',
    resolvedMusic,
    musicModeType: (params.musicSfxMode && params.musicSfxMode !== 'Auto' ? 'manual' : 'auto') as 'auto' | 'manual',
    resolvedSubtitles,
    subtitlesModeType: (params.subtitlesMode && params.subtitlesMode !== 'Auto' ? 'manual' : 'auto') as 'auto' | 'manual',
    resolvedTransition,
    transitionsModeType: (params.transitionsMode && params.transitionsMode !== 'Auto' ? 'manual' : 'auto') as 'auto' | 'manual',
  };
}

function clampTwoLines(text: string): string {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length <= 2) return lines.join('\n');
  return `${lines[0]}\n${lines.slice(1).join(' ')}`.trim();
}

export type StudioStageId =
  | 'understanding'
  | 'thinking'
  | 'scripting'
  | 'visuals'
  | 'audio'
  | 'editing'
  | 'saving';

export interface StudioStageEvent {
  stage: StudioStageId;
  status: 'running' | 'done';
  labelBn: string;
  labelEn: string;
}

/**
 * Build the Master Orchestrator system instruction + user prompt for a video
 * request, with all AUTO resolutions applied. Pure: no LLM call, so tests
 * can measure the real prompt size (tokens) and assert on its contents.
 * Extracted verbatim from runMasterOrchestratorPlan — the plan path calls
 * this and uses the returned resolved values downstream.
 */
export function buildMasterOrchestratorPrompt(params: {
  topic: string;
  duration: DurationPreset;
  aspectRatio: AutoAspectRatio;
  language: ContentLanguage;
  uiLanguage?: UILanguage;
  theme: ProjectTheme;
  visualStyle?: VisualStylePreset;
  voiceMode?: VoiceSelectionMode;
  visualAssetsMode?: VisualAssetsMode;
  musicSfxMode?: MusicSfxMode;
  subtitlesMode?: SubtitlesMode;
  transitionsMode?: TransitionsMode;
  srtOrNotes?: string;
  skillId?: string;
  onProgress?: (ev: StudioStageEvent) => void;
}): {
  systemInstruction: string;
  prompt: string;
  selection: ReturnType<typeof selectSkillForTopic>;
  activeSkill: AgentSkillDefinition;
  directorSkillIds: string[];
  scriptUnits: ScriptUnit[];
  durRes: ReturnType<typeof resolveAutoDuration>;
  arRes: ReturnType<typeof resolveAutoAspectRatio>;
  langRes: ReturnType<typeof resolveAutoLanguage>;
  themeRes: ReturnType<typeof resolveAutoTheme>;
  styleRes: ReturnType<typeof resolveAutoVisualStyle>;
  avRes: ReturnType<typeof resolveAutoAudioAndEffects>;
  totalSec: number;
  endCardSec: number;
  sceneTargetSec: number;
  scriptGenre: ReturnType<typeof detectGenre>;
  isCalmOrIslamic: boolean;
} {
  const selection = selectSkillForTopic({
    skillId: params.skillId,
    topic: params.topic,
    srtOrNotes: params.srtOrNotes,
  });
  const activeSkill = selection.skill;

  // Universal Video Director: primary skill + supporting skills when the
  // topic genuinely needs a second capability (never all three blindly).
  const multiSkill = selectSkillsForTopic({
    skillId: params.skillId,
    topic: params.topic,
    srtOrNotes: params.srtOrNotes,
  });
  const directorSkillIds = [multiSkill.primary.id, ...multiSkill.supporting.map((s) => s.id)];

  // Deterministic script units: one per SRT cue, else one per sentence.
  // The model must map EVERY unit to exactly one scene (checked after).
  let scriptUnits: ScriptUnit[] = buildScriptUnits({
    srtOrNotes: params.srtOrNotes,
    topic: params.topic,
  });
  const scriptUnitsBlock =
    scriptUnits.length > 0
      ? `SCRIPT UNITS — one scene per unit below, in order; never drop, reorder, paraphrase or invent a unit:\n${scriptUnits
          .map(
            (u) =>
              `- [${u.id}] (${u.kind}${u.kind === 'srt' ? ` ${u.startSec}s-${u.endSec}s` : ''}) ${u.text}`,
          )
          .join('\n')}`
      : 'No attached script/SRT — write the narration lines first, then one scene per line.';

  const durRes = resolveAutoDuration(params.duration || 'Auto', params.topic, params.srtOrNotes);
  const arRes = resolveAutoAspectRatio(params.aspectRatio || 'Auto', params.topic, activeSkill);
  const langRes = resolveAutoLanguage(params.language || 'Auto', params.uiLanguage, params.topic, params.srtOrNotes);
  const themeRes = resolveAutoTheme(params.theme || 'Auto', params.topic);
  const styleRes = resolveAutoVisualStyle(params.visualStyle, activeSkill, params.topic);
  const avRes = resolveAutoAudioAndEffects({
    voiceMode: params.voiceMode,
    visualAssetsMode: params.visualAssetsMode,
    musicSfxMode: params.musicSfxMode,
    subtitlesMode: params.subtitlesMode,
    transitionsMode: params.transitionsMode,
    resolvedTheme: themeRes.theme,
    skill: activeSkill,
  });

  params.onProgress?.({
    stage: 'understanding',
    status: 'done',
    labelBn: 'নির্দেশনা ও প্রোডাকশন সেটিংস নির্ধারিত হয়েছে',
    labelEn: 'Production parameters resolved',
  });
  params.onProgress?.({
    stage: 'scripting',
    status: 'running',
    labelBn: 'গল্প, স্ক্রিপ্ট ও দৃশ্য পরিকল্পনা চলছে...',
    labelEn: 'Writing script and scene storyboard...',
  });

  const totalSec = durRes.durationSec;
  // The finished video is scenes + end card. The template appends an end
  // card after the last scene (same template buildProjectFromTaskPlan uses),
  // so scenes must sum to the requested total MINUS the end card — otherwise
  // a 30s request comes out 32.5s. Generic: works for any requested length.
  const endCardSec = BUILTIN_TEMPLATES[0].visual.endCardEnabled
    ? Math.max(0, Number(BUILTIN_TEMPLATES[0].visual.endCardDurationSec) || 0)
    : 0;
  const sceneTargetSec = Math.max(2, totalSec - endCardSec);
  const availableSkillSummary = getPublicSkillList()
    .map((s) => `- "${s.id}": ${s.nameBn}`)
    .join('\n');

  const defaultScenesForSkill =
    activeSkill.id === 'motion-graphics'
      ? 4
      : activeSkill.id === 'stickman-animation'
        ? 3
        : totalSec <= 25
          ? 4
          : totalSec <= 65
            ? 6
            : 8;

  const skillSpecificSchemaHint =
    activeSkill.requiredPlanField === 'characterBible'
      ? `"characterBible": [
    {
      "name": "Character name",
      "role": "protagonist / foil / narrator",
      "personality": "Core traits",
      "silhouette": "Distinct outline & build, visible at phone size",
      "proportions": "Head-to-body ratio and stature",
      "facialFeatures": "Eyes, brows, nose, mouth",
      "hairOrHijab": "Locked hair or hijab silhouette",
      "garmentAndPalette": "Exact outfit + hex palette",
      "posture": "Default stance and movement",
      "signatureExpressions": ["expr1", "expr2", "expr3"]
    }
  ],`
      : activeSkill.requiredPlanField === 'beats'
        ? `"beats": [
    {
      "id": "beat-1",
      "title": "Short beat headline",
      "durationSec": 15,
      "kineticText": "Max 2-line punchy Bengali headline",
      "highlightKeyword": "Exact single accented keyword",
      "visualConcept": "Vector shapes, badges, cards, slow push-in"
    }
  ],`
        : `"posePlan": [
    {
      "sceneId": "sc-1",
      "setName": "Flat vector set (e.g. night/haunted house, jungle, room)",
      "characters": [
        {
          "name": "Stickman Boy",
          "pose": "stand | walk | wave | point | sit",
          "movement": "Limb angles & horizontal movement",
          "appearance": "Bright yellow/white 6-8px stroke stickman"
        }
      ]
    }
  ],`;

  const overrideInstruction =
    selection.mode === 'auto'
      ? `Auto-selected skill is "${activeSkill.id}" — override "skillId" only if the topic unmistakably fits another skill below; explain why in "skillReason":\n${availableSkillSummary}`
      : `User explicitly locked skillId "${activeSkill.id}". Do NOT override "skillId".`;

  const isCalmOrIslamic =
    themeRes.theme === 'Religious' ||
    themeRes.theme === 'Emotional' ||
    /islam|quran|hadith|dua|allah|prayer|নবী|কুরআন|দোয়া|ইসলাম|নামাজ|হাদিস/i.test(params.topic);

  const scriptGenre = detectGenre(params.topic, params.srtOrNotes || '');
  const scriptDirective = buildScriptDirective(scriptGenre, langRes.language, totalSec, { compact: true });

  const systemInstruction = `${EXECUTION_CONTRACT}

You are the BornoMotion Master Orchestrator Agent coordinating Research, Script, Storyboard, Design, Animation, Audio, and QA sub-agents.

${buildSkillPromptFence(activeSkill, { compact: true })}

${scriptDirective}
${recipePromptBlock({ compact: true })}
${ILLUSTRATION_PROMPT}

${overrideInstruction}

Return strictly valid JSON matching this schema:
{
  "skillId": "${activeSkill.id}",
  "skillReason": "One crisp sentence in Bengali (বাংলা) explaining why this skill fits the topic",
  ${skillSpecificSchemaHint}
  "summary": "1-2 sentence production summary in ${langRes.language}",
  "steps": [ {"id":"st-1","agent":"research","title":"…","description":"…"}, {"id":"st-2","agent":"script","title":"…","description":"…"}, {"id":"st-3","agent":"storyboard","title":"…","description":"…"}, {"id":"st-4","agent":"design","title":"…","description":"…"}, {"id":"st-5","agent":"animation","title":"…","description":"…"}, {"id":"st-6","agent":"qa","title":"…","description":"…"} ],
  "proposedScenes": [
    {
      "id": "sc-1",
      "recipe": "one id from SCENE RECIPES",
      "illustrationSvg": "<svg viewBox='0 0 100 100'>…</svg> (REQUIRED hero picture of this scene — draw what the narration is about, see ILLUSTRATIONS)",
      "slots": { "headline": "real on-screen copy for this scene" },
      "title": "Scene title",
      "durationSec": 5,
      "narration": "Spoken dialogue/story line the viewer hears — never instructions, never a list of steps, never how-to.",
      "onScreenText": "Short on-screen text (ACTIVE SKILL rules)",
      "arabicText": "Optional Arabic Ayah/Dua",
      "referenceText": "Optional reference, if religious/quote topic",
      "subtitleText": "Verbatim subtitle = narration word-for-word ([bracket] tags stripped)",
      "sourceUnitId": "Script unit id (e.g. srt-2) — one scene per unit",
      "sourceText": "Verbatim script unit text this scene visualizes",
      "requiredSkill": "Skill id for this scene",
      "visualConcept": "Subject + location + metaphor, in a few words",
      "highlightedKeyword": "Single accent keyword if motion-graphics",
      "pose": "Pose table entry & movement if stickman-animation",
      "motionKeyframes": ["kf1: …", "kf2: …"],
      "audioCue": "Emotion, SFX source & music mood cue",
      "camera": "<catalog camera id, DIFFERENT from previous scene>",
      "transition": "${avRes.resolvedTransition}",
      "textAnimation": "<catalog id, different each scene>",
      "fx": "<catalog fx id from SKILL POOL>",
      "look": "<catalog look id>",
      "elements": [
        { "type": "<id from SKILL POOL>", "animation": "pop", "x": 0.2, "y": 0.13, "size": 0.12 }
      ],
      "sfx": [
        { "type": "<id from SKILL POOL>", "at": 0.1, "volume": 0.5 }
      ],
      "visualPrompt": "Detailed visual + shot description (ACTIVE SKILL)",
      "backgroundType": "gradient",
      "backgroundColor": "<hex, DIFFERENT palette per scene>",
      "accentColor": "<hex, DIFFERENT palette per scene>"
    }
  ]
}
DESIGN DIRECTOR RULES (mandatory):
- SKILL VISUAL POOL (prefer these): ${JSON.stringify(profileFor(activeSkill.id, isCalmOrIslamic))}
- Every scene must differ from the previous scene in camera, textAnimation, fx, elements and sfx. Never copy the example values.
- DISTINCT TITLES: every scene's "title" and "onScreenText" must DIFFER from the previous scene's — derive each headline from that scene's own sentence.
- Each scene uses a different background/accent palette that fits the theme; final scene transition = fade.
- onScreenText is a SHORT hook (max 6 words) and must NOT repeat the subtitle: add the key term, a number, a question, or the reference. subtitleText = the full narration sentence.
- NO REPEATS ANYWHERE: across the WHOLE video no two scenes may share the same title or the same onScreenText (an end-card line appears ONCE, on the last scene only). A title must not simply be the first words of subtitleText.
- elements: max 2 per scene, small (size ≤ 0.15), never in the middle text band (the app places them in top/bottom slots).
- sfx: max 2 per scene, timed to the text entrance (at 0.1–0.6s) and the key word.
- Output ONLY compact JSON. visualPrompt: 250-500 characters per scene — subject, action, environment, props, composition, shot, camera, lighting, style, character, expression, animation, continuity. No filler.
- SCRIPT-TO-SCENE (mandatory): every script unit gets exactly one scene, in order, with matching "sourceUnitId" and verbatim "sourceText". Never drop, reorder, paraphrase or invent narration.
- ONE SENTENCE PER SCENE (mandatory): each scene's "narration" is exactly ONE sentence — never two in one scene.
- MINIMUM STORY LENGTH (mandatory, generated mode only — NEVER invent or expand a user-supplied script/SRT): a vague topic is NOT a 1-sentence story — expand it into a full story of AT LEAST 5 sentences (5 scenes) with a beginning, middle and end.
- EVERY scene needs a subject visual: "elements" must include at least one element matching the scene's subject. Never use "question_mark" as filler.
- MULTI-SKILL: primary skill "${activeSkill.id}", supporting: ${multiSkill.supporting.length > 0 ? multiSkill.supporting.map((s) => s.id).join(', ') : 'none'}. Set each scene's "requiredSkill" to the fitting skill; use a supporting skill only where genuinely needed.
- SEMANTIC DIVERSITY: each scene shows its narration through a DIFFERENT visual concept (subject, action, location or metaphor). Changing only colour, zoom, camera or SFX does not make a new scene.
- CONTEXT & CONTINUITY: keep character appearance/outfit and locations consistent across scenes; apply user corrections only to the scenes they name.
Use ONLY valid IDs from the COMPACT CATALOG above (camera, transition, textAnimation, fx, look, elements[].type, elements[].animation, sfx[].type) or the SKILL VISUAL POOL below.
Ensure the sum of scene durationSec approximates ${sceneTargetSec} seconds across ~${defaultScenesForSkill} scenes (and NEVER drop or truncate provided script/SRT lines).${endCardSec > 0 ? ` A ${endCardSec}s end card is appended after the last scene, so the finished video is ~${totalSec}s in total.` : ''}
Keep target language text natural and accurately spelled (including Bengali যুক্তাক্ষর when writing Bengali).`;

  const prompt = `MAKE THE VIDEO NOW — produce the finished scene storyboard JSON by following the ACTIVE production rules and resolved AUTO settings. Do not advise, ask, or explain.
User command: ${params.topic}
Resolved Target Duration: ${totalSec} seconds (${durRes.mode.toUpperCase()} — ${durRes.reason})
Resolved Theme: ${themeRes.theme} (${themeRes.mode.toUpperCase()})
Visual Assets Plan: ${avRes.resolvedAssets}
Music & SFX Plan: ${avRes.resolvedMusic}
Default Transition: ${avRes.resolvedTransition}
Subtitles Enabled: ${avRes.resolvedSubtitles ? 'Yes' : 'No'}
${params.srtOrNotes ? `Attached Notes/SRT:\n${params.srtOrNotes.slice(0, 6000)}` : ''}
${scriptUnitsBlock}
${multiSkill.supporting.length > 0 ? `Supporting Skills: ${multiSkill.supporting.map((s) => `${s.id} (${s.nameBn})`).join(', ')} — ${multiSkill.reasonBn}` : ''}`;
  return {
    systemInstruction,
    prompt,
    selection,
    activeSkill,
    directorSkillIds,
    scriptUnits,
    durRes,
    arRes,
    langRes,
    themeRes,
    styleRes,
    avRes,
    totalSec,
    endCardSec,
    sceneTargetSec,
    scriptGenre,
    isCalmOrIslamic,
  };
}


export async function runMasterOrchestratorPlan(params: {
  topic: string;
  duration: DurationPreset;
  aspectRatio: AutoAspectRatio;
  language: ContentLanguage;
  uiLanguage?: UILanguage;
  theme: ProjectTheme;
  visualStyle?: VisualStylePreset;
  voiceMode?: VoiceSelectionMode;
  visualAssetsMode?: VisualAssetsMode;
  musicSfxMode?: MusicSfxMode;
  subtitlesMode?: SubtitlesMode;
  transitionsMode?: TransitionsMode;
  srtOrNotes?: string;
  providerId?: string;
  modelId?: string;
  skillId?: string;
  onProgress?: (ev: StudioStageEvent) => void;
}): Promise<{
  plan: AgentTaskPlan;
  providerId: string;
  providerName: string;
  modelId: string;
  latencyMs: number;
  failoverAttempted: boolean;
  attempts: AgentAttemptDiagnostic[];
}> {
  params.onProgress?.({
    stage: 'understanding',
    status: 'running',
    labelBn: 'নির্দেশনা ও ভিডিওর ধরন বিশ্লেষণ হচ্ছে...',
    labelEn: 'Analyzing brief and production parameters...',
  });

  const built = buildMasterOrchestratorPrompt(params);
  const {
    systemInstruction,
    prompt,
    selection,
    activeSkill,
    directorSkillIds,
    durRes,
    arRes,
    langRes,
    themeRes,
    styleRes,
    avRes,
    totalSec,
    endCardSec,
    sceneTargetSec,
    scriptGenre,
    isCalmOrIslamic,
  } = built;
  let scriptUnits = built.scriptUnits;

  const guarded = await guardAdvice(
    async (extra) => {
      const { parsed, res } = await generateJsonWithRecovery<{
        skillId?: string;
        skillReason?: string;
        characterBible?: SkillCharacterBibleEntry[];
        beats?: SkillBeatEntry[];
        posePlan?: SkillPosePlanEntry[];
        summary: string;
        steps: AgentTaskPlan['steps'];
        proposedScenes: SceneItem[];
      }>(
        {
          agentRole: 'orchestrator',
          requiredCapabilities: ['text', 'jsonOutput'],
          systemInstruction: extra ? `${extra}\n\n${systemInstruction}` : systemInstruction,
          prompt,
          jsonMode: true,
          preferredProviderId: params.providerId,
          preferredModelId: params.modelId,
          timeoutMs: 180000,
        },
        (o) =>
          Array.isArray(o?.proposedScenes) && o.proposedScenes.length > 0
            ? null
            : 'proposedScenes ফাঁকা বা নেই',
      );
      return { res, parsed };
    },
    (t) => ({
      summary: t.parsed.summary,
      skillReason: t.parsed.skillReason,
      scenes: t.parsed.proposedScenes || [],
      stepDescriptions: (t.parsed.steps || []).map((s) => s.description),
      // Short-story guard applies only in generated mode: a user-supplied
      // script/SRT legitimately has as few scenes as its cues.
      generatedMode: !params.srtOrNotes?.trim(),
    }),
    (m) => console.warn(m),
  );
  const { res, parsed } = guarded.result;

  // Resolve final skill (allow model override only in auto mode and only to a valid skill in SKILL_REGISTRY)
  params.onProgress?.({
    stage: 'scripting',
    status: 'done',
    labelBn: 'গল্প ও স্ক্রিপ্ট তৈরি হয়েছে',
    labelEn: 'Script & storyboard generated',
  });
  params.onProgress?.({
    stage: 'visuals',
    status: 'running',
    labelBn: 'ভিজ্যুয়াল লেআউট ও ক্যামেরা মোশন সাজানো হচ্ছে...',
    labelEn: 'Arranging visual direction & camera motion...',
  });
  const modelPickedSkill =
    selection.mode === 'auto' && parsed.skillId ? getSkillById(parsed.skillId) : undefined;
  const finalSkill = modelPickedSkill || activeSkill;

  // Script Engine: genre-aware review + bounded revision of the generated
  // script. Never runs when the user supplied their own script/SRT.
  let scriptReview: unknown = undefined;
  if (!params.srtOrNotes?.trim() && Array.isArray(parsed.proposedScenes) && parsed.proposedScenes.length > 0) {
    const reviewed = await reviewAndRevise({
      scenes: parsed.proposedScenes,
      genre: scriptGenre,
      language: langRes.language,
      topic: params.topic,
      maxRounds: 2,
      call: async ({ system, prompt }) =>
        (await executeAgentAIRequest({
          agentRole: 'qa',
          requiredCapabilities: ['text', 'jsonOutput'],
          systemInstruction: system,
          prompt,
          jsonMode: true,
          preferredProviderId: params.providerId,
          preferredModelId: params.modelId,
        })).text,
    });
    parsed.proposedScenes = reviewed.scenes;   // narration/subtitle বদলায়, visual ফিল্ড অক্ষত
    scriptReview = { genre: scriptGenre, ...reviewed.report };
  }

  const taskId = `task-${Date.now().toString(36)}`;
  const rawScenes = parsed.proposedScenes ?? [];
  let scenes: SceneItem[] = rawScenes.map((s, idx) => {
    const durSec = Math.max(2, Math.min(60, Number(s.durationSec) || 5));
    const rawOnScreen = s.onScreenText || s.title || '';
    const clampedOnScreen = clampTwoLines(rawOnScreen);
    const narration = s.narration || '';
    const rawSub = !avRes.resolvedSubtitles
      ? ''
      : finalSkill.id === 'stickman-animation'
        ? clampedOnScreen
        : (s.subtitleText || narration).trim();
    const subtitleText = stripVoiceTags(rawSub);

    const normalizedTransition =
      params.transitionsMode && params.transitionsMode !== 'Auto'
        ? params.transitionsMode
        : idx === rawScenes.length - 1
          ? 'fade'
          : normalizeTransitionId(s.transition || avRes.resolvedTransition);

    const normalizedElements = Array.isArray(s.elements)
      ? s.elements
          .map((el) => {
            const t = normalizeElementId(el?.type);
            if (!t) return null;
            return {
              type: t,
              animation: normalizeElementAnimId(el.animation),
              ...(el.text ? { text: String(el.text) } : {}),
              ...(el.label ? { label: String(el.label) } : {}),
              x: Math.max(0.08, Math.min(0.92, Number(el.x) || 0.5)),
              y: Math.max(0.15, Math.min(0.75, Number(el.y) || 0.48)),
              size: Math.max(0.05, Math.min(0.45, Number(el.size) || 0.14)),
              ...(el.color ? { color: String(el.color) } : {}),
              start: Math.max(0, Math.min(durSec - 0.5, Number(el.start) || 0.2)),
              end: Math.max(0.8, Math.min(durSec, Number(el.end) || durSec)),
              ...(el.from != null ? { from: Number(el.from) } : {}),
              ...(el.to != null ? { to: Number(el.to) } : {}),
              ...(el.suffix ? { suffix: String(el.suffix) } : {}),
              ...(el.value != null ? { value: Number(el.value) } : {}),
            };
          })
          .filter((e): e is NonNullable<typeof e> => Boolean(e))
      : undefined;

    const normalizedSfx = Array.isArray(s.sfx)
      ? s.sfx
          .map((ev) => {
            let t = normalizeSfxId(ev?.type);
            if (!t) return null;
            if (isCalmOrIslamic && SFX_NOT_ISLAMIC.has(t)) {
              t = 'whoosh_soft';
            }
            return {
              type: t,
              at: Math.max(0, Math.min(durSec - 0.1, Number(ev.at) || 0.1)),
              volume: Math.max(0.05, Math.min(1.2, Number(ev.volume) || 0.55)),
              ...(ev.duration ? { duration: Number(ev.duration) } : {}),
            };
          })
          .filter((e): e is NonNullable<typeof e> => Boolean(e))
      : undefined;

    const fxId = normalizeFxId(s.fx);
    const lookId = normalizeSceneLookId(s.look);

    return {
      id: s.id || `sc-${idx + 1}`,
      title: s.title || `Scene ${idx + 1}`,
      durationSec: durSec,
      narration,
      onScreenText: clampedOnScreen,
      ...(s.arabicText ? { arabicText: String(s.arabicText).trim() } : {}),
      ...(s.referenceText ? { referenceText: String(s.referenceText).trim() } : {}),
      subtitleText,
      camera: normalizeCameraId(s.camera),
      visualPrompt: s.visualPrompt || '',
      backgroundType: 'gradient',
      backgroundColor: s.backgroundColor || finalSkill.styleDefaults.backgroundColor || '#062018',
      accentColor: s.accentColor || finalSkill.styleDefaults.accentColor || '#34D399',
      transition: normalizedTransition,
      textAnimation: normalizeTextAnimId(s.textAnimation),
      ...(fxId ? { fx: fxId, fxIntensity: Math.max(0.2, Math.min(2, Number(s.fxIntensity) || 1)) } : {}),
      ...(lookId ? { look: lookId } : {}),
      ...(normalizedElements && normalizedElements.length > 0 ? { elements: normalizedElements } : {}),
      ...(normalizedSfx && normalizedSfx.length > 0 ? { sfx: normalizedSfx } : {}),
      ...(s.highlightedKeyword ? { highlightedKeyword: s.highlightedKeyword } : {}),
      ...(s.pose ? { pose: s.pose } : {}),
      ...(Array.isArray(s.motionKeyframes) && s.motionKeyframes.length > 0
        ? { motionKeyframes: s.motionKeyframes }
        : {}),
      ...(s.audioCue ? { audioCue: s.audioCue } : {}),
      ...(typeof (s as any).illustrationSvg === 'string' && sanitizeSvg((s as any).illustrationSvg) ? { illustrationSvg: sanitizeSvg((s as any).illustrationSvg) } : {}),
      // Scene recipe id + slots from the model (applied by enforceRhythm below).
      ...(typeof s.recipe === 'string' && s.recipe ? { recipe: s.recipe } : {}),
      ...(s.slots && typeof s.slots === 'object' ? { slots: s.slots } : {}),
      // Script-to-scene fields from the model (validated + completed in the post-pass below).
      ...(typeof s.sourceUnitId === 'string' && s.sourceUnitId ? { sourceUnitId: s.sourceUnitId } : {}),
      ...(typeof s.sourceText === 'string' && s.sourceText ? { sourceText: s.sourceText } : {}),
      ...(typeof s.requiredSkill === 'string' && s.requiredSkill ? { requiredSkill: s.requiredSkill } : {}),
      ...(typeof s.visualConcept === 'string' && s.visualConcept ? { visualConcept: s.visualConcept } : {}),
    };
  });

  // PER-LINE SCENES (mandatory, in code — not just prompt words): the model
  // often packs a whole multi-sentence story into ONE scene's narration, and
  // the phone then shows one static "?" for the full 45 seconds. Enforce it:
  //   1. enforceOneScenePerLine — ONLY when the user supplied script
  //      material (SRT/notes): a scene carrying several brief units is
  //      split; a brief unit with no scene gets one auto-created. The
  //      topic alone is NOT script — enforcing topic units would rewrite
  //      the model's invented story with the user's one-line command.
  //   2. splitScenesPerLine — in generated mode the model's own narration is
  //      split into one scene per sentence (the brief is one short command,
  //      so unit coverage alone cannot catch a 1-scene story).
  //   3. in generated mode the final scenes ARE the script — rebuild the
  //      units one-per-scene so coverage/QA measure the real story.
  const isSrtMode = scriptUnits.length > 0 && scriptUnits[0].kind === 'srt';
  const hasUserScript = !!(params.srtOrNotes && params.srtOrNotes.trim());
  if (hasUserScript) {
    const enforced = enforceOneScenePerLine(scenes, scriptUnits, {
      skillId: finalSkill.id,
      skillStyleName: styleRes.style,
      generatedMode: !isSrtMode,
    });
    scenes = enforced.scenes;
    scriptUnits = [...scriptUnits, ...enforced.addedUnits];
  }
  const split = splitScenesPerLine(scenes, { generatedMode: !isSrtMode, skillStyleName: styleRes.style });
  scenes = split.scenes;
  scriptUnits = [...scriptUnits, ...split.addedUnits];
  if (!isSrtMode) {
    scriptUnits = scenes.map((s, i) => ({
      id: s.sourceUnitId || `sen-line-${i + 1}`,
      kind: 'sentence' as const,
      text: s.narration || s.subtitleText || '',
      startSec: 0,
      endSec: 0,
      durationSec: Math.max(2, s.durationSec || 5),
    }));
    scenes = scenes.map((s, i) => ({
      ...s,
      sourceUnitId: scriptUnits[i].id,
      sourceText: scriptUnits[i].text,
    }));
  }

  // Design director: diversify per skill + keep elements out of the text band + dedupe screen text
  const seed = Array.from(params.topic).reduce((a, c) => a + c.charCodeAt(0), 0) % 7;
  scenes = diversifyScenes(scenes, {
    skillId: finalSkill.id,
    isCalm: isCalmOrIslamic,
    seed,
    lockTransition: !!(params.transitionsMode && params.transitionsMode !== 'Auto'),
  });
  scenes = scenes.map((s, i) =>
    dedupeScreenText({
      ...s,
      elements: layoutElements(s.elements as any, {
        seed: i,
        hasArabic: !!s.arabicText,
        hasRef: !!s.referenceText,
      }),
    }),
  );

  // Scene recipes: apply recipe layout/motion/sound, enforce rhythm, sync cuts+SFX to the beat.
  scenes = enforceRhythm(scenes);
  scenes = beatSync(scenes, 100);

  // Subject visuals (deterministic, last): every scene gets a real picture
  // (model's valid illustrationSvg, else a subject SVG template), a
  // subject-matched element, and a rotating background style. Runs last so
  // no recipe/diversify step can overwrite the picture with a "?" again.
  scenes = assignSceneVisuals(scenes);
  scenes = enforceGlobalTitleUniqueness(scenes);
  // Big on-screen text must not copy the caption and must not repeat anywhere in the video.
  scenes = uniquifyScreenText(scenes);

  // Stage 2: one small focused model call per scene draws a picture of what the
  // line says (artSource:'ai'); any failure keeps the deterministic template.
  // maxScenes was capped at 8, so scenes 9+ never got AI art, by design —
  // raised to cover every scene; each fallback is now logged instead of silent.
  if (process.env.BORNO_AI_ART !== '0') {
    try {
      scenes = await paintScenes(scenes as any, {
        concurrency: 2,
        maxScenes: scenes.length,
        log: (m) => console.warn(m),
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

  // Script-to-scene post-pass: bind every scene to its script unit.
  // Model-provided sourceUnitId wins when valid; otherwise match by text.
  const unitById = new Map(scriptUnits.map((u) => [u.id, u]));
  scenes = scenes.map((s) => {
    let unit = s.sourceUnitId ? unitById.get(s.sourceUnitId) : undefined;
    if (!unit) unit = matchSceneToUnit(s, scriptUnits);
    return {
      ...s,
      sourceUnitId: unit?.id,
      sourceText: unit?.text,
      ...(unit?.kind === 'srt' ? { srtStartSec: unit.startSec, srtEndSec: unit.endSec } : {}),
      requiredSkill: isKnownSkillId(s.requiredSkill) ? s.requiredSkill : finalSkill.id,
      visualConcept: s.visualConcept || extractVisualConcept(s),
    };
  });

  // Duration enforcement (deterministic, after every duration-mutating step):
  // the model is only asked to fit the requested total, and per-line
  // splitting multiplies scene time — without this a 30s request could come
  // out ~60s. Scenes are rescaled to the requested total MINUS the end card
  // (the finished video is scenes + end card), so the delivered video
  // matches whatever length the user asked for. SRT mode is excluded: cue
  // times are the source of truth there.
  if (!isSrtMode) {
    const rescaled = rescaleScenesToTargetDuration(scenes, sceneTargetSec);
    if (rescaled.rescaled) {
      const factor = rescaled.afterSec / Math.max(1, rescaled.beforeSec);
      const newDurByUnit = new Map<string, number>();
      rescaled.scenes.forEach((s) => {
        if (s.sourceUnitId) newDurByUnit.set(s.sourceUnitId, Number(s.durationSec) || 0);
      });
      scriptUnits = scriptUnits.map((u) => {
        const d = newDurByUnit.get(u.id);
        return d !== undefined ? { ...u, durationSec: d } : { ...u, durationSec: Math.max(2, Math.round((u.durationSec || 0) * factor * 10) / 10) };
      });
      scenes = rescaled.scenes;
      console.warn(
        `[duration] rescaled ${rescaled.beforeSec}s -> ${rescaled.afterSec}s for ${sceneTargetSec}s scene target (${totalSec}s requested incl. ${endCardSec}s end card, ${scenes.length} scenes)`,
      );
    }
  }

  // Coverage + QA (pure, always run) — reported truthfully, never faked.
  const scriptCoverage = checkScriptCoverage(
    scriptUnits,
    scenes.map((s) => ({
      sceneId: s.id,
      sourceUnitId: s.sourceUnitId,
      narration: s.narration,
      subtitleText: s.subtitleText,
    })),
  );
  // Steps are 'done' ONLY because this generation call actually ran and
  // produced the plan — bound to its execution id, provider, model, latency.
  // Every spoken phrase gets its own picture/camera beat, and every sound effect lands on a real spoken word.
  scenes = planPhrasePictures(scenes as any) as any;
  scenes = planSfx(scenes as any, { forbidden: isCalmOrIslamic ? SFX_NOT_ISLAMIC : undefined }) as any;
  const qualityReport = scoreScenes(scenes as any, { scriptUnits: scriptUnits.length, summary: parsed.summary, skillReason: parsed.skillReason, targetDurationSec: totalSec, endCardSec });
  const planExecutionId = newExecutionId();
  const stepRecords = bindStepsToExecution(parsed.steps ?? [], {
    ok: true,
    executionId: planExecutionId,
    providerId: res.providerId,
    providerName: res.providerName,
    modelId: res.modelId,
    latencyMs: res.latencyMs,
  });
  const executionSummary = summarizeExecution(stepRecords);
  const qaReport = runFullQa({
    scenes,
    units: scriptUnits,
    totalDurationSec: totalSec,
    characterBibleNames: (parsed.characterBible || []).map((c) => c.name).filter(Boolean),
    skillIds: directorSkillIds,
    executionAllDone: executionSummary.allDone,
  });

  // Live QA agent review (best-effort, one extra call): the QA agent really
  // runs and its verdict is recorded. A QA failure never hides the plan,
  // and a failed QA call is reported as failed — never as passed.
  try {
    const qaReview = await runBuiltInAgentTask({
      agent: 'qa',
      prompt: `Review this video plan for production readiness. Scenes: ${scenes
        .map(
          (s, i) =>
            `#${i + 1} ${s.id} (${s.durationSec}s) narration="${(s.narration || '').slice(0, 120)}" visualPrompt=${(s.visualPrompt || '').length} chars`,
        )
        .join(' | ')}. Coverage: ${scriptCoverage.mappedUnits}/${scriptCoverage.totalUnits} units mapped. Reply JSON only: {"verdict":"pass"|"fail","issues":["..."],"suggestions":["..."]}`,
      jsonMode: true,
      providerId: params.providerId,
      modelId: params.modelId,
      timeoutMs: 30000,
    });
    let verdict: 'pass' | 'fail' = 'fail';
    let issues: string[] = [];
    try {
      const parsedQa = JSON.parse(qaReview.output) as { verdict?: string; issues?: unknown };
      verdict = parsedQa.verdict === 'pass' ? 'pass' : 'fail';
      issues = Array.isArray(parsedQa.issues) ? parsedQa.issues.map(String) : [];
    } catch {
      issues = ['QA agent reply was not valid JSON'];
    }
    qaReport.checks.push({
      id: 'qa-agent-review',
      name: 'QA agent review',
      passed: verdict === 'pass',
      detail:
        verdict === 'pass'
          ? `QA agent (${qaReview.providerName}/${qaReview.modelId}) approved the plan.`
          : `QA agent issues: ${issues.join('; ') || 'unspecified'}`,
    });
  } catch (e) {
    qaReport.checks.push({
      id: 'qa-agent-review',
      name: 'QA agent review',
      passed: false,
      detail: `QA agent চালানো যায়নি: ${e instanceof Error ? e.message : String(e)}`,
    });
  }
  qaReport.failedIds = qaReport.checks.filter((c) => !c.passed).map((c) => c.id);
  qaReport.passed = qaReport.failedIds.length === 0;
  qaReport.summaryBn = qaReport.passed
    ? 'সব QA যাচাই পাস করেছে।'
    : `${qaReport.checks.length}টি যাচাইয়ের মধ্যে ${qaReport.failedIds.length}টি ব্যর্থ: ${qaReport.failedIds.join(', ')}।`;

  params.onProgress?.({
    stage: 'visuals',
    status: 'done',
    labelBn: 'ভিজ্যুয়াল ও দৃশ্য সজ্জা প্রস্তুত',
    labelEn: 'Visual direction finalized',
  });
  params.onProgress?.({
    stage: 'audio',
    status: 'running',
    labelBn: 'ভয়েস, সাউন্ড ইফেক্ট ও সাবটাইটেল যুক্ত হচ্ছে...',
    labelEn: 'Synchronizing audio cues & subtitles...',
  });

  const isAutoProvider = !params.providerId || params.providerId.toLowerCase() === 'auto';
  const autoDecisions: AutoDecisionRecord[] = [
    {
      key: 'duration',
      mode: durRes.mode,
      resolvedValue: `${scenes.reduce((acc, s) => acc + s.durationSec, 0)}s`,
      reason: durRes.reason,
    },
    {
      key: 'aspectRatio',
      mode: arRes.mode,
      resolvedValue: arRes.aspectRatio,
      reason: arRes.reason,
    },
    {
      key: 'visualStyle',
      mode: styleRes.mode,
      resolvedValue: styleRes.style,
      reason: styleRes.reason,
    },
    {
      key: 'theme',
      mode: themeRes.mode,
      resolvedValue: themeRes.theme,
      reason: themeRes.reason,
    },
    {
      key: 'language',
      mode: langRes.mode,
      resolvedValue: langRes.language,
      reason: langRes.reason,
    },
    {
      key: 'provider',
      mode: isAutoProvider ? 'auto' : 'manual',
      resolvedValue: `${res.providerName} (${res.modelId})`,
      reason: isAutoProvider
        ? 'Selected highest-priority configured provider matching capabilities'
        : `User selected ${res.providerName}`,
    },
    {
      key: 'voice',
      mode: avRes.voiceModeType,
      resolvedValue: avRes.resolvedVoice === 'none' ? 'Script + Ambience' : avRes.resolvedVoice,
      reason: avRes.voiceReason,
    },
    {
      key: 'assets',
      mode: avRes.assetsModeType,
      resolvedValue: avRes.resolvedAssets,
      reason: `Paired ${avRes.resolvedAssets} with ${finalSkill.nameEn}`,
    },
    {
      key: 'music',
      mode: avRes.musicModeType,
      resolvedValue: avRes.resolvedMusic,
      reason: `Matched ${avRes.resolvedMusic} ambience to ${themeRes.theme} mood`,
    },
    {
      key: 'subtitles',
      mode: avRes.subtitlesModeType,
      resolvedValue: avRes.resolvedSubtitles ? 'Enabled' : 'Disabled',
      reason: avRes.resolvedSubtitles ? 'Timed captions synchronized to scenes' : 'Captions disabled',
    },
    {
      key: 'transitions',
      mode: avRes.transitionsModeType,
      resolvedValue: avRes.resolvedTransition,
      reason: `Default ${avRes.resolvedTransition} transition selected for pacing`,
    },
  ];

  return {
    plan: {
      taskId,
      topic: params.topic,
      summary: parsed.summary || params.topic,
      estimatedDurationSec: scenes.reduce((acc, s) => acc + s.durationSec, 0) + endCardSec,
      aspectRatio: arRes.aspectRatio,
      language: langRes.language,
      theme: themeRes.theme,
      skillId: finalSkill.id,
      skillName: finalSkill.nameBn,
      skillReason: parsed.skillReason?.trim() || selection.autoReasonBn,
      skillIds: directorSkillIds,
      resolvedVisualStyle: styleRes.style,
      resolvedMusicStyle: avRes.resolvedMusic,
      resolvedNarrationProvider: avRes.resolvedVoice,
      resolvedSubtitlesEnabled: avRes.resolvedSubtitles,
      resolvedTransition: avRes.resolvedTransition,
      resolvedAssetsMode: avRes.resolvedAssets,
      autoDecisions,
      ...(Array.isArray(parsed.characterBible) && parsed.characterBible.length > 0
        ? { characterBible: parsed.characterBible }
        : {}),
      ...(Array.isArray(parsed.beats) && parsed.beats.length > 0 ? { beats: parsed.beats } : {}),
      ...(Array.isArray(parsed.posePlan) && parsed.posePlan.length > 0
        ? { posePlan: parsed.posePlan }
        : {}),
      steps: stepRecords,
      proposedScenes: scenes,
      scriptCoverage,
      qualityReport,
      scriptReview,
      qaReport,
      agentExecution: executionSummary,
    },
    providerId: res.providerId,
    providerName: res.providerName,
    modelId: res.modelId,
    latencyMs: res.latencyMs,
    failoverAttempted: res.failoverAttempted,
    attempts: res.attempts,
  };
}

/**
 * Execute ONE plan step for real via its specialist agent (individual call,
 * bounded retry). Used by POST /api/agent/step and by any client that wants
 * a step re-run honestly. The returned record is 'done' only when the agent
 * actually returned output; failures carry the real error and attempt count.
 */
export async function runAgentStep(params: {
  stepId: string;
  agent: AgentRole;
  title: string;
  description: string;
  taskContext: string;
  providerId?: string;
  modelId?: string;
}): Promise<{
  record: import('./agentExecution.ts').AgentStepRecord;
  output: string;
  providerId: string;
  providerName: string;
  modelId: string;
  latencyMs: number;
  failoverAttempted: boolean;
  attempts: import('../src/types/bornomotion.ts').AgentAttemptDiagnostic[];
}> {
  const executionId = newExecutionId();
  const startedAt = Date.now();
  const prompt = `Task step: ${params.title}\n${params.description}\n\nProduction context:\n${params.taskContext.slice(0, 8000)}`;
  try {
    const { value: res, attempts } = await runWithRetry(
      () =>
        runBuiltInAgentTask({
          agent: params.agent,
          prompt,
          providerId: params.providerId,
          modelId: params.modelId,
        }),
      3,
    );
    return {
      record: {
        id: params.stepId,
        agent: params.agent,
        title: params.title,
        description: params.description,
        status: 'done',
        executionId,
        providerId: res.providerId,
        providerName: res.providerName,
        modelId: res.modelId,
        latencyMs: res.latencyMs,
        outputRef: 'agent-output',
      },
      output: res.output,
      providerId: res.providerId,
      providerName: res.providerName,
      modelId: res.modelId,
      latencyMs: res.latencyMs,
      failoverAttempted: res.failoverAttempted,
      attempts: res.attempts,
    };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    throw Object.assign(new Error(message), {
      stepRecord: {
        id: params.stepId,
        agent: params.agent,
        title: params.title,
        description: params.description,
        status: 'failed' as const,
        executionId,
        latencyMs: Date.now() - startedAt,
        error: message,
      },
    });
  }
}

export async function runTargetedProjectEdit(params: {
  project: BornoProject;
  instruction: string;
  providerId?: string;
  modelId?: string;
}): Promise<{
  explanation: string;
  diffSummary: string;
  updatedScenes?: SceneItem[];
  updatedFiles?: { path: string; content: string }[];
  visualPatch?: Partial<BornoProject['visual']>;
  providerId: string;
  providerName: string;
  modelId: string;
  latencyMs: number;
  failoverAttempted: boolean;
  agentRole: AgentRole;
}> {
  const isCodeProject = params.project.projectType !== 'bornomotion-scenes';
  const activeSkill = getSkillById(params.project.skillId);
  const skillBlock = activeSkill
    ? `\n\n${buildSkillPromptFence(activeSkill, { compact: true })}\nIMPORTANT: Preserve all ACTIVE SKILL rules during edits (e.g., if foysal-ultra-fusion, never paraphrase verbatim captions; if motion-graphics, keep max 2 lines on screen, 1 highlight keyword, hard cuts only, flat vector visuals; if stickman-animation, keep joint pose rules and flat vector sets).\n`
    : '';

  const systemInstruction = isCodeProject
    ? `You are the BornoMotion Coding & Animation Agent. Modify ONLY the necessary files to satisfy the user's request without breaking existing structure.${skillBlock}
Return strictly valid JSON:
{
  "explanation": "Short summary of what changed",
  "diffSummary": "Concise diff description of modified lines/files",
  "updatedFiles": [
    { "path": "exact/file/path", "content": "full updated file content" }
  ]
}`
    : `You are the BornoMotion Design & Animation Agent. Modify ONLY the necessary scenes or visual settings to satisfy the user's request.${skillBlock}
Return strictly valid JSON:
{
  "explanation": "Short summary of what changed",
  "diffSummary": "Concise diff description",
  "visualPatch": {},
  "updatedScenes": []
}
Include full scenes array only if scenes changed; otherwise omit or keep unchanged scenes intact.`;

  const contextPayload = isCodeProject
    ? params.project.files
        .filter((f) => !f.isBinaryDataUrl)
        .slice(0, 8)
        .map((f) => `--- FILE: ${f.path} ---\n${f.content.slice(0, 6000)}`)
        .join('\n\n')
    : JSON.stringify(
        {
          skillId: params.project.skillId,
          visual: params.project.visual,
          scenes: params.project.scenes,
        },
        null,
        2,
      );

  const prompt = `Project Title: ${params.project.name}
Project Type: ${params.project.projectType}
Active Skill ID: ${params.project.skillId || 'none'}
User Edit Request: ${params.instruction}

Current Project Context:
${contextPayload}`;

  const editAgentRole: AgentRole = isCodeProject ? 'coding' : 'design';
  const { parsed, res } = await generateJsonWithRecovery<{
    explanation: string;
    diffSummary: string;
    updatedScenes?: SceneItem[];
    updatedFiles?: { path: string; content: string }[];
    visualPatch?: Partial<BornoProject['visual']>;
  }>(
    {
      agentRole: editAgentRole,
      requiredCapabilities: isCodeProject
        ? ['text', 'coding', 'jsonOutput']
        : ['text', 'jsonOutput'],
      systemInstruction,
      prompt,
      jsonMode: true,
      preferredProviderId: params.providerId,
      preferredModelId: params.modelId,
    },
    (o) =>
      typeof o?.explanation === 'string' && o.explanation.trim()
        ? null
        : 'explanation নেই',
  );

  // Guard active skill constraints on edited scenes
  let sanitizedScenes = parsed.updatedScenes;
  if (sanitizedScenes && activeSkill) {
    sanitizedScenes = sanitizedScenes.map((sc) => ({
      ...sc,
      onScreenText: clampTwoLines(sc.onScreenText || ''),
      transition: activeSkill.id === 'motion-graphics' ? 'cut' : sc.transition,
    }));
  }

  return {
    explanation: parsed.explanation || 'Updated project according to your request.',
    diffSummary: parsed.diffSummary || 'Targeted edit applied.',
    updatedScenes: sanitizedScenes,
    updatedFiles: parsed.updatedFiles,
    visualPatch: parsed.visualPatch,
    providerId: res.providerId,
    providerName: res.providerName,
    modelId: res.modelId,
    latencyMs: res.latencyMs,
    failoverAttempted: res.failoverAttempted,
    agentRole: editAgentRole,
  };
}

export async function runAutoRepairCode(params: {
  files: { path: string; content: string }[];
  entryFile: string;
  errorLogs: string;
  providerId?: string;
  modelId?: string;
  skillId?: string;
}): Promise<{
  diagnosis: string;
  diffSummary: string;
  patchedFiles: { path: string; content: string }[];
  providerId: string;
  providerName: string;
  modelId: string;
  latencyMs: number;
  failoverAttempted: boolean;
}> {
  const activeSkill = getSkillById(params.skillId);
  const skillBlock = activeSkill
    ? `\n\n${buildSkillPromptFence(activeSkill, { compact: true })}\nRespect the active skill's layout, text, and vector rules while repairing errors.\n`
    : '';

  const systemInstruction = `You are the BornoMotion Debugging Agent. Diagnose the build/runtime error and return the minimal non-destructive patch.${skillBlock}
Return strictly valid JSON:
{
  "diagnosis": "Root cause explanation",
  "diffSummary": "What minimal fix was applied",
  "patchedFiles": [
    { "path": "exact/file/path", "content": "fixed full file content" }
  ]
}`;

  const fileContext = params.files
    .slice(0, 6)
    .map((f) => `--- FILE: ${f.path} ---\n${f.content.slice(0, 7000)}`)
    .join('\n\n');

  const { parsed, res } = await generateJsonWithRecovery<{
    diagnosis: string;
    diffSummary: string;
    patchedFiles: { path: string; content: string }[];
  }>(
    {
      agentRole: 'debugging',
      requiredCapabilities: ['text', 'coding', 'jsonOutput'],
      systemInstruction,
      prompt: `Entry File: ${params.entryFile}\nErrors:\n${params.errorLogs}\n\nFiles:\n${fileContext}`,
      jsonMode: true,
      preferredProviderId: params.providerId,
      preferredModelId: params.modelId,
    },
    (o) => (Array.isArray(o?.patchedFiles) ? null : 'patchedFiles নেই'),
  );

  return {
    diagnosis: parsed.diagnosis || 'Syntax or runtime issue fixed.',
    diffSummary: parsed.diffSummary || 'Minimal repair applied.',
    patchedFiles: parsed.patchedFiles || [],
    providerId: res.providerId,
    providerName: res.providerName,
    modelId: res.modelId,
    latencyMs: res.latencyMs,
    failoverAttempted: res.failoverAttempted,
  };
}

export async function runAudioToScenesOrSrt(params: {
  mode: 'voice-to-scene' | 'video-to-subtitles';
  transcriptOrNotes?: string;
  audioBase64?: { mimeType: string; data: string };
  language: ContentLanguage;
  providerId?: string;
  modelId?: string;
}): Promise<{
  srt: string;
  scenes: SceneItem[];
  providerId: string;
  providerName: string;
  modelId: string;
  latencyMs: number;
  failoverAttempted: boolean;
}> {
  const systemInstruction = `You are the BornoMotion Audio & Subtitle Agent.
Convert the provided audio or spoken transcript into timed SRT subtitles and BornoMotion video scenes.
Return strictly valid JSON:
{
  "srt": "1\\n00:00:00,000 --> 00:00:04,000\\nSubtitle text\\n\\n2\\n...",
  "scenes": [
    {
      "id": "sc-1",
      "title": "Scene title",
      "durationSec": 4,
      "narration": "Spoken line",
      "onScreenText": "Key headline",
      "subtitleText": "Subtitle text",
      "camera": "zoom-in",
      "visualPrompt": "Background mood",
      "backgroundType": "gradient",
      "backgroundColor": "#062018",
      "accentColor": "#34D399",
      "transition": "fade"
    }
  ]
}`;

  const prompt = params.audioBase64
    ? `Transcribe and segment this audio into timed ${params.language} SRT subtitles and storyboard scenes.`
    : `Segment this spoken script/notes into timed ${params.language} SRT subtitles and storyboard scenes:\n${params.transcriptOrNotes || ''}`;

  const reqCaps: AgentRequiredCapability[] = params.audioBase64
    ? ['text', 'audioInput', 'jsonOutput']
    : ['text', 'jsonOutput'];

  const { parsed, res } = await generateJsonWithRecovery<{
    srt: string;
    scenes: SceneItem[];
  }>(
    {
      agentRole: 'audio',
      requiredCapabilities: reqCaps,
      systemInstruction,
      prompt,
      jsonMode: true,
      preferredProviderId: params.providerId,
      preferredModelId: params.modelId,
      audioBase64: params.audioBase64,
    },
    (o) =>
      typeof o?.srt === 'string' && Array.isArray(o?.scenes)
        ? null
        : 'srt বা scenes নেই',
  );

  return {
    srt: parsed.srt || '',
    scenes: (parsed.scenes ?? []).map((s, idx) => ({
      id: s.id || `sc-aud-${idx + 1}`,
      title: s.title || `Scene ${idx + 1}`,
      durationSec: Math.max(2, Number(s.durationSec) || 4),
      narration: s.narration || '',
      onScreenText: s.onScreenText || s.title || '',
      subtitleText: s.subtitleText || s.narration || '',
      camera: s.camera || 'zoom-in',
      visualPrompt: s.visualPrompt || '',
      backgroundType: 'gradient',
      backgroundColor: s.backgroundColor || '#062018',
      accentColor: s.accentColor || '#34D399',
      transition: s.transition || 'fade',
    })),
    providerId: res.providerId,
    providerName: res.providerName,
    modelId: res.modelId,
    latencyMs: res.latencyMs,
    failoverAttempted: res.failoverAttempted,
  };
}

/**
 * Unified execution entry point for ANY built-in BornoMotion agent
 * (Research, Script, Storyboard, Coding, Design, Animation, Audio, Debugging, QA, Orchestrator).
 * Routes strictly through the centralized provider access layer (`executeAgentAIRequest`).
 */
export async function runBuiltInAgentTask(params: {
  agent: AgentRole;
  prompt: string;
  context?: string;
  jsonMode?: boolean;
  providerId?: string;
  modelId?: string;
  requiredCapabilities?: AgentRequiredCapability[];
  timeoutMs?: number;
}): Promise<{
  ok: true;
  status: 'TASK_SUCCESS';
  agent: AgentRole;
  agentName: string;
  output: string;
  providerId: string;
  providerName: string;
  modelId: string;
  latencyMs: number;
  failoverAttempted: boolean;
  attempts: AgentAttemptDiagnostic[];
}> {
  const role: AgentRole = BUILT_IN_AGENTS[params.agent] ? params.agent : 'orchestrator';
  const def = BUILT_IN_AGENTS[role];

  const roleInstructions: Record<AgentRole, string> = {
    orchestrator:
      'You are the BornoMotion Master Orchestrator Agent. Coordinate research, script, storyboard, design, animation, audio, and QA cleanly and concisely.',
    research:
      'You are the BornoMotion Research Agent. Provide accurate, structured facts, hooks, audience insights, and concise talking points.',
    script:
      'You are the BornoMotion Script Agent. Write engaging, natural voiceover scripts and punchy on-screen copy with accurate Bengali/English spelling. Produce the script itself — never lecture the user about how to make a video, never list steps the viewer needs.',
    storyboard:
      'You are the BornoMotion Storyboard Agent. Break concepts into timed visual scenes with camera moves, transitions, and on-screen beats.',
    coding:
      'You are the BornoMotion Coding Agent. Produce clean, error-free React/Remotion TSX, HTML5 Canvas, CSS, or SVG motion code.',
    design:
      'You are the BornoMotion Design Agent. Specify cohesive color palettes, typography hierarchy, layout spacing, and visual polish.',
    animation:
      'You are the BornoMotion Animation Agent. Design smooth keyframes, spring easing, kinetic typography, camera motion, and transitions.',
    audio:
      'You are the BornoMotion Audio Agent. Craft timed SRT subtitles, voiceover pacing cues, SFX triggers, and ambience direction.',
    debugging:
      'You are the BornoMotion Debugging Agent. Identify root causes of code, build, or runtime errors and propose minimal, safe fixes.',
    qa:
      'You are the BornoMotion Quality Assurance Agent. Review scripts, scenes, code, and timing for accuracy, spelling, and production readiness.',
  };

  const fullPrompt = params.context?.trim()
    ? `${params.prompt.trim()}\n\nContext:\n${params.context.trim().slice(0, 8000)}`
    : params.prompt.trim();

  const res = await executeAgentAIRequest({
    agentRole: role,
    requiredCapabilities: params.requiredCapabilities ?? def.requiredCapabilities,
    systemInstruction: roleInstructions[role],
    prompt: fullPrompt,
    jsonMode: Boolean(params.jsonMode),
    preferredProviderId: params.providerId,
    preferredModelId: params.modelId,
    timeoutMs: params.timeoutMs,
  });

  return {
    ok: true,
    status: 'TASK_SUCCESS',
    agent: role,
    agentName: def.name,
    output: res.text,
    providerId: res.providerId,
    providerName: res.providerName,
    modelId: res.modelId,
    latencyMs: res.latencyMs,
    failoverAttempted: res.failoverAttempted,
    attempts: res.attempts,
  };
}

export type StudioTurnIntent = 'chat' | 'create' | 'edit';

export function classifyStudioTurnIntent(
  message: string,
  hasActiveProject: boolean,
): StudioTurnIntent {
  const trimmed = message.trim();
  const lower = trimmed.toLowerCase();

  const explicitCreateCue =
    /(\d+\s*(সেকেন্ড|মিনিট|sec|second|seconds|min|minute|minutes)|[০-৯]+\s*(সেকেন্ড|মিনিট)|বানাও|তৈরি কর|বানিয়ে দাও|বানাতে চাই|তৈরি করে দাও|create a |make a |make an |generate a |generate video|produce a |build a video|new video|আরেকটি ভিডিও|নতুন ভিডিও)/i.test(
      lower,
    );

  const explicitEditCue =
    hasActiveProject &&
    !explicitCreateCue &&
    /(বদলাও|পরিবর্তন|চেঞ্জ|যোগ কর|মুছে|ছোট কর|বড় কর|রঙ|কালার|ফন্ট|সিন |দৃশ্য |সাবটাইটেল|অডিও|মিউজিক|ভয়েস|ঠিক কর|অ্যানিমেট|change |edit |update |modify |tweak |adjust |add |remove |delete |make it |shorter|longer|faster|slower|color|palette|caption|subtitle|music|scene |animate |fix )/i.test(
      lower,
    );

  if (explicitEditCue) {
    return 'edit';
  }

  const questionOrAdviceCue =
    /(\?|কিভাবে|কীভাবে|কী ধরনের|কেমন ভিডিও|আইডিয়া|পরামর্শ|সাজেশন|ব্যাখ্যা|বলো তো|হ্যালো|হাই|সালাম|কেমন আছ|ধন্যবাদ|thanks|thank you|hello|hi\b|hey\b|ideas?|brainstorm|suggest|advice|tips|how do i|how to|what kind|what should|help me)/i.test(
      lower,
    );

  if (questionOrAdviceCue && !explicitCreateCue) {
    return 'chat';
  }

  // Short casual greetings without production brief stay conversational
  // BORNO_INTENT_FIX: only real greetings/thanks stay chat; any other short topic (e.g. "কফির উপকারিতা") makes a video.
  if (!explicitCreateCue && trimmed.split(/\s+/).length <= 3 && /^(হ্যালো|হাই|সালাম|আসসালামু|ধন্যবাদ|শুভ|ওকে|ঠিক আছে|hello|hi|hey|thanks|thank you|ok|okay|good)(?:\s|$|[!.,।?])/i.test(lower)) {
    return 'chat';
  }

  return 'create';
}

export function buildProjectFromTaskPlan(plan: AgentTaskPlan): BornoProject {
  const baseVisual = structuredClone(BUILTIN_TEMPLATES[0].visual);
  baseVisual.title = plan.topic.slice(0, 60);
  baseVisual.topic = plan.topic;
  baseVisual.aspectRatio = plan.aspectRatio as AspectRatio;
  if (typeof plan.resolvedSubtitlesEnabled === 'boolean') {
    baseVisual.captionEnabled = plan.resolvedSubtitlesEnabled;
  }

  const appliedSkill = getSkillById(plan.skillId);
  if (appliedSkill?.styleDefaults) {
    const defaults = appliedSkill.styleDefaults;
    if (defaults.fps === 24 || defaults.fps === 30) {
      baseVisual.fps = defaults.fps;
    }
    if (defaults.fontFamily) {
      baseVisual.fontFamily = defaults.fontFamily as ProjectVisualSettings['fontFamily'];
    }
    if (defaults.backgroundColor) {
      baseVisual.backgroundColor = defaults.backgroundColor;
    }
    if (defaults.accentColor) {
      baseVisual.accentColor = defaults.accentColor;
    }
    if (defaults.brandBoxText) {
      baseVisual.endCardText = defaults.brandBoxText;
    }
    if (defaults.captionStyle) {
      baseVisual.captionStyle = defaults.captionStyle;
    }
  }

  const baseAudio = structuredClone(BUILTIN_TEMPLATES[0].audio);
  if (plan.resolvedMusicStyle) {
    baseAudio.musicStyle = plan.resolvedMusicStyle;
  }
  if (plan.resolvedNarrationProvider) {
    baseAudio.narrationProvider = plan.resolvedNarrationProvider;
  }

  const now = new Date().toISOString();
  const project: BornoProject = {
    id: `bm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: plan.topic.slice(0, 60),
    description: plan.summary,
    projectType: 'bornomotion-scenes',
    entryFile: 'project.json',
    theme: plan.theme,
    language: plan.language,
    skillId: plan.skillId,
    createdAt: now,
    updatedAt: now,
    visual: baseVisual,
    audio: baseAudio,
    scenes: plan.proposedScenes,
    files: [],
    qualityReport: plan.qualityReport,
    checkpoints: [
      {
        id: `chk-init-${Date.now().toString(36)}`,
        createdAt: now,
        label: 'Initial AI Studio Creation',
        author: 'agent',
        summary: `Created ${plan.proposedScenes.length} scenes (${plan.aspectRatio})`,
        snapshot: {
          projectType: 'bornomotion-scenes',
          entryFile: 'project.json',
          scenes: structuredClone(plan.proposedScenes),
          files: [],
          visual: structuredClone(baseVisual),
          audio: structuredClone(baseAudio),
        },
      },
    ],
  };
  return project;
}

export async function runConversationalStudioTurn(params: {
  message: string;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  activeProject?: BornoProject | null;
  forceIntent?: StudioTurnIntent;
  duration?: DurationPreset;
  aspectRatio?: AutoAspectRatio;
  language?: ContentLanguage;
  uiLanguage?: UILanguage;
  theme?: ProjectTheme;
  visualStyle?: VisualStylePreset;
  voiceMode?: VoiceSelectionMode;
  visualAssetsMode?: VisualAssetsMode;
  musicSfxMode?: MusicSfxMode;
  subtitlesMode?: SubtitlesMode;
  transitionsMode?: TransitionsMode;
  srtOrNotes?: string;
  providerId?: string;
  modelId?: string;
  skillId?: string;
  planFirst?: boolean;
  onProgress?: (ev: StudioStageEvent) => void;
}): Promise<{
  ok: true;
  intent: 'chat' | 'plan' | 'create' | 'edit';
  reply: string;
  suggestedVideoPrompt?: string;
  plan?: AgentTaskPlan;
  project?: BornoProject;
  diffSummary?: string;
  /** Web search for this turn (chat intent only): results + sources, or the failure reason. */
  webSearch?: WebSearchOutcome;
  providerId: string;
  providerName: string;
  modelId: string;
  latencyMs: number;
  failoverAttempted: boolean;
}> {
  const message = params.message.trim();
  const hasActiveProject = Boolean(
    params.activeProject &&
      (params.activeProject.scenes.length > 0 || params.activeProject.files.length > 0),
  );
  const intent = params.forceIntent || classifyStudioTurnIntent(message, hasActiveProject);
  const uiLang = params.uiLanguage || 'bn';

  if (intent === 'chat') {
    params.onProgress?.({
      stage: 'thinking',
      status: 'running',
      labelBn: 'আপনার কথা বুঝে উত্তর তৈরি হচ্ছে...',
      labelEn: 'Thinking through your request...',
    });

    const recentHistory = (params.history ?? [])
      .slice(-6)
      .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text.slice(0, 400)}`)
      .join('\n');

    const activeSummary = params.activeProject
      ? `Active preview project: "${params.activeProject.name}" (${params.activeProject.scenes.length} scenes, ${params.activeProject.visual.aspectRatio}, theme ${params.activeProject.theme}).`
      : 'No active preview project loaded yet.';

    // Web search: when the question needs external facts the model cannot
    // know, look them up first (free, no key). A failed search never
    // blocks the chat — the model answers from its own knowledge and says
    // so honestly. Covers the Studio chat and /api/agent/chat (both route
    // through this 'chat' branch).
    let webSearch: WebSearchOutcome | undefined;
    if (needsWebSearch(message)) {
      params.onProgress?.({
        stage: 'thinking',
        status: 'running',
        labelBn: 'তথ্য খুঁজছি...',
        labelEn: 'Looking up information...',
      });
      webSearch = await searchWeb(message, { maxResults: 3 });
    }
    const searchBlock = webSearch ? formatSearchResultsForPrompt(webSearch) : '';

    const { parsed, res } = await generateJsonWithRecovery<{
      reply: string;
      suggestedVideoPrompt?: string;
    }>(
      {
        agentRole: 'orchestrator',
        requiredCapabilities: ['text', 'jsonOutput'],
        systemInstruction: `You are BornoMotion AI, a helpful, concise, creative video director inside BornoMotion Studio.
The user is currently having a conversation or brainstorming with you (NOT asking to render a full storyboard JSON yet).
Respond naturally in the same language as the user's message (default ${uiLang === 'bn' ? 'Bengali' : 'English'} if unclear).
Be practical, warm, and concise (2-5 short sentences or crisp bullet points).
If it makes sense to offer a ready-to-produce video idea based on what you discussed, include "suggestedVideoPrompt" as a short 1-sentence prompt the user can click to create a video; otherwise omit it or leave empty.
Return strictly valid JSON:
{
  "reply": "Your natural conversational answer",
  "suggestedVideoPrompt": "Optional short prompt to create a video"
}`,
        prompt: `${activeSummary}\n${recentHistory ? `Recent conversation:\n${recentHistory}\n\n` : ''}${searchBlock ? `${searchBlock}\n\n` : ''}User message: ${message}`,
        jsonMode: true,
        preferredProviderId: params.providerId,
        preferredModelId: params.modelId,
      },
      (o) => (typeof o?.reply === 'string' && o.reply.trim() ? null : 'reply নেই'),
    );

    params.onProgress?.({
      stage: 'thinking',
      status: 'done',
      labelBn: 'উত্তর প্রস্তুত',
      labelEn: 'Response ready',
    });

    return {
      ok: true,
      intent: 'chat',
      reply: parsed.reply.trim(),
      suggestedVideoPrompt: parsed.suggestedVideoPrompt?.trim() || undefined,
      webSearch,
      providerId: res.providerId,
      providerName: res.providerName,
      modelId: res.modelId,
      latencyMs: res.latencyMs,
      failoverAttempted: res.failoverAttempted,
    };
  }

  if (intent === 'edit' && params.activeProject) {
    params.onProgress?.({
      stage: 'understanding',
      status: 'running',
      labelBn: 'প্রজেক্টের পরিবর্তন বিশ্লেষণ হচ্ছে...',
      labelEn: 'Analyzing requested edit...',
    });

    const store = loadStore();
    let targetProj = store.projects.find((p) => p.id === params.activeProject!.id);
    if (!targetProj) {
      targetProj = structuredClone(params.activeProject);
      store.projects.unshift(targetProj);
    }

    const chk: ProjectCheckpoint = {
      id: `chk-chat-${Date.now().toString(36)}`,
      createdAt: new Date().toISOString(),
      label: 'Before Chat Refinement',
      author: 'agent',
      summary: message.slice(0, 80),
      snapshot: {
        projectType: targetProj.projectType,
        entryFile: targetProj.entryFile,
        scenes: structuredClone(targetProj.scenes),
        files: structuredClone(targetProj.files),
        visual: structuredClone(targetProj.visual),
        audio: structuredClone(targetProj.audio),
      },
    };
    targetProj.checkpoints = [chk, ...(targetProj.checkpoints || [])].slice(0, 25);

    params.onProgress?.({
      stage: 'understanding',
      status: 'done',
      labelBn: 'পরিবর্তন চিহ্নিত হয়েছে',
      labelEn: 'Edit scope identified',
    });
    params.onProgress?.({
      stage: 'editing',
      status: 'running',
      labelBn: 'দৃশ্য ও প্রিভিউ আপডেট হচ্ছে...',
      labelEn: 'Applying targeted edits to preview...',
    });

    const editRes = await runTargetedProjectEdit({
      project: targetProj,
      instruction: message,
      providerId: params.providerId,
      modelId: params.modelId,
    });

    if (editRes.visualPatch) {
      targetProj.visual = { ...targetProj.visual, ...editRes.visualPatch };
    }
    if (editRes.updatedScenes && editRes.updatedScenes.length > 0) {
      targetProj.scenes = editRes.updatedScenes;
    }
    if (editRes.updatedFiles && editRes.updatedFiles.length > 0) {
      for (const uf of editRes.updatedFiles) {
        const idx = targetProj.files.findIndex((f) => f.path === uf.path);
        if (idx !== -1) {
          targetProj.files[idx] = { ...targetProj.files[idx], content: uf.content };
        } else {
          targetProj.files.push({
            path: uf.path,
            content: uf.content,
            language: uf.path.endsWith('.tsx')
              ? 'tsx'
              : uf.path.endsWith('.css')
                ? 'css'
                : uf.path.endsWith('.html')
                  ? 'html'
                  : 'javascript',
          });
        }
      }
    }

    params.onProgress?.({
      stage: 'editing',
      status: 'done',
      labelBn: 'দৃশ্য আপডেট সম্পন্ন',
      labelEn: 'Scenes updated',
    });
    params.onProgress?.({
      stage: 'saving',
      status: 'running',
      labelBn: 'প্রিভিউ সংরক্ষণ হচ্ছে...',
      labelEn: 'Saving updated preview...',
    });

    targetProj.updatedAt = new Date().toISOString();
    saveStore(store);

    params.onProgress?.({
      stage: 'saving',
      status: 'done',
      labelBn: 'লাইভ প্রিভিউ আপডেট হয়েছে',
      labelEn: 'Live preview updated',
    });

    return {
      ok: true,
      intent: 'edit',
      reply: editRes.explanation,
      diffSummary: editRes.diffSummary,
      project: targetProj,
      providerId: editRes.providerId,
      providerName: editRes.providerName,
      modelId: editRes.modelId,
      latencyMs: editRes.latencyMs,
      failoverAttempted: editRes.failoverAttempted,
    };
  }

  // Create new video flow
  const planRes = await runMasterOrchestratorPlan({
    topic: message,
    duration: params.duration || 'Auto',
    aspectRatio: params.aspectRatio || 'Auto',
    language: params.language || 'Auto',
    uiLanguage: params.uiLanguage,
    theme: params.theme || 'Auto',
    visualStyle: params.visualStyle,
    voiceMode: params.voiceMode,
    visualAssetsMode: params.visualAssetsMode,
    musicSfxMode: params.musicSfxMode,
    subtitlesMode: params.subtitlesMode,
    transitionsMode: params.transitionsMode,
    srtOrNotes: params.srtOrNotes,
    providerId: params.providerId,
    modelId: params.modelId,
    skillId: params.skillId,
    onProgress: params.onProgress,
  });

  if (params.planFirst) {
    params.onProgress?.({
      stage: 'audio',
      status: 'done',
      labelBn: 'প্রোডাকশন প্ল্যান প্রস্তুত',
      labelEn: 'Production plan ready',
    });
    return {
      ok: true,
      intent: 'plan',
      reply: planRes.plan.summary,
      plan: planRes.plan,
      providerId: planRes.providerId,
      providerName: planRes.providerName,
      modelId: planRes.modelId,
      latencyMs: planRes.latencyMs,
      failoverAttempted: planRes.failoverAttempted,
    };
  }

  params.onProgress?.({
    stage: 'audio',
    status: 'done',
    labelBn: 'অডিও কিউ ও সাবটাইটেল যুক্ত হয়েছে',
    labelEn: 'Audio cues & subtitles ready',
  });
  params.onProgress?.({
    stage: 'saving',
    status: 'running',
    labelBn: 'প্রজেক্ট সংরক্ষণ ও প্রিভিউ প্রস্তুত হচ্ছে...',
    labelEn: 'Saving project & preparing live preview...',
  });

  const project = buildProjectFromTaskPlan(planRes.plan);
  const store = loadStore();
  store.projects.unshift(project);
  saveStore(store);

  params.onProgress?.({
    stage: 'saving',
    status: 'done',
    labelBn: 'লাইভ ভিডিও প্রিভিউ প্রস্তুত!',
    labelEn: 'Live video preview ready!',
  });

  return {
    ok: true,
    intent: 'create',
    reply: planRes.plan.summary,
    plan: planRes.plan,
    project,
    providerId: planRes.providerId,
    providerName: planRes.providerName,
    modelId: planRes.modelId,
    latencyMs: planRes.latencyMs,
    failoverAttempted: planRes.failoverAttempted,
  };
}
