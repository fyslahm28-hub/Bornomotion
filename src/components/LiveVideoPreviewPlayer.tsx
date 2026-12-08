import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Film,
  Loader2,
  Maximize2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Share2,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import type {
  AgentErrorDiagnostics,
  BornoProject,
  BundledPreviewResult,
  UILanguage,
} from '../types/bornomotion';
import {
  AmbientAudioController,
  getAspectDimensions,
  playSfxSample,
} from '../utils/audioEngine';
import { renderSceneFrameToCanvas, type RenderVerificationReport } from '../utils/videoExporter';
import { shareExportedFile } from '../utils/androidBridge';
import { AgentErrorBanner } from './ui/AgentErrorBanner';

export interface StudioStageStatusItem {
  stage: string;
  labelBn: string;
  labelEn: string;
  status: 'pending' | 'running' | 'done';
}

export interface LiveVideoPreviewPlayerProps {
  lang: UILanguage;
  project: BornoProject | null;
  bundle: BundledPreviewResult | null;
  generationState: 'idle' | 'generating' | 'ready' | 'error';
  activeStages: StudioStageStatusItem[];
  errorMessage?: string | null;
  errorDiagnostics?: AgentErrorDiagnostics | null;
  exporting: boolean;
  exportProgress: number;
  exportStage: string | null;
  exportResult: {
    url: string;
    fileName: string;
    blob?: Blob;
    savedPath?: string;
    /** Shown when the MP4 transcode was attempted but the file fell back to WebM. */
    notice?: string;
    report: RenderVerificationReport;
  } | null;
  onRetryLastAction?: () => void;
  onExportVideo: () => void;
  onCancelExport: () => void;
  onOpenFullEditor?: () => void;
  onRepairSandbox?: () => void;
  onNavigateSettings?: () => void;
}

