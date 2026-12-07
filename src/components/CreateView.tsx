import React, { useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Code2,
  FileArchive,
  Globe,
  GitBranch,
  Loader2,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Upload,
  Wrench,
} from 'lucide-react';
import type {
  AgentErrorDiagnostics,
  AgentTaskPlan,
  AspectRatio,
  AutoAspectRatio,
  BornoProject,
  BundledPreviewResult,
  ClientLicenseState,
  ContentLanguage,
  DurationPreset,
  MusicSfxMode,
  ProjectFile,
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
import { hasFeaturePermission } from '../utils/licenseClient';
import {
  extractReadableTextFromPdfBytes,
  fetchWithRetry,
  isNativeAndroid,
  pickStudioFilesViaNativeSaf,
  resolveApiUrl,
} from '../utils/androidBridge';
import { SelectDropdown, type SelectOptionItem } from './ui/SelectDropdown';
import { ProviderSelector } from './ui/ProviderSelector';
import { SecretInput } from './ui/SecretInput';
import { AgentErrorBanner } from './ui/AgentErrorBanner';
import { CopyBtn, PasteBtn } from './ui/CopyPasteButtons';
import {
  extractBornoSceneJsonAttempt,
  hydrateBornoSceneProjectIfNeeded,
  normalizeImportedBornoSceneProject,
} from '../utils/bornoCatalog';

interface CreateViewProps {
  lang: UILanguage;
  initialMode: 'code' | 'prompt';
  providers: ProviderConfig[];
  skills?: PublicSkillSummary[];
  primaryProviderId: string;
  autoRepairEnabled: boolean;
  licenseState: ClientLicenseState;
  onProjectCreatedAndPreview: (project: BornoProject, bundle?: BundledPreviewResult) => void;
  onNavigateSettings?: () => void;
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

const DURATIONS: DurationPreset[] = [
  'Auto',
  '15s',
  '30s',
  '45s',
  '60s',
  '90s',
  '2m',
  '3m',
  '5m',
  '10m',
];
const ASPECTS: AutoAspectRatio[] = ['Auto', '9:16', '16:9', '1:1', '4:5'];
const LANGUAGES: ContentLanguage[] = [
  'Auto',
  'Bengali',
  'English',
  'Bengali+English',
  'Hindi',
  'Urdu',
  'Nepali',
];
const VISUAL_STYLES: VisualStylePreset[] = [
  'Auto',
  'Cinematic',
  'Motion Graphics',
  'Documentary',
  '2D/3D Cartoon',
  'Explainer',
  'Typography Storytelling',
  'Stickman Story',
];
const THEMES: ProjectTheme[] = [
  'Auto',
  'Religious',
  'Tech',
  'Motivational',
  'Creative',
  'Emotional',
  'Food',
  'Education',
  'Story',
  'Health',
  'Advertisement',
];
const VOICE_MODES: VoiceSelectionMode[] = ['Auto', 'none', 'elevenlabs', 'cartesia'];
const ASSET_MODES: VisualAssetsMode[] = [
  'Auto',
  'Vector & Kinetic',
  'Gradient & Typography',
  'Character & Scene',
];
const MUSIC_MODES: MusicSfxMode[] = [
  'Auto',
  'ambient-pad',
  'cinematic-drone',
  'calm-strings-pad',
  'nature',
  'rain',
  'ocean',
  'deep-space',
  'soft-hum',
  'none',
];
const SUBTITLE_MODES: SubtitlesMode[] = ['Auto', 'enabled', 'disabled'];
const TRANSITION_MODES: TransitionsMode[] = ['Auto', 'fade', 'slide', 'cut', 'zoom'];

export const CreateView: React.FC<CreateViewProps> = ({
  lang,
  initialMode,
  providers,
  skills = [],
  primaryProviderId,
  autoRepairEnabled,
  licenseState,
  onProjectCreatedAndPreview,
  onNavigateSettings,
}) => {
  const canCodeImport = hasFeaturePermission(licenseState, 'codeImportAutoPreview');
  const canAiStudio = hasFeaturePermission(licenseState, 'aiVideoStudio');
  const copy = t(lang);
  const [mode, setMode] = useState<'code' | 'prompt'>(initialMode);
  const [importTab, setImportTab] = useState<'paste' | 'files' | 'github' | 'url'>('paste');

  // Code Import states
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

  const fileInputRef = useRef<HTMLInputElement>(null);
  const rawCodeTextareaRef = useRef<HTMLTextAreaElement>(null);

  // Prompt-to-Video states (ALL default to Intelligent AUTO)
  const [topic, setTopic] = useState('');
  const [srtNotes, setSrtNotes] = useState('');
  const [duration, setDuration] = useState<DurationPreset>('Auto');
  const [aspectRatio, setAspectRatio] = useState<AutoAspectRatio>('Auto');
  const [visualStyle, setVisualStyle] = useState<VisualStylePreset>('Auto');
  const [contentLanguage, setContentLanguage] = useState<ContentLanguage>('Auto');
  const [theme, setTheme] = useState<ProjectTheme>('Auto');
  const [voiceMode, setVoiceMode] = useState<VoiceSelectionMode>('Auto');
  const [visualAssetsMode, setVisualAssetsMode] = useState<VisualAssetsMode>('Auto');
  const [musicSfxMode, setMusicSfxMode] = useState<MusicSfxMode>('Auto');
  const [subtitlesMode, setSubtitlesMode] = useState<SubtitlesMode>('Auto');
  const [transitionsMode, setTransitionsMode] = useState<TransitionsMode>('Auto');
  const [planFirst, setPlanFirst] = useState(false);
  const [selectedSkillId, setSelectedSkillId] = useState<string>('auto');
  const [fallbackSkills, setFallbackSkills] = useState<PublicSkillSummary[]>([]);
  const [selectedProviderId, setSelectedProviderId] = useState('auto');
  const [showManualOverrides, setShowManualOverrides] = useState(false);
  const [agentBusy, setAgentBusy] = useState(false);
  const [agentError, setAgentError] = useState<string | null>(null);
  const [agentDiagnostics, setAgentDiagnostics] = useState<AgentErrorDiagnostics | null>(null);
  const [activePlan, setActivePlan] = useState<{
    plan: AgentTaskPlan;
    providerId: string;
    modelId: string;
  } | null>(null);

  const availableSkills = skills.length > 0 ? skills : fallbackSkills;
  const selectedSkillObj =
    selectedSkillId === 'auto'
      ? undefined
      : availableSkills.find((s) => s.id === selectedSkillId);

  const manualOverrideCount = useMemo(() => {
    let count = 0;
    if (duration !== 'Auto') count++;
    if (aspectRatio !== 'Auto') count++;
    if (visualStyle !== 'Auto') count++;
    if (contentLanguage !== 'Auto') count++;
    if (theme !== 'Auto') count++;
    if (selectedSkillId !== 'auto') count++;
    if (selectedProviderId !== 'auto') count++;
    if (voiceMode !== 'Auto') count++;
    if (visualAssetsMode !== 'Auto') count++;
    if (musicSfxMode !== 'Auto') count++;
    if (subtitlesMode !== 'Auto') count++;
    if (transitionsMode !== 'Auto') count++;
    return count;
  }, [
    duration,
    aspectRatio,
    visualStyle,
    contentLanguage,
    theme,
    selectedSkillId,
    selectedProviderId,
    voiceMode,
    visualAssetsMode,
    musicSfxMode,
    subtitlesMode,
    transitionsMode,
  ]);

  const restoreAllAuto = () => {
    setDuration('Auto');
    setAspectRatio('Auto');
    setVisualStyle('Auto');
    setContentLanguage('Auto');
    setTheme('Auto');
    setSelectedSkillId('auto');
    setSelectedProviderId('auto');
    setVoiceMode('Auto');
    setVisualAssetsMode('Auto');
    setMusicSfxMode('Auto');
    setSubtitlesMode('Auto');
    setTransitionsMode('Auto');
  };

  const primaryProviderSummary = useMemo(() => {
    const target = providers.find((p) => p.id === primaryProviderId) || providers[0];
    return target ? `${target.name} · ${target.modelId}` : undefined;
  }, [providers, primaryProviderId]);

  // Fix 2: বক্সের নিচে লাইভ যাচাই — বৈধ JSON হলে সবুজ সারাংশ, ভুল হলে হলুদ নোট।
  const pasteValidation = useMemo(() => {
    if (importTab !== 'paste' || !rawCode.trim()) return null;
    const attempt = extractBornoSceneJsonAttempt(rawCode);
    if (!attempt.isJsonAttempt) return null;
    if (attempt.isSceneJsonAttempt && attempt.parsed && !attempt.errorBn) {
      const parsed = attempt.parsed as Record<string, unknown>;
      const rawScenes = Array.isArray(parsed.scenes)
        ? parsed.scenes
        : Array.isArray((parsed.project as Record<string, unknown> | undefined)?.scenes)
          ? ((parsed.project as Record<string, unknown>).scenes as unknown[])
          : [];
      const totalSec = rawScenes.reduce((acc, s) => {
        const sc = (s || {}) as Record<string, unknown>;
        const d = Number(sc.durationSec ?? sc.duration_sec ?? sc.duration ?? 0);
        return acc + (Number.isFinite(d) && d > 0 ? d : 0);
      }, 0);
      const aspect = String(
        parsed.aspect_ratio ??
          parsed.aspectRatio ??
          (parsed.project as Record<string, unknown> | undefined)?.aspect_ratio ??
          (parsed.project as Record<string, unknown> | undefined)?.aspectRatio ??
          '9:16',
      );
      return {
        ok: true as const,
        text: `✓ ${rawScenes.length} টি দৃশ্য${totalSec > 0 ? `, ${totalSec} সেকেন্ড` : ''}, ${aspect}`,
      };
    }
    if (attempt.errorBn) return { ok: false as const, text: attempt.errorBn };
    return null;
  }, [rawCode, importTab]);

  // Fix 2: খালি বক্সে বোতাম বন্ধ — লাল এরর নয়, ধূসর নোট দেখাবে।
  const isRunDisabled =
    codeLoading ||
    (importTab === 'paste' && !rawCode.trim()) ||
    (importTab === 'files' && uploadedFiles.length === 0) ||
    (importTab === 'github' && !githubUrl.trim()) ||
    (importTab === 'url' && !sourceUrl.trim());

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
      .catch(() => {
        // ignore if offline; bootstrap will populate when online
      });
    return () => {
      active = false;
    };
  }, [skills.length]);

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

  const handleNativeAndroidPick = async () => {
    setCodeError(null);
    try {
      const picked = await pickStudioFilesViaNativeSaf();
      if (picked && picked.length > 0) {
        setUploadedFiles(picked);
      }
    } catch (err) {
      setCodeError(err instanceof Error ? err.message : 'ফাইল বাছাই ব্যর্থ হয়েছে।');
    }
  };

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setCodeError(null);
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
            const mime = ext === 'png' ? 'image/png' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'mp3' ? 'audio/mpeg' : 'application/octet-stream';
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
    setUploadedFiles(collected);
  };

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

  const handleRunCodeImport = async () => {
    if (!canCodeImport) {
      setCodeError(copy.common.permissionDeniedCodeImport);
      return;
    }
    setCodeLoading(true);
    setCodeError(null);
    setFailedBundleInfo(null);
    try {
      const effectiveRawCode = (rawCode || rawCodeTextareaRef.current?.value || '').trim();
      if (effectiveRawCode && !rawCode) {
        setRawCode(rawCodeTextareaRef.current?.value || effectiveRawCode);
      }

      let res: Response;
      let validatedSceneAttempt: ReturnType<typeof extractBornoSceneJsonAttempt> | null = null;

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
            if (!f.isBinaryDataUrl && f.path.toLowerCase().endsWith('.json') && !f.path.toLowerCase().endsWith('package.json')) {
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
            const localProject = normalizeImportedBornoSceneProject(validatedSceneAttempt.parsed, {
              overrideName: projectName.trim() || undefined,
              sourceType: isFiles ? 'zip' : 'paste',
            }) as BornoProject;
            const totalDur = localProject.scenes.reduce((acc, s) => acc + s.durationSec, 0);
            const ar = localProject.visual.aspectRatio;
            const localBundle: BundledPreviewResult = {
              ok: true,
              projectType: 'bornomotion-scenes',
              entryFile: 'project.json',
              detectedFramework: 'BornoMotion Scene JSON',
              isStaticContent: false,
              dependencies: {},
              durationSec: Math.max(1, totalDur),
              fps: localProject.visual.fps,
              width: ar === '9:16' ? 720 : ar === '1:1' ? 1080 : ar === '4:5' ? 1080 : 1280,
              height: ar === '9:16' ? 1280 : ar === '1:1' ? 1080 : ar === '4:5' ? 1350 : 720,
              sandboxHtml: '',
              diagnostics: [],
              warnings: [],
            };
            onProjectCreatedAndPreview(localProject, localBundle);
            return;
          }
          throw netErr;
        }
      }

      const data = await safeParseJsonResponse(res);
      if (!data) {
        if (validatedSceneAttempt?.parsed) {
          const localProject = normalizeImportedBornoSceneProject(validatedSceneAttempt.parsed, {
            overrideName: projectName.trim() || undefined,
            sourceType: importTab === 'files' ? 'zip' : 'paste',
          }) as BornoProject;
          const totalDur = localProject.scenes.reduce((acc, s) => acc + s.durationSec, 0);
          const ar = localProject.visual.aspectRatio;
          const localBundle: BundledPreviewResult = {
            ok: true,
            projectType: 'bornomotion-scenes',
            entryFile: 'project.json',
            detectedFramework: 'BornoMotion Scene JSON',
            isStaticContent: false,
            dependencies: {},
            durationSec: Math.max(1, totalDur),
            fps: localProject.visual.fps,
            width: ar === '9:16' ? 720 : ar === '1:1' ? 1080 : ar === '4:5' ? 1080 : 1280,
            height: ar === '9:16' ? 1280 : ar === '1:1' ? 1080 : ar === '4:5' ? 1350 : 720,
            sandboxHtml: '',
            diagnostics: [],
            warnings: [],
          };
          onProjectCreatedAndPreview(localProject, localBundle);
          return;
        }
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
        throw new Error(
          'বর্ণমোশন JSON ফাইলে কোনো সিন (scenes) পাওয়া যায়নি। অন্তত ১টি সিন যোগ করুন।',
        );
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
              onProjectCreatedAndPreview(repData.project, repData.bundle);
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
          onProjectCreatedAndPreview(project, bundle);
        }
        return;
      }

      onProjectCreatedAndPreview(project, bundle);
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
        throw new Error(
          data?.error || `মেরামত ব্যর্থ হয়েছে (HTTP ${repRes.status})। সেটিংসে ব্যাকএন্ড সংযোগ দেখুন।`,
        );
      }
      if (data.files) {
        setUploadedFiles(data.files);
        setImportTab('files');
        setCodeError(null);
        setFailedBundleInfo(null);
      }
    } catch (err) {
      setCodeError(err instanceof Error ? err.message : 'মেরামত ব্যর্থ হয়েছে।');
    } finally {
      setCodeLoading(false);
    }
  };

  const handleRunAgentOrchestrator = async () => {
    if (!canAiStudio) {
      setAgentError(copy.common.permissionDeniedAiStudio);
      setAgentDiagnostics(null);
      return;
    }
    if (!topic.trim()) {
      setAgentError(copy.create.enterTopicError);
      setAgentDiagnostics(null);
      return;
    }
    setAgentBusy(true);
    setAgentError(null);
    setAgentDiagnostics(null);
    setActivePlan(null);
    try {
      const res = await fetch(resolveApiUrl('/api/agent/plan'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: topic.trim(),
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
          skillId: selectedSkillId,
        }),
      });
      const data = await safeParseJsonResponse(res);
      if (!data) {
        throw new Error(
          `Backend server returned HTML instead of JSON (HTTP ${res.status}). Check Settings → Global → Server URL.`,
        );
      }
      if (!res.ok) {
        if (data.diagnostics) {
          setAgentDiagnostics(data.diagnostics as AgentErrorDiagnostics);
        }
        throw new Error(data.error || 'Agent orchestration failed.');
      }

      if (planFirst) {
        setActivePlan({
          plan: data.plan,
          providerId: data.providerId,
          modelId: data.modelId,
        });
      } else {
        await finalizePlanToProject(data.plan);
      }
    } catch (err) {
      setAgentError(err instanceof Error ? err.message : 'Agent failed.');
    } finally {
      setAgentBusy(false);
    }
  };

  const finalizePlanToProject = async (plan: AgentTaskPlan) => {
    setAgentBusy(true);
    try {
      const baseVisual = structuredClone(BUILTIN_TEMPLATES[0].visual);
      baseVisual.title = plan.topic.slice(0, 60);
      baseVisual.topic = plan.topic;
      baseVisual.aspectRatio = plan.aspectRatio as AspectRatio;
      if (typeof plan.resolvedSubtitlesEnabled === 'boolean') {
        baseVisual.captionEnabled = plan.resolvedSubtitlesEnabled;
      }

      const appliedSkill = availableSkills.find((s) => s.id === plan.skillId);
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
      onProjectCreatedAndPreview(data.project);
    } catch (err) {
      setAgentError(err instanceof Error ? err.message : 'Failed to create project.');
    } finally {
      setAgentBusy(false);
    }
  };

  const handleAttachSrtFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setSrtNotes(text);
  };

  return (
    <div className="space-y-5 sm:space-y-6 max-w-5xl mx-auto">
      {/* Mode Switcher */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setMode('code')}
          className={`text-start p-4 rounded-2xl border transition-colors cursor-pointer ${
            mode === 'code'
              ? 'bg-[#102A21] border-emerald-400/50 text-[#ECFDF5]'
              : 'bg-[#0B1F18] border-emerald-500/15 text-[#93B8AA] hover:border-emerald-500/30'
          }`}
        >
          <div className="flex items-center gap-2.5 font-semibold text-sm">
            <Code2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{copy.create.modeCodeTitle}</span>
          </div>
          <p className="mt-1.5 text-xs text-[#93B8AA]">{copy.create.modeCodeDesc}</p>
        </button>

        <button
          type="button"
          onClick={() => setMode('prompt')}
          className={`text-start p-4 rounded-2xl border transition-colors cursor-pointer ${
            mode === 'prompt'
              ? 'bg-[#102A21] border-[#E5B84B]/50 text-[#ECFDF5]'
              : 'bg-[#0B1F18] border-emerald-500/15 text-[#93B8AA] hover:border-emerald-500/30'
          }`}
        >
          <div className="flex items-center gap-2.5 font-semibold text-sm">
            <Sparkles className="w-4 h-4 text-[#E5B84B] shrink-0" />
            <span>{copy.create.modePromptTitle}</span>
          </div>
          <p className="mt-1.5 text-xs text-[#93B8AA]">{copy.create.modePromptDesc}</p>
        </button>
      </div>

      {mode === 'code' ? (
        <div className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 sm:p-6 space-y-5">
          {/* Import Method Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#06140F] border border-emerald-500/10">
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
                    setImportTab(tab.id as typeof importTab);
                    setCodeError(null);
                  }}
                  className={`min-h-[40px] flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    importTab === tab.id
                      ? 'bg-[#102A21] text-emerald-300 border border-emerald-500/30'
                      : 'text-[#93B8AA] hover:text-[#ECFDF5]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div>
            <label className="block text-xs text-[#93B8AA] mb-1.5">
              {copy.create.projectNameLabel}
            </label>
            <input
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder={copy.create.projectNamePlaceholder}
              className="w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3.5 text-sm text-[#ECFDF5] focus:border-emerald-400 focus:outline-none"
            />
          </div>

          {importTab === 'paste' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-[#93B8AA]">
                  {copy.create.pasteHelp}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRawCode(SAMPLE_HTML_SNIPPET);
                      setCodeError(null);
                    }}
                    className="text-xs text-emerald-400 hover:underline whitespace-nowrap cursor-pointer"
                  >
                    {copy.create.sampleHtml}
                  </button>
                  <span className="text-[#4B6E61]">·</span>
                  <button
                    type="button"
                    onClick={() => {
                      setRawCode(SAMPLE_REMOTION_SNIPPET);
                      setCodeError(null);
                    }}
                    className="text-xs text-[#E5B84B] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    {copy.create.sampleRemotion}
                  </button>
                </div>
              </div>
              {/* Fix 7: কোড বক্সে পেস্ট/কপি/মুছুন */}
              <div className="flex items-center gap-2">
                <PasteBtn
                  onText={(text) => {
                    setRawCode(text);
                    setCodeError(null);
                  }}
                />
                <CopyBtn value={rawCode} />
                <button
                  type="button"
                  onClick={() => {
                    setRawCode('');
                    setCodeError(null);
                  }}
                  className="min-h-[40px] px-3 rounded-lg bg-[#102A21] border border-emerald-500/25 text-xs text-[#ECFDF5] cursor-pointer"
                >
                  মুছুন
                </button>
              </div>
              <textarea
                ref={rawCodeTextareaRef}
                value={rawCode}
                onChange={(e) => {
                  setRawCode(e.target.value);
                  if (codeError) setCodeError(null);
                }}
                onInput={(e) => {
                  const val = (e.currentTarget as HTMLTextAreaElement).value;
                  if (val !== rawCode) setRawCode(val);
                  if (codeError) setCodeError(null);
                }}
                onPaste={() => {
                  if (codeError) setCodeError(null);
                  window.setTimeout(() => {
                    const val = rawCodeTextareaRef.current?.value;
                    if (typeof val === 'string' && val.length > 0) {
                      setRawCode(val);
                    }
                  }, 0);
                }}
                rows={11}
                placeholder={copy.create.pastePlaceholder}
                className="w-full rounded-xl bg-[#06140F] border border-emerald-500/20 focus:border-emerald-400 focus:outline-none p-4 text-xs font-mono-tabular text-emerald-100 placeholder:text-[#5B7E70]"
              />
              {pasteValidation && (
                <p
                  className={`text-xs leading-relaxed ${
                    pasteValidation.ok ? 'text-emerald-300' : 'text-[#FDE68A]'
                  }`}
                >
                  {pasteValidation.text}
                </p>
              )}
            </div>
          )}

          {importTab === 'files' && (
            <div className="space-y-4">
              <div
                onClick={() => {
                  if (isNativeAndroid()) {
                    void handleNativeAndroidPick();
                  } else {
                    fileInputRef.current?.click();
                  }
                }}
                className="rounded-xl border border-dashed border-emerald-500/35 bg-[#06140F] hover:border-emerald-400 p-8 text-center cursor-pointer transition-colors"
              >
                <Upload className="w-8 h-8 text-emerald-400 mx-auto mb-2" />
                <p className="text-sm font-medium text-[#ECFDF5]">
                  {isNativeAndroid() ? copy.mobile.androidImportBtn : copy.create.uploadFilesOrZip}
                </p>
                <p className="mt-1 text-xs text-[#93B8AA]">
                  {copy.create.uploadHint} (.pdf, .txt)
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".zip,.pdf,.txt,.html,.htm,.css,.js,.mjs,.ts,.tsx,.jsx,.json,.svg,.srt,.png,.jpg,.jpeg,.webp,.mp3,.wav"
                  onChange={(e) => handleFilesSelected(e.target.files)}
                  className="hidden"
                />
              </div>
              {uploadedFiles.length > 0 && (
                <div className="rounded-xl bg-[#06140F] border border-emerald-500/15 p-3 max-h-44 overflow-y-auto">
                  <div className="text-xs font-medium text-emerald-300 mb-2">
                    {uploadedFiles.length} {copy.create.filesReady}
                  </div>
                  <div className="space-y-1 text-xs font-mono-tabular text-[#93B8AA]">
                    {uploadedFiles.map((f) => (
                      <div key={f.path} className="flex justify-between">
                        <span className="truncate">{f.path}</span>
                        <span>{f.language}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {importTab === 'github' && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-[#93B8AA] mb-1">{copy.create.githubUrlLabel}</label>
                <input
                  type="url"
                  value={githubUrl}
                  onChange={(e) => setGithubUrl(e.target.value)}
                  placeholder="https://github.com/owner/repository"
                  className="w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3.5 text-sm text-[#ECFDF5] focus:border-emerald-400 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#93B8AA] mb-1">
                    {copy.create.githubBranchLabel}
                  </label>
                  <input
                    type="text"
                    value={githubBranch}
                    onChange={(e) => setGithubBranch(e.target.value)}
                    placeholder="main"
                    className="w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3.5 text-sm text-[#ECFDF5]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#93B8AA] mb-1">
                    {copy.create.githubSubpathLabel}
                  </label>
                  <input
                    type="text"
                    value={githubSubpath}
                    onChange={(e) => setGithubSubpath(e.target.value)}
                    placeholder="src/video"
                    className="w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3.5 text-sm text-[#ECFDF5]"
                  />
                </div>
              </div>
              <div>
                <SecretInput
                  label={copy.create.githubTokenLabel}
                  value={githubToken}
                  onChange={(e) => setGithubToken(e.target.value)}
                  placeholder="ghp_..."
                  showLabel={copy.settings.showKeyLabel}
                  hideLabel={copy.settings.hideKeyLabel}
                />
              </div>
            </div>
          )}

          {importTab === 'url' && (
            <div className="space-y-3">
              <label className="block text-xs text-[#93B8AA]">{copy.create.websiteUrlLabel}</label>
              <input
                type="url"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://example.com/animation.html"
                className="w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3.5 text-sm text-[#ECFDF5] focus:border-emerald-400 focus:outline-none"
              />
              <p className="text-xs text-[#7FA697]">
                {copy.create.websiteNote}
              </p>
            </div>
          )}

          {codeError && (
            <div className="rounded-xl bg-red-950/40 border border-red-500/30 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-red-300">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{copy.create.buildErrorTitle}</span>
              </div>
              <pre className="text-xs font-mono-tabular text-red-200 whitespace-pre-wrap">{codeError}</pre>
              {/* Fix 7: এরর বক্সে "ত্রুটি কপি করুন" */}
              <div className="flex items-center gap-2">
                <CopyBtn value={codeError} label="ত্রুটি কপি করুন" />
              </div>
              {failedBundleInfo && (
                <button
                  type="button"
                  onClick={handleManualAiRepair}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-200 text-xs font-medium cursor-pointer"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  {copy.editor.repairWithAi}
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={isRunDisabled}
            onClick={handleRunCodeImport}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-[#04120C] font-semibold text-sm transition-colors cursor-pointer"
          >
            {codeLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current" />}
            {codeLoading
              ? copy.create.buildingPreview
              : copy.create.runInstantPreview}
          </button>
          {isRunDisabled && !codeLoading && (
            <p className="text-xs text-[#7FA697] text-center">কোড বা JSON পেস্ট করুন</p>
          )}
        </div>
      ) : (
        <div className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 sm:p-6 space-y-5">
          {/* Intelligent AUTO Mode Banner & Restore All AUTO Action */}
          <div className="rounded-xl bg-[#06140F] border border-[#E5B84B]/25 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#E5B84B] shrink-0" />
                <span className="text-xs sm:text-sm font-semibold text-[#ECFDF5]">
                  {copy.create.autoModeBanner}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide ${
                    manualOverrideCount === 0
                      ? 'bg-[#E5B84B]/20 text-[#FDE68A] border border-[#E5B84B]/40'
                      : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                  }`}
                >
                  {manualOverrideCount === 0
                    ? copy.create.allAutoActive
                    : `${manualOverrideCount} ${copy.create.manualOverridesCount}`}
                </span>
              </div>
              <p className="text-xs text-[#93B8AA] leading-relaxed">
                {copy.create.autoModeDesc}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {manualOverrideCount > 0 && (
                <button
                  type="button"
                  onClick={restoreAllAuto}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-[#102A21] hover:bg-[#16382C] border border-[#E5B84B]/35 text-xs font-semibold text-[#E5B84B] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{copy.create.restoreAutoBtn}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowManualOverrides((v) => !v)}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-[#102A21] hover:bg-[#16382C] border border-emerald-500/25 text-xs font-medium text-[#ECFDF5] cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-400" />
                <span>{copy.create.customizeControlsBtn}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-[#93B8AA] transition-transform ${
                    showManualOverrides ? 'rotate-180' : ''
                  }`}
                />
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#ECFDF5] mb-2">
              {copy.create.topicLabel}
            </label>
            <textarea
              value={topic}
              onChange={(e) => {
                setTopic(e.target.value);
                // আগের "বিষয় লিখুন" এরর লেখা শুরু করলেই মুছে যাবে।
                if (agentError || agentDiagnostics) {
                  setAgentError(null);
                  setAgentDiagnostics(null);
                }
              }}
              rows={4}
              placeholder={copy.create.topicPlaceholder}
              className="w-full rounded-xl bg-[#06140F] border border-emerald-500/20 focus:border-[#E5B84B] focus:outline-none p-3.5 text-sm text-[#ECFDF5] placeholder:text-[#5B7E70]"
            />
          </div>

          {/* Core Quick Controls (AUTO by default + Instant Manual Override) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <SelectDropdown<DurationPreset>
              label={copy.create.duration}
              value={duration}
              onChange={setDuration}
              triggerBadge={duration === 'Auto' ? copy.create.autoTag : copy.create.manualTag}
              triggerBadgeTone={duration === 'Auto' ? 'auto' : 'emerald'}
              options={DURATIONS.map(
                (d): SelectOptionItem<DurationPreset> => ({
                  value: d,
                  label: d === 'Auto' ? `${copy.create.autoTag} (Smart Pacing)` : d,
                  badge: d === 'Auto' ? copy.create.autoTag : undefined,
                  badgeTone: d === 'Auto' ? 'auto' : 'muted',
                }),
              )}
            />
            <SelectDropdown<AutoAspectRatio>
              label={copy.create.aspectRatio}
              value={aspectRatio}
              onChange={setAspectRatio}
              triggerBadge={aspectRatio === 'Auto' ? copy.create.autoTag : copy.create.manualTag}
              triggerBadgeTone={aspectRatio === 'Auto' ? 'auto' : 'emerald'}
              options={ASPECTS.map(
                (ar): SelectOptionItem<AutoAspectRatio> => ({
                  value: ar,
                  label: ar === 'Auto' ? `${copy.create.autoTag} (Platform Fit)` : ar,
                  sublabel:
                    ar === '9:16'
                      ? 'Reels / Shorts / TikTok'
                      : ar === '16:9'
                        ? 'YouTube / Widescreen'
                        : ar === '1:1'
                          ? 'Square'
                          : ar === '4:5'
                            ? 'Social Portrait'
                            : undefined,
                  badge: ar === 'Auto' ? copy.create.autoTag : undefined,
                  badgeTone: ar === 'Auto' ? 'auto' : 'muted',
                }),
              )}
            />
            <SelectDropdown<ContentLanguage>
              label={copy.create.language}
              value={contentLanguage}
              onChange={setContentLanguage}
              triggerBadge={contentLanguage === 'Auto' ? copy.create.autoTag : copy.create.manualTag}
              triggerBadgeTone={contentLanguage === 'Auto' ? 'auto' : 'emerald'}
              options={LANGUAGES.map(
                (l): SelectOptionItem<ContentLanguage> => ({
                  value: l,
                  label: l === 'Auto' ? copy.create.autoSmartLanguage : l,
                  badge: l === 'Auto' ? copy.create.autoTag : undefined,
                  badgeTone: l === 'Auto' ? 'auto' : 'muted',
                }),
              )}
            />
            <SelectDropdown<ProjectTheme>
              label={copy.create.theme}
              value={theme}
              onChange={setTheme}
              triggerBadge={theme === 'Auto' ? copy.create.autoTag : copy.create.manualTag}
              triggerBadgeTone={theme === 'Auto' ? 'auto' : 'emerald'}
              options={THEMES.map(
                (th): SelectOptionItem<ProjectTheme> => ({
                  value: th,
                  label: th === 'Auto' ? `${copy.create.autoTag} (Topic Mood)` : th,
                  badge: th === 'Auto' ? copy.create.autoTag : undefined,
                  badgeTone: th === 'Auto' ? 'auto' : 'muted',
                }),
              )}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <ProviderSelector
              label={copy.create.primaryProvider}
              value={selectedProviderId}
              providers={providers}
              onChange={setSelectedProviderId}
              includeAutoOption
              autoTitle={copy.create.autoProviderTitle}
              autoSubtitle={primaryProviderSummary}
              autoBadge={copy.create.autoTag}
              disabledLabel={copy.create.disabledTag}
              activeLabel={copy.settings.activeTag}
              configuredLabel={copy.settings.configuredTag}
              setupNeededLabel={copy.settings.setupNeededTag}
            />

            <div>
              <label className="block text-xs text-[#93B8AA] mb-1.5">
                {copy.create.attachSrt}
              </label>
              <input
                type="file"
                accept=".srt,.txt,.md"
                onChange={handleAttachSrtFile}
                className="w-full min-h-[44px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 py-2 text-xs text-[#93B8AA]"
              />
            </div>
          </div>

          {/* Expandable Full AUTO / Manual Overrides Drawer */}
          {showManualOverrides && (
            <div className="rounded-xl bg-[#06140F] border border-emerald-500/20 p-4 space-y-4">
              {/* Agent Skill Selector */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-[#93B8AA]">
                    {copy.create.skillSelectorLabel}
                  </label>
                  <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-[#102A21] text-[#E5B84B]">
                    {selectedSkillId === 'auto' ? copy.create.autoTag : copy.create.manualTag}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedSkillId('auto')}
                    className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                      selectedSkillId === 'auto'
                        ? 'bg-[#E5B84B] border-[#E5B84B] text-[#06140F] font-semibold'
                        : 'bg-[#0B1F18] border-emerald-500/20 text-[#93B8AA] hover:border-[#E5B84B]/40 hover:text-[#ECFDF5]'
                    }`}
                  >
                    {copy.create.skillAutoLabel}
                  </button>
                  {availableSkills.map((sk) => {
                    const active = selectedSkillId === sk.id;
                    return (
                      <button
                        key={sk.id}
                        type="button"
                        onClick={() => setSelectedSkillId(sk.id)}
                        className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#102A21] border-[#E5B84B] text-[#ECFDF5] font-semibold'
                            : 'bg-[#0B1F18] border-emerald-500/20 text-[#93B8AA] hover:border-emerald-400/40 hover:text-[#ECFDF5]'
                        }`}
                      >
                        {lang === 'bn' ? sk.nameBn : sk.nameEn}
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-[#93B8AA] leading-relaxed">
                  {selectedSkillObj ? selectedSkillObj.descriptionBn : copy.create.skillAutoHint}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t border-emerald-500/15">
                <SelectDropdown<VisualStylePreset>
                  label={copy.create.visualStyleLabel}
                  value={visualStyle}
                  onChange={setVisualStyle}
                  triggerBadge={visualStyle === 'Auto' ? copy.create.autoTag : copy.create.manualTag}
                  triggerBadgeTone={visualStyle === 'Auto' ? 'auto' : 'emerald'}
                  options={VISUAL_STYLES.map((vs) => ({
                    value: vs,
                    label: vs === 'Auto' ? `${copy.create.autoTag} (Style Match)` : vs,
                    badge: vs === 'Auto' ? copy.create.autoTag : undefined,
                    badgeTone: vs === 'Auto' ? 'auto' : 'muted',
                  }))}
                />

                <SelectDropdown<VoiceSelectionMode>
                  label={copy.create.voiceNarrationLabel}
                  value={voiceMode}
                  onChange={setVoiceMode}
                  triggerBadge={voiceMode === 'Auto' ? copy.create.autoTag : copy.create.manualTag}
                  triggerBadgeTone={voiceMode === 'Auto' ? 'auto' : 'emerald'}
                  options={VOICE_MODES.map((vm) => ({
                    value: vm,
                    label:
                      vm === 'Auto'
                        ? `${copy.create.autoTag} (Available Service)`
                        : vm === 'none'
                          ? copy.editor.manualNone
                          : vm === 'elevenlabs'
                            ? 'ElevenLabs'
                            : 'Cartesia',
                    badge: vm === 'Auto' ? copy.create.autoTag : undefined,
                    badgeTone: vm === 'Auto' ? 'auto' : 'muted',
                  }))}
                />

                <SelectDropdown<VisualAssetsMode>
                  label={copy.create.visualAssetsLabel}
                  value={visualAssetsMode}
                  onChange={setVisualAssetsMode}
                  triggerBadge={visualAssetsMode === 'Auto' ? copy.create.autoTag : copy.create.manualTag}
                  triggerBadgeTone={visualAssetsMode === 'Auto' ? 'auto' : 'emerald'}
                  options={ASSET_MODES.map((am) => ({
                    value: am,
                    label: am === 'Auto' ? `${copy.create.autoTag} (Smart Mix)` : am,
                    badge: am === 'Auto' ? copy.create.autoTag : undefined,
                    badgeTone: am === 'Auto' ? 'auto' : 'muted',
                  }))}
                />

                <SelectDropdown<MusicSfxMode>
                  label={copy.create.musicSfxLabel}
                  value={musicSfxMode}
                  onChange={setMusicSfxMode}
                  triggerBadge={musicSfxMode === 'Auto' ? copy.create.autoTag : copy.create.manualTag}
                  triggerBadgeTone={musicSfxMode === 'Auto' ? 'auto' : 'emerald'}
                  options={MUSIC_MODES.map((mm) => ({
                    value: mm,
                    label: mm === 'Auto' ? `${copy.create.autoTag} (Mood Ambience)` : mm,
                    badge: mm === 'Auto' ? copy.create.autoTag : undefined,
                    badgeTone: mm === 'Auto' ? 'auto' : 'muted',
                  }))}
                />

                <SelectDropdown<SubtitlesMode>
                  label={copy.create.subtitlesLabel}
                  value={subtitlesMode}
                  onChange={setSubtitlesMode}
                  triggerBadge={subtitlesMode === 'Auto' ? copy.create.autoTag : copy.create.manualTag}
                  triggerBadgeTone={subtitlesMode === 'Auto' ? 'auto' : 'emerald'}
                  options={SUBTITLE_MODES.map((sm) => ({
                    value: sm,
                    label:
                      sm === 'Auto'
                        ? `${copy.create.autoTag} (Synced Captions)`
                        : sm === 'enabled'
                          ? copy.settings.enabledLabel
                          : copy.create.disabledTag,
                    badge: sm === 'Auto' ? copy.create.autoTag : undefined,
                    badgeTone: sm === 'Auto' ? 'auto' : 'muted',
                  }))}
                />

                <SelectDropdown<TransitionsMode>
                  label={copy.create.transitionsLabel}
                  value={transitionsMode}
                  onChange={setTransitionsMode}
                  triggerBadge={transitionsMode === 'Auto' ? copy.create.autoTag : copy.create.manualTag}
                  triggerBadgeTone={transitionsMode === 'Auto' ? 'auto' : 'emerald'}
                  options={TRANSITION_MODES.map((tm) => ({
                    value: tm,
                    label: tm === 'Auto' ? `${copy.create.autoTag} (Pacing Match)` : tm,
                    badge: tm === 'Auto' ? copy.create.autoTag : undefined,
                    badgeTone: tm === 'Auto' ? 'auto' : 'muted',
                  }))}
                />
              </div>
            </div>
          )}

          <label className="flex items-center gap-2.5 text-sm text-[#ECFDF5] cursor-pointer">
            <input
              type="checkbox"
              checked={planFirst}
              onChange={(e) => setPlanFirst(e.target.checked)}
              className="w-4 h-4 accent-emerald-500"
            />
            <span>{copy.create.planFirst}</span>
          </label>

          {(agentError || agentDiagnostics) && (
            <AgentErrorBanner
              message={agentError}
              diagnostics={agentDiagnostics}
              onNavigateSettings={onNavigateSettings}
            />
          )}

          <button
            type="button"
            disabled={agentBusy}
            onClick={handleRunAgentOrchestrator}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#E5B84B] hover:bg-[#ecc563] disabled:opacity-60 text-[#06140F] font-semibold text-sm transition-colors cursor-pointer"
          >
            {agentBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {agentBusy
              ? copy.create.orchestratorRunning
              : planFirst
                ? copy.create.generatePlan
                : copy.create.directGenerate}
          </button>

          {activePlan && (
            <div className="mt-4 rounded-xl bg-[#06140F] border border-emerald-500/25 p-4 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[#ECFDF5]">
                    {copy.create.planTitle}
                  </h3>
                  <p className="text-xs text-[#93B8AA] mt-0.5 font-mono-tabular">
                    {activePlan.providerId} · {activePlan.modelId} · {activePlan.plan.proposedScenes.length} scenes · {activePlan.plan.estimatedDurationSec}s · {activePlan.plan.aspectRatio}
                  </p>
                  {(() => {
                    const q = activePlan.plan.qualityReport as { score?: number; grade?: string } | undefined;
                    if (!q || typeof q.score !== 'number') return null;
                    return (
                      <p className="text-xs mt-0.5 font-mono-tabular text-[#E5B84B]">
                        Quality: {q.score}/100 ({q.grade})
                      </p>
                    );
                  })()}
                </div>
                {activePlan.plan.skillId && (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#102A21] border border-[#E5B84B]/35 text-xs font-medium text-[#E5B84B]">
                    {copy.create.skillUsedLabel}: {activePlan.plan.skillName || activePlan.plan.skillId}
                  </span>
                )}
              </div>

              {activePlan.plan.skillReason && (
                <div className="rounded-lg bg-[#0B1F18] border border-emerald-500/15 px-3 py-2 text-xs text-emerald-100">
                  {activePlan.plan.skillReason}
                </div>
              )}

              <p className="text-xs text-emerald-100">{activePlan.plan.summary}</p>

              {/* Resolved AUTO vs Manual Decisions */}
              {activePlan.plan.autoDecisions && activePlan.plan.autoDecisions.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#E5B84B]">
                    {copy.create.autoDecisionsTitle}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {activePlan.plan.autoDecisions.map((dec) => (
                      <div
                        key={dec.key}
                        className="p-2.5 rounded-lg bg-[#0B1F18] border border-emerald-500/15 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#ECFDF5] uppercase text-[11px]">
                            {dec.key}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                              dec.mode === 'auto'
                                ? 'bg-[#E5B84B]/20 text-[#FDE68A]'
                                : 'bg-emerald-500/20 text-emerald-300'
                            }`}
                          >
                            {dec.mode === 'auto' ? copy.create.autoTag : copy.create.manualTag}
                          </span>
                        </div>
                        <div className="text-emerald-300 font-medium truncate">{dec.resolvedValue}</div>
                        <div className="text-[11px] text-[#93B8AA] leading-snug">{dec.reason}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Skill-specific section: Character Bible (Fusion) */}
              {activePlan.plan.characterBible && activePlan.plan.characterBible.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#E5B84B]">
                    {copy.create.characterBibleTitle}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {activePlan.plan.characterBible.map((ch, idx) => (
                      <div key={`${ch.name}-${idx}`} className="p-2.5 rounded-lg bg-[#0B1F18] border border-emerald-500/15 text-xs space-y-1">
                        <div className="font-semibold text-[#ECFDF5]">
                          {ch.name} {ch.role ? `(${ch.role})` : ''}
                        </div>
                        {ch.silhouette && <div className="text-[#93B8AA]">{ch.silhouette}</div>}
                        {ch.garmentAndPalette && <div className="text-[#A7F3D0]">{ch.garmentAndPalette}</div>}
                        {ch.signatureExpressions && ch.signatureExpressions.length > 0 && (
                          <div className="text-[11px] text-[#7FA697]">
                            {ch.signatureExpressions.join(' · ')}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Skill-specific section: Motion Beats (Motion Graphics) */}
              {activePlan.plan.beats && activePlan.plan.beats.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#E5B84B]">
                    {copy.create.beatsTitle}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {activePlan.plan.beats.map((bt, idx) => (
                      <div key={`${bt.id || idx}`} className="p-2.5 rounded-lg bg-[#0B1F18] border border-emerald-500/15 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#ECFDF5]">{bt.title}</span>
                          <span className="font-mono-tabular text-emerald-400">{bt.durationSec}s</span>
                        </div>
                        <div className="text-emerald-200">{bt.kineticText}</div>
                        {bt.highlightKeyword && (
                          <div className="text-[11px] text-[#E5B84B]">Keyword: {bt.highlightKeyword}</div>
                        )}
                        {bt.visualConcept && <div className="text-[11px] text-[#93B8AA]">{bt.visualConcept}</div>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Skill-specific section: Stickman Pose Plan */}
              {activePlan.plan.posePlan && activePlan.plan.posePlan.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#E5B84B]">
                    {copy.create.posePlanTitle}
                  </div>
                  <div className="space-y-2">
                    {activePlan.plan.posePlan.map((pp, idx) => (
                      <div key={`${pp.sceneId || idx}`} className="p-2.5 rounded-lg bg-[#0B1F18] border border-emerald-500/15 text-xs space-y-1">
                        <div className="font-semibold text-[#ECFDF5]">
                          {pp.sceneId} — {pp.setName}
                        </div>
                        <div className="flex flex-wrap gap-2 text-[11px] text-[#93B8AA]">
                          {pp.characters.map((c, cIdx) => (
                            <span key={`${c.name}-${cIdx}`}>
                              {c.name}: <span className="text-emerald-300">{c.pose}</span> ({c.movement})
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {activePlan.plan.steps.map((st) => (
                  <div key={st.id} className="p-2.5 rounded-lg bg-[#0B1F18] border border-emerald-500/10 text-xs">
                    <div className="font-semibold text-[#E5B84B]">{st.agent} · {st.title}</div>
                    <div className="text-[#93B8AA] mt-0.5">{st.description}</div>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                {activePlan.plan.proposedScenes.map((sc, i) => (
                  <div key={sc.id} className="p-3 rounded-lg bg-[#0B1F18] border border-emerald-500/10 text-xs flex justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="font-semibold text-[#ECFDF5]">
                        {i + 1}. {sc.title}
                      </div>
                      {sc.onScreenText && (
                        <div className="text-emerald-200 font-medium">{sc.onScreenText}</div>
                      )}
                      <div className="text-[#93B8AA]">{sc.narration}</div>
                      {(sc.highlightedKeyword || sc.pose) && (
                        <div className="flex flex-wrap gap-2 text-[11px] text-[#E5B84B]">
                          {sc.highlightedKeyword && <span>#{sc.highlightedKeyword}</span>}
                          {sc.pose && <span>Pose: {sc.pose}</span>}
                        </div>
                      )}
                    </div>
                    <span className="font-mono-tabular text-emerald-400 shrink-0">{sc.durationSec}s · {sc.camera}</span>
                  </div>
                ))}
              </div>

              {/* Explicit Confirmation Step before Creating Project */}
              <div className="pt-2 border-t border-emerald-500/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-sm font-medium text-[#ECFDF5]">
                  {copy.create.confirmProjectQuestion}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={agentBusy}
                    onClick={() => setActivePlan(null)}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B1F18] hover:bg-[#102A21] border border-emerald-500/25 text-[#93B8AA] hover:text-[#ECFDF5] font-medium text-xs transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {copy.create.replanBtn}
                  </button>
                  <button
                    type="button"
                    disabled={agentBusy}
                    onClick={() => finalizePlanToProject(activePlan.plan)}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-[#04120C] font-semibold text-xs transition-colors cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {copy.create.confirmCreateBtn}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
