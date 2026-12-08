import { normalizeAndEnrichProject } from '../utils/importEnrich';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import type {
  AgentErrorDiagnostics,
  AgentTaskPlan,
  AspectRatio,
  AutoAspectRatio,
  BengaliFontFamily,
  BornoProject,
  BundledPreviewResult,
  CaptionAlign,
  CaptionStyle,
  ClientLicenseState,
  ContentLanguage,
  ConversationState,
  ConversationSummary,
  DurationPreset,
  MusicSfxMode,
  NarrationCredentialsState,
  NarrationProviderId,
  ProjectFile,
  ProjectTemplate,
  ProjectTheme,
  ProjectVisualSettings,
  ProviderConfig,
  PublicSkillSummary,
  SubtitlesMode,
  TransitionsMode,
  UILanguage,
  VisualAssetsMode,
  VisualStylePreset,
  VoiceSelectionMode,
} from '../types/bornomotion';
import { t } from '../i18n/translations';
import { BUILTIN_TEMPLATES } from '../../server/defaults';
import { getOrCreateDeviceInfo, hasFeaturePermission } from '../utils/licenseClient';
import {
  fetchWithRetry,
  isNativeAndroid,
  logClientDiagnostic,
  resolveApiUrl,
  saveExportedFileToDevice,
  setKeepScreenOn,
  uploadBlobInChunks,
} from '../utils/androidBridge';
import {
  extractBornoSceneJsonAttempt,
  hydrateBornoSceneProjectIfNeeded,
  normalizeImportedHtmlCssJsProject,
} from '../utils/bornoCatalog';
import {
  buildHtmlCssJsSandboxHtml,
  htmlCssJsTotalDurationSec,
  normalizeHtmlCssJsProjectFiles,
  parseHtmlCssJsProjectJsonText,
  resolveHtmlCssJsEntryFile,
} from '../utils/htmlCssJsRunner';
import { generateSrtFromScenes } from '../utils/audioEngine';
import {
  exportProjectBundleZip,
  exportScenesVideoFile,
  logZipFallbackReason,
  type RenderVerificationReport,
} from '../utils/videoExporter';
import { exportCodeProjectMp4ViaServer } from '../utils/htmlMp4Export';
import { CreateStudioChat, type StudioChatMessage } from './CreateStudioChat';
import { LiveVideoPreviewPlayer, type StudioStageStatusItem } from './LiveVideoPreviewPlayer';
import { CreateStudioSettings } from './CreateStudioSettings';

interface CreateViewProps {
  lang: UILanguage;
  initialMode: 'code' | 'prompt';
  providers: ProviderConfig[];
  skills?: PublicSkillSummary[];
  templates?: ProjectTemplate[];
  primaryProviderId: string;
  autoRepairEnabled: boolean;
  licenseState: ClientLicenseState;
  narrationCredentials?: NarrationCredentialsState;
  onProjectCreatedAndPreview: (project: BornoProject, bundle?: BundledPreviewResult) => void;
  onProjectSaved?: (project: BornoProject) => void;
  onNavigateSettings?: () => void;
}

function getSpeechLocaleForLang(lang: UILanguage): string {
  if (lang === 'bn') return 'bn-BD';
  if (lang === 'hi') return 'hi-IN';
  if (lang === 'ur') return 'ur-PK';
  if (lang === 'ne') return 'ne-NP';
  return 'en-US';
}

// Background Studio jobs (Foysal, 2026-12-08): when the app is exited
// mid-turn, the server keeps working and persists the job per device. The
// phone remembers the active requestId here so it can resume the job on
// return; the device job list (GET /api/agent/studio-jobs) is the fallback
// when this marker is gone (cancelled stream, killed app).
const ACTIVE_STUDIO_JOB_KEY = 'bornomotion-studio-active-job';
const DELIVERED_STUDIO_JOBS_KEY = 'bornomotion-studio-delivered-jobs';
const STUDIO_JOB_RESUME_POLL_MS = 3000;
const STUDIO_JOB_RESUME_MAX_POLLS = 200; // ~10 minutes, then it waits for the next visit

interface ActiveStudioJob {
  requestId: string;
  message: string;
  startedAt: number;
}

interface StudioJobListItem {
  requestId: string;
  message: string;
  status: 'running' | 'completed' | 'failed';
}

