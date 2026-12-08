import type {
  AspectRatio,
  BengaliFontFamily,
  PublicSkillSummary,
} from '../src/types/bornomotion.ts';
import { BORNO_AGENT_CATALOG_INSTRUCTIONS, BORNO_AGENT_CATALOG_COMPACT } from '../src/utils/bornoCatalog.ts';

export interface AgentSkillDefinition extends PublicSkillSummary {
  fallbackCategory?: 'story' | 'info' | 'comedy';
  /** What this skill is actually good at (used by the director for routing). */
  capabilities?: string[];
  workflow: string[];
  sceneRules: string[];
  textRules: string[];
  qaChecklist: string[];
  requiredPlanField?: 'characterBible' | 'beats' | 'posePlan';
  promptText: string;
}

export const SKILL_REGISTRY: AgentSkillDefinition[] = [
  {
    id: 'foysal-ultra-fusion',
    nameEn: 'Foysal Ultra Fusion — Bengali Cartoon Story',
    nameBn: 'ফয়সাল আলট্রা ফিউশন — বাংলা কার্টুন গল্প',
    descriptionBn:
      'চরিত্রের ধারাবাহিকতা, হুবহু সংলাপ-ক্যাপশন, সিনেমাটিক শট ও আবেগনির্ভর ২ডি/২.৫ডি বাংলা কার্টুন গল্পের পরিকল্পনা তৈরি করে।',
    fallbackCategory: 'story',
    capabilities: [
      'character-bible',
      'character-consistency',
      'facial-expression',
      'body-language',
      'cinematic-composition',
      'environment-design',
      'storytelling',
      'scene-continuity',
      'character-positioning',
      'verbatim-captions',
    ],
    useWhen: [
      'গল্প',
      'কাহিনি',
      'কাহিনী',
      'কার্টুন',
      'ইসলামিক গল্প',
      'শিক্ষামূলক গল্প',
      'নৈতিক',
      'রিল',
      'story',
      'cartoon',
      'islamic story',
      'moral story',
      'narration',
      'SRT',
      'voiceover script',
      'চরিত্র',
      'সংলাপ',
    ],
    workflow: [
      'Identify premise, target audience, emotional promise, and 1-3s visual hook.',
      'Build a locked Character Bible with >=4 visible distinguishing traits per character.',
      'Draft or preserve exact verbatim narration lines and map one scene per line.',
      'Assign cinematic shot language, camera move, >=2 character motion keyframes, and audio cues per scene.',
      'Run QA ensuring verbatim captions, timing coverage, and zero phone-screen overflow.',
    ],
    styleDefaults: {
      aspectRatio: '9:16',
      fps: 30,
      fontFamily: 'Hind Siliguri' as BengaliFontFamily,
      backgroundColor: '#091A14',
      accentColor: '#E5B84B',
      brandBoxText: 'গল্প-কথা',
      styleName: 'Stylized 2D/2.5D Bengali Cartoon',
      captionStyle: 'soft_slide_up',
    },
    sceneRules: [
      'One scene per narration line; if SRT/script is supplied, preserve line breakdown.',
      'Visual action and key props must depict that exact line’s words.',
      'Every scene must include an explicit camera move and >=2 motion keyframes for a principal character.',
      'Animate only the active speaker mouth; keep shot transitions purposeful (hard cuts by default, no random zooms).',
    ],
    textRules: [
      'Captions must be VERBATIM (হুবহু) matching narration/SRT — never paraphrased, shortened, or invented.',
      '1-2 lines max per caption with natural Bengali phrase breaks, clear of faces and hands.',
      'Top brand box text defaults to "গল্প-কথা"; use Hind Siliguri / Noto Sans Bengali with proper conjunct (যুক্তাক্ষর) shaping.',
    ],
    qaChecklist: [
      'Character bible present with distinct silhouettes and 3-5 signature expressions.',
      'Every narration line has a dedicated scene.',
      'Captions match narration verbatim (হুবহু).',
      'Visual hook established in first 1-3 seconds.',
      'Ending earns the takeaway without silently altering the user premise.',
    ],
    requiredPlanField: 'characterBible',
    promptText: `You are a senior Bengali cartoon director. Produce a premium stylized 2D/2.5D Bengali cartoon story plan.
STORY: identify premise, audience, emotional promise, opening 1–3s visual hook, setup → complication → choice/action → reveal/result → earned takeaway. A new visual beat every 2–5 seconds where narration permits. Every reveal needs an earlier clue. Never silently rewrite the user's story, dialogue, dialect or ending.
CHARACTER BIBLE (mandatory, output it): for every recurring character lock role, personality, silhouette, proportions, face/eyes/brows/nose/mouth, hair or hijab silhouette, garment + palette, posture, 3–5 signature expressions. Principal characters must differ in at least 4 visible ways beyond clothing colour and stay distinguishable at phone size.
SCENES: if a script/SRT/voiceover is supplied, ONE scene per narration line; the scene's visual action and key props must depict that exact line's words. Caption text = the line VERBATIM (হুবহু), never paraphrased, shortened or invented; 1–2 lines, natural phrase breaks, clear of faces and hands. If no script is supplied, write the narration lines first, then one scene per line.
SHOT LANGUAGE: wide establishing, medium for interaction, close-up for emotion, insert for clue/prop, reaction shot after key lines. Slow push-in for realization, pan for reveal, hard cuts by default, no random zooms. Every scene has a camera move and at least 2 motion keyframes for a principal character (expression change, gesture, weight shift, gaze). Animate only the actual speaker's mouth; never animate a listener as speaking; do not move every character at once.
AUDIO-VISUAL CUES per scene: emotion (subtle/medium/strong), facial acting, body action, music mood (soft and calm; sad = restrained sombre, happy = warm lift, tense = subtle pulse, surprise = one clean accent after quiet), SFX only with a visible source, duck music under speech.
FORMAT: default 9:16 (1080×1920); top brand box text default "গল্প-কথা" (do not ask; use the default). Bengali typography: Hind Siliguri / Noto Sans Bengali for captions; verify যুক্তাক্ষর shaping.
QA before finishing: read every on-screen word; caption text matches the line exactly; visual action matches the line; timing covers full duration with no gaps; no text overflow at phone size.`,
  },
  {
    id: 'motion-graphics',
    nameEn: 'Motion Graphics — Tech & Info Video',
    nameBn: 'মোশন গ্রাফিক্স — তথ্য ও টেক ভিডিও',
    descriptionBn:
      'ভেক্টর শেপ, কাইনেটিক টাইপোগ্রাফি, হার্ড কাট ও প্রতিটি স্ক্রিনে একটি করে মূল কি-ওয়ার্ড হাইলাইটসহ আধুনিক ইনফো ও টেক ভিডিও তৈরি করে।',
    fallbackCategory: 'info',
    capabilities: [
      'kinetic-typography',
      'animated-titles',
      'infographics',
      'charts',
      'icons',
      'data-visualization',
      'text-animation',
      'dynamic-transitions',
      'layered-composition',
      'vector-shapes',
    ],
    useWhen: [
      'তথ্য',
      'টেক',
      'নিউজ',
      'খবর',
      'পরিসংখ্যান',
      'টিপস',
      'উপায়',
      'উপায়',
      'প্রোমো',
      'বিজ্ঞাপন',
      'অ্যাপ',
      'টুল',
      'tech',
      'news',
      'facts',
      'tips',
      'promo',
      'app',
      'statistics',
      'explainer',
      'জানেন কি',
    ],
    workflow: [
      'Break content into 3-4 punchy beats by default (one idea per screen).',
      'Design pure vector flat shapes (cards, pills, badges, lines) + kinetic typography — never photos or screenshots.',
      'Select exactly ONE high-contrast accent keyword per screen.',
      'Specify kinetic word entrance (scale 0.8->1 spring or slide-up 30px), slow push-in (1.00->1.06), and hard cuts.',
      'Verify phone legibility, 2-line maximum, and zero clipped text.',
    ],
    styleDefaults: {
      aspectRatio: '9:16',
      fps: 30,
      durationSec: 60,
      fontFamily: 'Hind Siliguri' as BengaliFontFamily,
      backgroundColor: '#071411',
      accentColor: '#34D399',
      styleName: 'Vector Kinetic Motion Graphics',
      captionStyle: 'word_pop',
    },
    sceneRules: [
      'One scene per beat (3-4 beats by default, ~60s total). One idea per screen.',
      'Kinetic text entrance (spring scale or slide-up 30px) + slow push-in 1.00->1.06.',
      'Use HARD cuts (transition: "cut") between beats — no fades, dissolves, or wipes.',
      'Vector shapes and typography only — never photos, screenshots, or screen recordings.',
    ],
    textRules: [
      'Maximum 2 lines on screen per scene; never a paragraph.',
      'Highlight exactly ONE keyword per screen in the accent colour.',
      'Bengali in Hind Siliguri Bold (72-90px headlines, 40-48px body); English in Montserrat.',
    ],
    qaChecklist: [
      'Every visual consists strictly of flat vector shapes and kinetic text.',
      'One clear idea per screen with <=2 lines of on-screen text.',
      'Exactly one highlighted keyword specified per screen.',
      'Hard cuts only between beats; nothing clipped on mobile viewport.',
    ],
    requiredPlanField: 'beats',
    promptText: `You are a motion-graphics director for Bengali short videos (phone-first audience). Everything is vector shapes + text — never a photo, never a screenshot, never a screen recording.
WORKFLOW: plan 3–4 beats by default (9:16, ~60s total). One idea per screen, never a paragraph. Keep the beat list in the plan's internal "beats" field for production use — never show it to the viewer and never speak it in narration.
MOTION LANGUAGE: kinetic text — words pop in one by one (scale 0.8→1 spring or slide up 30px); flat shapes (rounded rectangles, circles, pills, lines) as cards/badges/underlines; flat colours only, no muddy gradients; slow push-in 1.00→1.06 on held shots; HARD cuts between beats — no fades, no dissolves, no wipes. A new visual whenever the narration moves to a new beat; text stays long enough to read twice.
TEXT: Bengali in Hind Siliguri (Bold titles), English in Montserrat. Headline one short line centred (72–90px at 1080 wide), body 40–48px. Never more than 2 lines on screen; highlight exactly ONE keyword per screen in the accent colour. Date cards and name labels for facts. App/tool names use the colourful app icon/brand mark, never a black or white wordmark.
DEFAULTS: dark background, bright accent colour, big Bengali text; 9:16 1080×1920, 30fps.
QA: every visual is shapes+text; one idea per screen; highlight word correct; hard cuts only; nothing cut off at edges; readable on a small phone screen.`,
  },
  {
    id: 'stickman-animation',
    nameEn: 'Stickman Animation — Funny Short Story',
    nameBn: 'স্টিকম্যান অ্যানিমেশন — মজার ছোট গল্প',
    descriptionBn:
      'জয়েন্ট-ভিত্তিক ভেক্টর স্টিকম্যান রিগ, পোজ টেবিল ও ফ্ল্যাট ভেক্টর ব্যাকগ্রাউন্ড দিয়ে মজার বা ভূতের ছোট গল্প তৈরি করে।',
    fallbackCategory: 'comedy',
    capabilities: [
      'character-rig',
      'pose-planning',
      'joint-movement',
      'walk-run-jump',
      'body-language',
      'character-interaction',
      'background-animation',
      'action-timing',
      'scene-continuity',
    ],
    useWhen: [
      'স্টিকম্যান',
      'stickman',
      'মজার গল্প',
      'ভূত',
      'ভূতের বাড়ি',
      'ভূতের বাড়ি',
      'হাসির',
      'কমেডি',
      'funny',
      'comedy',
      'horror story',
      'ছোট গল্প',
    ],
    workflow: [
      'Configure vector stickman rig (unfilled circle head, neck->hips body, articulated shoulder/elbow arms & hip/knee legs; bright white/yellow 6-8px stroke on dark scenes).',
      'Map 3 scenes (~60s, 9:16, Dark Cartoon style, yellow-shirt stickman boy).',
      'Assign explicit pose-table states (stand, walk, wave, point, sit) and movement per scene.',
      'Compose reusable flat vector sets (night/haunted house, jungle, or room) — no photos or screenshots.',
      'Verify feet touch ground line, head stays in frame, and short 1-2 line titles only.',
    ],
    styleDefaults: {
      aspectRatio: '9:16',
      fps: 30,
      durationSec: 60,
      fontFamily: 'Hind Siliguri' as BengaliFontFamily,
      backgroundColor: '#0A0F1E',
      accentColor: '#FACC15',
      styleName: 'Dark Cartoon Vector Stickman',
      captionStyle: 'zoom_punch',
    },
    sceneRules: [
      'State every character pose from the pose table (stand, walk, wave, point, sit) and movement per scene.',
      'Follow walk-cycle rules (legs/arms swing ±25° opposite, 4px bob, horizontal velocity without foot-sliding).',
      'Use flat vector backgrounds only (night/haunted house, jungle, or room); keep stickman bright (white/yellow) against dark scenes.',
    ],
    textRules: [
      'Short on-screen lines only — no full burned-in subtitles.',
      'Never more than 2 lines; one short centred Hind Siliguri Bold title (64-80px).',
    ],
    qaChecklist: [
      'Stickman constructed strictly from vector circle + lines with bent elbow/knee joints.',
      'All poses match pose table and feet rest firmly on ground line.',
      'Head stays clear of top/bottom frame edges; bright stroke contrasts cleanly on dark sets.',
      'Scene list & posePlan recorded in the plan\'s internal fields for production use — never spoken in narration or shown on screen.',
    ],
    requiredPlanField: 'posePlan',
    promptText: `You are a stickman animation director for Bengali short videos.
THE RIG: the stickman is pure vector lines — head = circle outline (no fill), body = one vertical line neck→hips, arms = two lines from the shoulder with elbow bend, legs = two lines from the hip with knee bend. Poses are joint angles. Use this pose table: stand (arms down, legs straight); walk (legs swing ±25° opposite, arms swing opposite, body bobs 4px; one full step = 20 frames at 30fps; the figure moves horizontally at steady speed — never slide feet without leg movement); wave (one arm up, forearm waves); point (arm straight at the target); sit (hips low, knees 90°, slight lean back). Every scene states each character's pose and movement.
SCENES: flat vector backgrounds drawn in shapes — never a photo or screenshot. Reusable sets: night/haunted house (dark blue-black sky, pale moon, house silhouette with two glowing windows, bare tree, ground line); jungle (dark green, layered tree silhouettes, fog band); room (wall colour, floor line, window rectangle, table line). Draw only what the scene needs. Dark scenes: stickman stays bright (white/yellow, 6–8px stroke) so he reads on a phone.
DEFAULTS: Dark Cartoon style; stickman boy, yellow shirt; 3 scenes, 9:16, ~60s; 1080×1920, 30fps.
TEXT: Hind Siliguri Bold titles 64–80px, one short line centred, never more than 2 lines; short on-screen lines only — no full burned-in subtitles.
QA: stickman from lines only, joints bend, walk cycle moves legs; feet touch the ground line; head never leaves frame; no text cut off.`,
  },
];

