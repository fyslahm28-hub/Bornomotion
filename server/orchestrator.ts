import type {
  AgentTaskPlan,
  AspectRatio,
  BornoProject,
  ContentLanguage,
  DurationPreset,
  ProjectTheme,
  SceneItem,
} from '../src/types/bornomotion.ts';
import { generateWithUnifiedProvider } from './providerManager.ts';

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

export async function runMasterOrchestratorPlan(params: {
  topic: string;
  duration: DurationPreset;
  aspectRatio: AspectRatio;
  language: ContentLanguage;
  theme: ProjectTheme;
  srtOrNotes?: string;
  providerId?: string;
  modelId?: string;
}): Promise<{
  plan: AgentTaskPlan;
  providerId: string;
  providerName: string;
  modelId: string;
  latencyMs: number;
}> {
  const totalSec = parseDurationPresetToSec(params.duration);
  const targetScenes = totalSec <= 20 ? 3 : totalSec <= 60 ? 5 : 7;

  const systemInstruction = `You are the BornoMotion Master Orchestrator Agent coordinating Research, Script, Storyboard, Design, Animation, and QA sub-agents.
Return strictly valid JSON matching this schema:
{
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
      "narration": "Voiceover script in ${params.language}",
      "onScreenText": "Bold 2-line kinetic display text",
      "subtitleText": "Subtitle line",
      "camera": "zoom-in",
      "visualPrompt": "Atmospheric visual description",
      "backgroundType": "gradient",
      "backgroundColor": "#062018",
      "accentColor": "#34D399",
      "transition": "fade"
    }
  ]
}
Allowed camera values: "static", "zoom-in", "zoom-out", "pan-left", "pan-right", "drift-up", "kinetic-pulse".
Allowed transition values: "fade", "slide", "cut", "zoom".
Ensure the sum of scene durationSec approximates ${totalSec} seconds across ${targetScenes} scenes.
Keep Bengali text natural, properly spelled, and concise for video legibility.`;

  const prompt = `Create a complete multi-agent video production plan and scene storyboard.
Topic: ${params.topic}
Target Duration: ${totalSec} seconds (${params.duration})
Aspect Ratio: ${params.aspectRatio}
Content Language: ${params.language}
Visual Theme: ${params.theme}
${params.srtOrNotes ? `Attached Notes/SRT:\n${params.srtOrNotes.slice(0, 3000)}` : ''}`;

  const res = await generateWithUnifiedProvider({
    systemInstruction,
    prompt,
    jsonMode: true,
    preferredProviderId: params.providerId,
    preferredModelId: params.modelId,
  });

  const parsed = extractJsonObject<{
    summary: string;
    steps: AgentTaskPlan['steps'];
    proposedScenes: SceneItem[];
  }>(res.text);

  const taskId = `task-${Date.now().toString(36)}`;
  const scenes: SceneItem[] = (parsed.proposedScenes ?? []).map((s, idx) => ({
    id: s.id || `sc-${idx + 1}`,
    title: s.title || `Scene ${idx + 1}`,
    durationSec: Math.max(2, Math.min(60, Number(s.durationSec) || 5)),
    narration: s.narration || '',
    onScreenText: s.onScreenText || s.title || '',
    subtitleText: s.subtitleText || s.narration || '',
    camera: s.camera || 'zoom-in',
    visualPrompt: s.visualPrompt || '',
    backgroundType: 'gradient',
    backgroundColor: s.backgroundColor || '#062018',
    accentColor: s.accentColor || '#34D399',
    transition: s.transition || 'fade',
  }));

  return {
    plan: {
      taskId,
      topic: params.topic,
      summary: parsed.summary || params.topic,
      estimatedDurationSec: scenes.reduce((acc, s) => acc + s.durationSec, 0),
      aspectRatio: params.aspectRatio,
      language: params.language,
      theme: params.theme,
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

  const systemInstruction = isCodeProject
    ? `You are the BornoMotion Coding & Animation Agent. Modify ONLY the necessary files to satisfy the user's request without breaking existing structure.
Return strictly valid JSON:
{
  "explanation": "Short summary of what changed",
  "diffSummary": "Concise diff description of modified lines/files",
  "updatedFiles": [
    { "path": "exact/file/path", "content": "full updated file content" }
  ]
}`
    : `You are the BornoMotion Design & Animation Agent. Modify ONLY the necessary scenes or visual settings to satisfy the user's request.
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
          visual: params.project.visual,
          scenes: params.project.scenes,
        },
        null,
        2,
      );

  const prompt = `Project Title: ${params.project.name}
Project Type: ${params.project.projectType}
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

  return {
    explanation: parsed.explanation || 'Updated project according to your request.',
    diffSummary: parsed.diffSummary || 'Targeted edit applied.',
    updatedScenes: parsed.updatedScenes,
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
}): Promise<{
  diagnosis: string;
  diffSummary: string;
  patchedFiles: { path: string; content: string }[];
  providerId: string;
  modelId: string;
}> {
  const systemInstruction = `You are the BornoMotion Debugging Agent. Diagnose the build/runtime error and return the minimal non-destructive patch.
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
