import React, { useEffect, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  FileArchive,
  Globe,
  GitBranch,
  Loader2,
  Play,
  RotateCcw,
  Sparkles,
  Upload,
  Wrench,
} from 'lucide-react';
import type {
  AgentTaskPlan,
  AspectRatio,
  BornoProject,
  BundledPreviewResult,
  ClientLicenseState,
  ContentLanguage,
  DurationPreset,
  ProjectFile,
  ProjectTheme,
  ProjectVisualSettings,
  ProviderConfig,
  PublicSkillSummary,
  UILanguage,
} from '../types/bornomotion';
import { t } from '../i18n/translations';
import { BUILTIN_TEMPLATES } from '../../server/defaults';
import { hasFeaturePermission } from '../utils/licenseClient';
import {
  extractReadableTextFromPdfBytes,
  fetchWithRetry,
  isNativeAndroid,
  pickStudioFilesViaNativeSaf,
} from '../utils/androidBridge';

interface CreateViewProps {
  lang: UILanguage;
  initialMode: 'code' | 'prompt';
  providers: ProviderConfig[];
  skills?: PublicSkillSummary[];
  primaryProviderId: string;
  autoRepairEnabled: boolean;
  licenseState: ClientLicenseState;
  onProjectCreatedAndPreview: (project: BornoProject, bundle?: BundledPreviewResult) => void;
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

const DURATIONS: DurationPreset[] = ['15s', '30s', '45s', '60s', '90s', '2m', '3m', '5m', '10m'];
const ASPECTS: AspectRatio[] = ['9:16', '16:9', '1:1', '4:5'];
const LANGUAGES: ContentLanguage[] = ['Bengali', 'English', 'Bengali+English'];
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

export const CreateView: React.FC<CreateViewProps> = ({
  lang,
  initialMode,
  providers,
  skills = [],
  primaryProviderId,
  autoRepairEnabled,
  licenseState,
  onProjectCreatedAndPreview,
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

  // Prompt-to-Video states
  const [topic, setTopic] = useState('');
  const [srtNotes, setSrtNotes] = useState('');
  const [duration, setDuration] = useState<DurationPreset>('45s');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('9:16');
  const [contentLanguage, setContentLanguage] = useState<ContentLanguage>('Bengali');
  const [theme, setTheme] = useState<ProjectTheme>('Auto');
  const [planFirst, setPlanFirst] = useState(true);
  const [selectedSkillId, setSelectedSkillId] = useState<string>('auto');
  const [fallbackSkills, setFallbackSkills] = useState<PublicSkillSummary[]>([]);
  const [selectedProviderId, setSelectedProviderId] = useState(primaryProviderId);
  const [agentBusy, setAgentBusy] = useState(false);
  const [agentError, setAgentError] = useState<string | null>(null);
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

  useEffect(() => {
    if (skills.length > 0) return;
    let active = true;
    fetch('/api/skills')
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
      setCodeError(err instanceof Error ? err.message : 'Android file picker failed.');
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

  const handleRunCodeImport = async () => {
    if (!canCodeImport) {
      setCodeError(copy.common.permissionDeniedCodeImport);
      return;
    }
    setCodeLoading(true);
    setCodeError(null);
    setFailedBundleInfo(null);
    try {
      let res: Response;
      if (importTab === 'github') {
        if (!githubUrl.trim()) throw new Error(copy.create.enterGithubError);
        res = await fetchWithRetry('/api/import/github', {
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
        res = await fetchWithRetry('/api/import/url', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: sourceUrl.trim() }),
        });
      } else {
        const isFiles = importTab === 'files' && uploadedFiles.length > 0;
        if (!isFiles && !rawCode.trim()) {
          throw new Error(copy.create.pasteOrSelectError);
        }
        res = await fetchWithRetry('/api/code/import-and-bundle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            rawCode: isFiles ? undefined : rawCode,
            files: isFiles ? uploadedFiles : undefined,
            projectName: projectName.trim() || undefined,
            sourceType: isFiles ? 'zip' : 'paste',
          }),
        });
      }

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Import failed.');
      }

      const bundle = data.bundle as BundledPreviewResult;
      const project = data.project as BornoProject;

      if (!bundle.ok && bundle.diagnostics.length > 0) {
        const errText = bundle.diagnostics
          .map((d) => `${d.file}${d.line ? `:${d.line}` : ''} — ${d.message}`)
          .join('\n');

        if (autoRepairEnabled) {
          // Attempt automatic safe non-destructive repair via Debugging Agent
          const repRes = await fetch('/api/agent/repair', {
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
            const repData = await repRes.json();
            if (repData.bundle?.ok && repData.project) {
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
        // Still allow opening in editor if project was saved
        if (project) {
          onProjectCreatedAndPreview(project, bundle);
        }
        return;
      }

      onProjectCreatedAndPreview(project, bundle);
    } catch (err) {
      setCodeError(err instanceof Error ? err.message : 'Code import failed.');
    } finally {
      setCodeLoading(false);
    }
  };

  const handleManualAiRepair = async () => {
    if (!failedBundleInfo) return;
    setCodeLoading(true);
    try {
      const repRes = await fetch('/api/agent/repair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          files: failedBundleInfo.files,
          entryFile: failedBundleInfo.entryFile,
          errorLogs: failedBundleInfo.diagnostics,
        }),
      });
      const data = await repRes.json();
      if (!repRes.ok) throw new Error(data.error || 'Repair failed.');
      if (data.files) {
        setUploadedFiles(data.files);
        setImportTab('files');
        setCodeError(null);
        setFailedBundleInfo(null);
      }
    } catch (err) {
      setCodeError(err instanceof Error ? err.message : 'Repair failed.');
    } finally {
      setCodeLoading(false);
    }
  };