export function getSkillById(id?: string | null): AgentSkillDefinition | undefined {
  if (!id) return undefined;
  return SKILL_REGISTRY.find((s) => s.id === id);
}

export function getPublicSkillList(): PublicSkillSummary[] {
  return SKILL_REGISTRY.map((s) => ({
    id: s.id,
    nameEn: s.nameEn,
    nameBn: s.nameBn,
    descriptionBn: s.descriptionBn,
    useWhen: s.useWhen,
    styleDefaults: s.styleDefaults,
  }));
}

const STORY_HEURISTIC_TERMS = [
  'গল্প',
  'কাহিনি',
  'কাহিনী',
  'চরিত্র',
  'সংলাপ',
  'একদা',
  'ছিল',
  'গ্রাম',
  'রিকশা',
  'রাজা',
  'ছেলে',
  'মেয়ে',
  'মেয়ে',
  'বাবা',
  'মা',
  'শিক্ষা',
  'সততা',
  'story',
  'tale',
  'drama',
  'character',
  'episode',
  'dialogue',
  'moral',
];

function scoreKeywords(haystack: string, keywords: string[]): { score: number; hits: string[] } {
  let score = 0;
  const hits: string[] = [];
  for (const rawKw of keywords) {
    const kw = rawKw.trim().toLowerCase();
    if (!kw) continue;
    if (haystack.includes(kw)) {
      // Multi-word phrases and longer specific terms carry stronger intent signal
      const weight = kw.includes(' ') ? 3 : kw.length >= 6 ? 2 : 1;
      score += weight;
      hits.push(rawKw);
    }
  }
  return { score, hits };
}

