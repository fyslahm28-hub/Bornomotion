import React, { useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Copy,
  Download,
  Edit3,
  Film,
  Search,
  Trash2,
} from 'lucide-react';
import type { BornoProject, UILanguage } from '../types/bornomotion';
import { t } from '../i18n/translations';
import { exportProjectBundleZip } from '../utils/videoExporter';

interface ProjectsViewProps {
  lang: UILanguage;
  projects: BornoProject[];
  onOpenProject: (project: BornoProject) => void;
  onRenameProject: (projectId: string, newName: string) => Promise<void>;
  onDuplicateProject: (projectId: string, asTemplate?: boolean) => Promise<void>;
  onDeleteProject: (projectId: string) => Promise<void>;
}

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  lang,
  projects,
  onOpenProject,
  onRenameProject,
  onDuplicateProject,
  onDeleteProject,
}) => {
  const copy = t(lang);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'code' | 'scenes' | 'templates'>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = projects.filter((p) => {
    const matchesSearch =
      !query.trim() ||
      p.name.toLowerCase().includes(query.toLowerCase()) ||
      p.id.toLowerCase().includes(query.toLowerCase()) ||
      p.description.toLowerCase().includes(query.toLowerCase());
    if (!matchesSearch) return false;
    if (filter === 'code') return p.projectType !== 'bornomotion-scenes';
    if (filter === 'scenes') return p.projectType === 'bornomotion-scenes' && !p.isUserTemplate;
    if (filter === 'templates') return Boolean(p.isUserTemplate);
    return true;
  });

  const handleExportZip = async (proj: BornoProject) => {
    const blob = await exportProjectBundleZip(proj);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${proj.name.replace(/[^a-zA-Z0-9_-]/g, '_')}_bundle.zip`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#ECFDF5]">
            {copy.projects.title}
          </h1>
          <p className="text-xs text-[#93B8AA] mt-0.5 tabular-nums">
            {projects.length} {copy.projects.savedCount}
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#7FA697] absolute start-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={copy.projects.searchPlaceholder}
            className="w-full min-h-[42px] rounded-xl bg-[#0B1F18] border border-emerald-500/20 ps-9 pe-3 text-sm text-[#ECFDF5] focus:border-emerald-400 focus:outline-none"
          />
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#0B1F18] border border-emerald-500/15 w-fit">
        {[
          { id: 'all', label: copy.projects.all },
          { id: 'code', label: copy.projects.codeProjects },
          { id: 'scenes', label: copy.projects.sceneStories },
          { id: 'templates', label: copy.projects.userTemplates },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id as typeof filter)}
            className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              filter === f.id
                ? 'bg-[#102A21] text-emerald-300 border border-emerald-500/30'
                : 'text-[#93B8AA] hover:text-[#ECFDF5]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-10 text-center text-sm text-[#93B8AA]">
          {copy.projects.emptySearch}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((proj) => (
            <div
              key={proj.id}
              className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 flex flex-col justify-between gap-4"
            >
              <div>
                {editingId === proj.id ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={renameVal}
                      onChange={(e) => setRenameVal(e.target.value)}
                      className="flex-1 min-h-[36px] rounded-lg bg-[#06140F] border border-emerald-400 px-2.5 text-sm text-[#ECFDF5]"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (renameVal.trim()) {
                          await onRenameProject(proj.id, renameVal.trim());
                        }
                        setEditingId(null);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-500 text-[#04120C] text-xs font-semibold cursor-pointer"
                    >
                      {copy.common.save}
                    </button>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-semibold text-[#ECFDF5] line-clamp-1">
                      {proj.name}
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(proj.id);
                        setRenameVal(proj.name);
                      }}
                      title="Rename"
                      className="p-1.5 rounded-lg text-[#93B8AA] hover:text-emerald-300 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <div className="mt-1 flex items-center gap-2 text-xs font-mono-tabular text-[#7FA697]">
                  <span className="truncate">{proj.id}</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(proj.id);
                      setCopiedId(proj.id);
                      setTimeout(() => setCopiedId(null), 1500);
                    }}
                    className="text-emerald-400 hover:text-emerald-300 cursor-pointer shrink-0"
                    title="Copy Project ID"
                  >
                    {copiedId === proj.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>

                <p className="mt-2 text-xs text-[#93B8AA] line-clamp-2">
                  {proj.description || proj.visual.topic}
                </p>

                <div className="mt-3 text-xs text-[#7FA697] font-mono-tabular">
                  {proj.projectType} · {proj.visual.aspectRatio} · {proj.visual.fps}fps ·{' '}
                  {new Date(proj.updatedAt).toLocaleDateString()}
                </div>
              </div>

              {confirmDeleteId === proj.id ? (
                <div className="rounded-xl bg-red-950/40 border border-red-500/30 p-3 flex items-center justify-between gap-2">
                  <span className="text-xs text-red-200">
                    {copy.projects.deleteConfirm}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2.5 py-1 rounded-lg bg-[#102A21] text-xs text-[#ECFDF5] cursor-pointer"
                    >
                      {copy.projects.cancelDelete}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await onDeleteProject(proj.id);
                        setConfirmDeleteId(null);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-red-500 text-white text-xs font-semibold cursor-pointer"
                    >
                      {copy.projects.yesDelete}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="pt-3 border-t border-emerald-500/10 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenProject(proj)}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-semibold text-xs cursor-pointer"
                  >
                    <Film className="w-3.5 h-3.5" />
                    {copy.projects.openStudio}
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onDuplicateProject(proj.id, false)}
                      title="Duplicate Project"
                      aria-label="Duplicate Project"
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[#102A21] text-[#93B8AA] hover:text-[#ECFDF5] cursor-pointer"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateProject(proj.id, true)}
                      title="Save as User Template"
                      aria-label="Save as User Template"
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[#102A21] text-[#93B8AA] hover:text-[#E5B84B] cursor-pointer"
                    >
                      <BookmarkPlus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportZip(proj)}
                      title="Export Project ZIP"
                      aria-label="Export Project ZIP"
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[#102A21] text-[#93B8AA] hover:text-emerald-300 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(proj.id)}
                      title="Delete Project"
                      aria-label="Delete Project"
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-red-950/60 text-[#93B8AA] hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