function formatClock(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const LiveVideoPreviewPlayer: React.FC<LiveVideoPreviewPlayerProps> = memo(
  ({
    lang,
    project,
    bundle,
    generationState,
    activeStages,
    errorMessage,
    errorDiagnostics,
    exporting,
    exportProgress,
    exportStage,
    exportResult,
    onRetryLastAction,
    onExportVideo,
    onCancelExport,
    onOpenFullEditor,
    onRepairSandbox,
    onNavigateSettings,
  }) => {
    const isBn = lang === 'bn';
    const isCodeRuntime = Boolean(project && project.projectType !== 'bornomotion-scenes');
    const hasPlayableScenes = Boolean(project && !isCodeRuntime && project.scenes.length > 0);
    const hasPlayableCode = Boolean(project && isCodeRuntime && bundle?.sandboxHtml);
    const hasPlayableVideo = hasPlayableScenes || hasPlayableCode;

    const [playing, setPlaying] = useState(true);
    const [muted, setMuted] = useState(false);
    const [sandboxError, setSandboxError] = useState<string | null>(null);

    const stageBoxRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const iframeRef = useRef<HTMLIFrameElement>(null);
    const voiceAudioRef = useRef<HTMLAudioElement>(null);
    const logoImgRef = useRef<HTMLImageElement | null>(null);
    const audioCtrlRef = useRef<AmbientAudioController | null>(null);
    const scrubInputRef = useRef<HTMLInputElement>(null);
    const timeReadoutRef = useRef<HTMLSpanElement>(null);
    const progressFillRef = useRef<HTMLDivElement>(null);

    const currentTimeRef = useRef<number>(0);
    const playingRef = useRef<boolean>(true);
    const mutedRef = useRef<boolean>(false);
    const firedSfxKeysRef = useRef<Set<string>>(new Set());
    const prevLoopTimeRef = useRef<number>(-1);

    playingRef.current = playing;
    mutedRef.current = muted;

    const totalDurationSec = useMemo(() => {
      if (!project) return 0;
      const scenesDur = project.scenes.reduce((acc, s) => acc + Math.max(1, s.durationSec), 0);
      // Code projects: the scenes ARE the timeline (the HTML is the visual
      // truth), so their sum wins over the bundle default when present.
      if (isCodeRuntime) return Math.max(2, scenesDur > 0 ? scenesDur : (bundle?.durationSec ?? 8));
      const endDur = project.visual.endCardEnabled ? project.visual.endCardDurationSec || 2 : 0;
      return Math.max(2, scenesDur + endDur);
    }, [project, isCodeRuntime, bundle?.durationSec]);

    const previewDims = useMemo(
      () => getAspectDimensions(project?.visual.aspectRatio || '9:16', '720p'),
      [project?.visual.aspectRatio],
    );

    // Sync logo image for canvas watermark rendering
    useEffect(() => {
      if (!project?.visual.logoDataUrl) {
        logoImgRef.current = null;
        return;
      }
      const img = new Image();
      img.onload = () => {
        logoImgRef.current = img;
      };
      img.src = project.visual.logoDataUrl;
    }, [project?.visual.logoDataUrl]);

    // Reset playback position when project switches
    useEffect(() => {
      currentTimeRef.current = 0;
      firedSfxKeysRef.current.clear();
      prevLoopTimeRef.current = -1;
      setSandboxError(null);
      if (hasPlayableVideo) {
        setPlaying(true);
      }
    }, [project?.id, hasPlayableVideo]);

    // Listen for sandbox iframe tick and runtime error messages
    useEffect(() => {
      if (!isCodeRuntime) return;
      const onMsg = (ev: MessageEvent) => {
        if (!ev.data || ev.data.source !== 'bornomotion-sandbox') return;
        if (ev.data.type === 'tick' && typeof ev.data.timeSec === 'number') {
          currentTimeRef.current = ev.data.timeSec;
          if (scrubInputRef.current) {
            scrubInputRef.current.value = String(Math.min(ev.data.timeSec, totalDurationSec));
          }
          if (progressFillRef.current && totalDurationSec > 0) {
            progressFillRef.current.style.width = `${Math.min(100, (ev.data.timeSec / totalDurationSec) * 100)}%`;
          }
          if (timeReadoutRef.current) {
            timeReadoutRef.current.textContent = `${formatClock(ev.data.timeSec)} / ${formatClock(totalDurationSec)}`;
          }
        } else if (ev.data.type === 'error') {
          setSandboxError(
            `${ev.data.message}${ev.data.line ? ` (Line ${ev.data.line})` : ''}`,
          );
        }
      };
      window.addEventListener('message', onMsg);
      return () => window.removeEventListener('message', onMsg);
    }, [isCodeRuntime, totalDurationSec]);

    // Isolated 60fps canvas animation loop (zero parent React re-renders!)
    useEffect(() => {
      if (!project || isCodeRuntime || !hasPlayableScenes) {
        audioCtrlRef.current?.stop();
        return;
      }

      if (playing && !muted && project.audio.musicStyle !== 'none') {
        if (!audioCtrlRef.current) {
          audioCtrlRef.current = new AmbientAudioController();
        }
        if (
          !audioCtrlRef.current.isRunning() ||
          audioCtrlRef.current.getStyle() !== project.audio.musicStyle
        ) {
          audioCtrlRef.current.start(project.audio.musicStyle, project.audio.musicVolume);
        } else {
          audioCtrlRef.current.setVolume(project.audio.musicVolume);
        }
      } else {
        audioCtrlRef.current?.stop();
      }

      const unlockAudioOnGesture = () => {
        if (!mutedRef.current) {
          audioCtrlRef.current?.resumeIfSuspended();
        }
      };
      window.addEventListener('pointerdown', unlockAudioOnGesture, { passive: true });

      let raf = 0;
      let last = performance.now();

      const triggerScheduledSfx = (timeSec: number) => {
        if (!playingRef.current || mutedRef.current || project.scenes.length === 0) return;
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
                const cueVol = typeof cue.volume === 'number' ? cue.volume : 0.7;
                playSfxSample(cue.type, cueVol * masterSfxVol);
              }
            }
            break;
          }
          sceneStart += dur;
        }
      };

      const drawLoop = (now: number) => {
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;

        if (playingRef.current) {
          currentTimeRef.current = (currentTimeRef.current + dt) % totalDurationSec;
          triggerScheduledSfx(currentTimeRef.current);
        }

        const tSec = currentTimeRef.current;
        const canvas = canvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            renderSceneFrameToCanvas(
              ctx,
              project,
              tSec,
              canvas.width,
              canvas.height,
              logoImgRef.current,
            );
          }
        }

        if (scrubInputRef.current && document.activeElement !== scrubInputRef.current) {
          scrubInputRef.current.value = String(tSec);
        }
        if (progressFillRef.current && totalDurationSec > 0) {
          progressFillRef.current.style.width = `${Math.min(100, (tSec / totalDurationSec) * 100)}%`;
        }
        if (timeReadoutRef.current) {
          timeReadoutRef.current.textContent = `${formatClock(tSec)} / ${formatClock(totalDurationSec)}`;
        }

        raf = requestAnimationFrame(drawLoop);
      };

      raf = requestAnimationFrame(drawLoop);
      return () => {
        cancelAnimationFrame(raf);
        window.removeEventListener('pointerdown', unlockAudioOnGesture);
      };
    }, [project, isCodeRuntime, hasPlayableScenes, playing, muted, totalDurationSec]);

    useEffect(() => {
      return () => {
        audioCtrlRef.current?.stop();
      };
    }, []);

    const syncPlayState = useCallback(
      (nextPlaying: boolean) => {
        setPlaying(nextPlaying);
        if (isCodeRuntime) {
          iframeRef.current?.contentWindow?.postMessage(
            { source: 'bornomotion-host', type: nextPlaying ? 'play' : 'pause' },
            '*',
          );
        }
        if (nextPlaying && !mutedRef.current) {
          if (project && project.audio.musicStyle !== 'none') {
            if (!audioCtrlRef.current) audioCtrlRef.current = new AmbientAudioController();
            audioCtrlRef.current.start(project.audio.musicStyle, project.audio.musicVolume);
          }
          if (voiceAudioRef.current && project?.audio.voiceoverDataUrl) {
            voiceAudioRef.current.play().catch(() => {});
          }
        } else {
          audioCtrlRef.current?.stop();
          voiceAudioRef.current?.pause();
        }
      },
      [isCodeRuntime, project],
    );

    const handleToggleMute = useCallback(() => {
      setMuted((prev) => {
        const nextMuted = !prev;
        if (nextMuted) {
          audioCtrlRef.current?.stop();
          if (voiceAudioRef.current) voiceAudioRef.current.muted = true;
        } else {
          if (voiceAudioRef.current) voiceAudioRef.current.muted = false;
          if (playingRef.current && project && project.audio.musicStyle !== 'none') {
            if (!audioCtrlRef.current) audioCtrlRef.current = new AmbientAudioController();
            audioCtrlRef.current.start(project.audio.musicStyle, project.audio.musicVolume);
          }
        }
        return nextMuted;
      });
    }, [project]);

    const handleRestart = useCallback(() => {
      firedSfxKeysRef.current.clear();
      prevLoopTimeRef.current = -1;
      currentTimeRef.current = 0;
      if (isCodeRuntime) {
        iframeRef.current?.contentWindow?.postMessage(
          { source: 'bornomotion-host', type: 'restart' },
          '*',
        );
      }
      if (voiceAudioRef.current) {
        voiceAudioRef.current.currentTime = 0;
      }
      syncPlayState(true);
    }, [isCodeRuntime, syncPlayState]);

    const handleSeek = useCallback(
      (sec: number) => {
        firedSfxKeysRef.current.clear();
        prevLoopTimeRef.current = sec;
        currentTimeRef.current = sec;
        if (progressFillRef.current && totalDurationSec > 0) {
          progressFillRef.current.style.width = `${Math.min(100, (sec / totalDurationSec) * 100)}%`;
        }
        if (timeReadoutRef.current) {
          timeReadoutRef.current.textContent = `${formatClock(sec)} / ${formatClock(totalDurationSec)}`;
        }
        if (isCodeRuntime) {
          iframeRef.current?.contentWindow?.postMessage(
            { source: 'bornomotion-host', type: 'seek', timeSec: sec },
            '*',
          );
        } else if (canvasRef.current && project) {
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
      },
      [isCodeRuntime, project, totalDurationSec],
    );

    const handleShareExport = async () => {
      if (!project) return;
      await shareExportedFile({
        blob: exportResult?.blob,
        fileName: exportResult?.fileName,
        title: project.name,
        text: `${project.name} — Created with BornoMotion Studio`,
      });
    };

    const isGenerating = generationState === 'generating';
    const isError = generationState === 'error' || Boolean(errorMessage && !isGenerating);
    const isActuallyReady = hasPlayableVideo && !isGenerating && !isError;

    return (
      <section
        aria-label="Live Video Preview"
        className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 flex flex-col overflow-hidden h-full"
      >
        {/* Top Bar */}
        <div className="px-4 py-3 border-b border-emerald-500/15 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {(isGenerating || (isActuallyReady && playing)) && (
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  isGenerating ? 'bg-[#E5B84B] animate-pulse' : 'bg-emerald-400'
                }`}
              />
            )}
            <h2 className="text-sm font-semibold text-[#ECFDF5] truncate">
              {isBn ? 'লাইভ ভিডিও প্রিভিউ' : 'Live Preview'}
            </h2>
            {project && (
              <span className="text-xs text-[#93B8AA] truncate hidden sm:inline">
                · {project.visual.aspectRatio}
                {!isCodeRuntime && project.scenes.length > 0
                  ? ` · ${project.scenes.length} ${isBn ? 'দৃশ্য' : 'scenes'}`
                  : ''}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {project && onOpenFullEditor && (
              <button
                type="button"
                onClick={onOpenFullEditor}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-[#102A21] hover:bg-[#16382C] border border-emerald-500/20 text-xs text-[#ECFDF5] cursor-pointer whitespace-nowrap"
                title={isBn ? 'ফুল এডিটরে খুলুন' : 'Open Full Editor'}
              >
                <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
                <span className="hidden sm:inline">{isBn ? 'ফুল এডিটর' : 'Full Editor'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => stageBoxRef.current?.requestFullscreen?.()}
              disabled={!hasPlayableVideo}
              aria-label="Fullscreen preview"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-[#102A21] hover:bg-[#16382C] disabled:opacity-40 border border-emerald-500/20 text-[#ECFDF5] cursor-pointer"
              title="Fullscreen"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main Video Stage */}
        <div className="p-2.5 sm:p-4 flex-1 flex flex-col justify-between gap-2.5 sm:gap-3.5">
          <div
            ref={stageBoxRef}
            className="relative rounded-xl bg-[#040E0A] border border-emerald-500/15 overflow-hidden flex items-center justify-center min-h-[210px] sm:min-h-[340px]"
          >
            {hasPlayableVideo && !isGenerating ? (
              <div
                style={{
                  aspectRatio: `${previewDims.width} / ${previewDims.height}`,
                  width: previewDims.height > previewDims.width ? 'min(100%, 240px)' : '100%',
                  maxHeight: '380px',
                }}
                className="relative rounded-lg overflow-hidden bg-black border border-emerald-500/15 shadow-2xl"
              >
                {isCodeRuntime && bundle?.sandboxHtml ? (
                  <iframe
                    ref={iframeRef}
                    title="BornoMotion Live Code Preview"
                    sandbox="allow-scripts"
                    srcDoc={bundle.sandboxHtml
                      .replace(/unpkg\.com\/react@19\/umd\//g, 'unpkg.com/react@18.3.1/umd/')
                      .replace(
                        /unpkg\.com\/react-dom@19\/umd\//g,
                        'unpkg.com/react-dom@18.3.1/umd/',
                      )}
                    className="w-full h-full border-0 bg-[#06140F]"
                  />
                ) : (
                  <canvas
                    ref={canvasRef}
                    width={previewDims.width}
                    height={previewDims.height}
                    className="w-full h-full block"
                  />
                )}
              </div>
            ) : isGenerating ? (
              <div className="w-full max-w-sm px-4 py-5 sm:px-5 sm:py-8 text-center space-y-3.5">
                <div className="w-11 h-11 sm:w-12 sm:h-12 mx-auto rounded-2xl bg-[#102A21] border border-[#E5B84B]/35 flex items-center justify-center">
                  <Loader2 className="w-5 h-5 sm:w-6 sm:h-6 animate-spin text-[#E5B84B]" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#ECFDF5]">
                    {isBn ? 'আপনার ভিডিও তৈরি হচ্ছে...' : 'Creating your video...'}
                  </p>
                  <p className="text-xs text-[#93B8AA]">
                    {isBn
                      ? 'প্রিভিউ তৈরি চলাকালীন আপনি চ্যাট ও সেটিংস ব্যবহার করতে পারবেন।'
                      : 'You can keep chatting or adjusting settings while this runs.'}
                  </p>
                </div>
                {activeStages.length > 0 && (
                  <div className="text-start rounded-xl bg-[#0B1F18] border border-emerald-500/15 p-2.5 sm:p-3 space-y-1.5 sm:space-y-2">
                    {activeStages.map((st) => (
                      <div key={st.stage} className="flex items-center gap-2.5 text-xs">
                        {st.status === 'done' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        ) : st.status === 'running' ? (
                          <Loader2 className="w-4 h-4 animate-spin text-[#E5B84B] shrink-0" />
                        ) : (
                          <span className="w-4 h-4 rounded-full border border-emerald-500/30 shrink-0" />
                        )}
                        <span
                          className={
                            st.status === 'done'
                              ? 'text-[#ECFDF5]'
                              : st.status === 'running'
                                ? 'text-[#FDE68A] font-medium'
                                : 'text-[#63887A]'
                          }
                        >
                          {isBn ? st.labelBn : st.labelEn}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : isError && !hasPlayableVideo ? (
              <div className="w-full p-3 sm:p-4 space-y-3">
                <AgentErrorBanner
                  message={errorMessage}
                  diagnostics={errorDiagnostics}
                  onNavigateSettings={onNavigateSettings}
                />
                {onRetryLastAction && (
                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={onRetryLastAction}
                      className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#E5B84B] hover:bg-[#ecc563] text-[#06140F] font-semibold text-xs cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" />
                      {isBn ? 'আবার চেষ্টা করুন' : 'Retry Generation'}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="w-full max-w-xs px-4 py-6 sm:px-5 sm:py-10 text-center space-y-2.5 sm:space-y-3">
                <div className="w-11 h-11 sm:w-12 sm:h-12 mx-auto rounded-2xl bg-[#0B1F18] border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                  <Film className="w-5 h-5 sm:w-6 sm:h-6" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#ECFDF5]">
                    {isBn ? 'প্রিভিউ প্রস্তুতের অপেক্ষায়' : 'Ready for Your First Scene'}
                  </p>
                  <p className="text-xs text-[#93B8AA] leading-relaxed">
                    {isBn
                      ? 'নিচের AI চ্যাটে আপনার ভিডিওর আইডিয়া লিখুন, টেমপ্লেট বেছে নিন অথবা কোড পেস্ট করুন — সাথে সাথেই এখানে লাইভ প্রিভিউ দেখাবে।'
                      : 'Describe a video in AI Chat, pick a Quick Template, or import code to preview it live here.'}
                  </p>
                </div>
              </div>
            )}

            {/* Sandbox Runtime Error Overlay */}
            {sandboxError && (
              <div className="absolute inset-x-3 bottom-3 rounded-xl bg-red-950/90 border border-red-500/40 p-3 text-xs text-red-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-red-300 shrink-0" />
                  <span className="truncate">{sandboxError}</span>
                </div>
                {onRepairSandbox && (
                  <button
                    type="button"
                    onClick={onRepairSandbox}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-500 text-white font-semibold cursor-pointer"
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    {isBn ? 'মেরামত' : 'Repair'}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Non-destructive error banner when a playable video is already loaded */}
          {isError && hasPlayableVideo && (
            <div className="space-y-2">
              <AgentErrorBanner
                message={errorMessage}
                diagnostics={errorDiagnostics}
                onNavigateSettings={onNavigateSettings}
              />
              {onRetryLastAction && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={onRetryLastAction}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#E5B84B] hover:bg-[#ecc563] text-[#06140F] font-semibold text-xs cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {isBn ? 'আবার চেষ্টা করুন' : 'Retry'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Hidden voiceover audio sync element */}
          {project?.audio.voiceoverDataUrl && (
            <audio ref={voiceAudioRef} src={project.audio.voiceoverDataUrl} className="hidden" />
          )}

          {/* Player Transport & Scrubber Bar */}
          {hasPlayableVideo && (
            <div className="rounded-xl bg-[#06140F] border border-emerald-500/15 p-3 space-y-2.5">
              <div className="flex items-center gap-2.5">
                <div className="relative flex-1 flex items-center">
                  <div className="w-full h-1.5 rounded-full bg-[#102A21] overflow-hidden">
                    <div
                      ref={progressFillRef}
                      className="h-full bg-emerald-400 transition-none"
                      style={{ width: '0%' }}
                    />
                  </div>
                  <input
                    ref={scrubInputRef}
                    type="range"
                    min={0}
                    max={Math.max(1, totalDurationSec)}
                    step={0.05}
                    defaultValue={0}
                    onChange={(e) => handleSeek(Number(e.target.value))}
                    aria-label="Seek video timeline"
                    className="absolute inset-0 w-full opacity-0 cursor-pointer"
                  />
                </div>
                <span
                  ref={timeReadoutRef}
                  className="text-xs font-mono-tabular tabular-nums text-emerald-300 shrink-0"
                >
                  00:00 / {formatClock(totalDurationSec)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => syncPlayState(!playing)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-semibold text-xs cursor-pointer"
                  >
                    {playing ? (
                      <Pause className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current" />
                    )}
                    <span>{playing ? (isBn ? 'বিরতি' : 'Pause') : isBn ? 'চালান' : 'Play'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRestart}
                    aria-label={isBn ? 'শুরু থেকে' : 'Restart'}
                    className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-[#102A21] hover:bg-[#16382C] border border-emerald-500/20 text-[#ECFDF5] cursor-pointer"
                    title={isBn ? 'শুরু থেকে' : 'Restart'}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-[#102A21] hover:bg-[#16382C] border border-emerald-500/20 text-xs text-[#ECFDF5] cursor-pointer"
                >
                  {muted ? (
                    <VolumeX className="w-4 h-4 text-[#93B8AA]" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-emerald-400" />
                  )}
                  <span className="hidden sm:inline">
                    {muted ? (isBn ? 'মিউট' : 'Muted') : isBn ? 'অডিও চালু' : 'Audio'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Genuine Ready Status + Export Action Card (ONLY shown when video is truly ready) */}
          {isActuallyReady && project && (
            <div className="rounded-xl bg-[#06140F] border border-emerald-500/25 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-semibold text-[#ECFDF5] truncate">
                      {isBn ? 'ভিডিও প্রস্তুত!' : 'Video Ready!'}
                    </div>
                    <div className="text-[11px] text-[#93B8AA] truncate">
                      {project.name} · {Math.round(totalDurationSec)}s · {project.visual.aspectRatio}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {exporting ? (
                    <button
                      type="button"
                      onClick={onCancelExport}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-red-500/20 hover:bg-red-500/30 border border-red-500/35 text-xs font-semibold text-red-200 cursor-pointer"
                    >
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>
                        {exportProgress > 0 ? `${exportProgress}%` : ''} · {isBn ? 'বাতিল' : 'Cancel'}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onExportVideo}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-[#E5B84B] hover:bg-[#ecc563] text-[#06140F] font-semibold text-xs cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{isBn ? 'ডাউনলোড' : 'Download'}</span>
                    </button>
                  )}
                </div>
              </div>

              {exporting && exportStage && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-[#93B8AA]">
                    <span>{exportStage}</span>
                    <span className="font-mono-tabular tabular-nums text-emerald-300">
                      {exportProgress}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#102A21] overflow-hidden">
                    <div
                      className="h-full bg-[#E5B84B] transition-all duration-200"
                      style={{ width: `${exportProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {exportResult && !exporting && (
                <div className="pt-2 border-t border-emerald-500/15 space-y-2">
                  {exportResult.notice && (
                    <p className="text-[11px] leading-relaxed text-[#FDE68A] bg-[#E5B84B]/10 border border-[#E5B84B]/30 rounded-lg px-2.5 py-1.5">
                      {exportResult.notice}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-emerald-300 font-mono-tabular truncate">
                    {exportResult.fileName} · {(exportResult.report.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB
                  </span>
                  <div className="flex items-center gap-2">
                    <a
                      href={exportResult.url}
                      download={exportResult.fileName}
                      className="min-h-[34px] inline-flex items-center gap-1 px-3 rounded-lg bg-emerald-500 text-[#04120C] font-semibold"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {isBn ? 'সেভ' : 'Save'}
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleShareExport()}
                      className="min-h-[34px] inline-flex items-center gap-1 px-3 rounded-lg bg-[#102A21] border border-emerald-500/25 text-[#ECFDF5] cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      {isBn ? 'শেয়ার' : 'Share'}
                    </button>
                  </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    );
  },
);
LiveVideoPreviewPlayer.displayName = 'LiveVideoPreviewPlayer';
