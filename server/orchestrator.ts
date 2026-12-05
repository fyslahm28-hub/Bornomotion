import type {
  AgentTaskPlan,
  AspectRatio,
  BornoProject,
  ContentLanguage,
  DurationPreset,
  ProjectTheme,
  SceneItem,
  SkillBeatEntry,
  SkillCharacterBibleEntry,
  SkillPosePlanEntry,
} from '../src/types/bornomotion.ts';
import { generateWithUnifiedProvider } from './providerManager.ts';
import {
  buildSkillPromptFence,
  getPublicSkillList,
  getSkillById,
  selectSkillForTopic,
} from './skills.ts';

function parseDurationPresetToSec(preset: DurationPreset): number {
  const map: Record<DurationPreset, number> = {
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
  return map[preset] ?? 30;
}

function extractJsonObject<T>(raw: string): T {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  const jsonSlice =
    firstBrace !== -1 && lastBrace !== -1
      ? cleaned.slice(firstBrace, lastBrace + 1)
      : cleaned;
  return JSON.parse(jsonSlice) as T;
}

function clampTwoLines(text: string): string {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length <= 2) return lines.join('\n');
  return `${lines[0]}\n${lines.slice(1).join(' ')}`.trim();
}

export async function runMasterOrchestratorPlan(params: {
  topic: string;
  duration: DurationPreset;
  aspectRatio: AspectRatio;
  language: ContentLanguage;
  theme: ProjectTheme;
  srtOrNotes?: string;
  providerId?: string;
  modelId?: string;
  skillId?: string;
}): Promise<{
  plan: AgentTaskPlan;
  providerId: string;
  providerName: string;
  modelId: string;
  latencyMs: number;
}> {
  const totalSec = parseDurationPresetToSec(params.duration);
  const selection = selectSkillForTopic({
    skillId: params.skillId,
    topic: params.topic,
    srtOrNotes: params.srtOrNotes,
  });
  const activeSkill = selection.skill;
  const availableSkillSummary = getPublicSkillList()
    .map((s) => `- "${s.id}": ${s.nameBn} (${s.nameEn})`)
    .join('\n');

  const defaultScenesForSkill =
    activeSkill.id === 'motion-graphics'
      ? 4
      : activeSkill.id === 'stickman-animation'
        ? 3
        : totalSec <= 20
          ? 4
          : totalSec <= 60
            ? 6
            : 8;

  const skillSpecificSchemaHint =
    activeSkill.requiredPlanField === 'characterBible'
      ? `"characterBible": [
    {
      "name": "Character name",
      "role": "protagonist / foil / narrator",
      "personality": "Core traits",
      "silhouette": "Distinct outline & build visible at phone size",
      "proportions": "Head-to-body ratio and stature",
      "facialFeatures": "Eyes, brows, nose, mouth details",
      "hairOrHijab": "Locked hair or hijab silhouette",
      "garmentAndPalette": "Exact outfit + hex palette",
      "posture": "Default stance and movement style",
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
      "highlightKeyword": "Exact single accented keyword on this screen",
      "visualConcept": "Vector shapes, badges, cards, and slow push-in description"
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
          "movement": "Exact limb angles & horizontal movement rule",
          "appearance": "Bright yellow/white 6-8px stroke stickman"
        }
      ]
    }
  ],`;

  const overrideInstruction =
    selection.mode === 'auto'
      ? `Auto-selected skill is "${activeSkill.id}". Only override "skillId" if the topic unmistakably fits one of the other registered skills below, and explain why in "skillReason":\n${availableSkillSummary}`
      : `User explicitly locked skillId "${activeSkill.id}". Do NOT override "skillId".`;

  const systemInstruction = `You are the BornoMotion Master Orchestrator Agent coordinating Research, Script, Storyboard, Design, Animation, and QA sub-agents.

${buildSkillPromptFence(activeSkill)}

${overrideInstruction}

Return strictly valid JSON matching this schema:
{
  "skillId": "${activeSkill.id}",
  "skillReason": "One crisp sentence in Bengali (বাংলা) explaining why this skill fits the topic",
  ${skillSpecificSchemaHint}
  "summary": "1-2 sentence production summary in the target language",
  "steps": [
    { "id": "st-1", "agent": "research", "title": "short step title", "description": "concise description" },
    { "id": "st-2", "agent": "script", "title": "...", "description": "..." },
    { "id": "st-3", "agent": "storyboard", "title": "...", "description": "..." },
    { "id": "st-4", "agent": "design", "title": "...", "description": "..." },
    { "id": "st-5", "agent": "animation", "title": "...", "description": "..." },
    { "id": "st-6", "agent": "qa", "title": "...", "description": "..." }
  ],
  "proposedScenes": [
    {
      "id": "sc-1",
      "title": "Scene title",
      "durationSec": 5,
      "narration": "Voiceover/narration line in ${params.language}",
      "onScreenText": "Concise on-screen display text obeying ACTIVE SKILL rules",
      "subtitleText": "Subtitle/caption line obeying ACTIVE SKILL rules",
      "highlightedKeyword": "Single accent keyword if motion-graphics",
      "pose": "Pose table entry & movement if stickman-animation",
      "motionKeyframes": ["kf1: expression/pose change", "kf2: gesture/weight shift"],
      "audioCue": "Emotion, SFX source & music mood cue",
      "camera": "zoom-in",
      "visualPrompt": "Detailed visual + shot composition description obeying ACTIVE SKILL",
      "backgroundType": "gradient",
      "backgroundColor": "${activeSkill.styleDefaults.backgroundColor || '#062018'}",
      "accentColor": "${activeSkill.styleDefaults.accentColor || '#34D399'}",
      "transition": "${activeSkill.id === 'motion-graphics' ? 'cut' : 'cut'}"
    }
  ]
}
Allowed camera values: "static", "zoom-in", "zoom-out", "pan-left", "pan-right", "drift-up", "kinetic-pulse".
Allowed transition values: "fade", "slide", "cut", "zoom".
Ensure the sum of scene durationSec approximates ${totalSec} seconds across ~${defaultScenesForSkill} scenes (unless script/SRT lines dictate one scene per line under Foysal Ultra Fusion).
Keep Bengali text natural, properly spelled with accurate যুক্তাক্ষর, and fully compliant with the ACTIVE SKILL.`;

  const prompt = `Create a complete multi-agent video production plan and scene storyboard following the ACTIVE SKILL.
Topic: ${params.topic}
Target Duration: ${totalSec} seconds (${params.duration})
Aspect Ratio: ${params.aspectRatio || activeSkill.styleDefaults.aspectRatio || '9:16'}
Content Language: ${params.language}
Visual Theme: ${params.theme}
${params.srtOrNotes ? `Attached Notes/SRT:\n${params.srtOrNotes.slice(0, 4000)}` : ''}`;

  const res = await generateWithUnifiedProvider({
    systemInstruction,
    prompt,
    jsonMode: true,
    preferredProviderId: params.providerId,
    preferredModelId: params.modelId,
  });

  const parsed = extractJsonObject<{
    skillId?: string;
    skillReason?: string;
    characterBible?: SkillCharacterBibleEntry[];
    beats?: SkillBeatEntry[];
    posePlan?: SkillPosePlanEntry[];
    summary: string;
    steps: AgentTaskPlan['steps'];
    proposedScenes: SceneItem[];
  }>(res.text);

  // Resolve final skill (allow model override only in auto mode and only to a valid skill in SKILL_REGISTRY)
  const modelPickedSkill =
    selection.mode === 'auto' && parsed.skillId ? getSkillById(parsed.skillId) : undefined;
  const finalSkill = modelPickedSkill || activeSkill;

  const taskId = `task-${Date.now().toString(36)}`;
  const scenes: SceneItem[] = (parsed.proposedScenes ?? []).map((s, idx) => {
    const rawOnScreen = s.onScreenText || s.title || '';
    const clampedOnScreen = clampTwoLines(rawOnScreen);
    const narration = s.narration || '';
    const subtitleText =
      finalSkill.id === 'foysal-ultra-fusion'
        ? (s.subtitleText || narration).trim()
        : finalSkill.id === 'stickman-animation'
          ? clampedOnScreen
          : s.subtitleText || narration;

    return {
      id: s.id || `sc-${idx + 1}`,
      title: s.title || `Scene ${idx + 1}`,
      durationSec: Math.max(2, Math.min(60, Number(s.durationSec) || 5)),
      narration,
      onScreenText: clampedOnScreen,
      subtitleText,
      camera: s.camera || 'zoom-in',
      visualPrompt: s.visualPrompt || '',
      backgroundType: 'gradient',
      backgroundColor: s.backgroundColor || finalSkill.styleDefaults.backgroundColor || '#062018',
      accentColor: s.accentColor || finalSkill.styleDefaults.accentColor || '#34D399',
      transition: finalSkill.id === 'motion-graphics' ? 'cut' : s.transition || 'cut',
      ...(s.highlightedKeyword ? { highlightedKeyword: s.highlightedKeyword } : {}),
      ...(s.pose ? { pose: s.pose } : {}),
      ...(Array.isArray(s.motionKeyframes) && s.motionKeyframes.length > 0
        ? { motionKeyframes: s.motionKeyframes }
        : {}),
      ...(s.audioCue ? { audioCue: s.audioCue } : {}),
    };
  });

  return {
    plan: {
      taskId,
      topic: params.topic,
      summary: parsed.summary || params.topic,
      estimatedDurationSec: scenes.reduce((acc, s) => acc + s.durationSec, 0),
      aspectRatio: params.aspectRatio || finalSkill.styleDefaults.aspectRatio || '9:16',
      language: params.language,
      theme: params.theme,
      skillId: finalSkill.id,
      skillName: finalSkill.nameBn,
      skillReason: parsed.skillReason?.trim() || selection.autoReasonBn,
      ...(Array.isArray(parsed.characterBible) && parsed.characterBible.length > 0
        ? { characterBible: parsed.characterBible }
        : {}),
      ...(Array.isArray(parsed.beats) && parsed.beats.length > 0 ? { beats: parsed.beats } : {}),
      ...(Array.isArray(parsed.posePlan) && parsed.posePlan.length > 0
        ? { posePlan: parsed.posePlan }
        : {}),
      steps: (parsed.steps ?? []).map((st, idx) => ({
        id: st.id || `step-${idx + 1}`,
        agent: st.agent || 'orchestrator',
        title: st.title,
        description: st.description,
        status: 'done',
      })),
      proposedScenes: scenes,
    },
    providerId: res.providerId,
    providerName: res.providerName,
    modelId: res.modelId,
    latencyMs: res.latencyMs,
  };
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
  modelId: string;
}> {
  const isCodeProject = params.project.projectType !== 'bornomotion-scenes';
  const activeSkill = getSkillById(params.project.skillId);
  const skillBlock = activeSkill
    ? `\n\n${buildSkillPromptFence(activeSkill)}\nIMPORTANT: Preserve all ACTIVE SKILL rules during edits (e.g., if foysal-ultra-fusion, never paraphrase verbatim captions; if motion-graphics, keep max 2 lines on screen, 1 highlight keyword, hard cuts only, flat vector visuals; if stickman-animation, keep joint pose rules and flat vector sets).\n`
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

  const res = await generateWithUnifiedProvider({
    systemInstruction,
    prompt,
    jsonMode: true,
    preferredProviderId: params.providerId,
    preferredModelId: params.modelId,
  });

  const parsed = extractJsonObject<{
    explanation: string;
    diffSummary: string;
    updatedScenes?: SceneItem[];
    updatedFiles?: { path: string; content: string }[];
    visualPatch?: Partial<BornoProject['visual']>;
  }>(res.text);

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
    modelId: res.modelId,
  };
}