  const handleRunAgentOrchestrator = async () => {
    if (!canAiStudio) {
      setAgentError(copy.common.permissionDeniedAiStudio);
      return;
    }
    if (!topic.trim()) {
      setAgentError(copy.create.enterTopicError);
      return;
    }
    setAgentBusy(true);
    setAgentError(null);
    setActivePlan(null);
    try {
      const res = await fetch('/api/agent/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: topic.trim(),
          duration,
          aspectRatio,
          language: contentLanguage,
          theme,
          srtOrNotes: srtNotes.trim() || undefined,
          providerId: selectedProviderId,
          skillId: selectedSkillId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Agent orchestration failed.');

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
      baseVisual.aspectRatio = plan.aspectRatio;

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
      }

      const baseAudio = structuredClone(BUILTIN_TEMPLATES[0].audio);

      const res = await fetch('/api/projects', {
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
                    onClick={() => setRawCode(SAMPLE_HTML_SNIPPET)}
                    className="text-xs text-emerald-400 hover:underline whitespace-nowrap cursor-pointer"
                  >
                    {copy.create.sampleHtml}
                  </button>
                  <span className="text-[#4B6E61]">·</span>
                  <button
                    type="button"
                    onClick={() => setRawCode(SAMPLE_REMOTION_SNIPPET)}
                    className="text-xs text-[#E5B84B] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    {copy.create.sampleRemotion}
                  </button>
                </div>
              </div>
              <textarea
                value={rawCode}
                onChange={(e) => setRawCode(e.target.value)}
                rows={11}
                placeholder={copy.create.pastePlaceholder}
                className="w-full rounded-xl bg-[#06140F] border border-emerald-500/20 focus:border-emerald-400 focus:outline-none p-4 text-xs font-mono-tabular text-emerald-100 placeholder:text-[#5B7E70]"
              />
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
                <label className="block text-xs text-[#93B8AA] mb-1">
                  {copy.create.githubTokenLabel}
                </label>
                <input
                  type="password"
                  value={githubToken}
                  onChange={(e) => setGithubToken(e.target.value)}
                  placeholder="ghp_..."
                  className="w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3.5 text-sm text-[#ECFDF5]"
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
            disabled={codeLoading}
            onClick={handleRunCodeImport}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-[#04120C] font-semibold text-sm transition-colors cursor-pointer"
          >
            {codeLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current" />}
            {codeLoading
              ? copy.create.buildingPreview
              : copy.create.runInstantPreview}
          </button>
        </div>
      ) : (
        <div className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 sm:p-6 space-y-5">
          <div>
            <label className="block text-sm font-medium text-[#ECFDF5] mb-2">
              {copy.create.topicLabel}
            </label>
            <textarea
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              rows={4}
              placeholder={copy.create.topicPlaceholder}
              className="w-full rounded-xl bg-[#06140F] border border-emerald-500/20 focus:border-[#E5B84B] focus:outline-none p-3.5 text-sm text-[#ECFDF5] placeholder:text-[#5B7E70]"
            />
          </div>

          {/* Agent Skill Selector */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-[#93B8AA]">
                {copy.create.skillSelectorLabel}
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedSkillId('auto')}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                  selectedSkillId === 'auto'
                    ? 'bg-[#E5B84B] border-[#E5B84B] text-[#06140F] font-semibold'
                    : 'bg-[#06140F] border-emerald-500/20 text-[#93B8AA] hover:border-[#E5B84B]/40 hover:text-[#ECFDF5]'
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
                    className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#102A21] border-[#E5B84B] text-[#ECFDF5] font-semibold'
                        : 'bg-[#06140F] border-emerald-500/20 text-[#93B8AA] hover:border-emerald-400/40 hover:text-[#ECFDF5]'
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

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-[#93B8AA] mb-1">{copy.create.duration}</label>
              <select
                value={duration}
                onChange={(e) => setDuration(e.target.value as DurationPreset)}
                className="w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5]"
              >
                {DURATIONS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#93B8AA] mb-1">{copy.create.aspectRatio}</label>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                className="w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5]"
              >
                {ASPECTS.map((ar) => (
                  <option key={ar} value={ar}>{ar}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#93B8AA] mb-1">{copy.create.language}</label>
              <select
                value={contentLanguage}
                onChange={(e) => setContentLanguage(e.target.value as ContentLanguage)}
                className="w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5]"
              >
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#93B8AA] mb-1">{copy.create.theme}</label>
              <select
                value={theme}
                onChange={(e) => setTheme(e.target.value as ProjectTheme)}
                className="w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5]"
              >
                {THEMES.map((th) => (
                  <option key={th} value={th}>{th}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#93B8AA] mb-1">
                {copy.create.primaryProvider}
              </label>
              <select
                value={selectedProviderId}
                onChange={(e) => setSelectedProviderId(e.target.value)}
                className="w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5]"
              >
                {providers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.modelId}) {!p.enabled ? `[${copy.create.disabledTag}]` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-[#93B8AA] mb-1">
                {copy.create.attachSrt}
              </label>
              <input
                type="file"
                accept=".srt,.txt,.md"
                onChange={handleAttachSrtFile}
                className="w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 py-2 text-xs text-[#93B8AA]"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-sm text-[#ECFDF5] cursor-pointer">
            <input
              type="checkbox"
              checked={planFirst}
              onChange={(e) => setPlanFirst(e.target.checked)}
              className="w-4 h-4 accent-emerald-500"
            />
            <span>{copy.create.planFirst}</span>
          </label>

          {agentError && (
            <div className="rounded-xl bg-red-950/40 border border-red-500/30 p-3 text-xs text-red-200">
              {agentError}
            </div>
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
                  <p className="text-xs text-[#93B8AA] mt-0.5">
                    {activePlan.providerId} · {activePlan.modelId} · {activePlan.plan.proposedScenes.length} scenes · {activePlan.plan.estimatedDurationSec}s
                  </p>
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
