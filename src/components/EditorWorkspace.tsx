import { normalizeAndEnrichProject } from '../utils/importEnrich';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  Captions,
  Check,
  Code2,
  Copy,
  Download,
  FileCode2,
  Film,
  History,
  Layers,
  Loader2,
  Maximize2,
  Music,
  Palette,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  Wrench,
} from 'lucide-react';
import type {
  AgentErrorDiagnostics,
  AgentStepLog,
  AspectRatio,
  BengaliFontFamily,
  BornoProject,
  BundledPreviewResult,
  CameraMotion,
  CaptionAlign,
  CaptionStyle,
  ClientLicenseState,
  MusicStyle,
  NarrationCredentialsState,
  NarrationProviderId,
  ProjectFile,
  ProviderConfig,
  SceneItem,
  UILanguage,
} from '../types/bornomotion';
import { hasFeaturePermission } from '../utils/licenseClient';
import { t } from '../i18n/translations';
import {
  AmbientAudioController,
  generateSrtFromScenes,
  getAspectDimensions,
  playSfxSample,
} from '../utils/audioEngine';
import {
  CAMERA_LABELS,
  CAMERAS,
  CAPTION_STYLE_LABELS,
  CAPTION_STYLES_CATALOG,
  EL_ANIM_LABELS,
  EL_ANIMS,
  EL_LABELS,
  EL_TYPES,
  extractBornoSceneJsonAttempt,
  FX_LABELS,
  FX_TYPES,
  hydrateBornoSceneProjectIfNeeded,
  LOOK_LABELS,
  LOOKS,
  normalizeCameraId,
  normalizeCaptionStyleId,
  normalizeTextAnimId,
  normalizeTransitionId,
  SFX_LABELS,
  SFX_TYPES,
  TEXT_ANIM_LABELS,
  TEXT_ANIMS,
  TRANSITION_LABELS,
  TRANSITIONS,
  SFX_NOT_ISLAMIC,
} from '../utils/bornoCatalog';
import {
  exportProjectBundleZip,
  exportScenesVideoFile,
  logZipFallbackReason,
  renderSceneFrameToCanvas,
  type RenderVerificationReport,
} from '../utils/videoExporter';
import { exportCodeProjectMp4ViaServer } from '../utils/htmlMp4Export';
import { BUILTIN_TEMPLATES } from '../../server/defaults';
import {
  fetchWithRetry,
  isNativeAndroid,
  logClientDiagnostic,
  resolveApiUrl,
  saveExportedFileToDevice,
  setKeepScreenOn,
  shareExportedFile,
  uploadBlobInChunks,
} from '../utils/androidBridge';
import { SelectDropdown } from './ui/SelectDropdown';
import { CopyBtn, PasteBtn } from './ui/CopyPasteButtons';
import { copyText } from '../utils/clip';
import { PreviewEditOverlay } from './PreviewEditOverlay';
import { ProviderSelector } from './ui/ProviderSelector';
import { preloadSceneImages } from '../utils/sceneImages.ts';
import { browserSyncedVoice } from '../utils/syncedVoice.ts';
import { planSfx } from '../utils/sfxPlanner.ts';
import { AgentErrorBanner } from './ui/AgentErrorBanner';

export type EditorTabId =
  | 'preview'
  | 'ai'
  | 'scenes'
  | 'code'
  | 'project'
  | 'audio'
  | 'json';

interface EditorWorkspaceProps {
  lang: UILanguage;
  project: BornoProject;
  initialBundle?: BundledPreviewResult | null;
  initialTab?: EditorTabId;
  providers: ProviderConfig[];
  narrationCredentials: NarrationCredentialsState;
  licenseState: ClientLicenseState;
  onBack: () => void;
  onProjectSaved: (updated: BornoProject) => void;
}

const MUSIC_STYLES: MusicStyle[] = [
  'none',
  'nature',
  'ambient-pad',
  'cinematic-drone',
  'rain',
  'night-crickets',
  'ocean',
  'forest',
  'soft-hum',
  'deep-space',
  'calm-strings-pad',
];

const CAMERA_MOTIONS: CameraMotion[] = [...CAMERAS];

