import React, { useMemo, useRef, useState } from 'react';
import {
  Captions,
  ChevronDown,
  Cpu,
  Download,
  ExternalLink,
  Film,
  Languages,
  Loader2,
  Music,
  Ratio,
  RotateCcw,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  Upload,
  Volume2,
} from 'lucide-react';
import type {
  AutoAspectRatio,
  BengaliFontFamily,
  BornoProject,
  CaptionAlign,
  CaptionStyle,
  ContentLanguage,
  DurationPreset,
  MusicSfxMode,
  MusicStyle,
  NarrationCredentialsState,
  NarrationProviderId,
  ProjectTheme,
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
import { CAPTION_STYLE_LABELS, CAPTION_STYLES_CATALOG } from '../utils/bornoCatalog';
import { generateSrtFromScenes } from '../utils/audioEngine';
import { CopyBtn } from './ui/CopyPasteButtons';
import { ProviderSelector } from './ui/ProviderSelector';
import { SelectDropdown } from './ui/SelectDropdown';

export type StudioSettingsSectionId =
  | 'video'
  | 'advanced'
  | 'languageVoice'
  | 'aspectDuration'
  | 'providerModel'
  | 'subtitleSrt'
  | 'audioMusic'
  | 'export';

export interface CreateStudioSettingsProps {
  lang: UILanguage;
  activeProject: BornoProject | null;
  // Prompt / generation parameters
  duration: DurationPreset;
  setDuration: (v: DurationPreset) => void;
  aspectRatio: AutoAspectRatio;
  setAspectRatio: (v: AutoAspectRatio) => void;
  fps: 24 | 30;
  setFps: (v: 24 | 30) => void;
  visualStyle: VisualStylePreset;
  setVisualStyle: (v: VisualStylePreset) => void;
  theme: ProjectTheme;
  setTheme: (v: ProjectTheme) => void;
  selectedSkillId: string;
  setSelectedSkillId: (v: string) => void;
  availableSkills: PublicSkillSummary[];
  visualAssetsMode: VisualAssetsMode;
  setVisualAssetsMode: (v: VisualAssetsMode) => void;
  transitionsMode: TransitionsMode;
  setTransitionsMode: (v: TransitionsMode) => void;
  fontFamily: BengaliFontFamily;
  setFontFamily: (v: BengaliFontFamily) => void;
  endCardEnabled: boolean;
  setEndCardEnabled: (v: boolean) => void;
  endCardText: string;
  setEndCardText: (v: string) => void;
  autoColorPalette: boolean;
  setAutoColorPalette: (v: boolean) => void;

  // Language & Voice
  contentLanguage: ContentLanguage;
  setContentLanguage: (v: ContentLanguage) => void;
  voiceMode: VoiceSelectionMode;
  setVoiceMode: (v: VoiceSelectionMode) => void;
  aiVoiceReplyEnabled: boolean;
  setAiVoiceReplyEnabled: (v: boolean) => void;
  narrationCredentials?: NarrationCredentialsState;
  synthesizingTts: boolean;
  ttsStatusMessage: string | null;
  onSynthesizeProjectNarration: () => void;

  // Provider & Model
  providers: ProviderConfig[];
  selectedProviderId: string;
  setSelectedProviderId: (v: string) => void;
  selectedModelId: string;
  setSelectedModelId: (v: string) => void;
  onNavigateSettings?: () => void;

  // Subtitle & SRT
  subtitlesMode: SubtitlesMode;
  setSubtitlesMode: (v: SubtitlesMode) => void;
  captionStyle: CaptionStyle;
  setCaptionStyle: (v: CaptionStyle) => void;
  captionAlign: CaptionAlign;
  setCaptionAlign: (v: CaptionAlign) => void;
  captionSize: number;
  setCaptionSize: (v: number) => void;
  srtNotes: string;
  setSrtNotes: (v: string) => void;

  // Audio & Music
  musicSfxMode: MusicSfxMode;
  setMusicSfxMode: (v: MusicSfxMode) => void;
  musicVolume: number;
  setMusicVolume: (v: number) => void;
  sfxVolume: number;
  setSfxVolume: (v: number) => void;
  autoSfx: boolean;
  setAutoSfx: (v: boolean) => void;
  fadeOutEnabled: boolean;
  setFadeOutEnabled: (v: boolean) => void;
  onUploadCustomAudio: (kind: 'voice' | 'music', file: File) => void;

  // Advanced
  planFirst: boolean;
  setPlanFirst: (v: boolean) => void;
  autoRepairEnabled: boolean;
  onResetAllToAuto: () => void;
  onOpenFullEditor?: () => void;

  // Export
  exportQuality: '720p' | '1080p' | '4K';
  setExportQuality: (v: '720p' | '1080p' | '4K') => void;
  canHighResExport: boolean;
  exporting: boolean;
  exportProgress: number;
  onExportVideo: () => void;
  onCancelExport: () => void;

  // Live update helper when activeProject is loaded
  onUpdateActiveProject: (updater: (prev: BornoProject) => BornoProject) => void;
}

const DURATIONS: DurationPreset[] = ['Auto', '15s', '30s', '45s', '60s', '90s', '2m', '3m', '5m', '10m'];
const ASPECTS: AutoAspectRatio[] = ['Auto', '9:16', '16:9', '1:1', '4:5'];
const LANGUAGES: ContentLanguage[] = ['Auto', 'Bengali', 'English', 'Bengali+English', 'Hindi', 'Urdu', 'Nepali'];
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
const FONTS: BengaliFontFamily[] = [
  'Noto Sans Bengali',
  'Hind Siliguri',
  'Anek Bangla',
  'Tiro Bangla',
];

export const CreateStudioSettings: React.FC<CreateStudioSettingsProps> = (props) => {
  const {
    lang,
    activeProject,
    duration,
    setDuration,
    aspectRatio,
    setAspectRatio,
    fps,
    setFps,
    visualStyle,
    setVisualStyle,
    theme,
    setTheme,
    selectedSkillId,
    setSelectedSkillId,
    availableSkills,
    visualAssetsMode,
    setVisualAssetsMode,
    transitionsMode,
    setTransitionsMode,
    fontFamily,
    setFontFamily,
    endCardEnabled,
    setEndCardEnabled,
    endCardText,
    setEndCardText,
    autoColorPalette,
    setAutoColorPalette,
    contentLanguage,
    setContentLanguage,
    voiceMode,
    setVoiceMode,
    aiVoiceReplyEnabled,
    setAiVoiceReplyEnabled,
    narrationCredentials,
    synthesizingTts,
    ttsStatusMessage,
    onSynthesizeProjectNarration,
    providers,
    selectedProviderId,
    setSelectedProviderId,
    selectedModelId,
    setSelectedModelId,
    onNavigateSettings,
    subtitlesMode,
    setSubtitlesMode,
    captionStyle,
    setCaptionStyle,
    captionAlign,
    setCaptionAlign,
    captionSize,
    setCaptionSize,
    srtNotes,
    setSrtNotes,
    musicSfxMode,
    setMusicSfxMode,
    musicVolume,
    setMusicVolume,
    sfxVolume,
    setSfxVolume,
    autoSfx,
    setAutoSfx,
    fadeOutEnabled,
    setFadeOutEnabled,
    onUploadCustomAudio,
    planFirst,
    setPlanFirst,
    autoRepairEnabled,
    onResetAllToAuto,
    onOpenFullEditor,
    exportQuality,
    setExportQuality,
    canHighResExport,
    exporting,
    exportProgress,
    onExportVideo,
    onCancelExport,
    onUpdateActiveProject,
  } = props;

  const isBn = lang === 'bn';
  const copy = t(lang);
  // All 8 settings sections start collapsed by default
  const [openSection, setOpenSection] = useState<StudioSettingsSectionId | null>(null);
  const [showRawJson, setShowRawJson] = useState(false);

  const srtFileRef = useRef<HTMLInputElement>(null);
  const voiceUploadRef = useRef<HTMLInputElement>(null);
  const musicUploadRef = useRef<HTMLInputElement>(null);

  const toggleSection = (id: StudioSettingsSectionId) => {
    setOpenSection((prev) => (prev === id ? null : id));
  };

  const effectiveProvider = useMemo(() => {
    if (selectedProviderId !== 'auto') {
      return providers.find((p) => p.id === selectedProviderId) || null;
    }
    return providers.find((p) => p.enabled) || providers[0] || null;
  }, [providers, selectedProviderId]);

  const modelOptions = useMemo(() => {
    const models = effectiveProvider?.availableModels?.length
      ? effectiveProvider.availableModels
      : effectiveProvider?.modelId
        ? [effectiveProvider.modelId]
        : [];
    return [
      {
        value: 'auto',
        label: isBn ? 'Auto (প্রোভাইডার ডিফল্ট)' : 'Auto (Provider Default)',
        badge: 'AUTO',
        badgeTone: 'auto' as const,
      },
      ...models.map((m) => ({
        value: m,
        label: m,
      })),
    ];
  }, [effectiveProvider, isBn]);

  const generatedSrt = useMemo(() => {
    if (!activeProject || activeProject.scenes.length === 0) return '';
    return generateSrtFromScenes(activeProject.scenes);
  }, [activeProject]);

  const activeJsonString = useMemo(() => {
    if (!activeProject) return '';
    return JSON.stringify(
      {
        name: activeProject.name,
        projectType: activeProject.projectType,
        visual: activeProject.visual,
        audio: { ...activeProject.audio, voiceoverDataUrl: undefined, musicDataUrl: undefined },
        scenes: activeProject.scenes,
      },
      null,
      2,
    );
  }, [activeProject]);

  const activeAspectLabel = activeProject?.visual.aspectRatio || aspectRatio;
  const activeDurLabel = activeProject
    ? `${Math.round(activeProject.scenes.reduce((a, s) => a + s.durationSec, 0))}s`
    : duration;
  const activeLangLabel = activeProject?.language || contentLanguage;
  const activeThemeLabel = activeProject?.theme || theme;
  const activeProviderLabel =
    selectedProviderId === 'auto'
      ? `Auto (${effectiveProvider?.name || 'Router'})`
      : effectiveProvider?.name || selectedProviderId;
  const autoOptionLabel = isBn ? 'Auto (এজেন্ট বুঝে নেবে)' : 'Auto (Smart)';

  const panels: Array<{
    id: StudioSettingsSectionId;
    title: string;
    summary: string;
    icon: React.FC<{ className?: string }>;
    content: React.ReactNode;
  }> = [
    {
      id: 'video',
      title: isBn ? 'ভিডিও সেটিংস' : 'Video Settings',
      summary: `${visualStyle} · ${activeThemeLabel} · ${fontFamily}`,
      icon: Film,
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <SelectDropdown
            label={copy.create.visualStyleLabel}
            value={visualStyle}
            onChange={setVisualStyle}
            options={VISUAL_STYLES.map((st) => ({
              value: st,
              label: st === 'Auto' ? autoOptionLabel : st,
              badge: st === 'Auto' ? 'AUTO' : undefined,
              badgeTone: 'auto',
            }))}
          />
          <SelectDropdown
            label={copy.create.theme}
            value={theme}
            onChange={(next) => {
              setTheme(next);
              if (activeProject && next !== 'Auto') {
                onUpdateActiveProject((p) => ({ ...p, theme: next }));
              }
            }}
            options={THEMES.map((th) => ({
              value: th,
              label: th === 'Auto' ? autoOptionLabel : th,
              badge: th === 'Auto' ? 'AUTO' : undefined,
              badgeTone: 'auto',
            }))}
          />
          <SelectDropdown
            label={copy.create.skillSelectorLabel}
            value={selectedSkillId}
            onChange={setSelectedSkillId}
            options={[
              {
                value: 'auto',
                label: copy.create.skillAutoLabel,
                badge: 'AUTO',
                badgeTone: 'auto',
              },
              ...availableSkills.map((sk) => ({
                value: sk.id,
                label: isBn ? sk.nameBn : sk.nameEn,
                sublabel: isBn ? sk.descriptionBn : undefined,
              })),
            ]}
          />
          <SelectDropdown
            label={copy.create.visualAssetsLabel}
            value={visualAssetsMode}
            onChange={setVisualAssetsMode}
            options={ASSET_MODES.map((m) => ({
              value: m,
              label: m === 'Auto' ? autoOptionLabel : m,
              badge: m === 'Auto' ? 'AUTO' : undefined,
              badgeTone: 'auto',
            }))}
          />
          <SelectDropdown
            label={copy.create.transitionsLabel}
            value={transitionsMode}
            onChange={(next) => {
              setTransitionsMode(next);
              if (activeProject && next !== 'Auto') {
                onUpdateActiveProject((p) => ({
                  ...p,
                  scenes: p.scenes.map((sc) => ({ ...sc, transition: next })),
                }));
              }
            }}
            options={TRANSITION_MODES.map((tr) => ({
              value: tr,
              label: tr === 'Auto' ? autoOptionLabel : tr,
              badge: tr === 'Auto' ? 'AUTO' : undefined,
              badgeTone: 'auto',
            }))}
          />
          <SelectDropdown
            label={isBn ? 'ফন্ট' : 'Font Family'}
            value={fontFamily}
            onChange={(next) => {
              setFontFamily(next);
              if (activeProject) {
                onUpdateActiveProject((p) => ({
                  ...p,
                  visual: { ...p.visual, fontFamily: next },
                }));
              }
            }}
            options={FONTS.map((f) => ({ value: f, label: f }))}
          />

          <div className="sm:col-span-2 lg:col-span-3 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <label className="min-h-[44px] flex items-center justify-between gap-3 rounded-xl bg-[#06140F] border border-emerald-500/15 px-3.5 py-2 cursor-pointer">
              <span className="text-xs text-[#ECFDF5]">
                {isBn ? 'ভিডিওর শেষে এন্ড-কার্ড দেখাও' : 'Show End Card at Finale'}
              </span>
              <input
                type="checkbox"
                checked={endCardEnabled}
                onChange={(e) => {
                  const val = e.target.checked;
                  setEndCardEnabled(val);
                  if (activeProject) {
                    onUpdateActiveProject((p) => ({
                      ...p,
                      visual: { ...p.visual, endCardEnabled: val },
                    }));
                  }
                }}
                className="accent-emerald-400 w-4 h-4"
              />
            </label>
            <label className="min-h-[44px] flex items-center justify-between gap-3 rounded-xl bg-[#06140F] border border-emerald-500/15 px-3.5 py-2 cursor-pointer">
              <span className="text-xs text-[#ECFDF5]">
                {isBn ? 'অটো কালার প্যালেট' : 'Auto Color Palette'}
              </span>
              <input
                type="checkbox"
                checked={autoColorPalette}
                onChange={(e) => {
                  const val = e.target.checked;
                  setAutoColorPalette(val);
                  if (activeProject) {
                    onUpdateActiveProject((p) => ({
                      ...p,
                      visual: { ...p.visual, autoColorPalette: val },
                    }));
                  }
                }}
                className="accent-emerald-400 w-4 h-4"
              />
            </label>
          </div>

          {endCardEnabled && (
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs text-[#93B8AA] mb-1.5">
                {isBn ? 'এন্ড-কার্ড লেখা' : 'End Card Text'}
              </label>
              <input
                type="text"
                value={endCardText}
                onChange={(e) => {
                  const val = e.target.value;
                  setEndCardText(val);
                  if (activeProject) {
                    onUpdateActiveProject((p) => ({
                      ...p,
                      visual: { ...p.visual, endCardText: val },
                    }));
                  }
                }}
                className="w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5] focus:border-emerald-400 focus:outline-none"
              />
            </div>
          )}
        </div>
      ),
    },
    {
      id: 'advanced',
      title: isBn ? 'অ্যাডভান্সড সেটিংস' : 'Advanced Settings',
      summary: `${planFirst ? (isBn ? 'আগে প্ল্যান দেখাবে' : 'Plan first') : (isBn ? 'সরাসরি তৈরি' : 'Direct build')} · Auto-repair ${autoRepairEnabled ? 'ON' : 'OFF'}`,
      icon: SlidersHorizontal,
      content: (
        <div className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="min-h-[44px] flex items-center justify-between gap-3 rounded-xl bg-[#06140F] border border-emerald-500/15 px-3.5 py-2.5 cursor-pointer">
              <div>
                <div className="text-xs font-medium text-[#ECFDF5]">
                  {copy.create.planFirst}
                </div>
                <div className="text-[11px] text-[#93B8AA]">
                  {isBn
                    ? 'চালু থাকলে ভিডিও তৈরির আগে দৃশ্য পরিকল্পনা অনুমোদন চাইবে'
                    : 'Ask confirmation on storyboard plan before building'}
                </div>
              </div>
              <input
                type="checkbox"
                checked={planFirst}
                onChange={(e) => setPlanFirst(e.target.checked)}
                className="accent-emerald-400 w-4 h-4 shrink-0"
              />
            </label>

            <div className="rounded-xl bg-[#06140F] border border-emerald-500/15 px-3.5 py-2.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-[#ECFDF5]">
                  {isBn ? 'সবকিছু অটো মোডে ফেরান' : 'Reset Studio Settings'}
                </div>
                <div className="text-[11px] text-[#93B8AA]">
                  {isBn ? 'ম্যানুয়াল পছন্দগুলো Auto-তে নেবে' : 'Restore parameters to Auto'}
                </div>
              </div>
              <button
                type="button"
                onClick={onResetAllToAuto}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-lg bg-[#102A21] hover:bg-[#16382C] border border-emerald-500/25 text-xs text-emerald-300 cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isBn ? 'রিসেট' : 'Reset'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {activeProject && onOpenFullEditor && (
              <button
                type="button"
                onClick={onOpenFullEditor}
                className="min-h-[42px] inline-flex items-center gap-2 px-4 rounded-xl bg-[#102A21] hover:bg-[#16382C] border border-emerald-500/25 text-xs font-semibold text-[#ECFDF5] cursor-pointer"
              >
                <ExternalLink className="w-4 h-4 text-emerald-400" />
                <span>
                  {isBn
                    ? 'সম্পূর্ণ টাইমলাইন ও সিন এডিটর খুলুন'
                    : 'Open Full Scene & Timeline Editor'}
                </span>
              </button>
            )}
            {activeProject && (
              <button
                type="button"
                onClick={() => setShowRawJson((v) => !v)}
                className="min-h-[42px] inline-flex items-center gap-2 px-4 rounded-xl bg-[#06140F] hover:bg-[#102A21] border border-emerald-500/20 text-xs text-[#93B8AA] hover:text-[#ECFDF5] cursor-pointer"
              >
                <Settings2 className="w-4 h-4 text-[#E5B84B]" />
                <span>
                  {showRawJson
                    ? isBn
                      ? 'প্রজেক্ট JSON লুকান'
                      : 'Hide Project JSON'
                    : isBn
                      ? 'প্রজেক্ট JSON দেখুন'
                      : 'View Project JSON'}
                </span>
              </button>
            )}
          </div>

          {showRawJson && activeProject && (
            <div className="rounded-xl bg-[#06140F] border border-emerald-500/15 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono-tabular text-emerald-300">
                  {activeProject.entryFile || 'project.json'}
                </span>
                <CopyBtn value={activeJsonString} />
              </div>
              <pre className="max-h-56 overflow-auto text-[11px] font-mono-tabular text-[#93B8AA] whitespace-pre-wrap">
                {activeJsonString}
              </pre>
            </div>
          )}
        </div>
      ),
    },
    {
      id: 'languageVoice',
      title: isBn ? 'ভাষা ও ভয়েস' : 'Language and Voice',
      summary: `${activeLangLabel} · ${voiceMode === 'Auto' ? 'Voice Auto' : voiceMode}`,
      icon: Languages,
      content: (
        <div className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <SelectDropdown
              label={copy.create.language}
              value={contentLanguage}
              onChange={(next) => {
                setContentLanguage(next);
                if (activeProject && next !== 'Auto') {
                  onUpdateActiveProject((p) => ({ ...p, language: next }));
                }
              }}
              options={LANGUAGES.map((l) => ({
                value: l,
                label: l === 'Auto' ? autoOptionLabel : l,
                badge: l === 'Auto' ? 'AUTO' : undefined,
                badgeTone: 'auto',
              }))}
            />
            <SelectDropdown
              label={copy.create.voiceNarrationLabel}
              value={voiceMode}
              onChange={(next) => {
                setVoiceMode(next);
                if (activeProject && next !== 'Auto') {
                  onUpdateActiveProject((p) => ({
                    ...p,
                    audio: { ...p.audio, narrationProvider: next as NarrationProviderId },
                  }));
                }
              }}
              options={VOICE_MODES.map((v) => ({
                value: v,
                label:
                  v === 'Auto'
                    ? autoOptionLabel
                    : v === 'none'
                      ? isBn
                        ? 'ভয়েস ছাড়া (স্ক্রিপ্ট + মিউজিক)'
                        : 'No TTS (Music & Captions)'
                      : v === 'elevenlabs'
                        ? `ElevenLabs${narrationCredentials?.elevenlabs.configured ? ' ✓' : ''}`
                        : `Cartesia${narrationCredentials?.cartesia.configured ? ' ✓' : ''}`,
                badge: v === 'Auto' ? 'AUTO' : undefined,
                badgeTone: 'auto',
              }))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="min-h-[44px] flex items-center justify-between gap-3 rounded-xl bg-[#06140F] border border-emerald-500/15 px-3.5 py-2 cursor-pointer">
              <div>
                <div className="text-xs font-medium text-[#ECFDF5]">
                  {isBn ? 'চ্যাটে AI-এর ভয়েস উত্তর' : 'Spoken AI Chat Replies'}
                </div>
                <div className="text-[11px] text-[#93B8AA]">
                  {isBn ? 'চ্যাটের উত্তর স্বয়ংক্রিয়ভাবে পড়ে শোনাবে' : 'Automatically read AI replies aloud'}
                </div>
              </div>
              <input
                type="checkbox"
                checked={aiVoiceReplyEnabled}
                onChange={(e) => setAiVoiceReplyEnabled(e.target.checked)}
                className="accent-emerald-400 w-4 h-4 shrink-0"
              />
            </label>

            <div className="rounded-xl bg-[#06140F] border border-emerald-500/15 px-3.5 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-medium text-[#ECFDF5]">
                  {isBn ? 'ভিডিও ন্যারেশন তৈরি করুন' : 'Generate Scene Voiceover'}
                </div>
                <div className="text-[11px] text-[#93B8AA] truncate">
                  {activeProject
                    ? `${activeProject.scenes.length} ${isBn ? 'টি দৃশ্যের স্ক্রিপ্ট' : 'scenes ready'}`
                    : isBn
                      ? 'প্রথমে ভিডিও তৈরি করুন'
                      : 'Create a video first'}
                </div>
              </div>
              <button
                type="button"
                disabled={!activeProject || activeProject.scenes.length === 0 || synthesizingTts}
                onClick={onSynthesizeProjectNarration}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-[#04120C] text-xs font-semibold cursor-pointer shrink-0"
              >
                {synthesizingTts ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
                <span>{isBn ? 'ভয়েস যোগ করুন' : 'Synthesize'}</span>
              </button>
            </div>
          </div>

          {ttsStatusMessage && (
            <p className="text-xs text-[#FDE68A]">{ttsStatusMessage}</p>
          )}
        </div>
      ),
    },
    {
      id: 'aspectDuration',
      title: isBn ? 'অনুপাত ও সময়কাল' : 'Aspect Ratio and Duration',
      summary: `${activeAspectLabel} · ${activeDurLabel} · ${activeProject?.visual.fps || fps} FPS`,
      icon: Ratio,
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <SelectDropdown
            label={copy.create.aspectRatio}
            value={aspectRatio}
            onChange={(next) => {
              setAspectRatio(next);
              if (activeProject && next !== 'Auto') {
                onUpdateActiveProject((p) => ({
                  ...p,
                  visual: { ...p.visual, aspectRatio: next },
                }));
              }
            }}
            options={ASPECTS.map((ar) => ({
              value: ar,
              label:
                ar === 'Auto'
                  ? autoOptionLabel
                  : `${ar} (${ar === '9:16' ? 'Vertical' : ar === '16:9' ? 'Wide' : ar === '1:1' ? 'Square' : 'Portrait'})`,
              badge: ar === 'Auto' ? 'AUTO' : undefined,
              badgeTone: 'auto',
            }))}
          />
          <SelectDropdown
            label={copy.create.duration}
            value={duration}
            onChange={setDuration}
            options={DURATIONS.map((d) => ({
              value: d,
              label: d === 'Auto' ? autoOptionLabel : d,
              badge: d === 'Auto' ? 'AUTO' : undefined,
              badgeTone: 'auto',
            }))}
          />
          <SelectDropdown
            label={isBn ? 'ফ্রেম রেট (FPS)' : 'Frame Rate (FPS)'}
            value={String(fps) as '24' | '30'}
            onChange={(next) => {
              const num = Number(next) === 24 ? 24 : 30;
              setFps(num);
              if (activeProject) {
                onUpdateActiveProject((p) => ({
                  ...p,
                  visual: { ...p.visual, fps: num },
                }));
              }
            }}
            options={[
              { value: '30', label: '30 FPS (Smooth)' },
              { value: '24', label: '24 FPS (Cinematic)' },
            ]}
          />
        </div>
      ),
    },
    {
      id: 'providerModel',
      title: isBn ? 'AI প্রোভাইডার ও মডেল' : 'AI Provider and Model',
      summary: `${activeProviderLabel} · ${selectedModelId === 'auto' ? 'Auto Model' : selectedModelId}`,
      icon: Cpu,
      content: (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <ProviderSelector
              label={copy.create.primaryProvider}
              value={selectedProviderId}
              providers={providers}
              onChange={(nextId) => {
                setSelectedProviderId(nextId);
                setSelectedModelId('auto');
              }}
              includeAutoOption
              autoTitle={copy.create.autoProviderTitle}
              autoBadge="AUTO"
              activeLabel={copy.settings.activeTag}
              configuredLabel={copy.settings.configuredTag}
              setupNeededLabel={copy.settings.setupNeededTag}
              disabledLabel={copy.create.disabledTag}
            />
            <SelectDropdown
              label={isBn ? 'মডেল নির্বাচন' : 'Model Override'}
              value={selectedModelId}
              onChange={setSelectedModelId}
              options={modelOptions}
            />
          </div>
          {onNavigateSettings && (
            <button
              type="button"
              onClick={onNavigateSettings}
              className="min-h-[38px] inline-flex items-center gap-1.5 text-xs text-emerald-400 hover:underline cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {isBn
                  ? 'প্রোভাইডার API কী ও সংযোগ পরিচালনা করুন →'
                  : 'Manage API keys & provider health in Settings →'}
              </span>
            </button>
          )}
        </div>
      ),
    },
    {
      id: 'subtitleSrt',
      title: isBn ? 'সাবটাইটেল ও SRT' : 'Subtitle and SRT',
      summary: `${subtitlesMode} · ${CAPTION_STYLE_LABELS[captionStyle] || captionStyle}`,
      icon: Captions,
      content: (
        <div className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <SelectDropdown
              label={copy.create.subtitlesLabel}
              value={subtitlesMode}
              onChange={(next) => {
                setSubtitlesMode(next);
                if (activeProject && next !== 'Auto') {
                  onUpdateActiveProject((p) => ({
                    ...p,
                    visual: { ...p.visual, captionEnabled: next === 'enabled' },
                  }));
                }
              }}
              options={SUBTITLE_MODES.map((s) => ({
                value: s,
                label: s === 'Auto' ? autoOptionLabel : s,
                badge: s === 'Auto' ? 'AUTO' : undefined,
                badgeTone: 'auto',
              }))}
            />
            <SelectDropdown
              label={isBn ? 'ক্যাপশন স্টাইল' : 'Caption Style'}
              value={captionStyle}
              onChange={(next) => {
                setCaptionStyle(next);
                if (activeProject) {
                  onUpdateActiveProject((p) => ({
                    ...p,
                    visual: { ...p.visual, captionStyle: next },
                  }));
                }
              }}
              options={CAPTION_STYLES_CATALOG.map((cs) => ({
                value: cs,
                label: CAPTION_STYLE_LABELS[cs] || cs,
              }))}
            />
            <SelectDropdown
              label={isBn ? 'অবস্থান (Alignment)' : 'Caption Alignment'}
              value={captionAlign}
              onChange={(next) => {
                setCaptionAlign(next);
                if (activeProject) {
                  onUpdateActiveProject((p) => ({
                    ...p,
                    visual: { ...p.visual, captionAlign: next },
                  }));
                }
              }}
              options={[
                { value: 'center', label: isBn ? 'মাঝখানে (Center)' : 'Center' },
                { value: 'left', label: isBn ? 'বামে (Left)' : 'Left' },
                { value: 'right', label: isBn ? 'ডানে (Right)' : 'Right' },
              ]}
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs text-[#93B8AA] mb-1">
              <span>{isBn ? 'ফন্ট সাইজ (সাবটাইটেল)' : 'Caption Font Size'}</span>
              <span className="font-mono-tabular text-emerald-300">{captionSize}px</span>
            </div>
            <input
              type="range"
              min={14}
              max={36}
              step={1}
              value={captionSize}
              onChange={(e) => {
                const sz = Number(e.target.value);
                setCaptionSize(sz);
                if (activeProject) {
                  onUpdateActiveProject((p) => ({
                    ...p,
                    visual: { ...p.visual, captionSize: sz },
                  }));
                }
              }}
              className="w-full accent-emerald-400 cursor-pointer"
            />
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs text-[#93B8AA]">
                {isBn
                  ? 'SRT সাবটাইটেল বা স্ক্রিপ্ট নোট (ঐচ্ছিক)'
                  : 'SRT Subtitles or Script Notes (optional)'}
              </label>
              <button
                type="button"
                onClick={() => srtFileRef.current?.click()}
                className="min-h-[34px] inline-flex items-center gap-1.5 px-3 rounded-lg bg-[#102A21] border border-emerald-500/20 text-xs text-emerald-300 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{copy.create.attachSrt}</span>
              </button>
              <input
                ref={srtFileRef}
                type="file"
                accept=".srt,.txt,.md"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setSrtNotes(await file.text());
                }}
                className="hidden"
              />
            </div>
            <textarea
              rows={3}
              value={srtNotes}
              onChange={(e) => setSrtNotes(e.target.value)}
              placeholder={
                isBn
                  ? 'SRT টাইমকোড বা স্ক্রিপ্ট নোট এখানে পেস্ট করুন...'
                  : 'Paste SRT timecodes or script notes here...'
              }
              className="w-full rounded-xl bg-[#06140F] border border-emerald-500/20 focus:border-emerald-400 focus:outline-none p-3 text-xs font-mono-tabular text-[#ECFDF5] placeholder:text-[#5B7E70]"
            />
          </div>

          {generatedSrt && (
            <div className="rounded-xl bg-[#06140F] border border-emerald-500/15 p-3 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-emerald-300">
                  {isBn ? 'বর্তমান ভিডিওর SRT আউটপুট' : 'Live Generated SRT'}
                </span>
                <CopyBtn value={generatedSrt} />
              </div>
              <pre className="max-h-36 overflow-auto text-[11px] font-mono-tabular text-[#93B8AA] whitespace-pre-wrap">
                {generatedSrt}
              </pre>
            </div>
          )}
        </div>
      ),
    },
    {
      id: 'audioMusic',
      title: isBn ? 'অডিও ও মিউজিক' : 'Audio and Music',
      summary: `${activeProject?.audio.musicStyle || musicSfxMode} · ${Math.round(musicVolume * 100)}%`,
      icon: Music,
      content: (
        <div className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <SelectDropdown
              label={copy.create.musicSfxLabel}
              value={musicSfxMode}
              onChange={(next) => {
                setMusicSfxMode(next);
                if (activeProject && next !== 'Auto') {
                  onUpdateActiveProject((p) => ({
                    ...p,
                    audio: { ...p.audio, musicStyle: next as MusicStyle },
                  }));
                }
              }}
              options={MUSIC_MODES.map((m) => ({
                value: m,
                label: m === 'Auto' ? autoOptionLabel : m,
                badge: m === 'Auto' ? 'AUTO' : undefined,
                badgeTone: 'auto',
              }))}
            />

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={!activeProject}
                onClick={() => voiceUploadRef.current?.click()}
                className="min-h-[44px] mt-auto inline-flex items-center justify-center gap-1.5 px-3 rounded-xl bg-[#06140F] hover:bg-[#102A21] disabled:opacity-45 border border-emerald-500/20 text-xs text-[#ECFDF5] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-emerald-400" />
                <span className="truncate">{isBn ? 'ভয়েস আপলোড' : 'Upload Voice'}</span>
              </button>
              <button
                type="button"
                disabled={!activeProject}
                onClick={() => musicUploadRef.current?.click()}
                className="min-h-[44px] mt-auto inline-flex items-center justify-center gap-1.5 px-3 rounded-xl bg-[#06140F] hover:bg-[#102A21] disabled:opacity-45 border border-emerald-500/20 text-xs text-[#ECFDF5] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#E5B84B]" />
                <span className="truncate">{isBn ? 'মিউজিক আপলোড' : 'Upload Music'}</span>
              </button>
              <input
                ref={voiceUploadRef}
                type="file"
                accept="audio/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadCustomAudio('voice', f);
                }}
                className="hidden"
              />
              <input
                ref={musicUploadRef}
                type="file"
                accept="audio/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadCustomAudio('music', f);
                }}
                className="hidden"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <div className="flex items-center justify-between text-xs text-[#93B8AA] mb-1">
                <span>{isBn ? 'মিউজিক ভলিউম' : 'Music Volume'}</span>
                <span className="font-mono-tabular text-emerald-300">
                  {Math.round(musicVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={musicVolume}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setMusicVolume(v);
                  if (activeProject) {
                    onUpdateActiveProject((p) => ({
                      ...p,
                      audio: { ...p.audio, musicVolume: v },
                    }));
                  }
                }}
                className="w-full accent-emerald-400 cursor-pointer"
              />
            </div>
            <div>
              <div className="flex items-center justify-between text-xs text-[#93B8AA] mb-1">
                <span>{isBn ? 'SFX ইফেক্ট ভলিউম' : 'SFX Volume'}</span>
                <span className="font-mono-tabular text-emerald-300">
                  {Math.round(sfxVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={sfxVolume}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setSfxVolume(v);
                  if (activeProject) {
                    onUpdateActiveProject((p) => ({
                      ...p,
                      audio: { ...p.audio, sfxVolume: v },
                    }));
                  }
                }}
                className="w-full accent-emerald-400 cursor-pointer"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="min-h-[44px] flex items-center justify-between gap-3 rounded-xl bg-[#06140F] border border-emerald-500/15 px-3.5 py-2 cursor-pointer">
              <span className="text-xs text-[#ECFDF5]">
                {isBn ? 'অটো সাউন্ড ইফেক্ট (SFX)' : 'Auto Sound Effects'}
              </span>
              <input
                type="checkbox"
                checked={autoSfx}
                onChange={(e) => {
                  const val = e.target.checked;
                  setAutoSfx(val);
                  if (activeProject) {
                    onUpdateActiveProject((p) => ({
                      ...p,
                      audio: { ...p.audio, autoSfx: val },
                    }));
                  }
                }}
                className="accent-emerald-400 w-4 h-4"
              />
            </label>
            <label className="min-h-[44px] flex items-center justify-between gap-3 rounded-xl bg-[#06140F] border border-emerald-500/15 px-3.5 py-2 cursor-pointer">
              <span className="text-xs text-[#ECFDF5]">
                {isBn ? 'শেষে অডিও ফেড-আউট' : 'Audio Fade Out at End'}
              </span>
              <input
                type="checkbox"
                checked={fadeOutEnabled}
                onChange={(e) => {
                  const val = e.target.checked;
                  setFadeOutEnabled(val);
                  if (activeProject) {
                    onUpdateActiveProject((p) => ({
                      ...p,
                      audio: { ...p.audio, fadeOutEnabled: val },
                    }));
                  }
                }}
                className="accent-emerald-400 w-4 h-4"
              />
            </label>
          </div>
        </div>
      ),
    },
    {
      id: 'export',
      title: isBn ? 'এক্সপোর্ট সেটিংস' : 'Export Settings',
      summary: `${exportQuality} · ${activeAspectLabel}`,
      icon: Download,
      content: (
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3.5">
          <div className="flex-1 min-w-0">
            <SelectDropdown
              label={isBn ? 'আউটপুট রেজোলিউশন' : 'Export Resolution'}
              value={exportQuality}
              onChange={setExportQuality}
              options={[
                { value: '720p', label: '720p HD (Fast · Mobile Friendly)' },
                {
                  value: '1080p',
                  label: '1080p Full HD',
                  disabled: !canHighResExport,
                  badge: canHighResExport ? undefined : 'PRO',
                  badgeTone: 'gold',
                },
                {
                  value: '4K',
                  label: '4K Ultra HD',
                  disabled: !canHighResExport,
                  badge: canHighResExport ? undefined : 'PRO',
                  badgeTone: 'gold',
                },
              ]}
            />
          </div>
          {exporting ? (
            <button
              type="button"
              onClick={onCancelExport}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 rounded-xl bg-red-500/20 hover:bg-red-500/30 border border-red-500/35 text-xs font-semibold text-red-200 cursor-pointer shrink-0"
            >
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>
                {exportProgress}% · {isBn ? 'এক্সপোর্ট বাতিল' : 'Cancel Export'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled={!activeProject}
              onClick={onExportVideo}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 rounded-xl bg-[#E5B84B] hover:bg-[#ecc563] disabled:opacity-45 text-[#06140F] font-semibold text-xs cursor-pointer shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>
                {activeProject?.projectType === 'bornomotion-scenes'
                  ? isBn
                    ? `ভিডিও ডাউনলোড (${exportQuality})`
                    : `Export Video (${exportQuality})`
                  : isBn
                    ? 'প্রজেক্ট বান্ডেল (.zip) ডাউনলোড'
                    : 'Export Code Bundle (.zip)'}
              </span>
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <section
      aria-label="Studio Settings"
      className="space-y-2.5"
    >
      {panels.map((panel) => {
        const Icon = panel.icon;
        const isOpen = openSection === panel.id;
        return (
          <div
            key={panel.id}
            className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 overflow-hidden transition-colors"
          >
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => toggleSection(panel.id)}
              className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-3 text-start hover:bg-[#0E261E] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#06140F] border border-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#ECFDF5] truncate">
                    {panel.title}
                  </div>
                  <div className="text-xs text-[#93B8AA] truncate">
                    {panel.summary}
                  </div>
                </div>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-[#93B8AA] shrink-0 transition-transform duration-150 ${
                  isOpen ? 'rotate-180 text-[#E5B84B]' : ''
                }`}
              />
            </button>

            {isOpen && (
              <div className="px-4 pb-4 pt-3 border-t border-emerald-500/12">
                {panel.content}
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
};
