import React, { useState } from 'react';
import {
  ArrowRight,
  Code2,
  Copy,
  Check,
  Film,
  FolderOpen,
  Play,
  Sparkles,
  Upload,
} from 'lucide-react';
import type {
  BornoProject,
  ProjectTemplate,
  UILanguage,
} from '../types/bornomotion';
import { t } from '../i18n/translations';

interface HomeViewProps {
  lang: UILanguage;
  projects: BornoProject[];
  templates: ProjectTemplate[];
  loading?: boolean;
  onQuickCodeImport: (rawCode: string) => Promise<void>;
  onNavigateCreate: (mode: 'code' | 'prompt') => void;
  onNavigateProjects: () => void;
  onOpenProject: (project: BornoProject, initialTab?: 'preview' | 'scenes' | 'code') => void;
  onUseTemplate: (template: ProjectTemplate) => Promise<void>;
}

export const HomeView: React.FC<HomeViewProps> = ({
  lang,
  projects,
  templates,
  loading,
  onQuickCodeImport,
  onNavigateCreate,
  onNavigateProjects,
  onOpenProject,
  onUseTemplate,
}) => {
  const copy = t(lang);
  const [quickCode, setQuickCode] = useState('');
  const [importing, setImporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleQuickRun = async () => {
    if (!quickCode.trim()) {
      onNavigateCreate('code');
      return;
    }
    setImporting(true);
    setErrorMsg(null);
    try {
      await onQuickCodeImport(quickCode);
      setQuickCode('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'কোড ইমপোর্ট ব্যর্থ হয়েছে।');
    } finally {
      setImporting(false);
    }
  };

  const handleCopyId = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const recent = projects.slice(0, 4);

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Hero & Quick Code-to-Preview Launch */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between rounded-2xl bg-[#0B1F18] border border-[#E5B84B]/18 p-5 sm:p-8">
          <div>
            <p className="text-xs font-semibold tracking-wide text-[#E5B84B] mb-2.5">
              {copy.home.studioLabel}
            </p>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-[#ECFDF5] leading-tight headline-balance">
              {copy.home.heroTitle}
            </h1>
            <p className="mt-3.5 text-sm sm:text-base text-[#93B8AA] leading-relaxed max-w-2xl">
              {copy.home.heroSubtitle}
            </p>
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigateCreate('code')}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Code2 className="w-4 h-4" />
              {copy.home.ctaImportCode}
            </button>
            <button
              type="button"
              onClick={() => onNavigateCreate('prompt')}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#102A21] hover:bg-[#15362B] border border-emerald-500/25 text-[#ECFDF5] font-medium text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-[#E5B84B]" />
              {copy.home.ctaPromptVideo}
            </button>
          </div>
        </div>

        {/* Instant Paste-to-Preview Drop Box */}
        <div className="lg:col-span-5 flex flex-col justify-between rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="text-sm font-semibold text-[#ECFDF5]">
              {copy.home.quickPreviewTitle}
            </span>
            <button
              type="button"
              onClick={() => onNavigateCreate('code')}
              className="text-xs text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              {copy.home.quickZipGithub}
            </button>
          </div>

          <textarea
            value={quickCode}
            onChange={(e) => setQuickCode(e.target.value)}
            placeholder={copy.create.pastePlaceholder}
            rows={5}
            className="w-full flex-1 rounded-xl bg-[#06140F] border border-emerald-500/20 focus:border-emerald-400 focus:outline-none p-3 text-xs font-mono-tabular text-emerald-100 placeholder:text-[#63887A] resize-none"
          />

          {errorMsg && (
            <p className="mt-2 text-xs text-red-400">{errorMsg}</p>
          )}

          <button
            type="button"
            disabled={importing}
            onClick={handleQuickRun}
            className="mt-3 w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#E5B84B] hover:bg-[#ecc563] disabled:opacity-60 text-[#06140F] font-semibold text-sm transition-colors whitespace-nowrap cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            {importing
              ? copy.home.preparingPreview
              : quickCode.trim()
                ? copy.create.runInstantPreview
                : copy.home.openImportWorkspace}
          </button>
        </div>
      </section>

      {/* Recent Projects */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold text-[#ECFDF5]">
            {copy.home.recentProjects}
          </h2>
          <button
            type="button"
            onClick={onNavigateProjects}
            className="min-h-[40px] inline-flex items-center gap-1.5 text-sm text-emerald-400 hover:text-emerald-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copy.home.viewAll}
            <ArrowRight className="w-4 h-4 rtl-flip" />
          </button>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 space-y-3 animate-pulse"
              >
                <div className="h-4 w-3/4 rounded bg-[#102A21]" />
                <div className="h-3 w-1/2 rounded bg-[#102A21]" />
              </div>
            ))}
          </div>
        ) : recent.length === 0 ? (
          <div className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-8 text-center">
            <FolderOpen className="w-8 h-8 text-[#63887A] mx-auto mb-2" />
            <p className="text-sm text-[#93B8AA]">{copy.home.emptyProjects}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {recent.map((proj) => (
              <div
                key={proj.id}
                onClick={() => onOpenProject(proj, 'preview')}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onOpenProject(proj, 'preview');
                }}
                className="group rounded-2xl bg-[#0B1F18] hover:bg-[#102A21] border border-emerald-500/15 hover:border-emerald-400/35 p-5 transition-colors cursor-pointer flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-semibold text-[#ECFDF5] line-clamp-1">
                      {proj.name}
                    </h3>
                    <button
                      type="button"
                      onClick={(e) => handleCopyId(proj.id, e)}
                      title={`Copy ID: ${proj.id}`}
                      aria-label={`Copy ID: ${proj.id}`}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#93B8AA] hover:text-emerald-300 hover:bg-emerald-500/10 shrink-0 -me-2 -mt-2"
                    >
                      {copiedId === proj.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                  <p className="mt-1.5 text-xs text-[#93B8AA] line-clamp-2">
                    {proj.description || proj.visual.topic || 'BornoMotion project'}
                  </p>
                </div>

                <div className="pt-3 border-t border-emerald-500/10 flex items-center justify-between text-xs text-[#7FA697] font-mono-tabular">
                  <span className="truncate">
                    {proj.projectType} · {proj.visual.aspectRatio}
                  </span>
                  <span className="text-emerald-400 group-hover:translate-x-0.5 transition-transform inline-flex items-center gap-1 shrink-0">
                    <Film className="w-3.5 h-3.5" />
                    {copy.home.openShort}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Built-in Templates */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-[#ECFDF5]">
          {copy.home.templates}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {templates.map((tpl) => (
            <div
              key={tpl.id}
              className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="text-xs text-[#E5B84B] font-medium mb-1">
                  {tpl.theme} · {tpl.aspectRatio} · {tpl.projectType}
                </div>
                <h3 className="text-base font-semibold text-[#ECFDF5]">
                  {lang === 'bn' ? tpl.nameBn : tpl.name}
                </h3>
                <p className="mt-1.5 text-xs text-[#93B8AA] leading-relaxed">
                  {lang === 'bn' ? tpl.descriptionBn : tpl.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onUseTemplate(tpl)}
                className="min-h-[42px] w-full rounded-xl bg-[#102A21] hover:bg-emerald-500 hover:text-[#04120C] border border-emerald-500/20 text-emerald-300 font-medium text-sm transition-colors whitespace-nowrap cursor-pointer"
              >
                {copy.home.useTemplate}
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