export const EditorWorkspace: React.FC<EditorWorkspaceProps> = ({
  lang,
  project: initialProject,
  initialBundle,
  initialTab = 'preview',
  providers,
  narrationCredentials,
  licenseState,
  onBack,
  onProjectSaved,
}) => {
  const canAiAgents = hasFeaturePermission(licenseState, 'aiAgents');
  const canHighResExport = hasFeaturePermission(licenseState, 'exportQuality');
  const canVoiceover = hasFeaturePermission(licenseState, 'voiceoverStudio');
  const copy = t(lang);
  const [project, setProject] = useState<BornoProject>(() =>
    hydrateBornoSceneProjectIfNeeded(initialProject),
  );
  const [activeTab, setActiveTab] = useState<EditorTabId>(initialTab);
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [showCheckpoints, setShowCheckpoints] = useState(false);

  // Preview & Playback states
  const [playing, setPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  // Fix 6: প্রিভিউ এডিট মোড — চালু হলে প্লেব্যাক থামে।
  const [editMode, setEditMode] = useState(false);
  const [sandboxBundle, setSandboxBundle] = useState<BundledPreviewResult | null>(initialBundle || null);
  const [sandboxError, setSandboxError] = useState<string | null>(null);
  const [zoomScale, setZoomScale] = useState<'fit' | '75' | '100'>('fit');
  const previewContainerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const logoImgRef = useRef<HTMLImageElement | null>(null);
  const audioControllerRef = useRef<AmbientAudioController | null>(null);
  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const firedSfxKeysRef = useRef<Set<string>>(new Set());
  const prevLoopTimeRef = useRef<number>(-1);

  useEffect(() => {
    const hydrated = hydrateBornoSceneProjectIfNeeded(initialProject);
    setProject(hydrated);
    setJsonText(JSON.stringify(hydrated, null, 2));
    firedSfxKeysRef.current.clear();
    prevLoopTimeRef.current = -1;
  }, [initialProject.id]);

  // Export states
  const [exportQuality, setExportQuality] = useState<'720p' | '1080p' | '4K'>(
    canHighResExport ? '1080p' : '720p',
  );
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStage, setExportStage] = useState<string | null>(null);
  const [exportResult, setExportResult] = useState<{
    url: string;
    fileName: string;
    blob?: Blob;
    savedPath?: string;
    report: RenderVerificationReport;
    /** Why the export is WebM instead of MP4 (server transcode failure / timeout), if any. */
    notice?: string | null;
  } | null>(null);
  const [copiedSrt, setCopiedSrt] = useState(false);
  // Fix 5: এক্সপোর্ট বাতিলের ফ্ল্যাগ + পাথ কপির অবস্থা।
  const exportCancelRef = useRef(false);
  const [copiedPath, setCopiedPath] = useState(false);

  const handleCancelExport = () => {
    exportCancelRef.current = true;
    setExportStage('বাতিল করা হচ্ছে...');
  };

  // AI Agent Panel states
  const [agentPrompt, setAgentPrompt] = useState('');
  const [agentProviderId, setAgentProviderId] = useState('auto');
  const [agentBusy, setAgentBusy] = useState(false);
  const [agentLogs, setAgentLogs] = useState<AgentStepLog[]>([]);

  // Code Editor states
  const [selectedFilePath, setSelectedFilePath] = useState<string>(
    initialProject.entryFile || initialProject.files[0]?.path || '',
  );
  const [bundling, setBundling] = useState(false);
  const [newFileName, setNewFileName] = useState('');

  // Audio generation state
  const [ttsBusy, setTtsBusy] = useState(false);
  const [audioMsg, setAudioMsg] = useState<string | null>(null);

  // JSON Editor state
  const [jsonText, setJsonText] = useState(() => JSON.stringify(initialProject, null, 2));
  const [jsonStatus, setJsonStatus] = useState<{ ok: boolean; msg: string }>({
    ok: true,
    msg: copy.editor.validJson,
  });

  const isCodeRuntime = project.projectType !== 'bornomotion-scenes';

  const totalDurationSec = useMemo(() => {
    const scenesDur = project.scenes.reduce((a, s) => a + Math.max(1, s.durationSec), 0);
    if (isCodeRuntime) {
      // Code projects: the scenes ARE the timeline (the HTML is the visual
      // truth), so their sum wins over the bundle default when present.
      return Math.max(2, scenesDur > 0 ? scenesDur : (sandboxBundle?.durationSec ?? 8));
    }
    const endDur = project.visual.endCardEnabled ? project.visual.endCardDurationSec || 2 : 0;
    return Math.max(2, scenesDur + endDur);
  }, [isCodeRuntime, project.scenes, project.visual, sandboxBundle]);

  // Fix 6: এডিট ওভারলে কোন দৃশ্যটা দেখাবে — currentTime থেকে।
  const activeSceneIndex = useMemo(() => {
    if (isCodeRuntime || project.scenes.length === 0) return 0;
    let acc = 0;
    for (let i = 0; i < project.scenes.length; i++) {
      acc += Math.max(1, project.scenes[i].durationSec);
      if (currentTime < acc) return i;
    }
    return project.scenes.length - 1;
  }, [currentTime, isCodeRuntime, project.scenes]);

  // Sync logo image ref
  useEffect(() => {
    if (!project.visual.logoDataUrl) {
      logoImgRef.current = null;
      return;
    }
    const img = new Image();
    img.onload = () => {
      logoImgRef.current = img;
    };
    img.src = project.visual.logoDataUrl;
  }, [project.visual.logoDataUrl]);

  // Auto-bundle code projects when opened without an initial bundle
  useEffect(() => {
    if (isCodeRuntime && !sandboxBundle && project.files.length > 0) {
      void rebuildSandbox(project.files);
    }
  }, [project.id]);

  // Listen to sandbox iframe messages
  useEffect(() => {
    const onMsg = (ev: MessageEvent) => {
      if (!ev.data || ev.data.source !== 'bornomotion-sandbox') return;
      if (ev.data.type === 'tick' && typeof ev.data.timeSec === 'number') {
        setCurrentTime(ev.data.timeSec);
      } else if (ev.data.type === 'error') {
        setSandboxError(
          `${ev.data.message}${ev.data.line ? ` (Line ${ev.data.line})` : ''}`,
        );
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  // Scene Canvas Animation Loop + Web Audio sync (ambient music + scheduled scene SFX cues)
  useEffect(() => {
    if (isCodeRuntime || activeTab !== 'preview') {
      audioControllerRef.current?.stop();
      return;
    }

    if (playing && project.audio.musicStyle !== 'none') {
      if (!audioControllerRef.current) {
        audioControllerRef.current = new AmbientAudioController();
      }
      if (
        !audioControllerRef.current.isRunning() ||
        audioControllerRef.current.getStyle() !== project.audio.musicStyle
      ) {
        audioControllerRef.current.start(project.audio.musicStyle, project.audio.musicVolume);
      } else {
        audioControllerRef.current.setVolume(project.audio.musicVolume);
      }
    } else {
      audioControllerRef.current?.stop();
    }

    const unlockAudioOnGesture = () => {
      audioControllerRef.current?.resumeIfSuspended();
    };
    window.addEventListener('pointerdown', unlockAudioOnGesture, { passive: true });
    window.addEventListener('keydown', unlockAudioOnGesture, { passive: true });

    let raf = 0;
    let last = performance.now();

    const triggerScheduledSceneSfx = (timeSec: number) => {
      if (!playing || project.scenes.length === 0) return;
      if (timeSec < prevLoopTimeRef.current - 0.25) {
        firedSfxKeysRef.current.clear();
      }
      prevLoopTimeRef.current = timeSec;

      let sceneStart = 0;
      const masterSfxVol = Math.max(0.05, Math.min(1, project.audio.sfxVolume ?? 0.75));
      for (let sIdx = 0; sIdx < project.scenes.length; sIdx++) {
        const sc = project.scenes[sIdx];
        const dur = Math.max(1, sc.durationSec);
        if (timeSec >= sceneStart && timeSec < sceneStart + dur) {
          const localT = timeSec - sceneStart;
          const cues =
            Array.isArray(sc.sfx) && sc.sfx.length > 0
              ? sc.sfx
              : sc.audioCue || sc.soundEffect
                ? [{ type: String(sc.audioCue || sc.soundEffect), at: 0.05, volume: 0.7 }]
                : [];
          for (let cIdx = 0; cIdx < cues.length; cIdx++) {
            const cue = cues[cIdx];
            if (!cue?.type || cue.type === 'none') continue;
            const cueAt = Math.max(0, Math.min(dur - 0.05, Number(cue.at ?? 0.05)));
            const key = `${sc.id || sIdx}:${cIdx}:${cue.type}`;
            if (localT >= cueAt && localT <= cueAt + 0.45 && !firedSfxKeysRef.current.has(key)) {
              firedSfxKeysRef.current.add(key);
              const cueVol =
                typeof cue.volume === 'number'
                  ? cue.volume
                  : typeof (cue as { vol?: number }).vol === 'number'
                    ? (cue as { vol?: number }).vol!
                    : 0.7;
              playSfxSample(cue.type, cueVol * masterSfxVol);
            }
          }
          break;
        }
        sceneStart += dur;
      }
    };

    const drawLoop = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setCurrentTime((prev) => {
        const next = playing ? (prev + dt) % totalDurationSec : prev;
        triggerScheduledSceneSfx(next);
        const canvas = canvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            renderSceneFrameToCanvas(
              ctx,
              project,
              next,
              canvas.width,
              canvas.height,
              logoImgRef.current,
            );
          }
        }
        return next;
      });
      raf = requestAnimationFrame(drawLoop);
    };
    raf = requestAnimationFrame(drawLoop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointerdown', unlockAudioOnGesture);
      window.removeEventListener('keydown', unlockAudioOnGesture);
    };
  }, [isCodeRuntime, activeTab, playing, project, totalDurationSec]);

  // Cleanup Web Audio on unmount
  useEffect(() => {
    return () => {
      audioControllerRef.current?.stop();
    };
  }, []);

  useEffect(() => { void preloadSceneImages(project.scenes as any); }, [project.scenes]);

  const syncPlayStateToAudioAndSandbox = (shouldPlay: boolean) => {
    setPlaying(shouldPlay);
    if (isCodeRuntime) {
      iframeRef.current?.contentWindow?.postMessage(
        { source: 'bornomotion-host', type: shouldPlay ? 'play' : 'pause' },
        '*',
      );
    }
    if (shouldPlay) {
      if (project.audio.musicStyle !== 'none') {
        if (!audioControllerRef.current) {
          audioControllerRef.current = new AmbientAudioController();
        }
        audioControllerRef.current.start(project.audio.musicStyle, project.audio.musicVolume);
      }
      if (voiceAudioRef.current && project.audio.voiceoverDataUrl) {
        voiceAudioRef.current.play().catch(() => {});
      }
    } else {
      audioControllerRef.current?.stop();
      voiceAudioRef.current?.pause();
    }
  };

  const handleRestart = () => {
    firedSfxKeysRef.current.clear();
    prevLoopTimeRef.current = -1;
    setCurrentTime(0);
    if (isCodeRuntime) {
      iframeRef.current?.contentWindow?.postMessage(
        { source: 'bornomotion-host', type: 'restart' },
        '*',
      );
    }
    if (voiceAudioRef.current) {
      voiceAudioRef.current.currentTime = 0;
    }
    syncPlayStateToAudioAndSandbox(true);
  };

  const handleSeek = (sec: number) => {
    firedSfxKeysRef.current.clear();
    prevLoopTimeRef.current = sec;
    setCurrentTime(sec);
    if (isCodeRuntime) {
      iframeRef.current?.contentWindow?.postMessage(
        { source: 'bornomotion-host', type: 'seek', timeSec: sec },
        '*',
      );
    } else if (canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      if (ctx) {
        renderSceneFrameToCanvas(
          ctx,
          project,
          sec,
          canvasRef.current.width,
          canvasRef.current.height,
          logoImgRef.current,
        );
      }
    }
    if (voiceAudioRef.current) {
      voiceAudioRef.current.currentTime = sec;
    }
  };

  const rebuildSandbox = async (filesToBundle: ProjectFile[]) => {
    setBundling(true);
    setSandboxError(null);
    try {
      const dims = getAspectDimensions(project.visual.aspectRatio, '720p');
      const res = await fetch(resolveApiUrl('/api/code/bundle'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          files: filesToBundle,
          width: dims.width,
          height: dims.height,
          fps: project.visual.fps,
          durationSec:
            project.scenes.reduce((a, s) => a + Math.max(1, s.durationSec), 0) || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Bundle failed.');
      const bundle = data.bundle as BundledPreviewResult;
      setSandboxBundle(bundle);
      if (!bundle.ok && bundle.diagnostics.length > 0) {
        setSandboxError(
          bundle.diagnostics.map((d) => `${d.file}:${d.line ?? '?'} — ${d.message}`).join('\n'),
        );
      }
    } catch (err) {
      setSandboxError(err instanceof Error ? err.message : 'Build error');
    } finally {
      setBundling(false);
    }
  };

  const persistProject = async (nextProj: BornoProject, notice = copy.editor.savedNotice) => {
    setSaving(true);
    try {
      const res = await fetch(resolveApiUrl(`/api/projects/${nextProj.id}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nextProj),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Save failed.');
      setProject(data.project);
      setJsonText(JSON.stringify(data.project, null, 2));
      onProjectSaved(data.project);
      setSaveNotice(notice);
      setTimeout(() => setSaveNotice(null), 1800);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCheckpoint = async () => {
    const label = `Snapshot ${new Date().toLocaleTimeString()}`;
    const res = await fetch(resolveApiUrl(`/api/projects/${project.id}/checkpoint`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        label,
        author: 'user',
        summary: `Manual checkpoint (${project.scenes.length} scenes, ${project.files.length} files)`,
      }),
    });
    const data = await res.json();
    if (res.ok && data.project) {
      setProject(data.project);
      onProjectSaved(data.project);
      setSaveNotice(copy.editor.checkpointCreated);
      setTimeout(() => setSaveNotice(null), 1800);
    }
  };

  const handleRestoreCheckpoint = async (checkpointId: string) => {
    const res = await fetch(resolveApiUrl(`/api/projects/${project.id}/restore/${checkpointId}`), {
      method: 'POST',
    });
    const data = await res.json();
    if (res.ok && data.project) {
      setProject(data.project);
      onProjectSaved(data.project);
      setJsonText(JSON.stringify(data.project, null, 2));
      if (data.project.projectType !== 'bornomotion-scenes') {
        await rebuildSandbox(data.project.files);
      }
      setShowCheckpoints(false);
      setSaveNotice(copy.editor.restoredSnapshot);
      setTimeout(() => setSaveNotice(null), 2000);
    }
  };

  const handleAgentEdit = async () => {
    if (!canAiAgents) {
      setAgentLogs((prev) => [
        {
          id: `log-perm-${Date.now()}`,
          timestamp: new Date().toISOString(),
          agent: 'orchestrator',
          providerId: agentProviderId,
          modelId: '',
          status: 'failed',
          message: copy.common.permissionDeniedAiAgents,
        },
        ...prev,
      ]);
      return;
    }
    if (!agentPrompt.trim()) return;
    // শুধু প্রজেক্ট আইডি পেস্ট করলে (কপি বোতাম থেকে) এজেন্টকে কাজ বলা হয় না।
    if (/^bm-[a-z0-9]+(-[a-z0-9]+)*$/i.test(agentPrompt.trim())) {
      setAgentLogs((prev) => [
        {
          id: `log-id-${Date.now()}`,
          timestamp: new Date().toISOString(),
          agent: 'orchestrator',
          providerId: agentProviderId,
          modelId: '',
          status: 'failed',
          message:
            'প্রজেক্ট আইডি দিতে হবে না — প্রজেক্ট এমনিতেই খোলা আছে। কী বদলাতে চান তা লিখুন, যেমন: "দ্বিতীয় দৃশ্যের লেখা ছোট করো"।',
        },
        ...prev,
      ]);
      return;
    }
    setAgentBusy(true);
    const logId = `log-${Date.now()}`;
    setAgentLogs((prev) => [
      {
        id: logId,
        timestamp: new Date().toISOString(),
        agent: 'orchestrator',
        tool: 'inspect_project',
        providerId: agentProviderId,
        modelId: providers.find((p) => p.id === agentProviderId)?.modelId || '',
        status: 'running',
        message: agentPrompt.trim(),
      },
      ...prev,
    ]);
    try {
      const res = await fetch(resolveApiUrl('/api/agent/edit'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: project.id,
          instruction: agentPrompt.trim(),
          providerId: agentProviderId,
          // সার্ভারে প্রজেক্ট না থাকলে সার্ভার এটা থেকে পুনরুদ্ধার করবে।
          project,
        }),
      });
      const rawText = await res.text();
      const trimmed = rawText.trim();
      const data =
        trimmed && !trimmed.startsWith('<')
          ? (JSON.parse(trimmed) as Record<string, any>)
          : {
              error: `Backend server returned HTML instead of JSON (HTTP ${res.status}). Check Settings → Global → Server URL.`,
            };
      if (!res.ok) {
        const err = new Error(data.error || 'Agent edit failed.') as Error & {
          diagnostics?: AgentErrorDiagnostics;
        };
        if (data.diagnostics) err.diagnostics = data.diagnostics as AgentErrorDiagnostics;
        throw err;
      }

      const updated = data.project as BornoProject;
      setProject(updated);
      setJsonText(JSON.stringify(updated, null, 2));
      onProjectSaved(updated);
      if (updated.projectType !== 'bornomotion-scenes') {
        await rebuildSandbox(updated.files);
      }
      setAgentPrompt('');
      // চলমান ('running') এন্ট্রিটাই শেষ অবস্থায় বদলে দিই — নইলে "running" লগ চিরকাল আটকে থাকত।
      setAgentLogs((prev) =>
        prev.map((l) =>
          l.id === logId
            ? {
                ...l,
                id: `${logId}-done`,
                timestamp: new Date().toISOString(),
                agent: updated.projectType === 'bornomotion-scenes' ? 'design' : 'coding',
                tool: 'patch_file',
                providerId: data.providerId,
                modelId: data.modelId,
                status: 'completed',
                message: data.explanation,
                diffPreview: data.diffSummary,
              }
            : l,
        ),
      );
    } catch (err) {
      const errWithDiag = err as Error & { diagnostics?: AgentErrorDiagnostics };
      setAgentLogs((prev) =>
        prev.map((l) =>
          l.id === logId
            ? {
                ...l,
                id: `${logId}-err`,
                timestamp: new Date().toISOString(),
                agent: errWithDiag.diagnostics?.agent || 'debugging',
                providerId: errWithDiag.diagnostics?.providerId || agentProviderId,
                modelId: errWithDiag.diagnostics?.modelId || '',
                status: 'failed',
                message: err instanceof Error ? err.message : 'Agent error',
                diagnostics: errWithDiag.diagnostics,
              }
            : l,
        ),
      );
    } finally {
      setAgentBusy(false);
    }
  };

  const handleAiRepairSandbox = async () => {
    if (!sandboxError) return;
    if (
      sandboxBundle?.sandboxHtml?.includes('unpkg.com/react@19/umd/') ||
      /Cannot read properties of undefined \(reading '(createContext|createRoot|createElement)'\)/i.test(
        sandboxError,
      )
    ) {
      if (sandboxBundle?.sandboxHtml) {
        const fixedHtml = sandboxBundle.sandboxHtml
          .replace(/unpkg\.com\/react@19\/umd\//g, 'unpkg.com/react@18.3.1/umd/')
          .replace(/unpkg\.com\/react-dom@19\/umd\//g, 'unpkg.com/react-dom@18.3.1/umd/');
        setSandboxBundle({ ...sandboxBundle, sandboxHtml: fixedHtml });
        setSandboxError(null);
        return;
      }
    }
    setBundling(true);
    try {
      const res = await fetch(resolveApiUrl('/api/agent/repair'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: project.id,
          files: project.files,
          entryFile: project.entryFile,
          errorLogs: sandboxError,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Auto-repair failed.');
      if (data.project) {
        setProject(data.project);
        onProjectSaved(data.project);
      }
      if (data.bundle) {
        setSandboxBundle(data.bundle);
        setSandboxError(null);
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'মেরামত ব্যর্থ হয়েছে।';
      setSandboxError((prev) =>
        prev && !prev.includes(errMsg) ? `${prev}\n\n[AI Repair]: ${errMsg}` : errMsg,
      );
    } finally {
      setBundling(false);
    }
  };

  const handleExportVideo = async () => {
    exportCancelRef.current = false;
    setExporting(true);
    setExportProgress(0);
    setExportStage(copy.editor.renderingPct);
    setExportResult(null);
    await setKeepScreenOn(true);
    try {
      if (!isCodeRuntime) {
        const res = await exportScenesVideoFile(project, exportQuality, (p) =>
          setExportProgress(Math.round(p * 0.45)),
        );

        let finalBlob = res.blob;
        let finalFileName = res.fileName;
        let finalMime = res.report.mimeType;
        let finalSize = res.report.fileSizeBytes;

        // Transcode captured scene stream to universal H.264/AAC MP4 on backend FFmpeg.
        // If the browser already recorded a genuine MP4 (desktop Chrome), no
        // server transcode is needed — the file is MP4 already. Phones record
        // WebM, so they still go through the server.
        const localIsMp4 = res.report.mimeType.startsWith('video/mp4');
        let mp4Notice: string | null = null;
        if (!localIsMp4) {
          try {
            // Fix 5: আপলোডের আগে সার্ভার জাগানো (/api/health) — ফ্রি সার্ভার ঘুমিয়ে থাকলে আপলোড ব্যর্থ হতো।
            setExportStage('সার্ভার জাগানো হচ্ছে...');
            try {
              await fetchWithRetry(resolveApiUrl('/api/health'), { cache: 'no-store' }, 2);
            } catch {
              // সার্ভার না জাগলেও চেষ্টা চালিয়ে যাও — ট্রান্সকোড ব্যর্থ হলে WebM ফলব্যাক আছে।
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
                projectId: project.id,
                title: `${project.name}_${exportQuality}`,
                uploadId,
                audioBase64: project.audio.voiceoverDataUrl || undefined,
                srtText: project.scenes.length > 0 ? generateSrtFromScenes(project.scenes) : undefined,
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
            if (startRes.ok) {
              const startData = await startRes.json();
              const jobId = startData.job?.jobId as string | undefined;
              if (jobId) {
                // Same 300-poll budget as CreateView (~3.5 min): a 1080p
                // transcode on the free tier outlasts the old 90-poll (~63s) wait.
                let mp4Done = false;
                for (let poll = 0; poll < 300; poll++) {
                  if (exportCancelRef.current) return;
                  await new Promise((r) => setTimeout(r, 700));
                  const pollRes = await fetch(resolveApiUrl(`/api/render/${encodeURIComponent(jobId)}`));
                  if (!pollRes.ok) {
                    console.error(
                      `[MP4-EXPORT-CLIENT][FETCH-NON-OK] url=${resolveApiUrl(`/api/render/${encodeURIComponent(jobId)}`)} | status=${pollRes.status} | poll=${poll}`,
                    );
                    break;
                  }
                  const pollData = await pollRes.json();
                  const job = pollData.job;
                  if (typeof job?.progress === 'number') {
                    setExportProgress(Math.max(65, Math.min(98, 65 + Math.round(job.progress * 0.33))));
                  }
                  if (job?.status === 'completed' && job.downloadUrl) {
                    const mp4Res = await fetchWithRetry(resolveApiUrl(job.downloadUrl));
                    if (mp4Res.ok) {
                      const mp4Blob = await mp4Res.blob();
                      if (mp4Blob.size > 1024) {
                        finalBlob = mp4Blob;
                        finalFileName = job.outputFileName || `${res.fileName.replace(/\.webm$/i, '')}.mp4`;
                        finalMime = 'video/mp4';
                        finalSize = mp4Blob.size;
                        mp4Done = true;
                      }
                    }
                    break;
                  }
                  if (job?.status === 'failed') {
                    throw new Error(job.error || 'Server FFmpeg transcode failed.');
                  }
                }
                if (!mp4Done) {
                  mp4Notice = 'সার্ভার MP4 দিতে পারেনি — তাই WebM দেওয়া হয়েছে।';
                }
              } else {
                mp4Notice = 'সার্ভার MP4 শুরু করতে পারেনি — তাই WebM দেওয়া হয়েছে।';
              }
            } else {
              mp4Notice = 'সার্ভার MP4 শুরু করতে পারেনি — তাই WebM দেওয়া হয়েছে।';
            }
          } catch (mp4Err) {
            if (exportCancelRef.current) return;
            // Surface the real transcode reason in the UI instead of only
            // logging it — otherwise the next failure is undiagnosable.
            mp4Notice =
              mp4Notice ||
              (mp4Err instanceof Error ? mp4Err.message : 'MP4 server fallback to WebM');
            logClientDiagnostic('warn', 'export.mp4_fallback', mp4Notice);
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
          notice: mp4Notice,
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
          setExportStage('সার্ভারে MP4 বানানো হচ্ছে...');
          const mp4 = await exportCodeProjectMp4ViaServer(project, {
            title: `${project.name}_${exportQuality}`,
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
            project,
            sandboxBundle?.width ?? 1280,
            sandboxBundle?.height ?? 720,
            'Server MP4 failed — ZIP fallback',
            mp4Notice,
            { exportQuality },
          );
          const zipBlob = await exportProjectBundleZip(project);
          const fileName = `${project.name.replace(/[^a-zA-Z0-9_-]/g, '_')}_code_bundle.zip`;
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
          setExportResult({
            url,
            fileName,
            blob: zipBlob,
            savedPath,
            notice: mp4Notice,
            report: {
              durationSec: totalDurationSec,
              width: sandboxBundle?.width ?? 1280,
              height: sandboxBundle?.height ?? 720,
              fps: project.visual.fps,
              fileSizeBytes: zipBlob.size,
              mimeType: 'application/zip',
              verifiedPlayable: true,
              hasAudio: false,
            },
          });
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Export failed.';
      logClientDiagnostic('error', 'export.video', msg);
      setSandboxError(msg);
    } finally {
      if (exportCancelRef.current) setExportProgress(0);
      setExportStage(null);
      await setKeepScreenOn(false);
      setExporting(false);
    }
  };

  const handleGenerateNarration = async () => {
    if (!canVoiceover) {
      setAudioMsg(copy.common.permissionDeniedVoiceover);
      return;
    }
    if (project.audio.narrationProvider === 'none') {
      setAudioMsg('Select ElevenLabs or Cartesia first.');
      return;
    }
    if (!project.scenes.some((s) => s.narration?.trim())) {
      setAudioMsg('আগে দৃশ্যে narration লিখুন।');
      return;
    }
    setTtsBusy(true);
    setAudioMsg(null);
    try {
      const synced = await browserSyncedVoice(
        project.scenes.map((s) => ({ id: s.id, narration: s.narration, durationSec: s.durationSec })),
        async (text) => {
          const res = await fetch(resolveApiUrl('/api/narration/tts'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              provider: project.audio.narrationProvider,
              text,
              voiceId: project.audio.voiceId || undefined,
              modelId: project.audio.voiceModel || undefined,
            }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'TTS failed.');
          return data.dataUrl as string;
        },
        (d, t) => setAudioMsg(`ভয়েস তৈরি হচ্ছে ${d}/${t}`),
      );
      const nextProj: BornoProject = {
        ...project,
        // scene lengths changed to the real voice length => re-lock every sound effect to its spoken word
        scenes: planSfx(
          project.scenes.map((s) => ({
            ...s,
            durationSec: synced.scenes.find((x) => x.id === s.id)?.durationSec ?? s.durationSec,
          })),
          { forbidden: project.theme === 'Religious' || project.theme === 'Emotional' ? SFX_NOT_ISLAMIC : undefined },
        ),
        audio: {
          ...project.audio,
          voiceoverDataUrl: synced.voiceoverDataUrl,
          voiceoverFileName: `${project.audio.narrationProvider}_narration_synced.wav`,
        },
      };
      await persistProject(nextProj, 'Narration audio generated');
      setAudioMsg('দৃশ্যভিত্তিক ভয়েসওভার তৈরি ও সময় মেলানো হয়েছে।');
    } catch (err) {
      setAudioMsg(err instanceof Error ? err.message : 'Narration failed.');
    } finally {
      setTtsBusy(false);
    }
  };

  const handleCopySrt = () => {
    const srtFile = project.files.find((f) => f.path.endsWith('.srt'));
    const srt = srtFile?.content || generateSrtFromScenes(project.scenes);
    navigator.clipboard.writeText(srt);
    setCopiedSrt(true);
    setTimeout(() => setCopiedSrt(false), 1600);
  };

  const handleShare = async () => {
    const shared = await shareExportedFile({
      blob: exportResult?.blob,
      fileName: exportResult?.fileName,
      title: project.name,
      text: `${project.name} — Created in BornoMotion Studio`,
    });
    if (shared) return;
    navigator.clipboard.writeText(JSON.stringify({ id: project.id, name: project.name, scenes: project.scenes.length }));
    setSaveNotice('Project summary copied');
    setTimeout(() => setSaveNotice(null), 1600);
  };

  const previewDims = getAspectDimensions(project.visual.aspectRatio, '720p');
  const activeFile = project.files.find((f) => f.path === selectedFilePath) || project.files[0];

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = (sec % 60).toFixed(1).padStart(4, '0');
    return `${String(m).padStart(2, '0')}:${s}`;
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#06140F] flex flex-col overflow-hidden pb-safe">
      {/* Top Workspace Header */}
      <header className="min-h-14 pt-safe shrink-0 px-3 sm:px-5 border-b border-emerald-500/15 bg-[#0B1F18] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[#102A21] text-[#ECFDF5] cursor-pointer shrink-0"
            title={copy.editor.back}
          >
            <ArrowLeft className="w-5 h-5 rtl-flip" />
          </button>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-semibold text-[#ECFDF5] truncate">
              {project.name}
            </h1>
            <div className="flex items-center gap-1.5 text-[11px] font-mono-tabular text-[#7FA697]">
              <span className="truncate max-w-[140px]">{project.id}</span>
              {(() => {
                const q = (project as { qualityReport?: { score?: number; grade?: string } }).qualityReport;
                if (!q || typeof q.score !== 'number') return null;
                return <span className="text-[#E5B84B]">· Quality: {q.score}/100 ({q.grade})</span>;
              })()}
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(project.id);
                  setCopiedId(true);
                  setTimeout(() => setCopiedId(false), 1500);
                }}
                className="text-emerald-400 hover:text-emerald-300 cursor-pointer shrink-0"
                title="Copy Project ID"
              >
                {copiedId ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              </button>
              {saveNotice && <span className="text-emerald-300 ms-1">· {saveNotice}</span>}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowCheckpoints((v) => !v)}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-[#102A21] hover:bg-[#16382C] border border-emerald-500/20 text-xs text-[#ECFDF5] cursor-pointer whitespace-nowrap"
          >
            <History className="w-3.5 h-3.5 text-[#E5B84B]" />
            <span className="hidden sm:inline">{copy.editor.checkpoint}</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => persistProject(project)}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-semibold text-xs cursor-pointer whitespace-nowrap"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{copy.editor.save}</span>
          </button>
        </div>
      </header>

      {/* Workspace Navigation Tabs */}
      <nav className="shrink-0 px-3 sm:px-5 py-2 border-b border-emerald-500/10 bg-[#081913] flex items-center gap-1.5 overflow-x-auto">
        {(
          [
            { id: 'preview', label: copy.editor.tabs.preview, icon: Film },
            { id: 'ai', label: copy.editor.tabs.ai, icon: Bot },
            { id: 'scenes', label: copy.editor.tabs.scenes, icon: Layers },
            { id: 'code', label: copy.editor.tabs.code, icon: Code2 },
            { id: 'project', label: copy.editor.tabs.project, icon: Palette },
            { id: 'audio', label: copy.editor.tabs.audio, icon: Music },
            { id: 'json', label: copy.editor.tabs.json, icon: FileCode2 },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-[#102A21] text-emerald-300 border border-emerald-500/35'
                  : 'text-[#93B8AA] hover:text-[#ECFDF5]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* Main Workspace Area */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-5">
        {showCheckpoints && (
          <div className="mb-5 rounded-2xl bg-[#0B1F18] border border-[#E5B84B]/30 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#ECFDF5]">
                {copy.editor.versionHistoryTitle}
              </h2>
              <button
                type="button"
                onClick={handleCreateCheckpoint}
                className="min-h-[34px] px-3 py-1 rounded-lg bg-[#E5B84B] text-[#06140F] text-xs font-semibold cursor-pointer"
              >
                + {copy.editor.newCheckpointBtn}
              </button>
            </div>
            <div className="space-y-2 max-h-52 overflow-y-auto">
              {project.checkpoints.map((chk) => (
                <div
                  key={chk.id}
                  className="p-2.5 rounded-xl bg-[#06140F] border border-emerald-500/15 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-[#ECFDF5]">
                      {chk.label} · <span className="text-[#E5B84B]">{chk.author}</span>
                    </div>
                    <div className="text-[#93B8AA] mt-0.5">{chk.summary}</div>
                    <div className="text-[#63887A] font-mono-tabular mt-0.5">
                      {new Date(chk.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRestoreCheckpoint(chk.id)}
                    className="min-h-[34px] px-3 rounded-lg bg-[#102A21] hover:bg-emerald-500 hover:text-[#04120C] text-emerald-300 font-medium shrink-0 cursor-pointer"
                  >
                    {copy.editor.restoreBtn}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 1: PREVIEW & EXPORT */}
        {activeTab === 'preview' && (
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8 space-y-4">
              {project.importMeta?.isStaticContent && (
                <div className="rounded-xl bg-[#1A2414] border border-[#E5B84B]/35 p-3 text-xs text-[#FDE68A] flex items-center justify-between gap-3">
                  <span>
                    {copy.editor.staticHtmlNotice}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('ai');
                      setAgentPrompt('Add smooth kinetic entrance animations and motion graphics to this page.');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#E5B84B] text-[#06140F] font-semibold shrink-0 cursor-pointer"
                  >
                    {copy.editor.animateWithAiBtn}
                  </button>
                </div>
              )}

              {!isCodeRuntime && project.scenes.length === 0 && (
                <div className="rounded-xl bg-red-950/50 border border-red-500/35 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-red-200">
                  <div className="flex items-center gap-2 font-semibold text-red-300">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                      বর্ণমোশন প্রজেক্টে কোনো সিন (scenes) পাওয়া যায়নি। সিন যোগ করতে বা JSON পরীক্ষা করতে নিচের বাটনে ক্লিক করুন।
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('scenes')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-500 text-[#04120C] font-semibold cursor-pointer"
                    >
                      {copy.editor.tabs.scenes}
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('json')}
                      className="px-3 py-1.5 rounded-lg bg-[#102A21] border border-emerald-500/30 text-emerald-300 font-semibold cursor-pointer"
                    >
                      {copy.editor.tabs.json}
                    </button>
                  </div>
                </div>
              )}

              {sandboxError && (
                <div className="rounded-xl bg-red-950/50 border border-red-500/35 p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-red-300">
                      <AlertTriangle className="w-4 h-4" />
                      <span>{copy.editor.runtimeErrorTitle}</span>
                    </div>
                    <button
                      type="button"
                      disabled={bundling}
                      onClick={handleAiRepairSandbox}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-red-500 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Wrench className="w-3.5 h-3.5" />
                      {copy.editor.repairWithAi}
                    </button>
                  </div>
                  <pre className="text-xs font-mono-tabular text-red-200 whitespace-pre-wrap">{sandboxError}</pre>
                </div>
              )}

              {/* Video Preview Stage */}
              <div
                ref={previewContainerRef}
                className="rounded-2xl bg-[#030A07] border border-emerald-500/20 p-3 sm:p-4 flex items-center justify-center min-h-[320px] sm:min-h-[440px]"
              >
                <div
                  style={{
                    aspectRatio: `${previewDims.width} / ${previewDims.height}`,
                    width:
                      zoomScale === 'fit'
                        ? previewDims.height > previewDims.width
                          ? 'min(100%, 340px)'
                          : '100%'
                        : zoomScale === '75'
                          ? '75%'
                          : '100%',
                  }}
                  className="relative rounded-xl overflow-hidden bg-black border border-emerald-500/15 shadow-2xl"
                >
                  {isCodeRuntime ? (
                    sandboxBundle?.sandboxHtml ? (
                      <iframe
                        ref={iframeRef}
                        title="BornoMotion Isolated Video Sandbox"
                        sandbox="allow-scripts"
                        srcDoc={sandboxBundle.sandboxHtml
                          .replace(/unpkg\.com\/react@19\/umd\//g, 'unpkg.com/react@18.3.1/umd/')
                          .replace(
                            /unpkg\.com\/react-dom@19\/umd\//g,
                            'unpkg.com/react-dom@18.3.1/umd/',
                          )}
                        className="w-full h-full border-0 bg-[#06140F]"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-xs text-[#93B8AA]">
                        <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
                        <span>{bundling ? copy.editor.preparingSandbox : copy.editor.readyPreview}</span>
                      </div>
                    )
                  ) : (
                    <canvas
                      ref={canvasRef}
                      width={previewDims.width}
                      height={previewDims.height}
                      className="w-full h-full block"
                    />
                  )}
                  {/* Fix 6: প্রিভিউ এডিট ওভারলে — ক্যানভাসের উপরে */}
                  {editMode && !isCodeRuntime && (
                    <PreviewEditOverlay
                      project={project}
                      sceneIndex={activeSceneIndex}
                      onChange={(next) => setProject(next)}
                      onCommit={(next) => void persistProject(next)}
                      onClose={() => setEditMode(false)}
                    />
                  )}
                </div>
              </div>

              {/* Hidden Voiceover Audio Element */}
              {project.audio.voiceoverDataUrl && (
                <audio ref={voiceAudioRef} src={project.audio.voiceoverDataUrl} className="hidden" />
              )}

              {/* Playback & Scrub Controls */}
              <div className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-4 space-y-3">
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={0}
                    max={totalDurationSec}
                    step={0.05}
                    value={Math.min(currentTime, totalDurationSec)}
                    onChange={(e) => handleSeek(Number(e.target.value))}
                    className="flex-1 accent-emerald-400 cursor-pointer"
                  />
                  <span className="text-xs font-mono-tabular text-emerald-300 shrink-0">
                    {formatTime(currentTime)} / {formatTime(totalDurationSec)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => syncPlayStateToAudioAndSandbox(!playing)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-semibold text-xs cursor-pointer"
                    >
                      {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
                      {playing ? copy.editor.pause : copy.editor.play}
                    </button>
                    <button
                      type="button"
                      onClick={handleRestart}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-[#102A21] hover:bg-[#16382C] text-xs text-[#ECFDF5] cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      {copy.editor.restart}
                    </button>
                    {/* Fix 6: প্রিভিউ এডিট মোড — Play-এর পাশে ছোট এডিট বোতাম */}
                    {!isCodeRuntime && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!editMode && playing) syncPlayStateToAudioAndSandbox(false);
                          setEditMode((v) => !v);
                        }}
                        className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl text-xs cursor-pointer ${
                          editMode
                            ? 'bg-[#E5B84B] text-[#06140F] font-semibold'
                            : 'bg-[#102A21] hover:bg-[#16382C] text-[#ECFDF5]'
                        }`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        {editMode ? 'এডিট বন্ধ করুন' : '✎ এডিট'}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <SelectDropdown<'fit' | '75' | '100'>
                      compact
                      ariaLabel="Preview zoom"
                      value={zoomScale}
                      onChange={(val) => setZoomScale(val)}
                      align="end"
                      className="w-24"
                      options={[
                        { value: 'fit', label: 'Fit' },
                        { value: '75', label: '75%' },
                        { value: '100', label: '100%' },
                      ]}
                    />
                    <button
                      type="button"
                      onClick={() => previewContainerRef.current?.requestFullscreen?.()}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-[#102A21] text-[#ECFDF5] cursor-pointer"
                      title="Fullscreen"
                    >
                      <Maximize2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Export & Quick Actions Column */}
            <div className="lg:col-span-4 space-y-4">
              <div className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 space-y-4">
                <h2 className="text-sm font-semibold text-[#ECFDF5]">
                  {copy.editor.renderExportTitle}
                </h2>

                <div>
                  <label className="block text-xs text-[#93B8AA] mb-1">
                    {copy.editor.outputQuality}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['720p', '1080p', '4K'] as const).map((q) => {
                      const locked = q !== '720p' && !canHighResExport;
                      return (
                        <button
                          key={q}
                          type="button"
                          disabled={locked}
                          onClick={() => setExportQuality(q)}
                          title={locked ? copy.common.featureLabels.exportQuality : undefined}
                          className={`min-h-[38px] rounded-xl text-xs font-mono-tabular font-medium border cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                            exportQuality === q
                              ? 'bg-[#102A21] border-emerald-400 text-emerald-300'
                              : 'bg-[#06140F] border-emerald-500/15 text-[#93B8AA]'
                          }`}
                        >
                          {q}{locked ? ' 🔒' : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={exporting}
                  onClick={handleExportVideo}
                  className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#E5B84B] hover:bg-[#ecc563] disabled:opacity-60 text-[#06140F] font-semibold text-sm cursor-pointer"
                >
                  {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                  {exporting
                    ? `${exportStage || copy.editor.renderingPct} ${exportProgress}%`
                    : isCodeRuntime
                      ? copy.editor.exportZipBtn
                      : copy.mobile.exportMp4Btn}
                </button>

                {/* Fix 5: এক্সপোর্ট চলাকালীন প্রোগ্রেস বার + বাতিল বোতাম */}
                {exporting && (
                  <div className="space-y-2">
                    <div className="h-2 w-full rounded-full bg-[#102A21] overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-emerald-500 to-[#E5B84B] transition-all duration-200"
                        style={{ width: `${Math.min(100, Math.max(0, exportProgress))}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[#93B8AA]">
                        {exportStage || copy.editor.renderingPct} · {exportProgress}%
                      </span>
                      <button
                        type="button"
                        onClick={handleCancelExport}
                        className="min-h-[36px] px-3.5 rounded-lg bg-red-950/60 border border-red-500/30 text-red-300 text-xs font-semibold cursor-pointer"
                      >
                        বাতিল করুন
                      </button>
                    </div>
                  </div>
                )}

                {exportResult && (
                  <div className="rounded-xl bg-[#06140F] border border-emerald-500/25 p-3.5 space-y-2.5 text-xs">
                    <div className="font-semibold text-emerald-300">
                      {copy.editor.outputVerified} ({exportResult.report.width}×{exportResult.report.height} · {exportResult.report.fps}fps · {exportResult.report.mimeType})
                    </div>
                    <div className="text-[#93B8AA] font-mono-tabular">
                      {(exportResult.report.fileSizeBytes / 1024).toFixed(1)} KB · {exportResult.report.durationSec.toFixed(1)}s
                    </div>
                    {/* Fix 5: WebM না MP4 — বাংলায় পরিষ্কার নোটিশ */}
                    {exportResult.report.mimeType.startsWith('video/mp4') ? (
                      <p className="text-emerald-300">MP4 হিসেবে সেভ হয়েছে — সাউন্ডসহ।</p>
                    ) : exportResult.report.mimeType.startsWith('video/') ? (
                      <p className="text-[#FDE68A]">
                        WebM হিসেবে সেভ হয়েছে — সার্ভার MP4 বানাতে পারেনি, তাই WebM দেওয়া হয়েছে।
                        {exportResult.notice ? ` (${exportResult.notice})` : ''}
                      </p>
                    ) : null}
                    {exportResult.report.mimeType.startsWith('video/') && (
                      <video
                        controls
                        playsInline
                        src={exportResult.url}
                        className="w-full rounded-lg border border-emerald-500/20 bg-black max-h-60"
                      />
                    )}
                    {exportResult.savedPath && (
                      <div className="flex items-start gap-2">
                        <div className="text-[11px] font-mono-tabular text-emerald-400 break-all flex-1">
                          {copy.mobile.savedToDevice}: {exportResult.savedPath}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            void copyText(exportResult.savedPath || '').then((ok) => {
                              if (ok) {
                                setCopiedPath(true);
                                window.setTimeout(() => setCopiedPath(false), 1500);
                              }
                            });
                          }}
                          className="min-h-[32px] px-2.5 rounded-lg bg-[#102A21] border border-emerald-500/25 text-[11px] text-[#ECFDF5] cursor-pointer shrink-0"
                        >
                          {copiedPath ? 'কপি হয়েছে' : 'পাথ কপি করুন'}
                        </button>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (exportResult.blob) {
                          void saveExportedFileToDevice({
                            blob: exportResult.blob,
                            fileName: exportResult.fileName,
                            mimeType: exportResult.report.mimeType,
                          }).then((saved) => {
                            if (saved.displayPath) {
                              setExportResult((prev) =>
                                prev ? { ...prev, savedPath: saved.displayPath } : null,
                              );
                            }
                          });
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500 text-[#04120C] font-semibold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {copy.editor.downloadBtn} {exportResult.fileName}
                    </button>
                  </div>
                )}

                <div className="pt-3 border-t border-emerald-500/10 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleCopySrt}
                    className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#102A21] text-xs text-[#ECFDF5] cursor-pointer"
                  >
                    {copiedSrt ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Captions className="w-3.5 h-3.5" />}
                    {copy.editor.copySrtBtn}
                  </button>
                  <button
                    type="button"
                    onClick={handleShare}
                    className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#102A21] text-xs text-[#ECFDF5] cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    {copy.editor.shareBtn}
                  </button>
                </div>
              </div>

              {/* Project Meta Summary */}
              <div className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 space-y-2 text-xs text-[#93B8AA]">
                <div className="font-semibold text-[#ECFDF5]">
                  {copy.editor.compositionInfo}
                </div>
                <div className="font-mono-tabular">
                  Engine: {project.projectType} · {project.visual.aspectRatio} · {project.visual.fps}fps
                </div>
                <div className="font-mono-tabular">
                  Entry: {project.entryFile} · Checkpoints: {project.checkpoints.length}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: AI AGENT CHAT & TARGETED EDITS */}
        {activeTab === 'ai' && (
          <div className="max-w-4xl mx-auto space-y-5">
            <div className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h2 className="text-base font-semibold text-[#ECFDF5]">
                    {copy.editor.aiAgentTitle}
                  </h2>
                  <p className="text-xs text-[#93B8AA]">
                    {copy.editor.aiAgentDesc}
                  </p>
                </div>
                <ProviderSelector
                  compact
                  includeAutoOption
                  autoTitle={copy.create.autoProviderTitle}
                  autoBadge={copy.create.autoTag}
                  activeLabel={copy.settings.activeTag}
                  configuredLabel={copy.settings.configuredTag}
                  setupNeededLabel={copy.settings.setupNeededTag}
                  disabledLabel={copy.create.disabledTag}
                  value={agentProviderId}
                  providers={providers}
                  onChange={(val) => setAgentProviderId(val)}
                  className="w-full sm:w-72"
                />
              </div>

              {/* Fix 7: এজেন্ট প্রম্পটে কপি/পেস্ট */}
              <div className="flex items-center gap-2">
                <PasteBtn onText={(text) => setAgentPrompt(text)} />
                <CopyBtn value={agentPrompt} />
              </div>
              <textarea
                value={agentPrompt}
                onChange={(e) => setAgentPrompt(e.target.value)}
                rows={3}
                placeholder={copy.editor.aiPromptPlaceholder}
                className="w-full rounded-xl bg-[#06140F] border border-emerald-500/20 p-3.5 text-sm text-[#ECFDF5] focus:border-emerald-400 focus:outline-none"
              />

              <button
                type="button"
                disabled={agentBusy || !agentPrompt.trim()}
                onClick={handleAgentEdit}
                className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#E5B84B] hover:bg-[#ecc563] disabled:opacity-60 text-[#06140F] font-semibold text-sm cursor-pointer"
              >
                {agentBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                {copy.editor.applyAiEditBtn}
              </button>
            </div>

            {agentLogs.length > 0 && (
              <div className="space-y-3">
                {agentLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl bg-[#0B1F18] border border-emerald-500/15 p-4 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between font-mono-tabular text-[#E5B84B]">
                      <span>
                        {log.agent} · {log.providerId} ({log.modelId || 'auto'})
                      </span>
                      <span>{log.status}</span>
                    </div>
                    {log.status === 'failed' && log.diagnostics ? (
                      <AgentErrorBanner message={log.message} diagnostics={log.diagnostics} />
                    ) : (
                      <p className="text-[#ECFDF5]">{log.message}</p>
                    )}
                    {log.diffPreview && (
                      <p className="text-emerald-300 font-mono-tabular">{log.diffPreview}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: SCENES EDITOR */}
        {activeTab === 'scenes' && (
          <div className="max-w-4xl mx-auto space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#ECFDF5]">
                {copy.editor.scenesTitle}
              </h2>
              <button
                type="button"
                onClick={() => {
                  const newSc: SceneItem = {
                    id: `sc-${Date.now().toString(36)}`,
                    title: `Scene ${project.scenes.length + 1}`,
                    durationSec: 5,
                    narration: '',
                    onScreenText: 'নতুন দৃশ্য',
                    subtitleText: '',
                    camera: 'zoom-in',
                    visualPrompt: '',
                    backgroundType: 'gradient',
                    backgroundColor: '#062018',
                    accentColor: '#34D399',
                    transition: 'fade',
                  };
                  setProject({
                    ...project,
                    projectType: 'bornomotion-scenes',
                    scenes: [...project.scenes, newSc],
                  });
                }}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-emerald-500 text-[#04120C] font-semibold text-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {copy.editor.addSceneBtn}
              </button>
            </div>

            {project.scenes.length === 0 ? (
              <div className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-8 text-center text-xs text-[#93B8AA]">
                {copy.editor.noScenesNotice}
              </div>
            ) : (
              project.scenes.map((sc, idx) => (
                <div
                  key={sc.id}
                  className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={sc.title}
                      onChange={(e) => {
                        const next = [...project.scenes];
                        next[idx] = { ...sc, title: e.target.value };
                        setProject({ ...project, scenes: next });
                      }}
                      className="font-semibold text-sm bg-transparent border-b border-emerald-500/20 focus:border-emerald-400 focus:outline-none text-[#ECFDF5] pb-1 flex-1"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setProject({
                          ...project,
                          scenes: project.scenes.filter((s) => s.id !== sc.id),
                        })
                      }
                      className="p-2 text-[#93B8AA] hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] text-[#93B8AA] mb-1">{copy.editor.durationSec}</label>
                      <input
                        type="number"
                        min={1}
                        max={120}
                        value={sc.durationSec}
                        onChange={(e) => {
                          const next = [...project.scenes];
                          next[idx] = { ...sc, durationSec: Math.max(1, Number(e.target.value) || 3) };
                          setProject({ ...project, scenes: next });
                        }}
                        className="w-full min-h-[38px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
                      />
                    </div>
                    <div>
                      <SelectDropdown<CameraMotion>
                        compact
                        label={`${copy.editor.camera} (28)`}
                        value={normalizeCameraId(sc.camera)}
                        onChange={(val) => {
                          const next = [...project.scenes];
                          next[idx] = { ...sc, camera: val };
                          setProject({ ...project, scenes: next });
                        }}
                        options={CAMERA_MOTIONS.map((cm) => ({
                          value: cm,
                          label: CAMERA_LABELS[cm] ? `${CAMERA_LABELS[cm]} (${cm})` : cm,
                        }))}
                      />
                    </div>
                    <div>
                      <SelectDropdown<string>
                        compact
                        label="Transition (62)"
                        value={normalizeTransitionId(sc.transition)}
                        onChange={(val) => {
                          const next = [...project.scenes];
                          next[idx] = { ...sc, transition: val };
                          setProject({ ...project, scenes: next });
                        }}
                        options={TRANSITIONS.map((tr) => ({
                          value: tr,
                          label: TRANSITION_LABELS[tr] ? `${TRANSITION_LABELS[tr]} (${tr})` : tr,
                        }))}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div>
                      <SelectDropdown<string>
                        compact
                        label="Text Animation (71)"
                        value={normalizeTextAnimId(sc.textAnimation)}
                        onChange={(val) => {
                          const next = [...project.scenes];
                          next[idx] = { ...sc, textAnimation: val };
                          setProject({ ...project, scenes: next });
                        }}
                        options={TEXT_ANIMS.map((ta) => ({
                          value: ta,
                          label: TEXT_ANIM_LABELS[ta] ? `${TEXT_ANIM_LABELS[ta]} (${ta})` : ta,
                        }))}
                      />
                    </div>
                    <div>
                      <SelectDropdown<string>
                        compact
                        label="Background FX (93)"
                        value={sc.fx || 'none'}
                        onChange={(val) => {
                          const next = [...project.scenes];
                          next[idx] = { ...sc, fx: val === 'none' ? undefined : val };
                          setProject({ ...project, scenes: next });
                        }}
                        options={[
                          { value: 'none', label: 'None (কোনো ইফেক্ট নেই)' },
                          ...FX_TYPES.map((fx) => ({
                            value: fx,
                            label: FX_LABELS[fx] ? `${FX_LABELS[fx]} (${fx})` : fx,
                          })),
                        ]}
                      />
                    </div>
                    <div>
                      <SelectDropdown<string>
                        compact
                        label="Scene Look (9)"
                        value={sc.look || 'none'}
                        onChange={(val) => {
                          const next = [...project.scenes];
                          next[idx] = { ...sc, look: val === 'none' ? undefined : val };
                          setProject({ ...project, scenes: next });
                        }}
                        options={[
                          { value: 'none', label: 'None (স্বাভাবিক)' },
                          ...LOOKS.map((lk) => ({
                            value: lk,
                            label: LOOK_LABELS[lk] ? `${LOOK_LABELS[lk]} (${lk})` : lk,
                          })),
                        ]}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#93B8AA] mb-1">{copy.editor.bgColor}</label>
                      <input
                        type="color"
                        value={sc.backgroundColor}
                        onChange={(e) => {
                          const next = [...project.scenes];
                          next[idx] = { ...sc, backgroundColor: e.target.value };
                          setProject({ ...project, scenes: next });
                        }}
                        className="w-full h-[38px] rounded-xl bg-[#06140F] border border-emerald-500/20 p-1"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-[#93B8AA] mb-1">{copy.editor.onScreenText}</label>
                      <textarea
                        rows={2}
                        value={sc.onScreenText}
                        onChange={(e) => {
                          const next = [...project.scenes];
                          next[idx] = { ...sc, onScreenText: e.target.value };
                          setProject({ ...project, scenes: next });
                        }}
                        className="w-full rounded-xl bg-[#06140F] border border-emerald-500/20 p-2.5 text-xs text-[#ECFDF5]"
                      />
                      {/* Fix 7: দৃশ্যের লেখায় কপি/পেস্ট */}
                      <div className="mt-1.5 flex items-center gap-2">
                        <PasteBtn
                          onText={(text) => {
                            const next = [...project.scenes];
                            next[idx] = { ...sc, onScreenText: text };
                            setProject({ ...project, scenes: next });
                          }}
                        />
                        <CopyBtn value={sc.onScreenText} />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#93B8AA] mb-1">{copy.editor.narrationSubtitle}</label>
                      <textarea
                        rows={2}
                        value={sc.narration}
                        onChange={(e) => {
                          const next = [...project.scenes];
                          next[idx] = { ...sc, narration: e.target.value, subtitleText: e.target.value };
                          setProject({ ...project, scenes: next });
                        }}
                        className="w-full rounded-xl bg-[#06140F] border border-emerald-500/20 p-2.5 text-xs text-[#ECFDF5]"
                      />
                    </div>
                  </div>

                  {/* Scene Elements (127) & SFX (102) Quick Inspector */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-emerald-500/10">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-[#93B8AA]">
                          Elements (127) · {(sc.elements || []).length}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...project.scenes];
                            const nextEls = [
                              ...(sc.elements || []),
                              { type: 'star', animation: 'pop', x: 0.5, y: 0.28, size: 0.14 },
                            ];
                            next[idx] = { ...sc, elements: nextEls };
                            setProject({ ...project, scenes: next });
                          }}
                          className="text-[11px] text-emerald-400 hover:text-emerald-300 font-medium cursor-pointer"
                        >
                          + Add Element
                        </button>
                      </div>
                      {(sc.elements || []).map((el, elIdx) => (
                        <div key={elIdx} className="flex items-center gap-1.5">
                          <SelectDropdown<string>
                            compact
                            value={el.type}
                            onChange={(val) => {
                              const next = [...project.scenes];
                              const nextEls = [...(sc.elements || [])];
                              nextEls[elIdx] = { ...el, type: val };
                              next[idx] = { ...sc, elements: nextEls };
                              setProject({ ...project, scenes: next });
                            }}
                            className="flex-1 min-w-0"
                            options={EL_TYPES.map((et) => ({
                              value: et,
                              label: EL_LABELS[et] ? `${EL_LABELS[et]} (${et})` : et,
                            }))}
                          />
                          <SelectDropdown<string>
                            compact
                            value={el.animation || 'pop'}
                            onChange={(val) => {
                              const next = [...project.scenes];
                              const nextEls = [...(sc.elements || [])];
                              nextEls[elIdx] = { ...el, animation: val };
                              next[idx] = { ...sc, elements: nextEls };
                              setProject({ ...project, scenes: next });
                            }}
                            className="w-36 shrink-0"
                            options={EL_ANIMS.map((ea) => ({
                              value: ea,
                              label: EL_ANIM_LABELS[ea] ? `${EL_ANIM_LABELS[ea]} (${ea})` : ea,
                            }))}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const next = [...project.scenes];
                              next[idx] = {
                                ...sc,
                                elements: (sc.elements || []).filter((_, i) => i !== elIdx),
                              };
                              setProject({ ...project, scenes: next });
                            }}
                            className="p-1.5 text-[#93B8AA] hover:text-red-400 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-[#93B8AA]">
                          Sound Effects (102) · {(sc.sfx || []).length}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...project.scenes];
                            const nextSfx = [...(sc.sfx || []), { type: 'whoosh_soft', at: 0.1, volume: 0.6 }];
                            next[idx] = { ...sc, sfx: nextSfx };
                            setProject({ ...project, scenes: next });
                          }}
                          className="text-[11px] text-[#E5B84B] hover:text-[#f0c965] font-medium cursor-pointer"
                        >
                          + Add SFX
                        </button>
                      </div>
                      {(sc.sfx || []).map((sfxItem, sfxIdx) => (
                        <div key={sfxIdx} className="flex items-center gap-1.5">
                          <SelectDropdown<string>
                            compact
                            value={sfxItem.type}
                            onChange={(val) => {
                              const next = [...project.scenes];
                              const nextSfx = [...(sc.sfx || [])];
                              nextSfx[sfxIdx] = { ...sfxItem, type: val };
                              next[idx] = { ...sc, sfx: nextSfx };
                              setProject({ ...project, scenes: next });
                            }}
                            className="flex-1 min-w-0"
                            options={SFX_TYPES.map((st) => ({
                              value: st,
                              label: SFX_LABELS[st] ? `${SFX_LABELS[st]} (${st})` : st,
                            }))}
                          />
                          <button
                            type="button"
                            onClick={() => playSfxSample(sfxItem.type, sfxItem.volume ?? 0.65)}
                            className="min-h-[34px] px-2.5 rounded-lg bg-[#102A21] hover:bg-[#16382C] text-emerald-300 text-[11px] inline-flex items-center gap-1 cursor-pointer shrink-0"
                            title="Play SFX Sample"
                          >
                            <Play className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const next = [...project.scenes];
                              next[idx] = {
                                ...sc,
                                sfx: (sc.sfx || []).filter((_, i) => i !== sfxIdx),
                              };
                              setProject({ ...project, scenes: next });
                            }}
                            className="p-1.5 text-[#93B8AA] hover:text-red-400 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 4: CODE & FILES EXPLORER */}
        {activeTab === 'code' && (
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-4 rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#ECFDF5]">{copy.editor.projectFilesTitle}</h2>
                <button
                  type="button"
                  disabled={bundling}
                  onClick={async () => {
                    await rebuildSandbox(project.files);
                    setActiveTab('preview');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 text-[#04120C] text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${bundling ? 'animate-spin' : ''}`} />
                  {copy.editor.runAndPreviewBtn}
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={newFileName}
                  onChange={(e) => setNewFileName(e.target.value)}
                  placeholder={copy.editor.newFilePlaceholder}
                  className="flex-1 min-h-[36px] rounded-lg bg-[#06140F] border border-emerald-500/20 px-2.5 text-xs text-[#ECFDF5]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newFileName.trim()) return;
                    const created: ProjectFile = {
                      path: newFileName.trim(),
                      content: '// New BornoMotion file\n',
                      language: 'typescript',
                    };
                    setProject({
                      ...project,
                      projectType: project.projectType === 'bornomotion-scenes' ? 'html-css-js' : project.projectType,
                      files: [...project.files, created],
                    });
                    setSelectedFilePath(created.path);
                    setNewFileName('');
                  }}
                  className="px-3 rounded-lg bg-[#102A21] text-xs text-emerald-300 cursor-pointer"
                >
                  {copy.editor.addFileBtn}
                </button>
              </div>

              <div className="space-y-1 max-h-[420px] overflow-y-auto">
                {project.files.map((f) => (
                  <button
                    key={f.path}
                    type="button"
                    onClick={() => setSelectedFilePath(f.path)}
                    className={`w-full text-start px-3 py-2 rounded-lg text-xs font-mono-tabular flex items-center justify-between cursor-pointer ${
                      activeFile?.path === f.path
                        ? 'bg-[#102A21] text-emerald-300 border border-emerald-500/25'
                        : 'text-[#93B8AA] hover:bg-[#06140F]'
                    }`}
                  >
                    <span className="truncate">{f.path}</span>
                    <span className="text-[10px] opacity-70">{f.language}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-8 rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-4 space-y-3">
              {activeFile ? (
                <>
                  <div className="flex items-center justify-between text-xs font-mono-tabular text-[#93B8AA]">
                    <span>{activeFile.path}</span>
                    <span>{activeFile.language}</span>
                  </div>
                  {activeFile.isBinaryDataUrl ? (
                    <div className="p-6 rounded-xl bg-[#06140F] text-center text-xs text-[#93B8AA]">
                      {copy.editor.binaryAsset} ({activeFile.mimeType || 'asset'})
                    </div>
                  ) : (
                    <textarea
                      value={activeFile.content}
                      onChange={(e) => {
                        const nextFiles = project.files.map((f) =>
                          f.path === activeFile.path ? { ...f, content: e.target.value } : f,
                        );
                        setProject({ ...project, files: nextFiles });
                      }}
                      rows={20}
                      className="w-full rounded-xl bg-[#06140F] border border-emerald-500/20 p-4 text-xs font-mono-tabular text-emerald-100 focus:border-emerald-400 focus:outline-none"
                    />
                  )}
                </>
              ) : (
                <div className="p-10 text-center text-xs text-[#93B8AA]">
                  {copy.editor.noCodeFiles}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 5: PROJECT VISUAL SETTINGS */}
        {activeTab === 'project' && (
          <div className="max-w-4xl mx-auto rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 sm:p-6 space-y-6">
            <h2 className="text-base font-semibold text-[#ECFDF5]">
              {copy.editor.visualSettingsTitle}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-[#93B8AA] mb-1">{copy.editor.videoTitleLabel}</label>
                <input
                  type="text"
                  value={project.visual.title}
                  onChange={(e) =>
                    setProject({
                      ...project,
                      name: e.target.value,
                      visual: { ...project.visual, title: e.target.value },
                    })
                  }
                  className="w-full min-h-[40px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5]"
                />
              </div>
              <div>
                <SelectDropdown<BengaliFontFamily | 'Amiri' | 'Plus Jakarta Sans'>
                  label={copy.editor.fontFamilyLabel}
                  value={project.visual.fontFamily}
                  onChange={(val) =>
                    setProject({
                      ...project,
                      visual: { ...project.visual, fontFamily: val },
                    })
                  }
                  options={[
                    { value: 'Noto Sans Bengali', label: 'Noto Sans Bengali' },
                    { value: 'Hind Siliguri', label: 'Hind Siliguri' },
                    { value: 'Anek Bangla', label: 'Anek Bangla' },
                    { value: 'Tiro Bangla', label: 'Tiro Bangla' },
                    { value: 'Amiri', label: 'Amiri (Arabic / Calligraphy)' },
                    { value: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans' },
                  ]}
                />
              </div>
              <div>
                <SelectDropdown<AspectRatio>
                  label={copy.editor.aspectRatioLabel}
                  value={project.visual.aspectRatio}
                  onChange={(val) =>
                    setProject({
                      ...project,
                      visual: { ...project.visual, aspectRatio: val },
                    })
                  }
                  options={[
                    { value: '9:16', label: '9:16', sublabel: 'Vertical · Reels / Shorts' },
                    { value: '16:9', label: '16:9', sublabel: 'Widescreen · YouTube' },
                    { value: '1:1', label: '1:1', sublabel: 'Square · Feed' },
                    { value: '4:5', label: '4:5', sublabel: 'Portrait' },
                  ]}
                />
              </div>
              <div>
                <SelectDropdown<'24' | '30'>
                  label={copy.editor.fpsLabel}
                  value={project.visual.fps === 24 ? '24' : '30'}
                  onChange={(val) =>
                    setProject({
                      ...project,
                      visual: { ...project.visual, fps: val === '24' ? 24 : 30 },
                    })
                  }
                  options={[
                    { value: '30', label: '30 FPS', sublabel: 'Smooth motion graphics' },
                    { value: '24', label: '24 FPS', sublabel: 'Cinema film cadence' },
                  ]}
                />
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#ECFDF5]">{copy.editor.colorPalette}</span>
                <button
                  type="button"
                  onClick={() =>
                    setProject({
                      ...project,
                      visual: {
                        ...project.visual,
                        primaryColor: '#10B981',
                        secondaryGoldColor: '#E5B84B',
                        backgroundColor: '#06140F',
                        textColor: '#ECFDF5',
                        accentColor: '#34D399',
                        highlightColor: '#FDE68A',
                      },
                    })
                  }
                  className="text-xs text-emerald-400 hover:underline cursor-pointer"
                >
                  {copy.editor.autoPaletteBtn}
                </button>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
                {(
                  [
                    ['primaryColor', 'Primary'],
                    ['secondaryGoldColor', 'Gold'],
                    ['backgroundColor', 'Background'],
                    ['textColor', 'Text'],
                    ['accentColor', 'Accent'],
                    ['highlightColor', 'Highlight'],
                  ] as const
                ).map(([field, label]) => (
                  <div key={field}>
                    <label className="block text-[11px] text-[#93B8AA] mb-1">{label}</label>
                    <input
                      type="color"
                      value={project.visual[field]}
                      onChange={(e) =>
                        setProject({
                          ...project,
                          visual: { ...project.visual, [field]: e.target.value },
                        })
                      }
                      className="w-full h-10 rounded-lg bg-[#06140F] border border-emerald-500/20 p-1"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Captions & End Card & Logo */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-emerald-500/10">
              <div className="space-y-3">
                <label className="flex items-center gap-2 text-sm text-[#ECFDF5]">
                  <input
                    type="checkbox"
                    checked={project.visual.captionEnabled}
                    onChange={(e) =>
                      setProject({
                        ...project,
                        visual: { ...project.visual, captionEnabled: e.target.checked },
                      })
                    }
                    className="accent-emerald-500"
                  />
                  {copy.editor.enableCaptions}
                </label>

                <label className="flex items-center gap-2 text-xs text-[#93B8AA]">
                  <input
                    type="checkbox"
                    checked={project.visual.captionAutoVariety !== false}
                    onChange={(e) =>
                      setProject({
                        ...project,
                        visual: { ...project.visual, captionAutoVariety: e.target.checked },
                      })
                    }
                    className="accent-emerald-500"
                  />
                  প্রতি সিনে ভিন্ন ক্যাপশন স্টাইল (অটো)
                </label>

                <div>
                  <SelectDropdown<CaptionStyle>
                    compact
                    label={`${copy.editor.captionStyle} (8)`}
                    value={normalizeCaptionStyleId(project.visual.captionStyle)}
                    onChange={(val) =>
                      setProject({
                        ...project,
                        visual: { ...project.visual, captionStyle: val },
                      })
                    }
                    options={CAPTION_STYLES_CATALOG.map((cs) => ({
                      value: cs,
                      label: CAPTION_STYLE_LABELS[cs] ? `${CAPTION_STYLE_LABELS[cs]} (${cs})` : cs,
                    }))}
                  />
                </div>

                <div>
                  <label className="block text-xs text-[#93B8AA] mb-1">{copy.editor.alignSize}</label>
                  <div className="flex gap-2">
                    <SelectDropdown<CaptionAlign>
                      compact
                      ariaLabel={copy.editor.alignSize}
                      value={project.visual.captionAlign}
                      onChange={(val) =>
                        setProject({
                          ...project,
                          visual: { ...project.visual, captionAlign: val },
                        })
                      }
                      className="flex-1"
                      options={[
                        { value: 'left', label: copy.editor.alignLeft },
                        { value: 'center', label: copy.editor.alignCenter },
                        { value: 'right', label: copy.editor.alignRight },
                      ]}
                    />
                    <input
                      type="number"
                      min={16}
                      max={90}
                      value={project.visual.captionSize}
                      onChange={(e) =>
                        setProject({
                          ...project,
                          visual: { ...project.visual, captionSize: Number(e.target.value) || 34 },
                        })
                      }
                      className="w-24 min-h-[38px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <label className="flex items-center gap-2 text-sm text-[#ECFDF5]">
                  <input
                    type="checkbox"
                    checked={project.visual.endCardEnabled}
                    onChange={(e) =>
                      setProject({
                        ...project,
                        visual: { ...project.visual, endCardEnabled: e.target.checked },
                      })
                    }
                    className="accent-emerald-500"
                  />
                  {copy.editor.enableEndCard}
                </label>

                <input
                  type="text"
                  value={project.visual.endCardText}
                  onChange={(e) =>
                    setProject({
                      ...project,
                      visual: { ...project.visual, endCardText: e.target.value },
                    })
                  }
                  placeholder={copy.editor.endCardPlaceholder}
                  className="w-full min-h-[38px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
                />

                <div>
                  <label className="block text-xs text-[#93B8AA] mb-1">{copy.editor.logoUploadLabel}</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const reader = new FileReader();
                      reader.onload = () =>
                        setProject({
                          ...project,
                          visual: { ...project.visual, logoDataUrl: String(reader.result || '') },
                        });
                      reader.readAsDataURL(f);
                    }}
                    className="w-full text-xs text-[#93B8AA]"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: AUDIO & VOICE */}
        {activeTab === 'audio' && (
          <div className="max-w-4xl mx-auto rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 sm:p-6 space-y-6">
            <h2 className="text-base font-semibold text-[#ECFDF5]">
              {copy.editor.audioTitle}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <SelectDropdown<NarrationProviderId>
                  label={copy.editor.narrationProvider}
                  value={project.audio.narrationProvider}
                  onChange={(val) =>
                    setProject({
                      ...project,
                      audio: { ...project.audio, narrationProvider: val },
                    })
                  }
                  options={[
                    { value: 'none', label: copy.editor.manualNone },
                    {
                      value: 'elevenlabs',
                      label: 'ElevenLabs',
                      badge: narrationCredentials.elevenlabs.configured ? copy.settings.configuredTag : copy.settings.setupNeededTag,
                      badgeTone: narrationCredentials.elevenlabs.configured ? 'emerald' : 'muted',
                    },
                    {
                      value: 'cartesia',
                      label: 'Cartesia',
                      badge: narrationCredentials.cartesia.configured ? copy.settings.configuredTag : copy.settings.setupNeededTag,
                      badgeTone: narrationCredentials.cartesia.configured ? 'emerald' : 'muted',
                    },
                  ]}
                />
              </div>
              <div>
                <label className="block text-xs text-[#93B8AA] mb-1">{copy.editor.voiceId}</label>
                <input
                  type="text"
                  value={project.audio.voiceId}
                  onChange={(e) =>
                    setProject({ ...project, audio: { ...project.audio, voiceId: e.target.value } })
                  }
                  placeholder={copy.editor.voiceId}
                  className="w-full min-h-[40px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#93B8AA] mb-1">{copy.editor.ttsModel}</label>
                <input
                  type="text"
                  value={project.audio.voiceModel}
                  onChange={(e) =>
                    setProject({ ...project, audio: { ...project.audio, voiceModel: e.target.value } })
                  }
                  placeholder="eleven_multilingual_v2 / sonic-2"
                  className="w-full min-h-[40px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={ttsBusy}
                onClick={handleGenerateNarration}
                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-semibold text-xs cursor-pointer"
              >
                {ttsBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {copy.editor.generateNarrationBtn}
              </button>

              <label className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#102A21] border border-emerald-500/20 text-xs text-[#ECFDF5] cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                {copy.editor.uploadVoiceBtn}
                <input
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const reader = new FileReader();
                    reader.onload = () =>
                      setProject({
                        ...project,
                        audio: {
                          ...project.audio,
                          voiceoverDataUrl: String(reader.result || ''),
                          voiceoverFileName: f.name,
                        },
                      });
                    reader.readAsDataURL(f);
                  }}
                />
              </label>

              {audioMsg && <span className="text-xs text-emerald-300">{audioMsg}</span>}
            </div>

            {project.audio.voiceoverDataUrl && (
              <div className="p-3 rounded-xl bg-[#06140F] border border-emerald-500/15 space-y-2">
                <div className="text-xs text-[#93B8AA]">{copy.editor.voicePreview} ({project.audio.voiceoverFileName})</div>
                <audio controls src={project.audio.voiceoverDataUrl} className="w-full h-9" />
              </div>
            )}

            {/* Background Music & SFX */}
            <div className="pt-4 border-t border-emerald-500/10 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <SelectDropdown<MusicStyle>
                  label={copy.editor.ambientMusicStyle}
                  value={project.audio.musicStyle}
                  onChange={(val) =>
                    setProject({
                      ...project,
                      audio: { ...project.audio, musicStyle: val },
                    })
                  }
                  options={MUSIC_STYLES.map((ms) => ({ value: ms, label: ms }))}
                />
              </div>
              <div>
                <label className="block text-xs text-[#93B8AA] mb-1">
                  {copy.editor.musicVolume} ({Math.round(project.audio.musicVolume * 100)}%)
                </label>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={project.audio.musicVolume}
                  onChange={(e) =>
                    setProject({
                      ...project,
                      audio: { ...project.audio, musicVolume: Number(e.target.value) },
                    })
                  }
                  className="w-full accent-emerald-400"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-[#ECFDF5]">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={project.audio.autoSfx}
                  onChange={(e) =>
                    setProject({ ...project, audio: { ...project.audio, autoSfx: e.target.checked } })
                  }
                  className="accent-emerald-500"
                />
                {copy.editor.autoSfx}
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={project.audio.fadeOutEnabled}
                  onChange={(e) =>
                    setProject({ ...project, audio: { ...project.audio, fadeOutEnabled: e.target.checked } })
                  }
                  className="accent-emerald-500"
                />
                {copy.editor.fadeOut} ({project.audio.fadeStartSec}s)
              </label>
              <div>
                <label className="block text-[11px] text-[#93B8AA]">{copy.editor.sfxVolume} ({Math.round(project.audio.sfxVolume * 100)}%)</label>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={project.audio.sfxVolume}
                  onChange={(e) =>
                    setProject({ ...project, audio: { ...project.audio, sfxVolume: Number(e.target.value) } })
                  }
                  className="w-full accent-emerald-400"
                />
              </div>
            </div>
          </div>
        )}

        {/* TAB 7: JSON EDITOR */}
        {activeTab === 'json' && (
          <div className="max-w-5xl mx-auto rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-mono-tabular">
                <span className={jsonStatus.ok ? 'text-emerald-400' : 'text-red-400'}>
                  {jsonStatus.msg}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {/* Fix 7: JSON ট্যাবে কপি/পেস্ট */}
                <CopyBtn value={jsonText} label={copy.editor.copyJson} />
                <PasteBtn
                  label="পেস্ট"
                  onText={(text) => {
                    setJsonText(text);
                    setJsonStatus({ ok: true, msg: 'পেস্ট হয়েছে — প্রয়োগ করুন' });
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    const blob = new Blob([jsonText], { type: 'application/json' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${project.id}.json`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="min-h-[36px] px-3 rounded-lg bg-[#102A21] text-xs text-[#ECFDF5] cursor-pointer"
                >
                  {copy.editor.downloadJson}
                </button>
                <label className="min-h-[36px] inline-flex items-center px-3 rounded-lg bg-[#102A21] text-xs text-[#ECFDF5] cursor-pointer">
                  {copy.editor.loadJson}
                  <input
                    type="file"
                    accept=".json"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const txt = await f.text();
                      setJsonText(txt);
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const def = BUILTIN_TEMPLATES[0];
                    const resetObj = {
                      ...project,
                      visual: def.visual,
                      audio: def.audio,
                      scenes: def.scenes,
                    };
                    setJsonText(JSON.stringify(resetObj, null, 2));
                    setProject(resetObj);
                  }}
                  className="min-h-[36px] px-3 rounded-lg bg-[#102A21] text-xs text-[#E5B84B] cursor-pointer"
                >
                  {copy.editor.resetSample}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const attempt = extractBornoSceneJsonAttempt(jsonText);
                    if (attempt.errorBn) {
                      setJsonStatus({ ok: false, msg: attempt.errorBn });
                      return;
                    }
                    try {
                      const rawObj = JSON.parse(jsonText) as Record<string, unknown>;
                      const normalized = normalizeAndEnrichProject(rawObj, {
                        fallbackName: project.name,
                      });
                      const nextProj: BornoProject = {
                        ...project,
                        ...(rawObj as Partial<BornoProject>),
                        id: project.id,
                        name: normalized.name || project.name,
                        description: normalized.description || project.description,
                        projectType: 'bornomotion-scenes',
                        entryFile: 'project.json',
                        theme: normalized.theme || project.theme,
                        language: normalized.language || project.language,
                        visual: normalized.visual,
                        audio: normalized.audio,
                        scenes: normalized.scenes,
                      };
                      setProject(nextProj);
                      setJsonText(JSON.stringify(nextProj, null, 2));
                      firedSfxKeysRef.current.clear();
                      prevLoopTimeRef.current = -1;
                      setJsonStatus({ ok: true, msg: copy.editor.appliedJson });
                    } catch (err) {
                      setJsonStatus({
                        ok: false,
                        msg:
                          err instanceof Error
                            ? `JSON সিনট্যাক্স ত্রুটি: ${err.message}`
                            : 'JSON ফরম্যাটটি সঠিক নয়।',
                      });
                    }
                  }}
                  className="min-h-[36px] px-3.5 rounded-lg bg-emerald-500 text-[#04120C] text-xs font-semibold cursor-pointer"
                >
                  {copy.editor.applyJson}
                </button>
              </div>
            </div>

            <textarea
              value={jsonText}
              onChange={(e) => {
                setJsonText(e.target.value);
                try {
                  JSON.parse(e.target.value);
                  setJsonStatus({ ok: true, msg: copy.editor.validJson });
                } catch (err) {
                  setJsonStatus({ ok: false, msg: err instanceof Error ? err.message : 'Syntax error' });
                }
              }}
              rows={20}
              className="w-full rounded-xl bg-[#06140F] border border-emerald-500/20 p-4 text-xs font-mono-tabular text-emerald-100 focus:border-emerald-400 focus:outline-none"
            />
          </div>
        )}
      </div>
    </div>
  );
};