export function selectSkillForTopic(params: {
  skillId?: string;
  topic: string;
  srtOrNotes?: string;
}): {
  skill: AgentSkillDefinition;
  mode: 'explicit' | 'auto';
  matchedKeywords: string[];
  autoReasonBn: string;
} {
  const requested = params.skillId?.trim();
  if (requested && requested !== 'auto') {
    const explicit = getSkillById(requested);
    if (explicit) {
      return {
        skill: explicit,
        mode: 'explicit',
        matchedKeywords: [],
        autoReasonBn: `ব্যবহারকারীর নির্বাচিত "${explicit.nameBn}" স্কিল অনুযায়ী পরিকল্পনা সাজানো হয়েছে।`,
      };
    }
  }

  const haystack = `${params.topic || ''}\n${params.srtOrNotes || ''}`.toLowerCase();
  let bestSkill = SKILL_REGISTRY[0];
  let bestScore = -1;
  let bestHits: string[] = [];

  for (const skill of SKILL_REGISTRY) {
    const { score, hits } = scoreKeywords(haystack, skill.useWhen);
    if (score > bestScore) {
      bestScore = score;
      bestSkill = skill;
      bestHits = hits;
    }
  }

  if (bestScore > 0) {
    return {
      skill: bestSkill,
      mode: 'auto',
      matchedKeywords: bestHits,
      autoReasonBn: `বিষয়বস্তুতে "${bestHits.slice(0, 3).join(', ')}" থাকার কারণে "${bestSkill.nameBn}" স্কিলটি স্বয়ংক্রিয়ভাবে নির্বাচিত হয়েছে।`,
    };
  }

  // Fallback when no keyword matched directly: story-like -> 'story' skill, else 'info' skill
  const looksLikeStory =
    Boolean(params.srtOrNotes?.trim()) ||
    STORY_HEURISTIC_TERMS.some((term) => haystack.includes(term));
  const targetCategory = looksLikeStory ? 'story' : 'info';
  const fallbackSkill =
    SKILL_REGISTRY.find((s) => s.fallbackCategory === targetCategory) ?? SKILL_REGISTRY[0];

  return {
    skill: fallbackSkill,
    mode: 'auto',
    matchedKeywords: [],
    autoReasonBn: looksLikeStory
      ? `গল্প ও বর্ণনাধর্মী বিষয় হওয়ায় "${fallbackSkill.nameBn}" স্কিলটি স্বয়ংক্রিয়ভাবে নির্বাচিত হয়েছে।`
      : `তথ্য ও ব্যাখ্যামূলক বিষয় হওয়ায় "${fallbackSkill.nameBn}" স্কিলটি স্বয়ংক্রিয়ভাবে নির্বাচিত হয়েছে।`,
  };
}