function readActiveStudioJob(): ActiveStudioJob | null {
  try {
    const raw = localStorage.getItem(ACTIVE_STUDIO_JOB_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveStudioJob>;
    if (typeof parsed.requestId !== 'string' || typeof parsed.message !== 'string') return null;
    return {
      requestId: parsed.requestId,
      message: parsed.message,
      startedAt: typeof parsed.startedAt === 'number' ? parsed.startedAt : 0,
    };
  } catch {
    return null;
  }
}

function readDeliveredStudioJobIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DELIVERED_STUDIO_JOBS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? new Set(parsed.filter((v): v is string => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function markStudioJobDelivered(requestId: string): void {
  try {
    const ids = [...readDeliveredStudioJobIds(), requestId].slice(-20);
    localStorage.setItem(DELIVERED_STUDIO_JOBS_KEY, JSON.stringify(ids));
  } catch {
    // Best-effort only.
  }
}

function makeWelcomeMessage(lang: UILanguage): StudioChatMessage {
  return {
    id: 'msg-welcome',
    role: 'assistant',
    intent: 'chat',
    timestamp: new Date().toISOString(),
    text:
      lang === 'bn'
        ? 'হ্যালো! আমি BornoMotion AI।\nআপনি কেমন ধরনের ভিডিও বানাতে চান — মজার গল্প, ইসলামিক বাণী, ডকুমেন্টারি, নাকি টেক এক্সপ্লেইনার? আইডিয়া নিয়ে কথা বলুন অথবা সরাসরি বলুন কী ভিডিও বানাবো!'
        : 'Hello! I am BornoMotion AI.\nTell me what kind of video you want to create — comedy, story, documentary, or explainer. We can brainstorm first or jump straight into creating your video!',
  };
}

/** localStorage key for the open Studio conversation (separate from the voice flow's key). */
const STUDIO_CONVERSATION_ID_KEY = 'bornomotion-studio-conversation-id';

/**
 * Map a persisted ConversationState back to chat messages when reopening a
 * past conversation. Only the latest plan message may still be awaiting
 * approval — earlier plan messages were already acted on (or superseded),
 * so their Approve card stays hidden. A plan confirmed in the UI is
 * consumed server-side (plan-consumed), so awaitingApproval is false for it
 * on reopen and its card does not come back.
 */
function conversationStateToStudioMessages(state: ConversationState): StudioChatMessage[] {
  const planMsgIndices: number[] = [];
  const mapped = state.messages.map((m, idx) => {
    const msg: StudioChatMessage = {
      id: m.id,
      role: m.role,
      text: m.content,
      timestamp: new Date(m.timestamp).toISOString(),
      intent: m.role === 'user' ? undefined : 'chat',
      suggestedVideoPrompt: m.suggestedVideoPrompt,
    };
    const att = m.attachment;
    if (att?.type === 'video_plan') {
      msg.plan = att.plan;
      msg.intent = 'plan';
      planMsgIndices.push(idx);
    } else if (att?.type === 'video_result') {
      msg.intent = 'create';
      msg.planAccepted = true;
    } else if (att?.type === 'error') {
      msg.error = att.message;
    }
    return msg;
  });
  planMsgIndices.forEach((idx, i) => {
    const isLatest = i === planMsgIndices.length - 1;
    mapped[idx].planAccepted = isLatest ? !state.awaitingApproval : true;
  });
  return mapped;
}

export const CreateView: React.FC<CreateViewProps> = ({
  lang,
  initialMode,
  providers,
  skills = [],
  templates = BUILTIN_TEMPLATES,
  autoRepairEnabled,
  licenseState,
  narrationCredentials,
  onProjectCreatedAndPreview,
  onProjectSaved,
  onNavigateSettings,
}) => {
  const isBn = lang === 'bn';
  const copy = t(lang);
  const canCodeImport = hasFeaturePermission(licenseState, 'codeImportAutoPreview');
  const canAiStudio = hasFeaturePermission(licenseState, 'aiVideoStudio');
  const canHighResExport = hasFeaturePermission(licenseState, 'exportQuality');

  // Top-level studio tabs inside the Left panel
  const [leftTab, setLeftTab] = useState<'chat' | 'templates' | 'code'>(
    initialMode === 'code' ? 'code' : 'chat',
  );

  useEffect(() => {
    setLeftTab(initialMode === 'code' ? 'code' : 'chat');
  }, [initialMode]);

  // Conversational Chat States
  const [messages, setMessages] = useState<StudioChatMessage[]>(() => [makeWelcomeMessage(lang)]);
  // Studio chat memory (server/studioMemory.ts): the server persists every
  // studio-stream turn in a device-scoped conversation, so the agent can
  // remember earlier turns across reloads. The id of the open conversation
  // lives in localStorage; a fresh chat clears it (see handleResetChat).
  const [deviceId] = useState(() => getOrCreateDeviceInfo().deviceId);
  const [studioConversationId, setStudioConversationId] = useState<string | null>(() =>
    typeof window === 'undefined'
      ? null
      : window.localStorage.getItem(STUDIO_CONVERSATION_ID_KEY),
  );
  const [studioConversations, setStudioConversations] = useState<ConversationSummary[]>([]);
  const [studioConversationsLoading, setStudioConversationsLoading] = useState(false);
  const [composerText, setComposerText] = useState('');
  const [aiVoiceReplyEnabled, setAiVoiceReplyEnabled] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const ttsAudioPlayerRef = useRef<HTMLAudioElement | null>(null);

  // Live Preview & Generation States
  const [activeProject, setActiveProject] = useState<BornoProject | null>(null);
  const [activeBundle, setActiveBundle] = useState<BundledPreviewResult | null>(null);
  const [generationState, setGenerationState] = useState<'idle' | 'generating' | 'ready' | 'error'>('idle');
  const [activeStages, setActiveStages] = useState<StudioStageStatusItem[]>([]);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewDiagnostics, setPreviewDiagnostics] = useState<AgentErrorDiagnostics | null>(null);
  const [lastPromptForRetry, setLastPromptForRetry] = useState<string | null>(null);
  // Plan currently being confirmed (confirm button disabled while saving).
  const [confirmingPlanMsgId, setConfirmingPlanMsgId] = useState<string | null>(null);
  // Unified Agent voice turn in flight (record-then-send via /api/agent/chat).
  const [voiceBusy, setVoiceBusy] = useState(false);
  const activeAbortRef = useRef<AbortController | null>(null);
  // Background-job resume guards: at most one resume run at a time, and the
  // mount resume runs once per mount (a remount re-checks — the delivered
  // set above is what prevents re-delivering a finished job).
  const resumeInFlightRef = useRef(false);
  const resumeAttemptedRef = useRef(false);
  const activeProjectRef = useRef<BornoProject | null>(null);
  useEffect(() => {
    activeProjectRef.current = activeProject;
  }, [activeProject]);

  // Video & Studio Parameters (default Auto, expandable below)
  const [duration, setDuration] = useState<DurationPreset>('Auto');
  const [aspectRatio, setAspectRatio] = useState<AutoAspectRatio>('Auto');
  const [fps, setFps] = useState<24 | 30>(30);
  const [visualStyle, setVisualStyle] = useState<VisualStylePreset>('Auto');
  const [contentLanguage, setContentLanguage] = useState<ContentLanguage>('Auto');
  const [theme, setTheme] = useState<ProjectTheme>('Auto');
  const [voiceMode, setVoiceMode] = useState<VoiceSelectionMode>('Auto');
  const [visualAssetsMode, setVisualAssetsMode] = useState<VisualAssetsMode>('Auto');
  const [musicSfxMode, setMusicSfxMode] = useState<MusicSfxMode>('Auto');
  const [subtitlesMode, setSubtitlesMode] = useState<SubtitlesMode>('Auto');
  const [transitionsMode, setTransitionsMode] = useState<TransitionsMode>('Auto');
  const [selectedSkillId, setSelectedSkillId] = useState<string>('auto');
  const [fallbackSkills, setFallbackSkills] = useState<PublicSkillSummary[]>([]);
  const [selectedProviderId, setSelectedProviderId] = useState<string>('auto');
  const [selectedModelId, setSelectedModelId] = useState<string>('auto');
  const [srtNotes, setSrtNotes] = useState<string>('');
  const [planFirst, setPlanFirst] = useState<boolean>(false);

  // Fine-grained visual & audio settings
  const [fontFamily, setFontFamily] = useState<BengaliFontFamily>('Noto Sans Bengali');
  const [endCardEnabled, setEndCardEnabled] = useState<boolean>(true);
  const [endCardText, setEndCardText] = useState<string>('BornoMotion Studio');
  const [autoColorPalette, setAutoColorPalette] = useState<boolean>(true);
  const [captionStyle, setCaptionStyle] = useState<CaptionStyle>('word_highlight');
  const [captionAlign, setCaptionAlign] = useState<CaptionAlign>('center');
  const [captionSize, setCaptionSize] = useState<number>(22);
  const [musicVolume, setMusicVolume] = useState<number>(0.25);
  const [sfxVolume, setSfxVolume] = useState<number>(0.75);
  const [autoSfx, setAutoSfx] = useState<boolean>(true);
  const [fadeOutEnabled, setFadeOutEnabled] = useState<boolean>(true);
  const [synthesizingTts, setSynthesizingTts] = useState(false);
  const [ttsStatusMessage, setTtsStatusMessage] = useState<string | null>(null);

  // Export states
  const [exportQuality, setExportQuality] = useState<'720p' | '1080p' | '4K'>('720p');
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStage, setExportStage] = useState<string | null>(null);
  const [exportResult, setExportResult] = useState<{
    url: string;
    fileName: string;
    blob?: Blob;
    savedPath?: string;
    /** Shown when the MP4 transcode was attempted but the file fell back to WebM. */
    notice?: string;
    report: RenderVerificationReport;
  } | null>(null);
  const exportCancelRef = useRef(false);

  // Code Import States (preserved completely inside Code tab)
  const [importTab, setImportTab] = useState<'paste' | 'files' | 'github' | 'url'>('paste');
  const [rawCode, setRawCode] = useState('');
  const [projectName, setProjectName] = useState('');
  const [uploadedFiles, setUploadedFiles] = useState<ProjectFile[]>([]);
  const [githubUrl, setGithubUrl] = useState('');
  const [githubBranch, setGithubBranch] = useState('');
  const [githubSubpath, setGithubSubpath] = useState('');
  const [githubToken, setGithubToken] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [codeLoading, setCodeLoading] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [failedBundleInfo, setFailedBundleInfo] = useState<{
    files: ProjectFile[];
    entryFile: string;
    diagnostics: string;
  } | null>(null);

  const availableSkills = skills.length > 0 ? skills : fallbackSkills;

  // Fetch skills fallback if not already hydrated
  useEffect(() => {
    if (skills.length > 0) return;
    let active = true;
    fetch(resolveApiUrl('/api/skills'))
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.skills)) {
          setFallbackSkills(data.skills);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [skills.length]);

  // Cleanup active streams, speech, audio, and blob URLs on unmount
  useEffect(() => {
    return () => {
      activeAbortRef.current?.abort();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      if (ttsAudioPlayerRef.current) {
        ttsAudioPlayerRef.current.pause();
        ttsAudioPlayerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (exportResult?.url) {
        URL.revokeObjectURL(exportResult.url);
      }
    };
  }, [exportResult?.url]);

  const stopSpeaking = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (ttsAudioPlayerRef.current) {
      ttsAudioPlayerRef.current.pause();
      ttsAudioPlayerRef.current = null;
    }
    setSpeakingMessageId(null);
  }, []);

  const speakTextForMessage = useCallback(
    (msgId: string, text: string) => {
      stopSpeaking();
      const cleaned = text.trim();
      if (!cleaned) return;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          const utter = new SpeechSynthesisUtterance(cleaned);
          utter.lang = /[\u0980-\u09FF]/.test(cleaned) ? 'bn-BD' : getSpeechLocaleForLang(lang);
          utter.rate = 1;
          utter.onend = () => setSpeakingMessageId((curr) => (curr === msgId ? null : curr));
          utter.onerror = () => setSpeakingMessageId((curr) => (curr === msgId ? null : curr));
          setSpeakingMessageId(msgId);
          window.speechSynthesis.speak(utter);
        } catch {
          setSpeakingMessageId(null);
        }
      }
    },
    [lang, stopSpeaking],
  );

  const handleToggleSpeakMessage = useCallback(
    (msg: StudioChatMessage) => {
      if (speakingMessageId === msg.id) {
        stopSpeaking();
      } else {
        speakTextForMessage(msg.id, msg.text);
      }
    },
    [speakingMessageId, speakTextForMessage, stopSpeaking],
  );

  const safeParseJsonResponse = async (res: Response): Promise<Record<string, any> | null> => {
    const text = await res.text();
    const trimmed = text.trim();
    if (!trimmed) return {};
    if (trimmed.startsWith('<') || trimmed.toLowerCase().startsWith('<!doctype')) {
      return null;
    }
    try {
      return JSON.parse(trimmed) as Record<string, any>;
    } catch {
      return null;
    }
  };

  // Persist live adjustments made in bottom collapsible panels directly to activeProject
  const persistTimerRef = useRef<number | null>(null);
  const handleUpdateActiveProject = useCallback(
    (updater: (prev: BornoProject) => BornoProject) => {
      setActiveProject((prev) => {
        if (!prev) return prev;
        const next = { ...updater(prev), updatedAt: new Date().toISOString() };
        onProjectSaved?.(next);
        if (persistTimerRef.current) window.clearTimeout(persistTimerRef.current);
        persistTimerRef.current = window.setTimeout(() => {
          fetch(resolveApiUrl(`/api/projects/${encodeURIComponent(next.id)}`), {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(next),
          }).catch(() => {});
        }, 350);
        return next;
      });
    },
    [onProjectSaved],
  );

  const syncSettingsFromProject = useCallback((proj: BornoProject) => {
    setFontFamily((proj.visual.fontFamily as BengaliFontFamily) || 'Noto Sans Bengali');
    setFps(proj.visual.fps || 30);
    setEndCardEnabled(Boolean(proj.visual.endCardEnabled));
    setEndCardText(proj.visual.endCardText || 'BornoMotion Studio');
    setAutoColorPalette(Boolean(proj.visual.autoColorPalette));
    setCaptionStyle(proj.visual.captionStyle || 'word_highlight');
    setCaptionAlign(proj.visual.captionAlign || 'center');
    setCaptionSize(proj.visual.captionSize || 22);
    setMusicVolume(proj.audio.musicVolume ?? 0.25);
    setSfxVolume(proj.audio.sfxVolume ?? 0.75);
    setAutoSfx(proj.audio.autoSfx ?? true);
    setFadeOutEnabled(proj.audio.fadeOutEnabled ?? true);
  }, []);

  const loadProjectIntoLivePreview = useCallback(
    (proj: BornoProject, bundle: BundledPreviewResult | null = null) => {
      setActiveProject(proj);
      setActiveBundle(bundle);
      setExportResult(null);
      setPreviewError(null);
      setPreviewDiagnostics(null);
      setGenerationState('ready');
      syncSettingsFromProject(proj);
      onProjectSaved?.(proj);
    },
    [onProjectSaved, syncSettingsFromProject],
  );

  // --- Studio chat memory: past conversations (server/studioMemory.ts) ---
  const rememberStudioConversationId = useCallback((id: string | null) => {
    setStudioConversationId(id);
    try {
      if (id) window.localStorage.setItem(STUDIO_CONVERSATION_ID_KEY, id);
      else window.localStorage.removeItem(STUDIO_CONVERSATION_ID_KEY);
    } catch {
      // Storage unavailable — the conversation still works for this session.
    }
  }, []);

  const refreshStudioConversations = useCallback(async () => {
    setStudioConversationsLoading(true);
    try {
      const res = await fetch(
        resolveApiUrl(`/api/agent/conversations?deviceId=${encodeURIComponent(deviceId)}`),
      );
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data?.conversations)) {
        setStudioConversations(data.conversations as ConversationSummary[]);
      }
    } catch {
      // The list is a nicety — a failed refresh never blocks chatting.
    } finally {
      setStudioConversationsLoading(false);
    }
  }, [deviceId]);

  const restoreStudioConversation = useCallback(
    async (id: string): Promise<boolean> => {
      try {
        const res = await fetch(
          resolveApiUrl(
            `/api/agent/conversations/${encodeURIComponent(id)}?deviceId=${encodeURIComponent(deviceId)}`,
          ),
        );
        if (!res.ok) return false;
        const data = await res.json();
        const state = data?.conversation as ConversationState | undefined;
        if (!state || !Array.isArray(state.messages)) return false;
        setMessages(conversationStateToStudioMessages(state));
        rememberStudioConversationId(state.id);
        if (state.activeProjectId) {
          try {
            const pRes = await fetch(
              resolveApiUrl(`/api/projects/${encodeURIComponent(state.activeProjectId)}`),
            );
            if (pRes.ok) {
              const pData = await pRes.json();
              if (pData?.project) {
                loadProjectIntoLivePreview(pData.project as BornoProject, null);
              }
            }
          } catch {
            // Chat history is restored either way; the preview just stays as-is.
          }
        }
        return true;
      } catch {
        return false;
      }
    },
    [deviceId, rememberStudioConversationId, loadProjectIntoLivePreview],
  );

  // On mount, resume the last conversation (if any) and load the
  // past-conversations list. A missing conversation (e.g. the store was
  // reset) just falls back to a fresh chat.
  const restoreOnMountRef = useRef(false);
  useEffect(() => {
    if (restoreOnMountRef.current) return;
    restoreOnMountRef.current = true;
    void refreshStudioConversations();
    const storedId =
      typeof window === 'undefined'
        ? null
        : window.localStorage.getItem(STUDIO_CONVERSATION_ID_KEY);
    if (storedId) {
      void restoreStudioConversation(storedId).then((ok) => {
        if (!ok) rememberStudioConversationId(null);
      });
    }
  }, [refreshStudioConversations, restoreStudioConversation, rememberStudioConversationId]);

  const resetAllToAuto = () => {
    setDuration('Auto');
    setAspectRatio('Auto');
    setVisualStyle('Auto');
    setContentLanguage('Auto');
    setTheme('Auto');
    setSelectedSkillId('auto');
    setSelectedProviderId('auto');
    setSelectedModelId('auto');
    setVoiceMode('Auto');
    setVisualAssetsMode('Auto');
    setMusicSfxMode('Auto');
    setSubtitlesMode('Auto');
    setTransitionsMode('Auto');
  };

  // Track active chat stream independently from Live Video Preview generation state
  const [chatStreaming, setChatStreaming] = useState(false);
  const streamInFlightRef = useRef(false);
  // Guards against creating the SAME video twice from one request:
  // - confirmPlanInFlightRef: the plan-confirm button stays live until its
  //   POST returns, so a double-click used to create two projects.
  // - lastCreatedRef: a second identical create sent right after the first
  //   one completed (re-tap, suggested-prompt chip) re-opens the video that
  //   was just made instead of generating a duplicate.
  const confirmPlanInFlightRef = useRef(false);
  const lastCreatedRef = useRef<{ text: string; project: BornoProject; at: number } | null>(null);

  // Client-side intent classification matching server classifyStudioTurnIntent
  // so conversational/brainstorming turns never put Live Video Preview into generating or error state
  const classifyClientStudioIntent = (
    message: string,
    hasProject: boolean,
    forced?: 'chat' | 'create' | 'edit',
  ): 'chat' | 'create' | 'edit' => {
    if (forced) return forced;
    const trimmed = message.trim();
    const lower = trimmed.toLowerCase();
    const explicitCreateCue =
      /(বানাও|তৈরি কর|বানিয়ে দাও|বানাতে চাই|তৈরি করে দাও|create a |make a |make an |generate a |generate video|produce a |build a video|new video|আরেকটি ভিডিও|নতুন ভিডিও)/i.test(
        lower,
      );
    const explicitEditCue =
      hasProject &&
      !explicitCreateCue &&
      /(বদলাও|পরিবর্তন|চেঞ্জ|যোগ কর|মুছে|ছোট কর|বড় কর|রঙ|কালার|ফন্ট|সিন |দৃশ্য |সাবটাইটেল|অডিও|মিউজিক|ভয়েস|ঠিক কর|অ্যানিমেট|change |edit |update |modify |tweak |adjust |add |remove |delete |make it |shorter|longer|faster|slower|color|palette|caption|subtitle|music|scene |animate |fix )/i.test(
        lower,
      );
    if (explicitEditCue) return 'edit';
    const questionOrAdviceCue =
      /(\?|কিভাবে|কীভাবে|কী ধরনের|কেমন ভিডিও|আইডিয়া|পরামর্শ|সাজেশন|ব্যাখ্যা|বলো তো|হ্যালো|হাই|সালাম|কেমন আছ|ধন্যবাদ|thanks|thank you|hello|hi\b|hey\b|ideas?|brainstorm|suggest|advice|tips|how do i|how to|what kind|what should|explain|help me)/i.test(
        lower,
      );
    if (questionOrAdviceCue && !explicitCreateCue) return 'chat';
    if (
      !explicitCreateCue &&
      trimmed.split(/\s+/).length <= 3 &&
      !/(video|ভিডিও|রিল|reel|short|গল্প|story)/i.test(lower)
    ) {
      return 'chat';
    }
    return 'create';
  };

  // --- CONVERSATIONAL STUDIO STREAM ---
  const handleSendMessage = async (
    overrideText?: string,
    forceIntent?: 'chat' | 'create' | 'edit',
  ) => {
    const rawPrompt = (overrideText ?? composerText).trim();
    if (!rawPrompt) return;

    // Guard against duplicate video generation from rapid double-taps
    if (streamInFlightRef.current) return;

    if (!canAiStudio) {
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-err-${Date.now()}`,
          role: 'assistant',
          timestamp: new Date().toISOString(),
          text: copy.common.permissionDeniedAiStudio,
          error: copy.common.permissionDeniedAiStudio,
        },
      ]);
      return;
    }

    if (!overrideText) {
      setComposerText('');
    }

    streamInFlightRef.current = true;
    setChatStreaming(true);

    // Cancel any stale abort controller
    activeAbortRef.current?.abort();
    const controller = new AbortController();
    activeAbortRef.current = controller;

    const hasLoadedProject = Boolean(
      activeProject && (activeProject.scenes.length > 0 || activeProject.files.length > 0),
    );
    let effectiveIntent: 'chat' | 'create' | 'edit' | 'plan' = classifyClientStudioIntent(
      rawPrompt,
      hasLoadedProject,
      forceIntent,
    );
    const isVideoProductionTurn = () =>
      effectiveIntent === 'create' || effectiveIntent === 'edit';

    const requestId = `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const { deviceId } = getOrCreateDeviceInfo();
    // Background-job resume: if the app is exited mid-turn, the phone finds
    // this job again on return (the server persists it per device). Cleared
    // in `finally` below once the turn settles in this chat — unless the
    // stream dropped while the job may still be running (see
    // keepActiveJobForResume), in which case the marker stays for resume.
    try {
      localStorage.setItem(
        ACTIVE_STUDIO_JOB_KEY,
        JSON.stringify({ requestId, message: rawPrompt, startedAt: Date.now() }),
      );
    } catch {
      // Private mode etc. — resume falls back to the device job list.
    }
    let keepActiveJobForResume = false;

    const userMsg: StudioChatMessage = {
      id: `msg-u-${Date.now().toString(36)}`,
      role: 'user',
      text: rawPrompt,
      timestamp: new Date().toISOString(),
    };

    const assistantId = `msg-a-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    const initialStages: StudioStageStatusItem[] = [
      effectiveIntent === 'chat'
        ? {
            stage: 'thinking',
            status: 'running',
            labelBn: 'আপনার কথা বুঝে উত্তর তৈরি হচ্ছে...',
            labelEn: 'Thinking through your request...',
          }
        : {
            stage: 'understanding',
            status: 'running',
            labelBn: 'নির্দেশনা বিশ্লেষণ হচ্ছে...',
            labelEn: 'Understanding your request...',
          },
    ];

    const historySnapshot = messages
      .filter((m) => m.id !== 'msg-welcome' && !m.error)
      .slice(-6)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [
      ...prev,
      userMsg,
      {
        id: assistantId,
        role: 'assistant',
        timestamp: new Date().toISOString(),
        text: isBn ? 'অনুরোধ গ্রহণ করা হয়েছে...' : 'Working on your request...',
        stages: initialStages,
      },
    ]);

    // Decoupled state update: ONLY update LiveVideoPreviewPlayer when the turn is a video creation/edit task!
    if (isVideoProductionTurn()) {
      setLastPromptForRetry(rawPrompt);
      setGenerationState('generating');
      setActiveStages(initialStages);
      setPreviewError(null);
      setPreviewDiagnostics(null);
    }

    const updateStages = (ev: {
      stage: string;
      status: 'running' | 'done';
      labelBn: string;
      labelEn: string;
    }) => {
      const applyToList = (list: StudioStageStatusItem[]): StudioStageStatusItem[] => {
        const idx = list.findIndex((s) => s.stage === ev.stage);
        const nextItem: StudioStageStatusItem = {
          stage: ev.stage,
          status: ev.status,
          labelBn: ev.labelBn,
          labelEn: ev.labelEn,
        };
        if (idx === -1) {
          return [...list.map((s) => ({ ...s, status: 'done' as const })), nextItem];
        }
        return list.map((s, i) => (i === idx ? nextItem : s));
      };

      if (isVideoProductionTurn()) {
        setActiveStages((prev) => applyToList(prev));
      }
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId ? { ...m, stages: applyToList(m.stages || []) } : m,
        ),
      );
    };

    const applyTerminalFailure = (errMsg: string, diag: AgentErrorDiagnostics | null) => {
      // Only update Live Video Preview error state if this was an actual video production/edit request
      if (isVideoProductionTurn()) {
        setPreviewError(errMsg);
        setPreviewDiagnostics(diag);
        setGenerationState('error');
      }
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                text: errMsg,
                error: errMsg,
                diagnostics: diag,
                retryPrompt: rawPrompt,
                stages: (m.stages || []).map((s) =>
                  s.status === 'running' ? { ...s, status: 'done' } : s,
                ),
              }
            : m,
        ),
      );
    };

    try {
      // Same video asked twice in a row (re-tap, suggested-prompt chip):
      // reopen the video that was just created instead of generating a
      // duplicate project. Only for a completed create within 60s.
      const prevCreated = lastCreatedRef.current;
      if (
        effectiveIntent === 'create' &&
        prevCreated &&
        prevCreated.text === rawPrompt &&
        Date.now() - prevCreated.at < 60_000
      ) {
        loadProjectIntoLivePreview(prevCreated.project, null);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  text: isBn
                    ? 'এই ভিডিওটি একটু আগেই তৈরি হয়েছে — আগেরটাই খুলে দিলাম।'
                    : 'This video was just created — reopened the one from a moment ago.',
                  stages: undefined,
                }
              : m,
          ),
        );
        return;
      }

      const res = await fetch(resolveApiUrl('/api/agent/studio-stream'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Request-Id': requestId,
        },
        signal: controller.signal,
        body: JSON.stringify({
          requestId,
          message: rawPrompt,
          history: historySnapshot,
          // Studio chat memory: the server persists this turn in the
          // device-scoped conversation and loads its history into the
          // turn. `history` above stays as a fallback for the first turn.
          conversationId: studioConversationId || undefined,
          deviceId,
          activeProject,
          forceIntent,
          duration,
          aspectRatio,
          visualStyle,
          language: contentLanguage,
          uiLanguage: lang,
          theme,
          voiceMode,
          visualAssetsMode,
          musicSfxMode,
          subtitlesMode,
          transitionsMode,
          srtOrNotes: srtNotes.trim() || undefined,
          providerId: selectedProviderId,
          modelId: selectedModelId === 'auto' ? undefined : selectedModelId,
          skillId: selectedSkillId,
          planFirst,
        }),
      });

      if (!res.ok && !res.body) {
        const errData = await safeParseJsonResponse(res);
        throw new Error(errData?.error || `HTTP ${res.status}`);
      }

      const contentType = res.headers.get('content-type') || '';
      if (!res.body || contentType.includes('application/json')) {
        const data = await safeParseJsonResponse(res);
        if (!data || !res.ok) {
          const err = new Error(data?.error || `HTTP ${res.status}`) as Error & {
            diagnostics?: AgentErrorDiagnostics;
          };
          if (data?.diagnostics) err.diagnostics = data.diagnostics;
          throw err;
        }
        if (data.project) {
          loadProjectIntoLivePreview(data.project as BornoProject, null);
        } else if (isVideoProductionTurn()) {
          setGenerationState(activeProject ? 'ready' : 'idle');
        }
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  text: data.reply || 'Done.',
                  intent: data.intent,
                  suggestedVideoPrompt: data.suggestedVideoPrompt,
                  plan: data.plan,
                  // The server's create path already saved the project and
                  // returned it above, so there is nothing left to confirm.
                  // Without this, the chat still shows the "create project
                  // from this plan" card and confirming it saves a second
                  // identical project (PR #24 live test: bm-mxdhhvnt-adqe
                  // from plan generation + bm-mxdhio60-iate from confirm).
                  planAccepted: data.project ? true : m.planAccepted,
                  stages: undefined,
                }
              : m,
          ),
        );
        // Studio chat memory: keep this conversation open for the next turn.
        if (typeof data.conversationId === 'string' && data.conversationId) {
          rememberStudioConversationId(data.conversationId);
          void refreshStudioConversations();
        }
        // Shown in this chat — the mount resume must not show it again.
        markStudioJobDelivered(requestId);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let streamSettled = false;

      const handleEvent = (ev: Record<string, any>) => {
        if (!ev || typeof ev.type !== 'string') return;

        if (ev.type === 'open') {
          if (ev.intent === 'chat' || ev.intent === 'create' || ev.intent === 'edit') {
            effectiveIntent = ev.intent;
            if (effectiveIntent === 'chat') {
              // Ensure Live Preview is untouched if server classified turn as conversational
              setGenerationState(activeProject ? 'ready' : 'idle');
            }
          }
          return;
        }

        if (ev.type === 'heartbeat') {
          return;
        }

        if (ev.type === 'stage') {
          updateStages({
            stage: String(ev.stage || 'working'),
            status: ev.status === 'done' ? 'done' : 'running',
            labelBn: String(ev.labelBn || ''),
            labelEn: String(ev.labelEn || ''),
          });
          return;
        }

        if (ev.type === 'error') {
          streamSettled = true;
          const errMsg = String(ev.error || 'Agent execution failed.');
          const diag = (ev.diagnostics as AgentErrorDiagnostics | undefined) || null;
          applyTerminalFailure(errMsg, diag);
          // Shown in this chat — the mount resume must not show it again.
          markStudioJobDelivered(requestId);
          return;
        }

        if (ev.type === 'result') {
          streamSettled = true;
          const intent = (ev.intent as 'chat' | 'plan' | 'create' | 'edit') || effectiveIntent;
          effectiveIntent = intent;
          const replyText = String(ev.reply || '');

          if (intent === 'chat') {
            // Keep existing preview state untouched
            setGenerationState((curr) =>
              curr === 'generating' ? (activeProject ? 'ready' : 'idle') : curr,
            );
          } else if (intent === 'plan' && ev.plan) {
            setGenerationState(activeProject ? 'ready' : 'idle');
          } else if (ev.project) {
            let resultProj = ev.project as BornoProject;
            resultProj = {
              ...resultProj,
              visual: {
                ...resultProj.visual,
                fps,
                captionStyle,
                captionAlign,
                captionSize,
                fontFamily,
                endCardEnabled,
                endCardText,
                autoColorPalette,
              },
              audio: {
                ...resultProj.audio,
                musicVolume,
                sfxVolume,
                autoSfx,
                fadeOutEnabled,
              },
            };
            loadProjectIntoLivePreview(resultProj, null);
            // Remember the just-created video so an identical re-send
            // within a minute reopens it instead of duplicating it.
            if (intent === 'create') {
              lastCreatedRef.current = { text: rawPrompt, project: resultProj, at: Date.now() };
            }
          } else {
            setGenerationState(activeProject ? 'ready' : 'idle');
          }

          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    text: replyText,
                    intent,
                    suggestedVideoPrompt: ev.suggestedVideoPrompt || undefined,
                    plan: ev.plan || undefined,
                    // Same as the JSON branch above: when this turn already
                    // returned a saved project, the plan is already acted on
                    // — do not offer the "create project from this plan"
                    // card, or confirming it saves a duplicate project.
                    // Plan-first turns carry no project, so their card is
                    // unaffected and confirm still creates the one project.
                    planAccepted: ev.project ? true : m.planAccepted,
                    diffSummary: ev.diffSummary || undefined,
                    stages:
                      intent === 'chat'
                        ? undefined
                        : (m.stages || []).map((s) => ({ ...s, status: 'done' as const })),
                  }
                : m,
            ),
          );

          // Studio chat memory: keep this conversation open for the next turn.
          if (typeof ev.conversationId === 'string' && ev.conversationId) {
            rememberStudioConversationId(ev.conversationId);
            void refreshStudioConversations();
          }

          if (aiVoiceReplyEnabled && replyText) {
            speakTextForMessage(assistantId, replyText);
          }
          // Shown in this chat — the mount resume must not show it again.
          markStudioJobDelivered(requestId);
        }
      };

      const parseNdjsonLine = (rawLine: string) => {
        let trimmed = rawLine.trim();
        if (!trimmed) return;
        if (trimmed.startsWith('data:')) {
          trimmed = trimmed.slice(5).trim();
        }
        if (!trimmed || !trimmed.startsWith('{')) return;
        try {
          handleEvent(JSON.parse(trimmed));
        } catch {
          // ignore partial or non-JSON frame
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          parseNdjsonLine(line);
        }
      }

      buffer += decoder.decode();
      if (buffer.trim()) {
        for (const line of buffer.split('\n')) {
          parseNdjsonLine(line);
        }
      }

      // If stream connection dropped before terminal event (e.g. mobile network blip or reverse-proxy cut),
      // recover the in-flight or completed job via idempotency store without duplicating generation
      if (!streamSettled) {
        for (let attempt = 0; attempt < 8; attempt++) {
          if (controller.signal.aborted) break;
          try {
            const jobRes = await fetch(
              resolveApiUrl(`/api/agent/studio-job/${encodeURIComponent(requestId)}`),
              { signal: controller.signal },
            );
            if (jobRes.ok) {
              const jobData = await jobRes.json();
              if (Array.isArray(jobData?.stages)) {
                for (const st of jobData.stages) {
                  updateStages(st);
                }
              }
              if (jobData?.status === 'completed' && (jobData.result || jobData.resultEvent)) {
                handleEvent({ type: 'result', ...(jobData.result || jobData.resultEvent) });
                break;
              }
              if (jobData?.status === 'failed' && (jobData.error || jobData.errorEvent)) {
                handleEvent({ type: 'error', ...(jobData.error || jobData.errorEvent) });
                break;
              }
            } else if (jobRes.status === 404) {
              break;
            }
          } catch {
            // network blip during recovery poll; retry
          }
          await new Promise((r) => setTimeout(r, 1200));
        }
      }

      if (!streamSettled) {
        // The job may still be running on the server — keep the active-job
        // marker so the phone resumes it on return instead of losing it.
        keepActiveJobForResume = true;
        throw new Error(
          isBn
            ? 'সার্ভারের সাথে সংযোগ বিচ্ছিন্ন হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
            : 'Connection to server was interrupted before completion. Please retry.',
        );
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        if (isVideoProductionTurn()) {
          setGenerationState(activeProject ? 'ready' : 'idle');
        }
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  text: isBn ? 'অনুরোধ বাতিল করা হয়েছে।' : 'Generation cancelled.',
                  stages: undefined,
                }
              : m,
          ),
        );
        return;
      }

      const msgText = err instanceof Error ? err.message : 'Agent failed.';
      const diag = (err as { diagnostics?: AgentErrorDiagnostics }).diagnostics || null;
      applyTerminalFailure(msgText, diag);
    } finally {
      streamInFlightRef.current = false;
      setChatStreaming(false);
      if (!keepActiveJobForResume) {
        try {
          localStorage.removeItem(ACTIVE_STUDIO_JOB_KEY);
        } catch {
          // Best-effort only.
        }
      }
      if (activeAbortRef.current === controller) {
        activeAbortRef.current = null;
      }
    }
  };

  const handleCancelGeneration = () => {
    activeAbortRef.current?.abort();
  };

  const handleResetChat = () => {
    stopSpeaking();
    setMessages([makeWelcomeMessage(lang)]);
    setComposerText('');
    // Fresh chat: forget the open conversation so the next turn starts a new one.
    rememberStudioConversationId(null);
  };

  // Background-job resume (Foysal, 2026-12-08): when the app is exited
  // mid-turn, the server keeps working and persists the job per device.
  // On return (mount, or the app coming back to the foreground) the phone
  // picks the job up again: a running job is shown with live stages and
  // polled until it settles; a finished job this phone has not seen yet is
  // delivered into the chat (reply / plan / project in Live Preview) exactly
  // once. Best-effort — a failure here must never break the chat.
  // Honest limit: MP4 export is NOT covered — it records in real time on
  // the device and stops when the app exits. Only plan/project generation
  // (the server turn) can run in the background.
  const resumeInterruptedStudioJobs = useCallback(async () => {
    if (resumeInFlightRef.current) return;
    resumeInFlightRef.current = true;
    try {
      const { deviceId } = getOrCreateDeviceInfo();
      const delivered = readDeliveredStudioJobIds();
      const active = readActiveStudioJob();

      let jobs: StudioJobListItem[] = [];
      try {
        const listRes = await fetch(
          resolveApiUrl(`/api/agent/studio-jobs?deviceId=${encodeURIComponent(deviceId)}`),
        );
        if (listRes.ok) {
          const listData = await listRes.json().catch(() => null);
          if (Array.isArray(listData?.jobs)) jobs = listData.jobs as StudioJobListItem[];
        }
      } catch {
        // Offline — nothing to resume right now.
      }

      // Priority: the exact job this phone left running, else the newest
      // running job, else the newest finished job not yet delivered here.
      let target: StudioJobListItem | null = null;
      if (active) {
        const activeJob = jobs.find((j) => j.requestId === active.requestId);
        if (activeJob && activeJob.status === 'running') target = activeJob;
      }
      if (!target) target = jobs.find((j) => j.status === 'running') ?? null;
      if (!target) {
        target =
          jobs.find((j) => j.status === 'completed' && !delivered.has(j.requestId)) ?? null;
      }
      if (!target) {
        target = jobs.find((j) => j.status === 'failed' && !delivered.has(j.requestId)) ?? null;
      }
      if (!target) return;

      const targetRequestId = target.requestId;
      const targetMessage = target.message;
      const assistantId = `msg-a-resume-${targetRequestId}`;
      setMessages((prev) => {
        if (prev.some((m) => m.id === assistantId)) return prev;
        return [
          ...prev,
          {
            id: `msg-u-resume-${targetRequestId}`,
            role: 'user',
            text: targetMessage,
            timestamp: new Date().toISOString(),
          },
          {
            id: assistantId,
            role: 'assistant',
            timestamp: new Date().toISOString(),
            text:
              target.status === 'running'
                ? isBn
                  ? 'আগের কাজটি এখনো চলছে...'
                  : 'Your earlier request is still running...'
                : isBn
                  ? 'আগের কাজের ফলাফল আনা হচ্ছে...'
                  : 'Fetching the result of your earlier request...',
            stages: [],
          },
        ];
      });

      const finishResume = () => {
        markStudioJobDelivered(targetRequestId);
        try {
          localStorage.removeItem(ACTIVE_STUDIO_JOB_KEY);
        } catch {
          // Best-effort only.
        }
      };

      const deliverResult = (result: Record<string, unknown>) => {
        const intent = (result.intent as StudioChatMessage['intent']) || 'chat';
        if (result.project) {
          // Load as-is: the project already carries the settings it was
          // created with — do not overwrite them with today's defaults.
          loadProjectIntoLivePreview(result.project as BornoProject, null);
        } else {
          setGenerationState(activeProjectRef.current ? 'ready' : 'idle');
        }
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  text: String(result.reply || ''),
                  intent,
                  suggestedVideoPrompt:
                    typeof result.suggestedVideoPrompt === 'string'
                      ? result.suggestedVideoPrompt
                      : undefined,
                  plan: (result.plan as AgentTaskPlan | undefined) || undefined,
                  planAccepted: result.project ? true : m.planAccepted,
                  diffSummary:
                    typeof result.diffSummary === 'string' ? result.diffSummary : undefined,
                  stages:
                    intent === 'chat'
                      ? undefined
                      : (m.stages || []).map((s) => ({ ...s, status: 'done' as const })),
                }
              : m,
          ),
        );
        finishResume();
      };

      const deliverFailure = (message: string) => {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  text: message,
                  error: message,
                  stages: (m.stages || []).map((s) => ({ ...s, status: 'done' as const })),
                }
              : m,
          ),
        );
        finishResume();
      };

      for (let attempt = 0; attempt <= STUDIO_JOB_RESUME_MAX_POLLS; attempt++) {
        let data: {
          status?: string;
          stages?: StudioStageStatusItem[];
          result?: Record<string, unknown>;
          error?: { error?: string; hintBn?: string };
        } | null = null;
        try {
          const jobRes = await fetch(
            resolveApiUrl(`/api/agent/studio-job/${encodeURIComponent(targetRequestId)}`),
          );
          if (jobRes.ok) {
            data = await jobRes.json().catch(() => null);
          } else if (jobRes.status === 404) {
            break;
          }
        } catch {
          // Network blip while polling — retry.
        }
        if (data) {
          if (Array.isArray(data.stages)) {
            const stages = data.stages;
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, stages } : m)),
            );
            if (data.status === 'running') setActiveStages(stages);
          }
          if (data.status === 'completed' && data.result) {
            deliverResult(data.result);
            return;
          }
          if (data.status === 'failed') {
            deliverFailure(
              String(
                data.error?.hintBn ||
                  data.error?.error ||
                  (isBn ? 'আগের কাজটি শেষ করা যায়নি।' : 'The earlier request could not be completed.'),
              ),
            );
            return;
          }
        }
        if (attempt === STUDIO_JOB_RESUME_MAX_POLLS) break;
        await new Promise((r) => setTimeout(r, STUDIO_JOB_RESUME_POLL_MS));
      }
      // Still running after ~10 minutes of polling: leave an honest note —
      // the job keeps running on the server and will be picked up on the
      // next visit. Do not mark it delivered.
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                text: isBn
                  ? 'কাজটি এখনো চলছে — একটু পরে আবার খুললে ফলাফল এখানেই দেখতে পাবেন।'
                  : 'Still working — check back in a bit and the result will be here.',
              }
            : m,
        ),
      );
    } catch {
      // Resume is best-effort; never break the chat.
    } finally {
      resumeInFlightRef.current = false;
    }
  }, [loadProjectIntoLivePreview, lang]);

  // Resume once on mount, and again whenever the app comes back to the
  // foreground (the stream may have died while backgrounded).
  useEffect(() => {
    if (resumeAttemptedRef.current) return;
    resumeAttemptedRef.current = true;
    void resumeInterruptedStudioJobs();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void resumeInterruptedStudioJobs();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [resumeInterruptedStudioJobs]);

  const handleConfirmPlan = async (msgId: string, plan: AgentTaskPlan) => {
    // The confirm button stays live until the POST returns — a double-click
    // used to create two projects from one plan. Ignore the second tap.
    if (confirmPlanInFlightRef.current) return;
    confirmPlanInFlightRef.current = true;
    setConfirmingPlanMsgId(msgId);
    setGenerationState('generating');
    setActiveStages([
      {
        stage: 'saving',
        status: 'running',
        labelBn: 'দৃশ্য ও প্রজেক্ট প্রিভিউয়ে প্রস্তুত হচ্ছে...',
        labelEn: 'Finalizing scenes for live preview...',
      },
    ]);
    try {
      const baseVisual = structuredClone(BUILTIN_TEMPLATES[0].visual);
      baseVisual.title = plan.topic.slice(0, 60);
      baseVisual.topic = plan.topic;
      baseVisual.aspectRatio = plan.aspectRatio as AspectRatio;
      baseVisual.fps = fps;
      baseVisual.captionStyle = captionStyle;
      baseVisual.captionAlign = captionAlign;
      baseVisual.captionSize = captionSize;
      baseVisual.fontFamily = fontFamily;
      baseVisual.endCardEnabled = endCardEnabled;
      baseVisual.endCardText = endCardText;
      baseVisual.autoColorPalette = autoColorPalette;
      if (typeof plan.resolvedSubtitlesEnabled === 'boolean') {
        baseVisual.captionEnabled = plan.resolvedSubtitlesEnabled;
      }

      const appliedSkill = availableSkills.find((s) => s.id === plan.skillId);
      if (appliedSkill?.styleDefaults) {
        const defaults = appliedSkill.styleDefaults;
        if (defaults.fps === 24 || defaults.fps === 30) baseVisual.fps = defaults.fps;
        if (defaults.fontFamily) {
          baseVisual.fontFamily = defaults.fontFamily as ProjectVisualSettings['fontFamily'];
        }
        if (defaults.backgroundColor) baseVisual.backgroundColor = defaults.backgroundColor;
        if (defaults.accentColor) baseVisual.accentColor = defaults.accentColor;
        if (defaults.brandBoxText) baseVisual.endCardText = defaults.brandBoxText;
        if (defaults.captionStyle) baseVisual.captionStyle = defaults.captionStyle;
      }

      const baseAudio = structuredClone(BUILTIN_TEMPLATES[0].audio);
      if (plan.resolvedMusicStyle) baseAudio.musicStyle = plan.resolvedMusicStyle;
      if (plan.resolvedNarrationProvider) {
        baseAudio.narrationProvider = plan.resolvedNarrationProvider;
      }
      baseAudio.musicVolume = musicVolume;
      baseAudio.sfxVolume = sfxVolume;
      baseAudio.autoSfx = autoSfx;
      baseAudio.fadeOutEnabled = fadeOutEnabled;

      const res = await fetch(resolveApiUrl('/api/projects'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: plan.topic.slice(0, 60),
          description: plan.summary,
          projectType: 'bornomotion-scenes',
          entryFile: 'project.json',
          theme: plan.theme,
          language: plan.language,
          skillId: plan.skillId,
          visual: baseVisual,
          audio: baseAudio,
          scenes: plan.proposedScenes,
          qualityReport: plan.qualityReport,
          files: [],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save generated project.');
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, planAccepted: true } : m)),
      );
      loadProjectIntoLivePreview(data.project as BornoProject, null);
      // Studio chat memory: tell the server this plan was consumed, so
      // reopening the conversation does not offer to create it again.
      if (studioConversationId) {
        fetch(
          resolveApiUrl(
            `/api/agent/conversations/${encodeURIComponent(studioConversationId)}/plan-consumed`,
          ),
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              projectId: (data.project as BornoProject).id,
              deviceId,
            }),
          },
        ).catch(() => {});
      }
      // Remember the just-created video so an identical re-send within a
      // minute reopens it instead of duplicating it.
      lastCreatedRef.current = {
        text: plan.topic,
        project: data.project as BornoProject,
        at: Date.now(),
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create project.';
      setPreviewError(msg);
      setGenerationState('error');
    } finally {
      confirmPlanInFlightRef.current = false;
      setConfirmingPlanMsgId(null);
    }
  };

  const handleRejectPlan = (msgId: string) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, planAccepted: true } : m)),
    );
  };

  // Unified Agent push-to-talk: a recorded clip is sent to /api/agent/chat
  // as a voice turn (server transcribes it, then runs a normal turn). The
  // reply is appended like any chat message — a video_plan attachment shows
  // the existing Approve button, which uses handleConfirmPlan as usual.
  // Text turns stay on /api/agent/studio-stream (SSE stages + idempotency);
  // voice turns accumulate in one persisted conversation via localStorage.
  const handleSendVoiceClip = async (mimeType: string, base64: string) => {
    if (voiceBusy) return;
    setVoiceBusy(true);
    try {
      const storedId = localStorage.getItem('bornomotion-conversation-id') || undefined;
      const res = await fetch(resolveApiUrl('/api/agent/chat'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId: storedId,
          audioBase64: { mimeType, data: base64 },
          language: lang === 'en' ? 'English' : 'Bengali',
          uiLanguage: lang === 'en' ? 'en' : 'bn',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Voice turn failed.');
      localStorage.setItem('bornomotion-conversation-id', data.conversationId as string);
      const heard =
        (data.transcript as string | undefined) ||
        (isBn ? '🎤 ভয়েস মেসেজ' : '🎤 Voice message');
      const reply = data.reply as {
        content: string;
        attachment?: { type: string; plan?: AgentTaskPlan };
      };
      const stamp = Date.now().toString(36);
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-vu-${stamp}`,
          role: 'user',
          text: heard,
          timestamp: new Date().toISOString(),
        },
        {
          id: `msg-va-${stamp}`,
          role: 'assistant',
          text: reply.content,
          timestamp: new Date().toISOString(),
          intent: reply.attachment?.type === 'video_plan' ? 'plan' : 'chat',
          plan:
            reply.attachment?.type === 'video_plan' ? reply.attachment.plan : undefined,
        },
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Voice turn failed.';
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-ve-${Date.now().toString(36)}`,
          role: 'assistant',
          text: msg,
          timestamp: new Date().toISOString(),
          error: msg,
        },
      ]);
    } finally {
      setVoiceBusy(false);
    }
  };

  // --- QUICK TEMPLATE LOADING ---
  const handleSelectTemplate = async (tpl: ProjectTemplate) => {
    setGenerationState('generating');
    setActiveStages([
      {
        stage: 'saving',
        status: 'running',
        labelBn: 'টেমপ্লেট লোড হচ্ছে...',
        labelEn: 'Loading template into Live Preview...',
      },
    ]);
    try {
      const res = await fetch(resolveApiUrl('/api/projects'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: isBn ? tpl.nameBn : tpl.name,
          description: isBn ? tpl.descriptionBn : tpl.description,
          projectType: tpl.projectType,
          entryFile: tpl.entryFile,
          theme: tpl.theme,
          language: lang === 'bn' ? 'Bengali' : 'English',
          visual: tpl.visual,
          audio: tpl.audio,
          scenes: tpl.scenes,
          files: tpl.files,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.project) throw new Error(data?.error || 'Template load failed');
      const createdProj = data.project as BornoProject;

      let bundle: BundledPreviewResult | null = null;
      if (createdProj.projectType !== 'bornomotion-scenes') {
        const bRes = await fetch(resolveApiUrl('/api/code/bundle'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            files: createdProj.files,
            fps: createdProj.visual.fps,
          }),
        });
        if (bRes.ok) {
          const bData = await bRes.json();
          bundle = bData.bundle || null;
        }
      }
      loadProjectIntoLivePreview(createdProj, bundle);
    } catch {
      const localProj: BornoProject = {
        id: `bm-tpl-${Date.now().toString(36)}`,
        name: isBn ? tpl.nameBn : tpl.name,
        description: isBn ? tpl.descriptionBn : tpl.description,
        projectType: tpl.projectType,
        entryFile: tpl.entryFile,
        theme: tpl.theme,
        language: isBn ? 'Bengali' : 'English',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        visual: structuredClone(tpl.visual),
        audio: structuredClone(tpl.audio),
        scenes: structuredClone(tpl.scenes),
        files: structuredClone(tpl.files),
        checkpoints: [],
      };
      loadProjectIntoLivePreview(localProj, null);
    }
  };

  // --- CODE IMPORT (Preserved 100%, loads directly into Live Preview!) ---
  const handleRunCodeImport = async () => {
    if (!canCodeImport) {
      setCodeError(copy.common.permissionDeniedCodeImport);
      return;
    }
    setCodeLoading(true);
    setCodeError(null);
    setFailedBundleInfo(null);
    try {
      const effectiveRawCode = rawCode.trim();
      let res: Response;
      let validatedSceneAttempt: ReturnType<typeof extractBornoSceneJsonAttempt> | null = null;
      let htmlCssJsAttempt: Record<string, any> | null = null;

      // Builds an html-css-js project + its sandboxed preview bundle
      // entirely on the client (offline fallback). Returns false when the
      // pasted/uploaded content is not an html-css-js project envelope.
      const loadLocalHtmlCssJsProject = (): boolean => {
        if (!htmlCssJsAttempt) return false;
        const fromFiles = importTab === 'files' && uploadedFiles.length > 0;
        const localProject = normalizeImportedHtmlCssJsProject(htmlCssJsAttempt, {
          overrideName: projectName.trim() || undefined,
          sourceType: fromFiles ? 'zip' : 'paste',
        }) as BornoProject;
        const files = normalizeHtmlCssJsProjectFiles(htmlCssJsAttempt.files);
        const entryFile = resolveHtmlCssJsEntryFile(htmlCssJsAttempt, files);
        const durationSec = htmlCssJsTotalDurationSec(localProject.scenes);
        const ar = localProject.visual.aspectRatio;
        const width = ar === '9:16' ? 720 : ar === '1:1' ? 1080 : ar === '4:5' ? 1080 : 1280;
        const height = ar === '9:16' ? 1280 : ar === '1:1' ? 1080 : ar === '4:5' ? 1350 : 720;
        const localBundle: BundledPreviewResult = {
          ok: true,
          projectType: 'html-css-js',
          entryFile,
          detectedFramework: 'HTML / CSS / JS Motion',
          isStaticContent: false,
          dependencies: {},
          durationSec,
          fps: localProject.visual.fps,
          width,
          height,
          sandboxHtml: buildHtmlCssJsSandboxHtml(files, entryFile, durationSec),
          diagnostics: [],
          warnings: [],
        };
        loadProjectIntoLivePreview(localProject, localBundle);
        return true;
      };

      if (importTab === 'github') {
        if (!githubUrl.trim()) throw new Error(copy.create.enterGithubError);
        res = await fetchWithRetry(resolveApiUrl('/api/import/github'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            repoUrl: githubUrl.trim(),
            branch: githubBranch.trim() || undefined,
            subPath: githubSubpath.trim() || undefined,
            token: githubToken.trim() || undefined,
          }),
        });
      } else if (importTab === 'url') {
        if (!sourceUrl.trim()) throw new Error(copy.create.enterUrlError);
        res = await fetchWithRetry(resolveApiUrl('/api/import/url'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: sourceUrl.trim() }),
        });
      } else {
        const isFiles = importTab === 'files' && uploadedFiles.length > 0;
        if (!isFiles && !effectiveRawCode) {
          throw new Error(copy.create.pasteOrSelectError);
        }

        if (!isFiles && effectiveRawCode) {
          const attempt = extractBornoSceneJsonAttempt(effectiveRawCode);
          if (attempt.isSceneJsonAttempt && attempt.errorBn) {
            throw new Error(attempt.errorBn);
          }
          if (attempt.isSceneJsonAttempt && attempt.parsed) {
            validatedSceneAttempt = attempt;
          }
        } else if (isFiles) {
          for (const f of uploadedFiles) {
            if (
              !f.isBinaryDataUrl &&
              f.path.toLowerCase().endsWith('.json') &&
              !f.path.toLowerCase().endsWith('package.json')
            ) {
              const attempt = extractBornoSceneJsonAttempt(f.content);
              if (attempt.isSceneJsonAttempt && attempt.errorBn) {
                throw new Error(`${f.path}: ${attempt.errorBn}`);
              }
              if (attempt.isSceneJsonAttempt && attempt.parsed && !validatedSceneAttempt) {
                validatedSceneAttempt = attempt;
              }
            }
          }
        }

        // An html-css-js project envelope is not a scene JSON — detect it
        // separately so the offline fallback can still build it locally
        // (with a real sandboxed preview) when the server is down.
        htmlCssJsAttempt = isFiles
          ? (uploadedFiles
              .map((f) => (!f.isBinaryDataUrl ? parseHtmlCssJsProjectJsonText(f.content) : null))
              .find((p) => p !== null) ?? null)
          : parseHtmlCssJsProjectJsonText(effectiveRawCode || '');

        try {
          res = await fetchWithRetry(resolveApiUrl('/api/code/import-and-bundle'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              rawCode: isFiles ? undefined : effectiveRawCode,
              files: isFiles ? uploadedFiles : undefined,
              projectName: projectName.trim() || undefined,
              sourceType: isFiles ? 'zip' : 'paste',
            }),
          });
        } catch (netErr) {
          if (validatedSceneAttempt?.parsed) {
            const localProject = normalizeAndEnrichProject(validatedSceneAttempt.parsed, {
              overrideName: projectName.trim() || undefined,
              sourceType: isFiles ? 'zip' : 'paste',
            }) as BornoProject;
            loadProjectIntoLivePreview(localProject, null);
            return;
          }
          if (loadLocalHtmlCssJsProject()) return;
          throw netErr;
        }
      }

      const data = await safeParseJsonResponse(res);
      if (!data) {
        if (validatedSceneAttempt?.parsed) {
          const localProject = normalizeAndEnrichProject(validatedSceneAttempt.parsed, {
            overrideName: projectName.trim() || undefined,
            sourceType: importTab === 'files' ? 'zip' : 'paste',
          }) as BornoProject;
          loadProjectIntoLivePreview(localProject, null);
          return;
        }
        if (loadLocalHtmlCssJsProject()) return;
        throw new Error(
          `সার্ভার থেকে JSON পাওয়া যায়নি (HTTP ${res.status})। কিছুক্ষণ পর আবার চেষ্টা করুন।`,
        );
      }

      if (!res.ok) {
        throw new Error(data.error || 'Import failed.');
      }

      const bundle = data.bundle as BundledPreviewResult;
      const rawProject = data.project as BornoProject;
      const project =
        rawProject?.projectType === 'bornomotion-scenes'
          ? hydrateBornoSceneProjectIfNeeded(rawProject)
          : rawProject;

      if (project?.projectType === 'bornomotion-scenes' && project.scenes.length === 0) {
        throw new Error('বর্ণমোশন JSON ফাইলে কোনো সিন (scenes) পাওয়া যায়নি। অন্তত ১টি সিন যোগ করুন।');
      }

      if (!bundle.ok && bundle.diagnostics.length > 0) {
        const errText = bundle.diagnostics
          .map((d) => `${d.file}${d.line ? `:${d.line}` : ''} — ${d.message}`)
          .join('\n');

        if (autoRepairEnabled && bundle.projectType !== 'bornomotion-scenes') {
          const repRes = await fetch(resolveApiUrl('/api/agent/repair'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              projectId: project?.id,
              files: project?.files ?? uploadedFiles,
              entryFile: bundle.entryFile,
              errorLogs: errText,
            }),
          });
          if (repRes.ok) {
            const repData = await safeParseJsonResponse(repRes);
            if (repData?.bundle?.ok && repData?.project) {
              loadProjectIntoLivePreview(repData.project as BornoProject, repData.bundle);
              return;
            }
          }
        }

        setFailedBundleInfo({
          files: project?.files ?? uploadedFiles,
          entryFile: bundle.entryFile,
          diagnostics: errText,
        });
        setCodeError(errText);
        if (project && project.projectType !== 'bornomotion-scenes') {
          loadProjectIntoLivePreview(project, bundle);
        }
        return;
      }

      loadProjectIntoLivePreview(project, bundle);
    } catch (err) {
      setCodeError(err instanceof Error ? err.message : 'কোড ইমপোর্ট ব্যর্থ হয়েছে।');
    } finally {
      setCodeLoading(false);
    }
  };

  const handleManualAiRepair = async () => {
    if (!failedBundleInfo) return;
    setCodeLoading(true);
    try {
      const repRes = await fetch(resolveApiUrl('/api/agent/repair'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          files: failedBundleInfo.files,
          entryFile: failedBundleInfo.entryFile,
          errorLogs: failedBundleInfo.diagnostics,
        }),
      });
      const data = await safeParseJsonResponse(repRes);
      if (!repRes.ok || !data) {
        throw new Error(data?.error || `মেরামত ব্যর্থ হয়েছে (HTTP ${repRes.status})`);
      }
      if (data.files) {
        setUploadedFiles(data.files);
        setImportTab('files');
        setCodeError(null);
        setFailedBundleInfo(null);
      }
      if (data.project && data.bundle) {
        loadProjectIntoLivePreview(data.project as BornoProject, data.bundle);
      }
    } catch (err) {
      setCodeError(err instanceof Error ? err.message : 'মেরামত ব্যর্থ হয়েছে।');
    } finally {
      setCodeLoading(false);
    }
  };

  const handleRepairActiveSandbox = async () => {
    if (!activeProject || activeProject.projectType === 'bornomotion-scenes') return;
    setCodeLoading(true);
    try {
      const repRes = await fetch(resolveApiUrl('/api/agent/repair'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: activeProject.id,
          files: activeProject.files,
          entryFile: activeProject.entryFile,
          errorLogs: 'Sandbox runtime error requested repair from Live Preview',
        }),
      });
      const data = await safeParseJsonResponse(repRes);
      if (repRes.ok && data?.project && data?.bundle) {
        loadProjectIntoLivePreview(data.project as BornoProject, data.bundle);
      }
    } catch {
      // keep preview intact
    } finally {
      setCodeLoading(false);
    }
  };

  // --- VOICEOVER SYNTHESIS & CUSTOM AUDIO UPLOAD ---
  const handleSynthesizeProjectNarration = async () => {
    if (!activeProject || activeProject.scenes.length === 0) return;
    const provider: 'elevenlabs' | 'cartesia' =
      voiceMode === 'cartesia' ||
      (voiceMode !== 'elevenlabs' && narrationCredentials?.cartesia.configured && !narrationCredentials?.elevenlabs.configured)
        ? 'cartesia'
        : 'elevenlabs';

    const script = activeProject.scenes
      .map((s) => s.narration?.trim())
      .filter(Boolean)
      .join(' ');
    if (!script) {
      setTtsStatusMessage(isBn ? 'দৃশ্যে কোনো ন্যারেশন টেক্সট নেই।' : 'No narration script found in scenes.');
      return;
    }

    setSynthesizingTts(true);
    setTtsStatusMessage(null);
    // One TTS attempt per provider. If the primary provider fails (e.g.
    // ElevenLabs quota exhausted) and the other one is configured, retry
    // with it automatically — otherwise a video silently stays voiceless.
    const tryProvider = async (p: 'elevenlabs' | 'cartesia'): Promise<string> => {
      const res = await fetch(resolveApiUrl('/api/narration/tts'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: p, text: script }),
      });
      const data = await safeParseJsonResponse(res);
      if (!res.ok || !data?.dataUrl) {
        throw new Error(data?.error || 'TTS generation failed.');
      }
      return data.dataUrl as string;
    };
    const fallbackProvider: 'elevenlabs' | 'cartesia' | null =
      provider === 'elevenlabs' && narrationCredentials?.cartesia.configured
        ? 'cartesia'
        : provider === 'cartesia' && narrationCredentials?.elevenlabs.configured
          ? 'elevenlabs'
          : null;
    try {
      let usedProvider = provider;
      let dataUrl: string;
      let fallbackNote: string | null = null;
      try {
        dataUrl = await tryProvider(provider);
      } catch (primaryErr) {
        if (!fallbackProvider) throw primaryErr;
        const primaryMsg = primaryErr instanceof Error ? primaryErr.message : 'TTS failed.';
        try {
          dataUrl = await tryProvider(fallbackProvider);
          usedProvider = fallbackProvider;
          fallbackNote = isBn
            ? ` (${provider} কাজ করেনি: ${primaryMsg})`
            : ` (${provider} failed: ${primaryMsg})`;
        } catch {
          throw new Error(`${provider}: ${primaryMsg} | ${fallbackProvider}: failed.`);
        }
      }
      handleUpdateActiveProject((p) => ({
        ...p,
        audio: {
          ...p.audio,
          narrationProvider: usedProvider as NarrationProviderId,
          voiceoverDataUrl: dataUrl,
          voiceoverFileName: `${usedProvider}_narration.${usedProvider === 'elevenlabs' ? 'mp3' : 'wav'}`,
        },
      }));
      setTtsStatusMessage(
        isBn
          ? `✓ ${usedProvider} ভয়েস ন্যারেশন প্রিভিউয়ে যুক্ত হয়েছে${fallbackNote ?? ''}`
          : `✓ ${usedProvider} voiceover attached to preview${fallbackNote ?? ''}`,
      );
    } catch (err) {
      setTtsStatusMessage(
        err instanceof Error
          ? err.message
          : isBn
            ? 'TTS ভয়েস তৈরি করা যায়নি। Settings → Voiceover দেখুন।'
            : 'TTS synthesis failed. Check Settings → Voiceover.',
      );
    } finally {
      setSynthesizingTts(false);
    }
  };

  const handleUploadCustomAudio = (kind: 'voice' | 'music', file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl) return;
      handleUpdateActiveProject((p) =>
        kind === 'voice'
          ? {
              ...p,
              audio: { ...p.audio, voiceoverDataUrl: dataUrl, voiceoverFileName: file.name },
            }
          : {
              ...p,
              audio: { ...p.audio, musicDataUrl: dataUrl, musicFileName: file.name },
            },
      );
    };
    reader.readAsDataURL(file);
  };

  // --- REAL VIDEO / BUNDLE EXPORT ---
  const handleExportVideo = async () => {
    if (!activeProject) return;
    exportCancelRef.current = false;
    setExporting(true);
    setExportProgress(0);
    setExportStage(copy.editor.renderingPct);
    setExportResult(null);
    await setKeepScreenOn(true);

    try {
      const isCodeRuntime = activeProject.projectType !== 'bornomotion-scenes';
      if (!isCodeRuntime) {
        const res = await exportScenesVideoFile(activeProject, exportQuality, (p) =>
          setExportProgress(Math.round(p * 0.45)),
        );

        let finalBlob = res.blob;
        let finalFileName = res.fileName;
        let finalMime = res.report.mimeType;
        let finalSize = res.report.fileSizeBytes;

        // MP4 is produced server-side (ffmpeg transcode of the local WebM);
        // Chrome on Android cannot record MP4 directly, so a silent WebM
        // fallback used to hide every transcode failure. Track the reason
        // and show it with the result instead of silently handing WebM.
        // If the browser already recorded a genuine MP4 (desktop Chrome),
        // no server transcode is needed at all — skipping it also avoids the
        // false "server could not make MP4" notice for a file that was MP4
        // all along. Phones record WebM, so they still go through the server.
        const localIsMp4 = res.report.mimeType.startsWith('video/mp4');
        let mp4Notice: string | null = null;
        let mp4Done = localIsMp4;

        if (!localIsMp4) {
          try {
            setExportStage(isBn ? 'সার্ভার প্রস্তুত করা হচ্ছে...' : 'Waking export service...');
            try {
              await fetchWithRetry(resolveApiUrl('/api/health'), { cache: 'no-store' }, 2);
            } catch {
              // fallback to WebM if backend transcode is unreachable
            }
            if (exportCancelRef.current) return;

            setExportStage(copy.mobile.mp4EncodingStage);
            const uploadId = await uploadBlobInChunks({
              blob: res.blob,
              fileName: res.fileName,
              mimeType: res.report.mimeType,
              onProgress: (upPct) => setExportProgress(45 + Math.round(upPct * 0.45)),
            });

            const renderMp4Url = resolveApiUrl('/api/render/mp4');
            console.log(
              `[MP4-EXPORT-CLIENT][FETCH-REQUEST] method=POST url=${renderMp4Url} | ` +
                `dims=${res.report.width}x${res.report.height} | durationSec=${res.report.durationSec}s`,
            );
            const startRes = await fetchWithRetry(renderMp4Url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                projectId: activeProject.id,
                title: `${activeProject.name}_${exportQuality}`,
                uploadId,
                audioBase64: activeProject.audio.voiceoverDataUrl || undefined,
                srtText:
                  activeProject.scenes.length > 0
                    ? generateSrtFromScenes(activeProject.scenes)
                    : undefined,
                width: res.report.width,
                height: res.report.height,
                fps: res.report.fps,
                durationSec: res.report.durationSec,
              }),
            });
            console.log(
              `[MP4-EXPORT-CLIENT][FETCH-RESPONSE] method=POST url=${renderMp4Url} | ` +
                `status=${startRes.status} ${startRes.statusText} | ok=${startRes.ok}`,
            );

            if (!startRes.ok) {
              mp4Notice = isBn ? 'MP4 সার্ভার শুরু হয়নি।' : 'MP4 server did not start.';
            } else {
              const startData = await startRes.json();
              const jobId = startData.job?.jobId as string | undefined;
              if (!jobId) {
                mp4Notice = isBn
                  ? 'MP4 সার্ভার job শুরু করতে পারেনি।'
                  : 'MP4 server could not start a job.';
              } else {
                // ~3.5 min budget: a 60s video transcodes slowly on the free
                // tier, and the old 63s budget timed out before it finished.
                for (let poll = 0; poll < 300; poll++) {
                  if (exportCancelRef.current) return;
                  await new Promise((r) => setTimeout(r, 700));
                  const pollRes = await fetch(
                    resolveApiUrl(`/api/render/${encodeURIComponent(jobId)}`),
                  );
                  if (!pollRes.ok) {
                    console.error(
                      `[MP4-EXPORT-CLIENT][FETCH-NON-OK] url=${resolveApiUrl(`/api/render/${encodeURIComponent(jobId)}`)} | status=${pollRes.status} | poll=${poll}`,
                    );
                    mp4Notice = isBn
                      ? 'MP4 সার্ভারের সাথে যোগাযোগ ছিন্ন হয়েছে।'
                      : 'Lost contact with the MP4 server while waiting.';
                    break;
                  }
                  const pollData = await pollRes.json();
                  const job = pollData.job;
                  if (typeof job?.progress === 'number') {
                    setExportProgress(
                      Math.max(65, Math.min(98, 65 + Math.round(job.progress * 0.33))),
                    );
                  }
                  if (job?.status === 'completed' && job.downloadUrl) {
                    const mp4Res = await fetchWithRetry(resolveApiUrl(job.downloadUrl));
                    if (mp4Res.ok) {
                      const mp4Blob = await mp4Res.blob();
                      if (mp4Blob.size > 1024) {
                        finalBlob = mp4Blob;
                        finalFileName =
                          job.outputFileName || `${res.fileName.replace(/\.webm$/i, '')}.mp4`;
                        finalMime = 'video/mp4';
                        finalSize = mp4Blob.size;
                        mp4Done = true;
                      }
                    }
                    break;
                  }
                  if (job?.status === 'failed') {
                    mp4Notice = job.error || 'Server FFmpeg transcode failed.';
                    break;
                  }
                }
                if (!mp4Done && !mp4Notice) {
                  mp4Notice = isBn
                    ? 'MP4 তৈরি সময় শেষ হয়েছে — সার্ভার ব্যস্ত ছিল। আবার চেষ্টা করুন।'
                    : 'MP4 transcoding timed out — the server was busy. Please retry.';
                }
              }
            }
          } catch (mp4Err) {
            if (exportCancelRef.current) return;
            mp4Notice =
              mp4Notice ||
              (mp4Err instanceof Error ? mp4Err.message : 'Fallback to WebM export');
            logClientDiagnostic('warn', 'create.export_mp4_fallback', mp4Notice);
          }
        }

        if (exportCancelRef.current) return;
        setExportProgress(100);
        const url = URL.createObjectURL(finalBlob);
        let savedPath: string | undefined;
        if (isNativeAndroid()) {
          const saved = await saveExportedFileToDevice({
            blob: finalBlob,
            fileName: finalFileName,
            mimeType: finalMime,
          });
          savedPath = saved.displayPath;
        }
        setExportResult({
          url,
          fileName: finalFileName,
          blob: finalBlob,
          savedPath,
          notice: mp4Notice ?? undefined,
          report: {
            ...res.report,
            fileSizeBytes: finalSize,
            mimeType: finalMime,
          },
        });
      } else {
        // Code projects: render a real MP4 on the server (headless Chrome,
        // frame-exact). If the server has no Chrome (Render free tier), fall
        // back to the ZIP bundle with an honest notice — never a fake video.
        let mp4Notice: string | null = null;
        try {
          setExportStage(isBn ? 'সার্ভারে MP4 বানানো হচ্ছে...' : 'Rendering MP4 on server...');
          const mp4 = await exportCodeProjectMp4ViaServer(activeProject, {
            title: `${activeProject.name}_${exportQuality}`,
            onProgress: (p) => setExportProgress(Math.max(50, Math.min(98, p))),
            isCancelled: () => exportCancelRef.current,
          });
          if (exportCancelRef.current) return;
          const mp4Url = URL.createObjectURL(mp4.blob);
          let mp4SavedPath: string | undefined;
          if (isNativeAndroid()) {
            const saved = await saveExportedFileToDevice({
              blob: mp4.blob,
              fileName: mp4.fileName,
              mimeType: 'video/mp4',
            });
            mp4SavedPath = saved.displayPath;
          }
          setExportProgress(100);
          setExportResult({
            url: mp4Url,
            fileName: mp4.fileName,
            blob: mp4.blob,
            savedPath: mp4SavedPath,
            notice:
              mp4.audioKind === 'silence'
                ? 'এই ভিডিওতে কোনো শব্দ নেই (ন্যারেশন/মিউজিক বন্ধ)।'
                : undefined,
            report: {
              durationSec: mp4.durationSec,
              width: mp4.width,
              height: mp4.height,
              fps: mp4.fps,
              fileSizeBytes: mp4.blob.size,
              mimeType: 'video/mp4',
              verifiedPlayable: true,
              hasAudio: mp4.audioKind !== 'silence',
            },
          });
        } catch (mp4Err) {
          if (exportCancelRef.current) return;
          mp4Notice =
            mp4Err instanceof Error
              ? `সার্ভার MP4 বানাতে পারেনি (${mp4Err.message}) — ZIP দেওয়া হয়েছে।`
              : 'সার্ভার MP4 বানাতে পারেনি — ZIP দেওয়া হয়েছে।';
          logClientDiagnostic('warn', 'export.html_mp4_fallback', mp4Notice);
        }
        if (exportCancelRef.current) return;
        if (mp4Notice) {
          // ZIP fallback (only reached when the server MP4 failed)
          logZipFallbackReason(
            activeProject,
            activeBundle?.width ?? 1280,
            activeBundle?.height ?? 720,
            'Server MP4 failed — ZIP fallback',
            mp4Notice,
            { exportQuality },
          );
          const zipBlob = await exportProjectBundleZip(activeProject);
          const fileName = `${activeProject.name.replace(/[^a-zA-Z0-9_-]/g, '_')}_code_bundle.zip`;
          const url = URL.createObjectURL(zipBlob);
          setExportProgress(100);
          let savedPath: string | undefined;
          if (isNativeAndroid()) {
            const saved = await saveExportedFileToDevice({
              blob: zipBlob,
              fileName,
              mimeType: 'application/zip',
            });
            savedPath = saved.displayPath;
          }
          const totalDur = activeBundle?.durationSec ?? 8;
          setExportResult({
            url,
            fileName,
            blob: zipBlob,
            savedPath,
            notice: mp4Notice,
            report: {
              durationSec: totalDur,
              width: activeBundle?.width ?? 1280,
              height: activeBundle?.height ?? 720,
              fps: activeProject.visual.fps,
              fileSizeBytes: zipBlob.size,
              mimeType: 'application/zip',
              verifiedPlayable: true,
              hasAudio: false,
            },
          });
        }
      }
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExporting(false);
      await setKeepScreenOn(false);
    }
  };

  const handleCancelExport = () => {
    exportCancelRef.current = true;
    setExporting(false);
    setExportStage(null);
  };

  const summaryText = useMemo(() => {
    const dur = activeProject
      ? `${Math.round(activeProject.scenes.reduce((a, s) => a + s.durationSec, 0))}s`
      : duration;
    const ar = activeProject?.visual.aspectRatio || aspectRatio;
    const lg = activeProject?.language || contentLanguage;
    return `${dur} · ${ar} · ${lg} · ${theme}`;
  }, [activeProject, duration, aspectRatio, contentLanguage, theme]);

  return (
    <div className="max-w-7xl mx-auto space-y-3.5 sm:space-y-5">
      {/* PRIMARY TWO SECTIONS:
          Mobile order: 1. Live Video Preview -> 2. AI Chat
          Desktop (lg+) 2-column order: Left = AI Chat, Right = Live Video Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-5 items-stretch">
        <div className="order-1 lg:order-2 lg:col-span-6 min-w-0">
          <LiveVideoPreviewPlayer
            lang={lang}
            project={activeProject}
            bundle={activeBundle}
            generationState={generationState}
            activeStages={activeStages}
            errorMessage={previewError}
            errorDiagnostics={previewDiagnostics}
            exporting={exporting}
            exportProgress={exportProgress}
            exportStage={exportStage}
            exportResult={exportResult}
            onRetryLastAction={
              lastPromptForRetry ? () => void handleSendMessage(lastPromptForRetry) : undefined
            }
            onExportVideo={() => void handleExportVideo()}
            onCancelExport={handleCancelExport}
            onOpenFullEditor={
              activeProject
                ? () => onProjectCreatedAndPreview(activeProject, activeBundle ?? undefined)
                : undefined
            }
            onRepairSandbox={() => void handleRepairActiveSandbox()}
            onNavigateSettings={onNavigateSettings}
          />
        </div>

        <div className="order-2 lg:order-1 lg:col-span-6 min-w-0">
          <CreateStudioChat
            lang={lang}
            leftTab={leftTab}
            setLeftTab={setLeftTab}
            messages={messages}
            composerText={composerText}
            setComposerText={setComposerText}
            isGenerating={chatStreaming || generationState === 'generating' || voiceBusy}
            aiVoiceReplyEnabled={aiVoiceReplyEnabled}
            setAiVoiceReplyEnabled={(v) => {
              setAiVoiceReplyEnabled(v);
              if (!v) stopSpeaking();
            }}
            speakingMessageId={speakingMessageId}
            onToggleSpeakMessage={handleToggleSpeakMessage}
            onSendMessage={(override, forceIntent) => void handleSendMessage(override, forceIntent)}
            onSendVoiceClip={(mimeType, base64) => void handleSendVoiceClip(mimeType, base64)}
            onCancelGeneration={handleCancelGeneration}
            onResetChat={handleResetChat}
            conversations={studioConversations}
            currentConversationId={studioConversationId}
            onSelectConversation={(id) => void restoreStudioConversation(id)}
            conversationsLoading={studioConversationsLoading}
            onConfirmPlan={(msgId, plan) => void handleConfirmPlan(msgId, plan)}
            onRejectPlan={handleRejectPlan}
            confirmingPlanMsgId={confirmingPlanMsgId}
            templates={templates}
            onSelectTemplate={(tpl) => void handleSelectTemplate(tpl)}
            onNavigateSettings={onNavigateSettings}
            speechLocale={getSpeechLocaleForLang(lang)}
            codeImport={{
              importTab,
              setImportTab,
              projectName,
              setProjectName,
              rawCode,
              setRawCode,
              uploadedFiles,
              setUploadedFiles,
              githubUrl,
              setGithubUrl,
              githubBranch,
              setGithubBranch,
              githubSubpath,
              setGithubSubpath,
              githubToken,
              setGithubToken,
              sourceUrl,
              setSourceUrl,
              codeLoading,
              codeError,
              setCodeError,
              failedBundleInfo,
              onRunCodeImport: () => void handleRunCodeImport(),
              onManualAiRepair: () => void handleManualAiRepair(),
            }}
          />
        </div>
      </div>

      {/* BELOW PRIMARY SECTIONS: 8 COLLAPSIBLE SETTINGS PANELS (ALL COLLAPSED BY DEFAULT) */}
      <CreateStudioSettings
        lang={lang}
        activeProject={activeProject}
        duration={duration}
        setDuration={setDuration}
        aspectRatio={aspectRatio}
        setAspectRatio={setAspectRatio}
        fps={fps}
        setFps={setFps}
        visualStyle={visualStyle}
        setVisualStyle={setVisualStyle}
        theme={theme}
        setTheme={setTheme}
        selectedSkillId={selectedSkillId}
        setSelectedSkillId={setSelectedSkillId}
        availableSkills={availableSkills}
        visualAssetsMode={visualAssetsMode}
        setVisualAssetsMode={setVisualAssetsMode}
        transitionsMode={transitionsMode}
        setTransitionsMode={setTransitionsMode}
        fontFamily={fontFamily}
        setFontFamily={setFontFamily}
        endCardEnabled={endCardEnabled}
        setEndCardEnabled={setEndCardEnabled}
        endCardText={endCardText}
        setEndCardText={setEndCardText}
        autoColorPalette={autoColorPalette}
        setAutoColorPalette={setAutoColorPalette}
        contentLanguage={contentLanguage}
        setContentLanguage={setContentLanguage}
        voiceMode={voiceMode}
        setVoiceMode={setVoiceMode}
        aiVoiceReplyEnabled={aiVoiceReplyEnabled}
        setAiVoiceReplyEnabled={(v) => {
          setAiVoiceReplyEnabled(v);
          if (!v) stopSpeaking();
        }}
        narrationCredentials={narrationCredentials}
        synthesizingTts={synthesizingTts}
        ttsStatusMessage={ttsStatusMessage}
        onSynthesizeProjectNarration={() => void handleSynthesizeProjectNarration()}
        providers={providers}
        selectedProviderId={selectedProviderId}
        setSelectedProviderId={setSelectedProviderId}
        selectedModelId={selectedModelId}
        setSelectedModelId={setSelectedModelId}
        onNavigateSettings={onNavigateSettings}
        subtitlesMode={subtitlesMode}
        setSubtitlesMode={setSubtitlesMode}
        captionStyle={captionStyle}
        setCaptionStyle={setCaptionStyle}
        captionAlign={captionAlign}
        setCaptionAlign={setCaptionAlign}
        captionSize={captionSize}
        setCaptionSize={setCaptionSize}
        srtNotes={srtNotes}
        setSrtNotes={setSrtNotes}
        musicSfxMode={musicSfxMode}
        setMusicSfxMode={setMusicSfxMode}
        musicVolume={musicVolume}
        setMusicVolume={setMusicVolume}
        sfxVolume={sfxVolume}
        setSfxVolume={setSfxVolume}
        autoSfx={autoSfx}
        setAutoSfx={setAutoSfx}
        fadeOutEnabled={fadeOutEnabled}
        setFadeOutEnabled={setFadeOutEnabled}
        onUploadCustomAudio={handleUploadCustomAudio}
        planFirst={planFirst}
        setPlanFirst={setPlanFirst}
        autoRepairEnabled={autoRepairEnabled}
        onResetAllToAuto={resetAllToAuto}
        onOpenFullEditor={
          activeProject
            ? () => onProjectCreatedAndPreview(activeProject, activeBundle ?? undefined)
            : undefined
        }
        exportQuality={exportQuality}
        setExportQuality={setExportQuality}
        canHighResExport={canHighResExport}
        exporting={exporting}
        exportProgress={exportProgress}
        onExportVideo={() => void handleExportVideo()}
        onCancelExport={handleCancelExport}
        onUpdateActiveProject={handleUpdateActiveProject}
      />

      {/* COMPACT BOTTOM STUDIO CTA BANNER */}
      <div className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#102A21] border border-[#E5B84B]/30 text-[#E5B84B] flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[#ECFDF5] truncate">
              BornoMotion AI Studio
            </div>
            <div className="text-xs text-[#93B8AA] truncate">
              {isBn
                ? `শুধু বলুন কী চান — বাকি কাজ আমরাই করে দেব (${summaryText})`
                : `Just say what you want — we handle the rest (${summaryText})`}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setLeftTab('chat');
            handleResetChat();
          }}
          className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-semibold text-xs cursor-pointer shrink-0 whitespace-nowrap"
        >
          <span>{isBn ? 'আরেকটি ভিডিও তৈরি করুন →' : 'Create Another Video →'}</span>
        </button>
      </div>
    </div>
  );
};
