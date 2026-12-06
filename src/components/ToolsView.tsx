import React, { useRef, useState } from 'react';
import {
  Captions,
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  Loader2,
  Mic,
  Square,
  Video,
} from 'lucide-react';
import type {
  AgentErrorDiagnostics,
  AspectRatio,
  BornoProject,
  ContentLanguage,
  SceneItem,
  UILanguage,
} from '../types/bornomotion';
import { t } from '../i18n/translations';
import { BUILTIN_TEMPLATES } from '../../server/defaults';
import {
  ensureMicPermissionOnDemand,
  resolveApiUrl,
  saveExportedFileToDevice,
} from '../utils/androidBridge';
import { SelectDropdown } from './ui/SelectDropdown';
import { AgentErrorBanner } from './ui/AgentErrorBanner';

interface ToolsViewProps {
  lang: UILanguage;
  onCreateProjectFromTool: (project: BornoProject) => void;
}

type ToolTab = 'image-to-video' | 'voice-to-scene' | 'video-to-subtitles' | 'talking-footage';

export const ToolsView: React.FC<ToolsViewProps> = ({ lang, onCreateProjectFromTool }) => {
  const copy = t(lang);
  const [activeTool, setActiveTool] = useState<ToolTab>('image-to-video');

  // Image-to-Video
  const [images, setImages] = useState<{ name: string; dataUrl: string; caption: string }[]>([]);
  const [imgDuration, setImgDuration] = useState(4);
  const [imgAspect, setImgAspect] = useState<AspectRatio>('9:16');

  // Voice-to-Scene & Video-to-Subtitles
  const [audioNotes, setAudioNotes] = useState('');
  const [audioBase64, setAudioBase64] = useState<{ mimeType: string; data: string } | null>(null);
  const [audioFileName, setAudioFileName] = useState('');
  const [recording, setRecording] = useState(false);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const [subLanguage, setSubLanguage] = useState<ContentLanguage>('Bengali');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorDiagnostics, setErrorDiagnostics] = useState<AgentErrorDiagnostics | null>(null);
  const [generatedSrt, setGeneratedSrt] = useState('');
  const [copiedSrt, setCopiedSrt] = useState(false);

  // Talking Footage
  const [talkingMediaUrl, setTalkingMediaUrl] = useState('');
  const [talkingCaption, setTalkingCaption] = useState('স্বাগতম BornoMotion স্টুডিওতে');
  const [talkingLowerThird, setTalkingLowerThird] = useState('Foysal Ahamad · Creator');

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    const loaded: { name: string; dataUrl: string; caption: string }[] = [];
    for (const f of Array.from(files).slice(0, 12)) {
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.readAsDataURL(f);
      });
      loaded.push({ name: f.name, dataUrl, caption: f.name.replace(/\.[^.]+$/, '') });
    }
    setImages((prev) => [...prev, ...loaded]);
  };

  const handleCreateImageVideo = async () => {
    if (images.length === 0) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const scenes: SceneItem[] = images.map((im, idx) => ({
        id: `sc-img-${idx + 1}`,
        title: im.caption || `Frame ${idx + 1}`,
        durationSec: imgDuration,
        narration: im.caption,
        onScreenText: im.caption,
        subtitleText: im.caption,
        camera: idx % 2 === 0 ? 'zoom-in' : 'pan-right',
        visualPrompt: im.name,
        backgroundType: 'image',
        backgroundColor: '#06140F',
        accentColor: '#34D399',
        mediaDataUrl: im.dataUrl,
        transition: 'fade',
      }));
      const visual = structuredClone(BUILTIN_TEMPLATES[0].visual);
      visual.title = 'Image Slideshow Motion';
      visual.aspectRatio = imgAspect;

      const res = await fetch(resolveApiUrl('/api/projects'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Image-to-Video Project',
          description: `${images.length} images animated at ${imgDuration}s per frame`,
          projectType: 'bornomotion-scenes',
          entryFile: 'project.json',
          theme: 'Creative',
          language: 'Bengali+English',
          visual,
          audio: structuredClone(BUILTIN_TEMPLATES[0].audio),
          scenes,
          files: [],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create project.');
      onCreateProjectFromTool(data.project);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleRecording = async () => {
    if (recording) {
      mediaRecRef.current?.stop();
      setRecording(false);
      return;
    }
    try {
      const micGranted = await ensureMicPermissionOnDemand();
      if (!micGranted) {
        setErrorMsg(copy.tools.micDenied);
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onload = () => {
          const resStr = String(reader.result || '');
          const b64 = resStr.split(',')[1] || '';
          setAudioBase64({ mimeType: blob.type || 'audio/webm', data: b64 });
          setAudioFileName('Recorded Voice.webm');
        };
        reader.readAsDataURL(blob);
      };
      rec.start();
      mediaRecRef.current = rec;
      setRecording(true);
    } catch {
      setErrorMsg(copy.tools.micDenied);
    }
  };

  const handleAudioFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAudioFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const resStr = String(reader.result || '');
      const b64 = resStr.split(',')[1] || '';
      setAudioBase64({ mimeType: file.type || 'audio/mpeg', data: b64 });
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyzeAudio = async (mode: 'voice-to-scene' | 'video-to-subtitles') => {
    if (!audioBase64 && !audioNotes.trim()) {
      setErrorMsg(copy.tools.provideAudioError);
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setErrorDiagnostics(null);
    try {
      const res = await fetch(resolveApiUrl('/api/agent/audio-analyze'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          transcriptOrNotes: audioNotes,
          audioBase64,
          language: subLanguage,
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
        if (data.diagnostics) {
          setErrorDiagnostics(data.diagnostics as AgentErrorDiagnostics);
        }
        throw new Error(data.error || 'Analysis failed.');
      }

      if (mode === 'video-to-subtitles') {
        setGeneratedSrt(data.srt || '');
      } else {
        const visual = structuredClone(BUILTIN_TEMPLATES[0].visual);
        visual.title = 'Voice-to-Scene Story';
        const projRes = await fetch(resolveApiUrl('/api/projects'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: 'Voice-to-Scene Story',
            description: 'Generated from voice recording / transcript',
            projectType: 'bornomotion-scenes',
            entryFile: 'project.json',
            theme: 'Story',
            language: subLanguage,
            visual,
            audio: structuredClone(BUILTIN_TEMPLATES[0].audio),
            scenes: data.scenes || [],
            files: data.srt ? [{ path: 'subtitles.srt', content: data.srt, language: 'srt' }] : [],
          }),
        });
        const projData = await projRes.json();
        if (!projRes.ok) throw new Error(projData.error || 'Failed to save project.');
        onCreateProjectFromTool(projData.project);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Audio analysis failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleTalkingFootageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setTalkingMediaUrl(URL.createObjectURL(file));
  };

  const handleCreateTalkingProject = async () => {
    setBusy(true);
    try {
      const htmlCode = `<!DOCTYPE html>
<html lang="bn"><head><meta charset="UTF-8"/><style>
  body { margin:0; background:#06140F; color:#ECFDF5; font-family:'Noto Sans Bengali',sans-serif; height:100vh; display:flex; flex-direction:column; justify-content:flex-end; padding:32px; box-sizing:border-box; }
  .lower { background:rgba(11,31,24,0.88); border:1px solid rgba(52,211,153,0.3); border-radius:14px; padding:16px 22px; max-width:540px; }
  .name { color:#E5B84B; font-size:16px; font-weight:700; }
  .cap { font-size:26px; font-weight:600; margin-top:6px; }
</style></head><body>
  <div class="lower">
    <div class="name">${talkingLowerThird}</div>
    <div class="cap">${talkingCaption}</div>
  </div>
</body></html>`;
      const res = await fetch(resolveApiUrl('/api/code/import-and-bundle'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawCode: htmlCode,
          projectName: 'Talking Footage Overlay',
          sourceType: 'paste',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed.');
      onCreateProjectFromTool(data.project);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6 max-w-5xl mx-auto">
      <div>
        <h1 className="text-xl font-bold text-[#ECFDF5]">{copy.tools.title}</h1>
        <p className="text-xs text-[#93B8AA] mt-1">{copy.tools.subtitle}</p>
      </div>

      {/* Tool Selector */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {[
          { id: 'image-to-video', label: copy.tools.imageToVideo, icon: ImageIcon },
          { id: 'voice-to-scene', label: copy.tools.voiceToScene, icon: Mic },
          { id: 'video-to-subtitles', label: copy.tools.videoToSubtitles, icon: Captions },
          { id: 'talking-footage', label: copy.tools.talkingFootage, icon: Video },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTool(item.id as ToolTab);
                setErrorMsg(null);
                setErrorDiagnostics(null);
              }}
              className={`min-h-[46px] flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                activeTool === item.id
                  ? 'bg-[#102A21] border-emerald-400/50 text-emerald-300'
                  : 'bg-[#0B1F18] border-emerald-500/15 text-[#93B8AA] hover:text-[#ECFDF5]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {(errorMsg || errorDiagnostics) && (
        <AgentErrorBanner message={errorMsg} diagnostics={errorDiagnostics} />
      )}

      {activeTool === 'image-to-video' && (
        <div className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 sm:p-6 space-y-5">
          <h2 className="text-base font-semibold text-[#ECFDF5]">{copy.tools.imageToVideo}</h2>
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={handleImageUpload}
            className="block w-full text-xs text-[#93B8AA] file:me-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:bg-emerald-500/20 file:text-emerald-300 file:font-semibold"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#93B8AA] mb-1">
                {copy.tools.secondsPerImage}
              </label>
              <input
                type="number"
                min={2}
                max={20}
                value={imgDuration}
                onChange={(e) => setImgDuration(Number(e.target.value) || 4)}
                className="w-full min-h-[40px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5]"
              />
            </div>
            <SelectDropdown<AspectRatio>
              label={copy.tools.aspectRatio}
              value={imgAspect}
              onChange={(val) => setImgAspect(val)}
              options={[
                { value: '9:16', label: '9:16', sublabel: 'Vertical · Reels / Shorts' },
                { value: '16:9', label: '16:9', sublabel: 'Widescreen · YouTube' },
                { value: '1:1', label: '1:1', sublabel: 'Square · Feed' },
                { value: '4:5', label: '4:5', sublabel: 'Portrait' },
              ]}
            />
          </div>

          {images.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {images.map((im, idx) => (
                <div key={idx} className="rounded-xl bg-[#06140F] border border-emerald-500/15 p-2 space-y-2">
                  <img src={im.dataUrl} alt={im.name} className="w-full h-24 object-cover rounded-lg" />
                  <input
                    type="text"
                    value={im.caption}
                    onChange={(e) => {
                      const next = [...images];
                      next[idx].caption = e.target.value;
                      setImages(next);
                    }}
                    className="w-full rounded-lg bg-[#0B1F18] border border-emerald-500/20 px-2 py-1 text-xs text-[#ECFDF5]"
                  />
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            disabled={images.length === 0 || busy}
            onClick={handleCreateImageVideo}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#04120C] font-semibold text-sm cursor-pointer"
          >
            {copy.tools.createAnimatedProject}
          </button>
        </div>
      )}

      {(activeTool === 'voice-to-scene' || activeTool === 'video-to-subtitles') && (
        <div className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 sm:p-6 space-y-5">
          <h2 className="text-base font-semibold text-[#ECFDF5]">
            {activeTool === 'voice-to-scene' ? copy.tools.voiceToScene : copy.tools.videoToSubtitles}
          </h2>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleToggleRecording}
              className={`min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                recording
                  ? 'bg-red-500 text-white'
                  : 'bg-[#102A21] border border-emerald-500/25 text-emerald-300'
              }`}
            >
              {recording ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              {recording ? copy.tools.stopRecording : copy.tools.recordVoice}
            </button>

            <label className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#06140F] border border-emerald-500/20 text-xs text-[#ECFDF5] cursor-pointer">
              <span>{copy.tools.uploadAudioVideo}</span>
              <input type="file" accept="audio/*,video/*" onChange={handleAudioFileUpload} className="hidden" />
            </label>

            {audioFileName && (
              <span className="text-xs text-emerald-400 font-mono-tabular">{audioFileName}</span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs text-[#93B8AA] mb-1">
                {copy.tools.transcriptLabel}
              </label>
              <textarea
                value={audioNotes}
                onChange={(e) => setAudioNotes(e.target.value)}
                rows={4}
                placeholder={copy.tools.transcriptPlaceholder}
                className="w-full rounded-xl bg-[#06140F] border border-emerald-500/20 p-3 text-sm text-[#ECFDF5]"
              />
            </div>
            <SelectDropdown<ContentLanguage>
              label={copy.tools.language}
              value={subLanguage}
              onChange={(val) => setSubLanguage(val)}
              options={[
                { value: 'Bengali', label: 'বাংলা (Bengali)' },
                { value: 'English', label: 'English' },
                { value: 'Bengali+English', label: 'বাংলা + English' },
                { value: 'Hindi', label: 'हिन्दी (Hindi)' },
                { value: 'Urdu', label: 'اردو (Urdu)' },
                { value: 'Nepali', label: 'नेपाली (Nepali)' },
              ]}
            />
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => handleAnalyzeAudio(activeTool)}
            className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#E5B84B] hover:bg-[#ecc563] disabled:opacity-60 text-[#06140F] font-semibold text-sm cursor-pointer"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            {activeTool === 'voice-to-scene'
              ? copy.tools.convertVoiceToScenes
              : copy.tools.generateSrt}
          </button>

          {generatedSrt && activeTool === 'video-to-subtitles' && (
            <div className="rounded-xl bg-[#06140F] border border-emerald-500/20 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-emerald-300">{copy.tools.generatedSrtLabel}</span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(generatedSrt);
                      setCopiedSrt(true);
                      setTimeout(() => setCopiedSrt(false), 1500);
                    }}
                    className="inline-flex items-center gap-1 text-xs text-emerald-400 cursor-pointer"
                  >
                    {copiedSrt ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copy.tools.copySrt}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const blob = new Blob([generatedSrt], { type: 'application/x-subrip' });
                      void saveExportedFileToDevice({
                        blob,
                        fileName: `bornomotion_${Date.now()}.srt`,
                        mimeType: 'application/x-subrip',
                      });
                    }}
                    className="inline-flex items-center gap-1 text-xs text-[#E5B84B] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {copy.mobile.saveToDeviceBtn}
                  </button>
                </div>
              </div>
              <pre className="text-xs font-mono-tabular text-[#ECFDF5] whitespace-pre-wrap max-h-60 overflow-y-auto">
                {generatedSrt}
              </pre>
            </div>
          )}
        </div>
      )}

      {activeTool === 'talking-footage' && (
        <div className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 sm:p-6 space-y-5">
          <h2 className="text-base font-semibold text-[#ECFDF5]">{copy.tools.talkingFootage}</h2>
          <p className="text-xs text-[#93B8AA]">
            {copy.tools.talkingDesc}
          </p>

          <input
            type="file"
            accept="video/*"
            onChange={handleTalkingFootageUpload}
            className="block w-full text-xs text-[#93B8AA] file:me-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:bg-emerald-500/20 file:text-emerald-300 file:font-semibold"
          />

          {talkingMediaUrl && (
            <video src={talkingMediaUrl} controls className="w-full max-h-64 rounded-xl bg-black" />
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#93B8AA] mb-1">{copy.tools.lowerThirdLabel}</label>
              <input
                type="text"
                value={talkingLowerThird}
                onChange={(e) => setTalkingLowerThird(e.target.value)}
                className="w-full min-h-[40px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#93B8AA] mb-1">{copy.tools.captionOverlayLabel}</label>
              <input
                type="text"
                value={talkingCaption}
                onChange={(e) => setTalkingCaption(e.target.value)}
                className="w-full min-h-[40px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5]"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleCreateTalkingProject}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-semibold text-sm cursor-pointer"
          >
            {copy.tools.openOverlayPreview}
          </button>
        </div>
      )}
    </div>
  );
};