export async function runAutoRepairCode(params: {
  files: { path: string; content: string }[];
  entryFile: string;
  errorLogs: string;
  providerId?: string;
  skillId?: string;
}): Promise<{
  diagnosis: string;
  diffSummary: string;
  patchedFiles: { path: string; content: string }[];
  providerId: string;
  modelId: string;
}> {
  const activeSkill = getSkillById(params.skillId);
  const skillBlock = activeSkill
    ? `\n\n${buildSkillPromptFence(activeSkill)}\nRespect the active skill's layout, text, and vector rules while repairing errors.\n`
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

  const res = await generateWithUnifiedProvider({
    systemInstruction,
    prompt: `Entry File: ${params.entryFile}\nErrors:\n${params.errorLogs}\n\nFiles:\n${fileContext}`,
    jsonMode: true,
    preferredProviderId: params.providerId,
  });

  const parsed = extractJsonObject<{
    diagnosis: string;
    diffSummary: string;
    patchedFiles: { path: string; content: string }[];
  }>(res.text);

  return {
    diagnosis: parsed.diagnosis || 'Syntax or runtime issue fixed.',
    diffSummary: parsed.diffSummary || 'Minimal repair applied.',
    patchedFiles: parsed.patchedFiles || [],
    providerId: res.providerId,
    modelId: res.modelId,
  };
}

export async function runAudioToScenesOrSrt(params: {
  mode: 'voice-to-scene' | 'video-to-subtitles';
  transcriptOrNotes?: string;
  audioBase64?: { mimeType: string; data: string };
  language: ContentLanguage;
  providerId?: string;
}): Promise<{
  srt: string;
  scenes: SceneItem[];
  providerId: string;
  modelId: string;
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

  const res = await generateWithUnifiedProvider({
    systemInstruction,
    prompt,
    jsonMode: true,
    preferredProviderId: params.providerId,
    audioBase64: params.audioBase64,
  });

  const parsed = extractJsonObject<{
    srt: string;
    scenes: SceneItem[];
  }>(res.text);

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
    modelId: res.modelId,
  };
}