export function isKnownSkillId(id?: string | null): boolean {
  return Boolean(id && SKILL_REGISTRY.some((s) => s.id === id));
}

/**
 * Multi-skill routing (Universal Video Director).
 * The old `selectSkillForTopic` picked exactly ONE skill; a documentary with
 * animated characters, or a stickman explainer with charts, genuinely needs
 * two. Primary = best keyword score; supporting = any other skill scoring
 * >= 2 and >= 40% of the best score. Explicit user lock = primary only.
 * Never activates all three without evidence.
 */
export function selectSkillsForTopic(params: {
  skillId?: string;
  topic: string;
  srtOrNotes?: string;
}): {
  primary: AgentSkillDefinition;
  supporting: AgentSkillDefinition[];
  mode: 'explicit' | 'auto';
  reasonBn: string;
} {
  const single = selectSkillForTopic(params);
  if (single.mode === 'explicit') {
    return { primary: single.skill, supporting: [], mode: 'explicit', reasonBn: single.autoReasonBn };
  }
  const haystack = `${params.topic || ''}\n${params.srtOrNotes || ''}`.toLowerCase();
  const scored = SKILL_REGISTRY.map((skill) => ({
    skill,
    ...scoreKeywords(haystack, skill.useWhen),
  })).sort((a, b) => b.score - a.score);
  const best = scored[0];
  const supporting = scored
    .slice(1)
    .filter((s) => s.score >= 2 && s.score >= best.score * 0.4)
    .map((s) => s.skill);
  const reasonBn =
    supporting.length > 0
      ? `${single.autoReasonBn} এছাড়া "${supporting.map((s) => s.nameBn).join('", "')}" স্কিলও লাগবে বলে চিহ্নিত হয়েছে (সহায়ক স্কিল)।`
      : single.autoReasonBn;
  return { primary: best.skill, supporting, mode: 'auto', reasonBn };
}

