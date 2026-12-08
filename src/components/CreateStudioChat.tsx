import React, { useEffect, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronDown,
  Code2,
  FileArchive,
  GitBranch,
  Globe,
  History,
  LayoutGrid,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Upload,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import type {
  AgentErrorDiagnostics,
  AgentTaskPlan,
  ConversationSummary,
  ProjectFile,
  ProjectTemplate,
  UILanguage,
} from '../types/bornomotion';
import { t } from '../i18n/translations';
import {
  ensureMicPermissionOnDemand,
  extractReadableTextFromPdfBytes,
  isNativeAndroid,
  pickStudioFilesViaNativeSaf,
  resolveApiUrl,
} from '../utils/androidBridge';
import { extractBornoSceneJsonAttempt, mergePastedText } from '../utils/bornoCatalog';
import { AgentErrorBanner } from './ui/AgentErrorBanner';
import { CopyBtn, PasteBtn } from './ui/CopyPasteButtons';
import { SecretInput } from './ui/SecretInput';
import type { StudioStageStatusItem } from './LiveVideoPreviewPlayer';

export interface StudioChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  intent?: 'chat' | 'plan' | 'create' | 'edit';
  stages?: StudioStageStatusItem[];
  suggestedVideoPrompt?: string;
  plan?: AgentTaskPlan;
  planAccepted?: boolean;
  diffSummary?: string;
  voiceAudioUrl?: string;
  error?: string | null;
  diagnostics?: AgentErrorDiagnostics | null;
  retryPrompt?: string;
}

export interface CodeImportProps {
  importTab: 'paste' | 'files' | 'github' | 'url';
  setImportTab: (tab: 'paste' | 'files' | 'github' | 'url') => void;
  projectName: string;
  setProjectName: (val: string) => void;
  rawCode: string;
  setRawCode: (val: string) => void;
  uploadedFiles: ProjectFile[];
  setUploadedFiles: (files: ProjectFile[]) => void;
  githubUrl: string;
  setGithubUrl: (val: string) => void;
  githubBranch: string;
  setGithubBranch: (val: string) => void;
  githubSubpath: string;
  setGithubSubpath: (val: string) => void;
  githubToken: string;
  setGithubToken: (val: string) => void;
  sourceUrl: string;
  setSourceUrl: (val: string) => void;
  codeLoading: boolean;
  codeError: string | null;
  setCodeError: (err: string | null) => void;
  failedBundleInfo: {
    files: ProjectFile[];
    entryFile: string;
    diagnostics: string;
  } | null;
  onRunCodeImport: () => void;
  onManualAiRepair: () => void;
}

interface CreateStudioChatProps {
  lang: UILanguage;
  leftTab: 'chat' | 'templates' | 'code';
  setLeftTab: (tab: 'chat' | 'templates' | 'code') => void;
  messages: StudioChatMessage[];
  composerText: string;
  setComposerText: (val: string) => void;
  isGenerating: boolean;
  aiVoiceReplyEnabled: boolean;
  setAiVoiceReplyEnabled: (val: boolean) => void;
  speakingMessageId: string | null;
  onToggleSpeakMessage: (msg: StudioChatMessage) => void;
  onSendMessage: (overrideText?: string, forceIntent?: 'chat' | 'create' | 'edit') => void;
  /**
   * Push-to-talk voice turn (Unified Agent): when provided, the MediaRecorder
   * fallback sends the recorded clip straight to /api/agent/chat as a voice
   * turn instead of transcribing it into the composer. When absent, the old
   * transcribe-into-composer behaviour is kept.
   */
  onSendVoiceClip?: (mimeType: string, base64: string) => Promise<void> | void;
  onCancelGeneration: () => void;
  onResetChat: () => void;
  /**
   * Studio chat memory — past conversations of this device (server-side,
   * newest first). Absent while the list is still loading or unavailable;
   * the chat works the same without it.
   */
  conversations?: ConversationSummary[];
  /** Id of the conversation currently open in the chat. */
  currentConversationId?: string | null;
  /** Reopen a past conversation in this chat (restores its messages). */
  onSelectConversation?: (id: string) => void;
  conversationsLoading?: boolean;
  onConfirmPlan: (msgId: string, plan: AgentTaskPlan) => void;
  onRejectPlan: (msgId: string) => void;
  /** Plan currently being confirmed — its confirm button is disabled. */
  confirmingPlanMsgId?: string | null;
  templates: ProjectTemplate[];
  onSelectTemplate: (tpl: ProjectTemplate) => void;
  onNavigateSettings?: () => void;
  speechLocale: string;
  codeImport: CodeImportProps;
}

const SAMPLE_HTML_SNIPPET = `<!DOCTYPE html>
<html lang="bn">
<head>
<style>
  body { margin: 0; height: 100vh; display: grid; place-items: center; background: radial-gradient(circle at 30% 30%, #0E3A2B, #05120D); color: #ECFDF5; font-family: 'Noto Sans Bengali', sans-serif; overflow: hidden; }
  .card { text-align: center; animation: floatIn 1.4s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
  h1 { font-size: clamp(32px, 6vw, 72px); margin: 0; color: #E5B84B; }
  p { font-size: 22px; color: #A7F3D0; margin-top: 12px; }
  @keyframes floatIn { from { opacity: 0; transform: translateY(30px) scale(0.94); } to { opacity: 1; transform: translateY(0) scale(1); } }
</style>
</head>
<body>
  <div class="card">
    <h1>বর্ণমোশন স্টুডিও</h1>
    <p>কোনো প্রম্পট ছাড়াই সরাসরি কোড থেকে ভিডিও প্রিভিউ</p>
  </div>
</body>
</html>`;

const SAMPLE_REMOTION_SNIPPET = `import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate, spring } from 'remotion';

export const VideoConfig = { id: 'QuickDemo', width: 1280, height: 720, fps: 30, durationInFrames: 150 };

export default function QuickDemo() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame, fps, config: { damping: 12 } });
  const x = interpolate(frame, [0, 150], [-40, 40]);

  return (
    <AbsoluteFill style={{ background: '#06140F', color: '#ECFDF5', justifyContent: 'center', alignItems: 'center', fontFamily: "'Noto Sans Bengali', sans-serif" }}>
      <div style={{ transform: \`scale(\${pop}) translateX(\${x}px)\`, textAlign: 'center' }}>
        <div style={{ color: '#E5B84B', fontSize: 20, letterSpacing: 3 }}>REMOTION SANDBOX</div>
        <h1 style={{ fontSize: 62, margin: '12px 0' }}>স্বাধীন কোড অ্যানিমেশন</h1>
        <div style={{ color: '#34D399', fontSize: 24 }}>Frame {frame} / 150</div>
      </div>
    </AbsoluteFill>
  );
}`;

const WAVEFORM_BARS = [14, 24, 18, 30, 22, 28, 16, 26, 20, 32, 18, 24, 15, 22, 17];

export const CreateStudioChat: React.FC<CreateStudioChatProps> = ({
  lang,
  leftTab,
  setLeftTab,
  messages,
  composerText,
  setComposerText,
  isGenerating,
  aiVoiceReplyEnabled,
  setAiVoiceReplyEnabled,
  speakingMessageId,
  onToggleSpeakMessage,
  onSendMessage,
  onSendVoiceClip,
  onCancelGeneration,
  onResetChat,
  conversations,
  currentConversationId,
  onSelectConversation,
  conversationsLoading,
  onConfirmPlan,
  onRejectPlan,
  confirmingPlanMsgId,
  templates,
  onSelectTemplate,
  onNavigateSettings,
  speechLocale,
  codeImport,
}) => {
  const isBn = lang === 'bn';
  const copy = t(lang);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const rawCodeTextareaRef = useRef<HTMLTextAreaElement>(null);
  // Bengali IME (e.g. Gboard) composes one syllable across several key events.
  // A plain controlled textarea lets React write the intermediate value back
  // into the DOM mid-composition, which cancels the composition and throws the
  // just-typed text away — typing looks like it auto-erases. While composing,
  // leave the DOM alone; commit the text once composition ends.
  const composerComposingRef = useRef(false);
  // Same guard for the Code tab: a paste on Android/Gboard can sit inside an
  // unfinished composition — the text shows in the DOM but React state never
  // commits, so the run button stays disabled forever (and no paste-validation
  // line appears). The code textarea therefore also commits pastes immediately.
  const rawCodeComposingRef = useRef(false);
  const projectNameComposingRef = useRef(false);

  const [listening, setListening] = useState(false);
  const [micNote, setMicNote] = useState<string | null>(null);
  // Studio chat memory: past-conversations list, collapsed by default.
  const [showPastConversations, setShowPastConversations] = useState(false);
  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, isGenerating]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop?.();
      } catch {
        // ignore
      }
      try {
        mediaRecorderRef.current?.stop?.();
      } catch {
        // ignore
      }
    };
  }, []);

  const handleToggleMic = async () => {
    setMicNote(null);
    if (listening) {
      try {
        recognitionRef.current?.stop?.();
      } catch {
        // ignore
      }
      try {
        mediaRecorderRef.current?.stop?.();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }

    const granted = await ensureMicPermissionOnDemand();
    if (!granted) {
      setMicNote(copy.tools.micDenied);
      return;
    }

    const SpeechRecCtor =
      (window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: any }).webkitSpeechRecognition;

    if (SpeechRecCtor) {
      try {
        const rec = new SpeechRecCtor();
        rec.lang = speechLocale || 'bn-BD';
        rec.interimResults = true;
        rec.continuous = false;
        const baseText = composerText.trim();

        rec.onresult = (event: any) => {
          let transcript = '';
          for (let i = 0; i < event.results.length; i++) {
            transcript += event.results[i][0].transcript;
          }
          const combined = baseText ? `${baseText} ${transcript.trim()}` : transcript.trim();
          setComposerText(combined);
        };
        rec.onerror = () => {
          setListening(false);
        };
        rec.onend = () => {
          setListening(false);
        };
        recognitionRef.current = rec;
        rec.start();
        setListening(true);
        return;
      } catch {
        // Fall through to MediaRecorder audio transcription fallback
      }
    }

    // Fallback: record audio clip & transcribe via backend /api/agent/audio-analyze
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        setListening(false);
        const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
        if (blob.size < 100) return;
        setMicNote(isBn ? 'ভয়েস রূপান্তর হচ্ছে...' : 'Transcribing voice...');
        const reader = new FileReader();
        reader.onload = async () => {
          try {
            const b64 = String(reader.result || '').split(',')[1] || '';
            // Unified Agent voice turn: send the clip straight to
            // /api/agent/chat (record-then-send) when the parent wires it.
            if (onSendVoiceClip) {
              await onSendVoiceClip(blob.type || 'audio/webm', b64);
              return;
            }
            const res = await fetch(resolveApiUrl('/api/agent/audio-analyze'), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                mode: 'voice-to-scene',
                audioBase64: { mimeType: blob.type || 'audio/webm', data: b64 },
                language: isBn ? 'Bengali' : 'English',
              }),
            });
            const data = await res.json();
            if (res.ok && Array.isArray(data.scenes) && data.scenes.length > 0) {
              const spoken = data.scenes
                .map((s: { narration?: string }) => s.narration)
                .filter(Boolean)
                .join(' ');
              if (spoken) {
                setComposerText(composerText.trim() ? `${composerText.trim()} ${spoken}` : spoken);
              }
            }
          } catch {
            setMicNote(isBn ? 'ভয়েস পড়া যায়নি।' : 'Could not transcribe voice.');
          } finally {
            setMicNote(null);
          }
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      setMicNote(copy.tools.micDenied);
      setListening(false);
    }
  };

  const inferLang = (name: string): ProjectFile['language'] => {
    const l = name.toLowerCase();
    if (l.endsWith('.tsx')) return 'tsx';
    if (l.endsWith('.jsx')) return 'jsx';
    if (l.endsWith('.ts')) return 'typescript';
    if (l.endsWith('.js') || l.endsWith('.mjs')) return 'javascript';
    if (l.endsWith('.html') || l.endsWith('.htm')) return 'html';
    if (l.endsWith('.css')) return 'css';
    if (l.endsWith('.json')) return 'json';
    if (l.endsWith('.svg')) return 'svg';
    if (l.endsWith('.srt')) return 'srt';
    if (l.endsWith('.md') || l.endsWith('.txt')) return 'markdown';
    return 'asset';
  };

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    codeImport.setCodeError(null);
    const collected: ProjectFile[] = [];

    for (const file of Array.from(fileList)) {
      if (file.name.toLowerCase().endsWith('.zip')) {
        const zip = await JSZip.loadAsync(file);
        const entries = Object.values(zip.files).filter((z) => !z.dir);
        for (const entry of entries.slice(0, 60)) {
          if (entry.name.includes('node_modules/') || entry.name.startsWith('__MACOSX')) continue;
          const isText = /\.(tsx|ts|jsx|js|mjs|html|htm|css|json|svg|srt|md|txt)$/i.test(entry.name);
          if (isText) {
            const txt = await entry.async('text');
            collected.push({
              path: entry.name,
              content: txt,
              language: inferLang(entry.name),
              sizeBytes: txt.length,
            });
          } else if (/\.(png|jpe?g|webp|gif|mp3|wav|woff2?)$/i.test(entry.name)) {
            const b64 = await entry.async('base64');
            const ext = entry.name.split('.').pop()?.toLowerCase() || 'octet-stream';
            const mime =
              ext === 'png'
                ? 'image/png'
                : ext === 'jpg' || ext === 'jpeg'
                  ? 'image/jpeg'
                  : ext === 'mp3'
                    ? 'audio/mpeg'
                    : 'application/octet-stream';
            collected.push({
              path: entry.name,
              content: `data:${mime};base64,${b64}`,
              language: 'asset',
              isBinaryDataUrl: true,
              mimeType: mime,
            });
          }
        }
      } else if (file.name.toLowerCase().endsWith('.pdf')) {
        const buf = new Uint8Array(await file.arrayBuffer());
        const extracted = extractReadableTextFromPdfBytes(buf);
        collected.push({
          path: `${file.name}.txt`,
          content: extracted,
          language: 'markdown',
          sizeBytes: extracted.length,
        });
      } else {
        const isText = /\.(tsx|ts|jsx|js|mjs|html|htm|css|json|svg|srt|md|txt)$/i.test(file.name);
        if (isText) {
          const txt = await file.text();
          const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
          collected.push({
            path: rel,
            content: txt,
            language: inferLang(file.name),
            sizeBytes: txt.length,
          });
        } else {
          const dataUrl = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.readAsDataURL(file);
          });
          collected.push({
            path: file.name,
            content: dataUrl,
            language: 'asset',
            isBinaryDataUrl: true,
            mimeType: file.type,
          });
        }
      }
    }
    codeImport.setUploadedFiles(collected);
  };

  const handleNativeAndroidPick = async () => {
    codeImport.setCodeError(null);
    try {
      const picked = await pickStudioFilesViaNativeSaf();
      if (picked && picked.length > 0) {
        codeImport.setUploadedFiles(picked);
      }
    } catch (err) {
      codeImport.setCodeError(err instanceof Error ? err.message : 'ফাইল বাছাই ব্যর্থ হয়েছে।');
    }
  };

  const pasteValidation = React.useMemo(() => {
    if (codeImport.importTab !== 'paste' || !codeImport.rawCode.trim()) return null;
    const attempt = extractBornoSceneJsonAttempt(codeImport.rawCode);
    if (!attempt.isJsonAttempt) return null;
    if (attempt.isSceneJsonAttempt && attempt.parsed && !attempt.errorBn) {
      const parsed = attempt.parsed as Record<string, unknown>;
      const rawScenes = Array.isArray(parsed.scenes)
        ? parsed.scenes
        : Array.isArray((parsed.project as Record<string, unknown> | undefined)?.scenes)
          ? ((parsed.project as Record<string, unknown>).scenes as unknown[])
          : [];
      const totalSec = rawScenes.reduce((acc: number, s) => {
        const sc = (s || {}) as Record<string, unknown>;
        const d = Number(sc.durationSec ?? sc.duration_sec ?? sc.duration ?? 0);
        return acc + (Number.isFinite(d) && d > 0 ? d : 0);
      }, 0);
      return {
        ok: true as const,
        text: `✓ ${rawScenes.length} টি দৃশ্য${totalSec > 0 ? `, ${totalSec} সেকেন্ড` : ''}`,
      };
    }
    if (attempt.errorBn) return { ok: false as const, text: attempt.errorBn };
    return null;
  }, [codeImport.rawCode, codeImport.importTab]);

  const isCodeRunDisabled =
    codeImport.codeLoading ||
    (codeImport.importTab === 'paste' && !codeImport.rawCode.trim()) ||
    (codeImport.importTab === 'files' && codeImport.uploadedFiles.length === 0) ||
    (codeImport.importTab === 'github' && !codeImport.githubUrl.trim()) ||
    (codeImport.importTab === 'url' && !codeImport.sourceUrl.trim());

  const starterChips = isBn
    ? [
        'একটা মজার বিড়াল ও ছেলের ৩০ সেকেন্ডের কমেডি ভিডিও বানাও',
        'ইসলামিক অনুপ্রেরণামূলক বাণী নিয়ে শান্ত ভিডিও তৈরি করো',
        'বাংলাদেশের প্রযুক্তির অগ্রগতি নিয়ে ডকুমেন্টারি আইডিয়া দাও',
      ]
    : [
        'Make a 30s funny comedy video about a boy and a cat',
        'Create a calm motivational quote reel with captions',
        'Brainstorm 3 engaging YouTube Shorts video ideas',
      ];

  return (
    <section
      aria-label="AI Chat Studio"
      className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 flex flex-col overflow-hidden h-full"
    >
      {/* Mode Switcher Bar inside Chat Panel */}
      <div className="px-3.5 py-2.5 border-b border-emerald-500/15 flex items-center justify-between gap-2 bg-[#091A14]">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#06140F] border border-emerald-500/10 flex-1 min-w-0">
          <button
            type="button"
            onClick={() => setLeftTab('chat')}
            className={`min-h-[38px] flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              leftTab === 'chat'
                ? 'bg-emerald-500 text-[#04120C] font-semibold'
                : 'text-[#93B8AA] hover:text-[#ECFDF5]'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{isBn ? 'AI চ্যাট' : 'Chat with AI'}</span>
          </button>
          <button
            type="button"
            onClick={() => setLeftTab('templates')}
            className={`min-h-[38px] flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              leftTab === 'templates'
                ? 'bg-emerald-500 text-[#04120C] font-semibold'
                : 'text-[#93B8AA] hover:text-[#ECFDF5]'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{isBn ? 'টেমপ্লেট' : 'Quick Templates'}</span>
          </button>
          <button
            type="button"
            onClick={() => setLeftTab('code')}
            className={`min-h-[38px] flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              leftTab === 'code'
                ? 'bg-emerald-500 text-[#04120C] font-semibold'
                : 'text-[#93B8AA] hover:text-[#ECFDF5]'
            }`}
          >
            <Code2 className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{isBn ? 'কোড' : 'Code'}</span>
          </button>
        </div>

        {leftTab === 'chat' && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setAiVoiceReplyEnabled(!aiVoiceReplyEnabled)}
              aria-label={isBn ? 'AI ভয়েস উত্তর চালু/বন্ধ' : 'Toggle AI voice replies'}
              title={
                aiVoiceReplyEnabled
                  ? isBn
                    ? 'AI ভয়েস উত্তর চালু'
                    : 'AI Voice Reply On'
                  : isBn
                    ? 'AI ভয়েস উত্তর বন্ধ'
                    : 'AI Voice Reply Off'
              }
              className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                aiVoiceReplyEnabled
                  ? 'bg-[#102A21] border-[#E5B84B]/45 text-[#E5B84B]'
                  : 'bg-[#06140F] border-emerald-500/15 text-[#7FA697] hover:text-[#ECFDF5]'
              }`}
            >
              {aiVoiceReplyEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            {messages.length > 1 && (
              <button
                type="button"
                onClick={onResetChat}
                aria-label={isBn ? 'নতুন চ্যাট' : 'New chat'}
                title={isBn ? 'নতুন চ্যাট' : 'New chat'}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-[#06140F] border border-emerald-500/15 text-[#7FA697] hover:text-[#ECFDF5] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* TAB 1: CONVERSATIONAL AI CHAT */}
      {leftTab === 'chat' && (
        <div className="flex-1 flex flex-col min-h-[300px] sm:min-h-[480px]">
          {/* Studio chat memory: reopen a past conversation */}
          {conversations && conversations.length > 0 && onSelectConversation && (
            <div className="px-2.5 sm:px-4 pt-2.5">
              <button
                type="button"
                onClick={() => setShowPastConversations((v) => !v)}
                className="w-full flex items-center gap-2 rounded-xl bg-[#06140F] border border-emerald-500/15 px-3 py-2 text-xs text-[#93B8AA] hover:text-[#ECFDF5] cursor-pointer"
              >
                <History className="w-3.5 h-3.5 shrink-0" />
                <span className="flex-1 text-left truncate">
                  {isBn ? 'আগের কথোপকথন' : 'Past conversations'} ({conversations.length})
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                    showPastConversations ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {showPastConversations && (
                <div className="mt-2 space-y-1.5 max-h-[180px] overflow-y-auto">
                  {conversationsLoading && (
                    <p className="px-1 py-1 text-xs text-[#93B8AA]">
                      {isBn ? 'লোড হচ্ছে...' : 'Loading...'}
                    </p>
                  )}
                  {conversations.map((c) => {
                    const isCurrent = c.id === currentConversationId;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          onSelectConversation(c.id);
                          setShowPastConversations(false);
                        }}
                        className={`w-full text-left rounded-xl border px-3 py-2 cursor-pointer ${
                          isCurrent
                            ? 'bg-[#102A21] border-[#E5B84B]/45'
                            : 'bg-[#06140F] border-emerald-500/15 hover:border-emerald-500/30'
                        }`}
                      >
                        <span className="block text-xs font-medium text-[#ECFDF5] truncate">
                          {c.title}
                        </span>
                        <span className="block text-[11px] text-[#93B8AA] truncate">
                          {c.lastSnippet}
                          {c.messageCount > 0
                            ? ` · ${c.messageCount} ${isBn ? 'বার্তা' : 'msgs'}`
                            : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
          <div className="flex-1 overflow-y-auto p-2.5 sm:p-4 space-y-3 sm:space-y-4 max-h-[310px] sm:max-h-[440px] lg:max-h-[480px]">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              const isSpeaking = speakingMessageId === msg.id;
              return (
                <div
                  key={msg.id}
                  className={`flex items-start gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  {!isUser && (
                    <div className="w-8 h-8 rounded-xl bg-[#102A21] border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                      <Bot className="w-4 h-4" />
                    </div>
                  )}

                  <div
                    className={`max-w-[86%] space-y-2.5 ${
                      isUser ? 'items-end flex flex-col' : 'items-start flex flex-col'
                    }`}
                  >
                    <div
                      className={`rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                        isUser
                          ? 'bg-emerald-600/25 border border-emerald-400/35 text-[#ECFDF5]'
                          : 'bg-[#102A21] border border-emerald-500/15 text-[#ECFDF5]'
                      }`}
                    >
                      {msg.text}
                    </div>

                    {/* Real Stage Progress inside Conversation */}
                    {!isUser && msg.stages && msg.stages.length > 0 && (
                      <div className="w-full rounded-xl bg-[#06140F] border border-emerald-500/15 p-3 space-y-1.5">
                        {msg.stages.map((st) => (
                          <div key={st.stage} className="flex items-center gap-2 text-xs">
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
                                    : 'text-[#7FA697]'
                              }
                            >
                              {isBn ? st.labelBn : st.labelEn}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Optional AI Voice Response Bar */}
                    {!isUser && msg.text && !msg.error && msg.id !== 'msg-welcome' && (
                      <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[#06140F] border border-emerald-500/20">
                        <button
                          type="button"
                          onClick={() => onToggleSpeakMessage(msg)}
                          className="w-7 h-7 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 flex items-center justify-center cursor-pointer"
                          aria-label={isSpeaking ? 'Stop AI voice' : 'Play AI voice'}
                        >
                          {isSpeaking ? (
                            <Pause className="w-3.5 h-3.5" />
                          ) : (
                            <Play className="w-3.5 h-3.5 fill-current" />
                          )}
                        </button>
                        <div className="flex items-center gap-0.5 h-5" aria-hidden="true">
                          {WAVEFORM_BARS.map((h, i) => (
                            <span
                              key={i}
                              className={`w-0.5 rounded-full transition-colors ${
                                isSpeaking ? 'bg-[#E5B84B]' : 'bg-emerald-500/45'
                              }`}
                              style={{ height: `${Math.max(4, Math.round(h * 0.55))}px` }}
                            />
                          ))}
                        </div>
                        <span className="text-[11px] text-[#93B8AA]">
                          {isSpeaking
                            ? isBn
                              ? 'শোনা যাচ্ছে'
                              : 'Speaking'
                            : isBn
                              ? 'ভয়েসে শুনুন'
                              : 'Listen'}
                        </span>
                      </div>
                    )}

                    {/* Brainstorm -> One-tap Video Creation */}
                    {!isUser && msg.suggestedVideoPrompt && (
                      <button
                        type="button"
                        disabled={isGenerating}
                        onClick={() => onSendMessage(msg.suggestedVideoPrompt, 'create')}
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E5B84B]/15 hover:bg-[#E5B84B]/25 border border-[#E5B84B]/40 text-xs font-medium text-[#FDE68A] cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#E5B84B]" />
                        <span>
                          {isBn ? 'এই আইডিয়া দিয়ে ভিডিও তৈরি করুন' : 'Create Video from Idea'}
                        </span>
                      </button>
                    )}

                    {/* Plan-First Confirmation inside Conversation */}
                    {!isUser && msg.plan && !msg.planAccepted && (
                      <div className="w-full rounded-xl bg-[#06140F] border border-[#E5B84B]/30 p-3 space-y-2.5 text-xs">
                        <div className="font-semibold text-[#E5B84B]">
                          {copy.create.planTitle} · {msg.plan.proposedScenes.length}{' '}
                          {isBn ? 'দৃশ্য' : 'scenes'} · {msg.plan.estimatedDurationSec}s ·{' '}
                          {msg.plan.aspectRatio}
                        </div>
                        <div className="space-y-1 max-h-36 overflow-y-auto">
                          {msg.plan.proposedScenes.map((sc, idx) => (
                            <div
                              key={sc.id}
                              className="flex justify-between gap-2 text-[#93B8AA] py-1 border-b border-emerald-500/10 last:border-b-0"
                            >
                              <span className="truncate text-[#ECFDF5]">
                                {idx + 1}. {sc.title}
                              </span>
                              <span className="font-mono-tabular text-emerald-400 shrink-0">
                                {sc.durationSec}s
                              </span>
                            </div>
                          ))}
                        </div>
                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            disabled={confirmingPlanMsgId === msg.id}
                            onClick={() => onConfirmPlan(msg.id, msg.plan!)}
                            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-semibold cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{copy.create.confirmCreateBtn}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onRejectPlan(msg.id)}
                            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#102A21] border border-emerald-500/20 text-[#93B8AA] hover:text-[#ECFDF5] cursor-pointer"
                          >
                            {isBn ? 'বাতিল' : 'Dismiss'}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Error details + Retry */}
                    {!isUser && (msg.error || msg.diagnostics) && (
                      <div className="w-full space-y-2">
                        <AgentErrorBanner
                          message={msg.error}
                          diagnostics={msg.diagnostics}
                          onNavigateSettings={onNavigateSettings}
                        />
                        {msg.retryPrompt && (
                          <button
                            type="button"
                            disabled={isGenerating}
                            onClick={() => onSendMessage(msg.retryPrompt)}
                            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg bg-[#E5B84B] text-[#06140F] font-semibold text-xs cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            {isBn ? 'আবার চেষ্টা করুন' : 'Retry'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {messages.length <= 1 && (
              <div className="pt-2 space-y-2">
                <p className="text-[11px] text-[#93B8AA]">
                  {isBn ? 'দ্রুত শুরু করার উদাহরণ:' : 'Try asking:'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {starterChips.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => onSendMessage(chip)}
                      className="min-h-[36px] text-start px-3 py-1.5 rounded-xl bg-[#06140F] hover:bg-[#102A21] border border-emerald-500/20 text-xs text-emerald-200 transition-colors cursor-pointer"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Always-Responsive Chat Composer */}
          <div className="p-3 sm:p-3.5 border-t border-emerald-500/15 bg-[#091A14] space-y-2">
            {micNote && (
              <div className="text-[11px] text-[#FDE68A] px-1">{micNote}</div>
            )}

            <div className="flex items-end gap-2 rounded-2xl bg-[#06140F] border border-emerald-500/20 focus-within:border-emerald-400/60 p-1.5">
              <button
                type="button"
                onClick={() => void handleToggleMic()}
                aria-label={listening ? 'Stop voice input' : 'Start voice input'}
                className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                  listening
                    ? 'bg-red-500 text-white animate-pulse'
                    : 'bg-[#102A21] hover:bg-[#16382C] text-emerald-300'
                }`}
                title={isBn ? 'ভয়েসে বলুন' : 'Voice input'}
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>

              <textarea
                value={composerText}
                onCompositionStart={() => {
                  composerComposingRef.current = true;
                }}
                onCompositionEnd={(e) => {
                  composerComposingRef.current = false;
                  setComposerText(e.currentTarget.value);
                }}
                onChange={(e) => {
                  if (!composerComposingRef.current) setComposerText(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    if (composerText.trim()) {
                      onSendMessage();
                    }
                  }
                }}
                rows={1}
                placeholder={
                  isBn
                    ? 'আপনার নির্দেশ বা প্রশ্ন লিখুন...'
                    : 'Describe your video or ask for ideas...'
                }
                className="flex-1 min-h-[44px] max-h-28 bg-transparent py-2.5 px-1.5 text-sm text-[#ECFDF5] placeholder:text-[#63887A] focus:outline-none resize-none"
              />

              {isGenerating && (
                <button
                  type="button"
                  onClick={onCancelGeneration}
                  aria-label="Cancel active generation"
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-red-500/20 hover:bg-red-500/30 border border-red-500/35 text-red-200 flex items-center justify-center shrink-0 cursor-pointer"
                  title={isBn ? 'চলমান কাজ থামান' : 'Stop generation'}
                >
                  <Square className="w-4 h-4 fill-current" />
                </button>
              )}

              <button
                type="button"
                disabled={!composerText.trim()}
                onClick={() => onSendMessage()}
                aria-label={isBn ? 'পাঠান' : 'Send message'}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-[#04120C] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>

            <p className="text-[11px] text-center text-[#7FA697]">
              {isBn
                ? 'আপনি চাইলে ভয়েসেও কথা বলতে পারেন · চ্যাট চলাকালীন প্রিভিউ বন্ধ হবে না'
                : 'Voice input supported · Chat stays responsive during background generation'}
            </p>
          </div>
        </div>
      )}

      {/* TAB 2: QUICK TEMPLATES */}
      {leftTab === 'templates' && (
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3 max-h-[540px]">
          <p className="text-xs text-[#93B8AA]">
            {isBn
              ? 'যেকোনো একটি টেমপ্লেট বেছে নিলেই ডানপাশের লাইভ প্রিভিউয়ে চালু হবে।'
              : 'Pick any built-in template to load it directly into Live Preview.'}
          </p>
          <div className="grid grid-cols-1 gap-2.5">
            {templates.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => onSelectTemplate(tpl)}
                className="text-start rounded-xl bg-[#06140F] hover:bg-[#102A21] border border-emerald-500/15 hover:border-emerald-400/40 p-3.5 transition-colors cursor-pointer space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#ECFDF5]">
                    {isBn ? tpl.nameBn : tpl.name}
                  </span>
                  <span className="text-xs font-mono-tabular text-emerald-400 shrink-0">
                    {tpl.aspectRatio} · {tpl.theme}
                  </span>
                </div>
                <p className="text-xs text-[#93B8AA] line-clamp-2">
                  {isBn ? tpl.descriptionBn : tpl.description}
                </p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: CODE IMPORT (Full existing functionality preserved) */}
      {leftTab === 'code' && (
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3.5 max-h-[560px]">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#06140F] border border-emerald-500/10">
            {[
              { id: 'paste', label: copy.create.tabPaste, icon: Code2 },
              { id: 'files', label: copy.create.tabFiles, icon: FileArchive },
              { id: 'github', label: copy.create.tabGithub, icon: GitBranch },
              { id: 'url', label: copy.create.tabUrl, icon: Globe },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    codeImport.setImportTab(tab.id as typeof codeImport.importTab);
                    codeImport.setCodeError(null);
                  }}
                  className={`min-h-[38px] flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    codeImport.importTab === tab.id
                      ? 'bg-[#102A21] text-emerald-300 border border-emerald-500/30'
                      : 'text-[#93B8AA] hover:text-[#ECFDF5]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <input
            type="text"
            value={codeImport.projectName}
            onCompositionStart={() => {
              projectNameComposingRef.current = true;
            }}
            onCompositionEnd={(e) => {
              projectNameComposingRef.current = false;
              codeImport.setProjectName(e.currentTarget.value);
            }}
            onChange={(e) => {
              if (!projectNameComposingRef.current) codeImport.setProjectName(e.target.value);
            }}
            placeholder={copy.create.projectNamePlaceholder}
            className="w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5] focus:border-emerald-400 focus:outline-none"
          />

          {codeImport.importTab === 'paste' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      codeImport.setRawCode(SAMPLE_HTML_SNIPPET);
                      codeImport.setCodeError(null);
                    }}
                    className="text-emerald-400 hover:underline cursor-pointer"
                  >
                    {copy.create.sampleHtml}
                  </button>
                  <span className="text-[#4B6E61]">·</span>
                  <button
                    type="button"
                    onClick={() => {
                      codeImport.setRawCode(SAMPLE_REMOTION_SNIPPET);
                      codeImport.setCodeError(null);
                    }}
                    className="text-[#E5B84B] hover:underline cursor-pointer"
                  >
                    {copy.create.sampleRemotion}
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  <PasteBtn
                    onText={(text) => {
                      codeImport.setRawCode(text);
                      codeImport.setCodeError(null);
                    }}
                  />
                  <CopyBtn value={codeImport.rawCode} />
                </div>
              </div>

              <textarea
                ref={rawCodeTextareaRef}
                value={codeImport.rawCode}
                onCompositionStart={() => {
                  rawCodeComposingRef.current = true;
                }}
                onCompositionEnd={(e) => {
                  rawCodeComposingRef.current = false;
                  codeImport.setRawCode(e.currentTarget.value);
                  if (codeImport.codeError) codeImport.setCodeError(null);
                }}
                onPaste={(e) => {
                  // Commit the paste right away: on Android/Gboard a paste can
                  // land inside an unfinished composition, so React state would
                  // never see it and the run button would stay disabled. Take
                  // over the insertion so the committed text is exactly what
                  // was pasted, even if composition events misbehave. If the
                  // clipboard has no text, let the native paste proceed — the
                  // onChange 'insertFromPaste' path below still commits it.
                  const pasted = e.clipboardData?.getData('text') ?? '';
                  if (!pasted) return;
                  e.preventDefault();
                  const el = e.currentTarget;
                  const merged = mergePastedText(
                    el.value,
                    el.selectionStart ?? el.value.length,
                    el.selectionEnd ?? el.value.length,
                    pasted,
                  );
                  codeImport.setRawCode(merged);
                  if (codeImport.codeError) codeImport.setCodeError(null);
                  const caret = (el.selectionStart ?? el.value.length) + pasted.length;
                  requestAnimationFrame(() => {
                    try {
                      el.setSelectionRange(caret, caret);
                    } catch {
                      // ignore (element may have unmounted)
                    }
                  });
                }}
                onChange={(e) => {
                  // A paste driven by the IME (Gboard long-press paste) arrives
                  // as an input event with inputType 'insertFromPaste' and may
                  // never fire a clipboard paste event — commit it immediately
                  // even mid-composition, so the text can never be lost.
                  if ((e.nativeEvent as InputEvent).inputType === 'insertFromPaste') {
                    codeImport.setRawCode(e.target.value);
                    if (codeImport.codeError) codeImport.setCodeError(null);
                    return;
                  }
                  if (!rawCodeComposingRef.current) {
                    codeImport.setRawCode(e.target.value);
                    if (codeImport.codeError) codeImport.setCodeError(null);
                  }
                }}
                rows={7}
                placeholder={copy.create.pastePlaceholder}
                className="w-full rounded-xl bg-[#06140F] border border-emerald-500/20 focus:border-emerald-400 focus:outline-none p-3 text-xs font-mono-tabular text-emerald-100 placeholder:text-[#5B7E70]"
              />
              {pasteValidation && (
                <p className={`text-xs ${pasteValidation.ok ? 'text-emerald-300' : 'text-[#FDE68A]'}`}>
                  {pasteValidation.text}
                </p>
              )}
            </div>
          )}

          {codeImport.importTab === 'files' && (
            <div className="space-y-3">
              <div
                onClick={() => {
                  if (isNativeAndroid()) {
                    void handleNativeAndroidPick();
                  } else {
                    fileInputRef.current?.click();
                  }
                }}
                className="rounded-xl border border-dashed border-emerald-500/35 bg-[#06140F] hover:border-emerald-400 p-6 text-center cursor-pointer transition-colors"
              >
                <Upload className="w-7 h-7 text-emerald-400 mx-auto mb-2" />
                <p className="text-xs font-medium text-[#ECFDF5]">
                  {isNativeAndroid() ? copy.mobile.androidImportBtn : copy.create.uploadFilesOrZip}
                </p>
                <p className="mt-1 text-[11px] text-[#93B8AA]">{copy.create.uploadHint}</p>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".zip,.pdf,.txt,.html,.htm,.css,.js,.mjs,.ts,.tsx,.jsx,.json,.svg,.srt,.png,.jpg,.jpeg,.webp,.mp3,.wav"
                  onChange={(e) => void handleFilesSelected(e.target.files)}
                  className="hidden"
                />
              </div>
              {codeImport.uploadedFiles.length > 0 && (
                <div className="rounded-xl bg-[#06140F] border border-emerald-500/15 p-3 max-h-32 overflow-y-auto text-xs font-mono-tabular text-[#93B8AA]">
                  <div className="text-emerald-300 font-semibold mb-1">
                    {codeImport.uploadedFiles.length} {copy.create.filesReady}
                  </div>
                  {codeImport.uploadedFiles.map((f) => (
                    <div key={f.path} className="truncate">
                      {f.path}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {codeImport.importTab === 'github' && (
            <div className="space-y-2.5">
              <input
                type="url"
                value={codeImport.githubUrl}
                onChange={(e) => codeImport.setGithubUrl(e.target.value)}
                placeholder="https://github.com/owner/repository"
                className="w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5]"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={codeImport.githubBranch}
                  onChange={(e) => codeImport.setGithubBranch(e.target.value)}
                  placeholder="main"
                  className="w-full min-h-[40px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
                />
                <input
                  type="text"
                  value={codeImport.githubSubpath}
                  onChange={(e) => codeImport.setGithubSubpath(e.target.value)}
                  placeholder="src/video"
                  className="w-full min-h-[40px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
                />
              </div>
              <SecretInput
                label={copy.create.githubTokenLabel}
                value={codeImport.githubToken}
                onChange={(e) => codeImport.setGithubToken(e.target.value)}
                placeholder="ghp_..."
                showLabel={copy.settings.showKeyLabel}
                hideLabel={copy.settings.hideKeyLabel}
              />
            </div>
          )}

          {codeImport.importTab === 'url' && (
            <input
              type="url"
              value={codeImport.sourceUrl}
              onChange={(e) => codeImport.setSourceUrl(e.target.value)}
              placeholder="https://example.com/animation.html"
              className="w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5]"
            />
          )}

          {codeImport.codeError && (
            <div className="rounded-xl bg-red-950/40 border border-red-500/30 p-3 space-y-2 text-xs text-red-200">
              <div className="flex items-center gap-1.5 font-semibold text-red-300">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{copy.create.buildErrorTitle}</span>
              </div>
              <pre className="font-mono-tabular whitespace-pre-wrap">{codeImport.codeError}</pre>
              {codeImport.failedBundleInfo && (
                <button
                  type="button"
                  onClick={codeImport.onManualAiRepair}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-100 cursor-pointer"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  {copy.editor.repairWithAi}
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={isCodeRunDisabled}
            onClick={codeImport.onRunCodeImport}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#04120C] font-semibold text-sm cursor-pointer"
          >
            {codeImport.codeLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Play className="w-4 h-4 fill-current" />
            )}
            <span>
              {codeImport.codeLoading ? copy.create.buildingPreview : copy.create.runInstantPreview}
            </span>
          </button>
        </div>
      )}
    </section>
  );
};