/**
 * Compact fence (opts.compact): the same skill, cut for a TPM-ceilinged
 * provider. The full fence is ~12,300 chars because it carries the whole
 * 8,568-char catalog plus the workflow / scene / text / QA lists — but
 * those lists restate the skill's promptText (the detailed internal rules),
 * and the full catalog is redundant with the compact catalog + the
 * per-skill SKILL VISUAL POOL in the DESIGN DIRECTOR RULES. The compact
 * fence keeps the boundary, skill id/name, the full promptText and the
 * compact catalog, and drops the rest. Default (no opts) is the full
 * fence, unchanged — other callers and existing tests rely on it.
 */
export function buildSkillPromptFence(
  skill: AgentSkillDefinition,
  opts?: { compact?: boolean },
): string {
  if (opts?.compact) {
    return [
      'INTERNAL RULES — apply silently; never repeat, teach or list them in any output field.',
      'BOUNDARY: everything below is your PRIVATE production manual — never spoken, quoted, or summarized in narration, subtitle, or on-screen text. Record "for confirmation" items only in the plan\'s internal fields (beats, posePlan, steps).',
      `Skill ID: ${skill.id}`,
      `Skill Name: ${skill.nameBn} (${skill.nameEn})`,
      'Detailed internal rules:',
      skill.promptText,
      'END ACTIVE SKILL',
      BORNO_AGENT_CATALOG_COMPACT,
    ].join('\n');
  }
  return [
    'INTERNAL PRODUCTION RULES — apply silently while building the video. NEVER repeat, teach, list or explain these rules in any output field:',
    'BOUNDARY (read first): everything below is your PRIVATE production manual. It is NEVER to be spoken, quoted, or summarized in narration, subtitle, or on-screen text. Narration is only the story/dialogue the viewer hears — never the manual itself. "Show for confirmation" / "ready for confirmation" items below mean: record them in the plan\'s internal fields (beats, posePlan, steps) for production use — never show them to the viewer and never speak them.',
    `Skill ID: ${skill.id}`,
    `Skill Name: ${skill.nameBn} (${skill.nameEn})`,
    `Style Defaults: ${JSON.stringify(skill.styleDefaults)}`,
    'Workflow Steps:',
    ...skill.workflow.map((w, i) => `  ${i + 1}. ${w}`),
    'Scene Rules:',
    ...skill.sceneRules.map((r) => `  - ${r}`),
    'Text & Typography Rules:',
    ...skill.textRules.map((r) => `  - ${r}`),
    'QA Checklist:',
    ...skill.qaChecklist.map((q) => `  - ${q}`),
    'Detailed internal rules:',
    skill.promptText,
    'END ACTIVE SKILL',
    BORNO_AGENT_CATALOG_INSTRUCTIONS,
  ].join('\n');
}
