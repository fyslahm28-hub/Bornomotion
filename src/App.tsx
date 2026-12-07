import React, { Suspense, lazy, useEffect, useState, useSyncExternalStore } from 'react';
import {
  CheckCircle2,
  FolderKanban,
  HardDriveDownload,
  Home,
  Loader2,
  Lock,
  PlusSquare,
  Settings,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  BornoProject,
  BundledPreviewResult,
  ClientLicenseState,
  NarrationCredentialsState,
  ProjectTemplate,
  ProviderConfig,
  PublicSkillSummary,
  UILanguage,
} from './types/bornomotion';
import {
  isRtlLanguage,
  t,
} from './i18n/translations';
import { HomeView } from './components/HomeView';
import type { EditorTabId } from './components/EditorWorkspace';
import { LicenseGateView } from './components/LicenseGateView';
import { LanguageSelector } from './components/ui/LanguageSelector';

// Heavy screens load on demand so first paint only carries the shell,
// home and license gate. This is the main fix for slow first loading
// on weak mobile networks.
const CreateView = lazy(() =>
  import('./components/CreateView').then((m) => ({ default: m.CreateView })),
);
const ProjectsView = lazy(() =>
  import('./components/ProjectsView').then((m) => ({ default: m.ProjectsView })),
);
const ToolsView = lazy(() =>
  import('./components/ToolsView').then((m) => ({ default: m.ToolsView })),
);
const EditorWorkspace = lazy(() =>
  import('./components/EditorWorkspace').then((m) => ({ default: m.EditorWorkspace })),
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView })),
);
const OwnerAuthModal = lazy(() =>
  import('./components/OwnerAuthModal').then((m) => ({ default: m.OwnerAuthModal })),
);
import { BrandLogo } from './components/BrandLogo';
import { RouteBoundary } from './components/RouteBoundary';
import type { VerifiedAdminSession } from './components/AdminLicensePanel';
import {
  hasFeaturePermission,
  loadStoredLicenseState,
  revalidateLicenseWithServer,
} from './utils/licenseClient';
import {
  OfflineIndicator,
  PWAInstallButton,
} from './components/PWAMobileControls';
import {
  initAndroidRuntime,
  installNativeApiFetchInterceptor,
  logClientDiagnostic,
  resolveApiUrl,
} from './utils/androidBridge';
const UpdateModal = lazy(() =>
  import('./components/UpdateModal').then((m) => ({ default: m.UpdateModal })),
);
import {
  checkAppUpdates,
  checkPostUpdateCompletion,
  closeOrMinimizeUpdateModal,
  dismissPostUpdateBanner,
  getUpdateSnapshot,
  openUpdateModal,
  refreshInstallPermissionOnResume,
  subscribeUpdateState,
} from './utils/updateClient';

installNativeApiFetchInterceptor();

function ViewLoading() {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-xs text-[#93B8AA]">
      <Loader2 className="w-4 h-4 animate-spin text-[#E5B84B]" />
    </div>
  );
}

type MainDestination = 'home' | 'projects' | 'create' | 'tools' | 'settings';

const LANG_STORAGE_KEY = 'bm_ui_language';
const BOOT_CACHE_KEY = 'bm_boot_cache';
const NAV_STORAGE_KEY = 'bm_nav';
const VALID_LANGS: UILanguage[] = ['bn', 'en', 'hi', 'ur', 'ne'];

function readInitialLanguage(): UILanguage {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY) as UILanguage | null;
    if (saved && VALID_LANGS.includes(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return 'bn';
}

function isHiddenOwnerUrl(): boolean {
  try {
    const hashMatches = window.location.hash === '#owner-auth';
    const queryMatches = new URLSearchParams(window.location.search).get('portal') === 'owner';
    return hashMatches || queryMatches;
  } catch {
    return false;
  }
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [projects, setProjects] = useState<BornoProject[]>([]);
  const [templates, setTemplates] = useState<ProjectTemplate[]>([]);
  const [providers, setProviders] = useState<ProviderConfig[]>([]);
  const [skills, setSkills] = useState<PublicSkillSummary[]>([]);
  const [narrationCredentials, setNarrationCredentials] = useState<NarrationCredentialsState>({
    elevenlabs: {
      configured: false,
      maskedKey: '',
      defaultVoiceId: '',
      defaultModelId: 'eleven_multilingual_v2',
      status: 'unconfigured',
    },
    cartesia: {
      configured: false,
      maskedKey: '',
      defaultVoiceId: '',
      defaultModelId: 'sonic-2',
      status: 'unconfigured',
    },
  });
  const [settings, setSettings] = useState<AppSettings>(() => ({
    uiLanguage: readInitialLanguage(),
    preferredBengaliFont: 'Noto Sans Bengali',
    autoRepairOnImportError: true,
    failoverEnabled: true,
    primaryProviderId: 'gemini-server',
    lastUsedProviderId: 'gemini-server',
  }));

  const [licenseState, setLicenseState] = useState<ClientLicenseState>(() => {
    return loadStoredLicenseState() || { activated: false, licenseKey: '' };
  });

  // Hidden Owner Portal state (token kept strictly in React memory)
  const [showOwnerPortal, setShowOwnerPortal] = useState<boolean>(() => isHiddenOwnerUrl());
  const [verifiedAdminSession, setVerifiedAdminSession] = useState<VerifiedAdminSession | null>(null);

  const [activeNav, setActiveNav] = useState<MainDestination>(() => {
    // Fix 3: সাদা স্ক্রিন/রিলোডে শেষ ন্যাভিগেশন মনে রাখা (sessionStorage)।
    try {
      const saved = sessionStorage.getItem(NAV_STORAGE_KEY);
      if (
        saved === 'home' ||
        saved === 'projects' ||
        saved === 'create' ||
        saved === 'tools' ||
        saved === 'settings'
      ) {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'home';
  });
  // Fix 1/3: বুটস্ট্র্যাপের অবস্থা — ক্যাশ থেকে দেখানো, সার্ভার জাগা, ব্যর্থতা।
  const [bootLoaded, setBootLoaded] = useState(false);
  const [bootWaking, setBootWaking] = useState(false);
  const [bootFailed, setBootFailed] = useState<string | null>(null);
  const [bootRetryTick, setBootRetryTick] = useState(0);
  const [createInitialMode, setCreateInitialMode] = useState<'code' | 'prompt'>('prompt');
  const [editorState, setEditorState] = useState<{
    project: BornoProject;
    bundle?: BundledPreviewResult | null;
    tab?: EditorTabId;
  } | null>(null);
  const [permissionNotice, setPermissionNotice] = useState<string | null>(null);
  const updateState = useSyncExternalStore(subscribeUpdateState, getUpdateSnapshot);

  const lang = settings.uiLanguage;
  const copy = t(lang);

  // Sync HTML lang, RTL direction, and Bengali typography CSS var
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = isRtlLanguage(lang) ? 'rtl' : 'ltr';
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore storage errors
    }
  }, [lang]);

  useEffect(() => {
    const preferred = settings.preferredBengaliFont;
    document.documentElement.style.setProperty(
      '--bm-font-bn',
      `"${preferred}", "Hind Siliguri", "Plus Jakarta Sans", sans-serif`,
    );
    document.documentElement.style.setProperty(
      '--bm-font-bn-display',
      preferred === 'Noto Sans Bengali'
        ? '"Hind Siliguri", "Anek Bangla", "Noto Sans Bengali", sans-serif'
        : `"${preferred}", "Hind Siliguri", "Plus Jakarta Sans", sans-serif`,
    );
  }, [settings.preferredBengaliFont]);

  // Listen for hidden Owner Portal access (#owner-auth, ?portal=owner, Ctrl/Cmd+Shift+O)
  useEffect(() => {
    const onHashChange = () => {
      if (isHiddenOwnerUrl()) {
        setShowOwnerPortal(true);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        setShowOwnerPortal((prev) => !prev);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  // Bootstrap data + revalidate license on mount & online reconnect.
  // The shell renders immediately from local state; network work runs in
  // the background so a slow network or a waking free-tier server never
  // traps the user on the splash screen.
  useEffect(() => {
    let mounted = true;
    const splashTimer = window.setTimeout(() => {
      if (mounted) setBooting(false);
    }, 350);
    const wakingTimer = window.setTimeout(() => {
      if (mounted && !bootLoaded) setBootWaking(true);
    }, 3000);

    // Fix 1: ক্যাশ থেকে আগে দেখাও — সার্ভার জাগতে দেরি হলেও হোম খালি দেখাবে না।
    try {
      const cachedRaw = localStorage.getItem(BOOT_CACHE_KEY);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw) as {
          projects?: BornoProject[];
          templates?: ProjectTemplate[];
          providers?: ProviderConfig[];
          skills?: PublicSkillSummary[];
        };
        if (Array.isArray(cached.projects)) setProjects(cached.projects);
        if (Array.isArray(cached.templates)) setTemplates(cached.templates);
        if (Array.isArray(cached.providers)) setProviders(cached.providers);
        if (Array.isArray(cached.skills)) setSkills(cached.skills);
        setBootLoaded(true);
      }
    } catch {
      // ignore corrupt cache
    }

    async function fetchBootstrap(attempt: number): Promise<void> {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 60000);
      try {
        const bootRes = await fetch(resolveApiUrl('/api/bootstrap'), { signal: controller.signal });
        if (!bootRes.ok) throw new Error(`HTTP ${bootRes.status}`);
        const data = await bootRes.json();
        if (!mounted) return;
        setProjects(data.projects || []);
        setTemplates(data.templates || []);
        setProviders(data.providers || []);
        if (Array.isArray(data.skills)) setSkills(data.skills);
        if (data.narrationCredentials) setNarrationCredentials(data.narrationCredentials);
        if (data.settings) {
          let localSaved: UILanguage | null = null;
          try {
            const raw = localStorage.getItem(LANG_STORAGE_KEY) as UILanguage | null;
            if (raw && VALID_LANGS.includes(raw)) localSaved = raw;
          } catch {
            // ignore
          }
          setSettings({
            ...data.settings,
            uiLanguage: localSaved || data.settings.uiLanguage || 'bn',
          });
        }
        // Fix 1: সফল বুটস্ট্র্যাপ ক্যাশে রাখো — পরের বার অফলাইনেও দেখা যাবে।
        try {
          localStorage.setItem(
            BOOT_CACHE_KEY,
            JSON.stringify({
              projects: data.projects || [],
              templates: data.templates || [],
              providers: data.providers || [],
              skills: data.skills || [],
              settings: data.settings || null,
              savedAt: Date.now(),
            }),
          );
        } catch {
          // ignore storage errors
        }
        setBootLoaded(true);
        setBootWaking(false);
        setBootFailed(null);
      } catch {
        // One quiet retry covers a server that was still waking up.
        if (mounted && attempt < 1) {
          window.setTimeout(() => void fetchBootstrap(attempt + 1), 4000);
        } else if (mounted) {
          // Fix 1: চুপচাপ খালি হোম নয় — হলুদ ব্যানারে ঠিকানা + আবার চেষ্টা দেখাও।
          setBootWaking(false);
          setBootFailed(resolveApiUrl('/api/bootstrap'));
        }
      } finally {
        window.clearTimeout(timeout);
      }
    }

    void fetchBootstrap(0);
    void revalidateLicenseWithServer().then((lic) => {
      if (mounted) setLicenseState(lic);
    });
    void checkPostUpdateCompletion();
    const silentTimer = window.setTimeout(() => {
      void checkAppUpdates({ silent: true });
    }, 1200);

    const onOnline = async () => {
      const fresh = await revalidateLicenseWithServer();
      if (mounted) setLicenseState(fresh);
      void checkAppUpdates({ silent: true });
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshInstallPermissionOnResume();
      }
    };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      mounted = false;
      window.clearTimeout(splashTimer);
      window.clearTimeout(wakingTimer);
      window.clearTimeout(silentTimer);
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [bootRetryTick]);

  // Browser/Android Hardware Back Stack & Background Autosave integration
  useEffect(() => {
    const onPopState = () => {
      if (showOwnerPortal) {
        setShowOwnerPortal(false);
        return;
      }
      if (updateState.modalOpen && !updateState.checkResult?.mandatoryEffective) {
        closeOrMinimizeUpdateModal(false);
        return;
      }
      if (editorState) {
        setEditorState(null);
        return;
      }
      if (activeNav !== 'home') {
        setActiveNav('home');
      }
    };
    window.addEventListener('popstate', onPopState);

    const stopAndroidRuntime = initAndroidRuntime({
      onBackButton: () => {
        if (showOwnerPortal) {
          setShowOwnerPortal(false);
          return true;
        }
        if (updateState.modalOpen && !updateState.checkResult?.mandatoryEffective) {
          closeOrMinimizeUpdateModal(false);
          return true;
        }
        if (editorState) {
          setEditorState(null);
          return true;
        }
        if (activeNav !== 'home') {
          setActiveNav('home');
          return true;
        }
        return false;
      },
      onAppBackground: () => {
        try {
          if (editorState?.project) {
            localStorage.setItem('bm_last_editor_autosave', JSON.stringify(editorState.project));
          }
        } catch (err) {
          logClientDiagnostic('warn', 'autosave', err instanceof Error ? err.message : 'Autosave failed');
        }
      },
      onAppForeground: () => {
        void refreshInstallPermissionOnResume();
      },
    });

    return () => {
      window.removeEventListener('popstate', onPopState);
      stopAndroidRuntime();
    };
  }, [editorState, activeNav, showOwnerPortal, updateState.modalOpen, updateState.checkResult?.mandatoryEffective]);

  const handleChangeLanguage = async (nextLang: UILanguage) => {
    setSettings((s) => ({ ...s, uiLanguage: nextLang }));
    try {
      localStorage.setItem(LANG_STORAGE_KEY, nextLang);
    } catch {
      // ignore
    }
    try {
      const res = await fetch(resolveApiUrl('/api/settings'), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uiLanguage: nextLang }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.settings) setSettings(data.settings);
      }
    } catch {
      // Keep client-side language update even if offline
    }
  };

  const navigateTo = (dest: MainDestination, mode?: 'code' | 'prompt') => {
    if (dest === 'tools' && !hasFeaturePermission(licenseState, 'premiumTools')) {
      setPermissionNotice(copy.common.permissionDeniedTools);
      return;
    }
    if (dest === 'create') {
      setCreateInitialMode(mode ?? 'prompt');
    }
    setPermissionNotice(null);
    try {
      sessionStorage.setItem(NAV_STORAGE_KEY, dest);
    } catch {
      // ignore
    }
    window.history.pushState({ dest }, '');
    setActiveNav(dest);
  };

  const openEditor = (
    proj: BornoProject,
    tab: EditorTabId = 'preview',
    bundle?: BundledPreviewResult | null,
  ) => {
    window.history.pushState({ editor: proj.id }, '');
    setEditorState({ project: proj, bundle, tab });
  };

  const handleQuickCodeImport = async (rawCode: string) => {
    if (!hasFeaturePermission(licenseState, 'codeImportAutoPreview')) {
      throw new Error(copy.common.permissionDeniedCodeImport);
    }
    const res = await fetch(resolveApiUrl('/api/code/import-and-bundle'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rawCode, sourceType: 'paste' }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Import failed.');
    setProjects((prev) => [data.project, ...prev]);
    openEditor(data.project, 'preview', data.bundle);
  };

  const handleUseTemplate = async (tpl: ProjectTemplate) => {
    const res = await fetch(resolveApiUrl('/api/projects'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: lang === 'bn' ? tpl.nameBn : tpl.name,
        description: lang === 'bn' ? tpl.descriptionBn : tpl.description,
        projectType: tpl.projectType,
        entryFile: tpl.entryFile,
        theme: tpl.theme,
        language: 'Bengali+English',
        visual: structuredClone(tpl.visual),
        audio: structuredClone(tpl.audio),
        scenes: structuredClone(tpl.scenes),
        files: structuredClone(tpl.files),
      }),
    });
    const data = await res.json();
    if (res.ok && data.project) {
      setProjects((prev) => [data.project, ...prev]);
      openEditor(data.project, 'preview');
    }
  };

  const handleProjectCreatedAndPreview = (proj: BornoProject, bundle?: BundledPreviewResult) => {
    setProjects((prev) => [proj, ...prev.filter((p) => p.id !== proj.id)]);
    openEditor(proj, 'preview', bundle);
  };

  const handleRenameProject = async (id: string, newName: string) => {
    const target = projects.find((p) => p.id === id);
    if (!target) return;
    const res = await fetch(resolveApiUrl(`/api/projects/${id}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newName,
        visual: { ...target.visual, title: newName },
      }),
    });
    const data = await res.json();
    if (res.ok && data.project) {
      setProjects((prev) => prev.map((p) => (p.id === id ? data.project : p)));
    }
  };

  const handleDuplicateProject = async (id: string, asTemplate = false) => {
    const res = await fetch(resolveApiUrl(`/api/projects/${id}/duplicate`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ asTemplate }),
    });
    const data = await res.json();
    if (res.ok && data.project) {
      setProjects((prev) => [data.project, ...prev]);
    }
  };

  const handleDeleteProject = async (id: string) => {
    const res = await fetch(resolveApiUrl(`/api/projects/${id}`), { method: 'DELETE' });
    if (res.ok) {
      setProjects((prev) => prev.filter((p) => p.id !== id));
    }
  };

  if (booting) {
    return (
      <div className="min-h-dvh-safe bg-[#06140F] flex flex-col items-center justify-center px-4 py-6 text-center">
        <BrandLogo layout="stacked" size="lg" showTagline tagline={copy.tagline} />
        <div className="mt-5 inline-flex items-center gap-2 text-xs text-[#93B8AA]">
          <Loader2 className="w-4 h-4 animate-spin text-[#E5B84B]" />
          <span>{copy.common.loading}</span>
        </div>
        {bootWaking && (
          <p className="mt-3 text-xs text-[#FDE68A] max-w-xs leading-relaxed">
            সার্ভার চালু হচ্ছে, একটু অপেক্ষা করুন — ৬০ সেকেন্ড পর্যন্ত লাগতে পারে।
          </p>
        )}
      </div>
    );
  }

  const ownerModal = showOwnerPortal && (
    <Suspense fallback={null}>
      <OwnerAuthModal
        lang={lang}
        session={verifiedAdminSession}
        onSessionChange={setVerifiedAdminSession}
        onClose={() => setShowOwnerPortal(false)}
      />
    </Suspense>
  );

  const updateOverlay = (
    <Suspense fallback={null}>
      <UpdateModal lang={lang} updateState={updateState} variant={editorState ? 'sheet' : 'dialog'} />
    </Suspense>
  );

  const backgroundUpdatePill = updateState.minimized && updateState.manifest && (
    <button
      type="button"
      onClick={() => openUpdateModal()}
      className="fixed bottom-20 md:bottom-6 end-4 z-30 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0B1F18]/95 border border-emerald-500/40 shadow-xl text-xs text-emerald-300 cursor-pointer"
    >
      <HardDriveDownload className="w-4 h-4 text-[#E5B84B]" />
      <span className="font-mono-tabular">
        v{updateState.manifest.versionName} ·{' '}
        {updateState.progress.status === 'ready_to_install'
          ? copy.updates.installNow
          : `${updateState.progress.percent}%`}
      </span>
    </button>
  );

  // First-launch / Unactivated License Gate
  if (!licenseState.activated) {
    return (
      <div className="min-h-dvh-safe bg-[#06140F] flex flex-col pt-safe pb-safe">
        <OfflineIndicator lang={lang} />
        <div className="flex-1 flex flex-col min-h-0">
          <LicenseGateView
            lang={lang}
            initialState={licenseState}
            onChangeLang={handleChangeLanguage}
            onActivated={(activatedState) => setLicenseState(activatedState)}
          />
        </div>
        {updateOverlay}
        {ownerModal}
      </div>
    );
  }

  // Full-Screen Editor Workspace
  if (editorState) {
    return (
      <>
        <Suspense fallback={<ViewLoading />}>
          <RouteBoundary onGoHome={() => setEditorState(null)}>
          <EditorWorkspace
            lang={lang}
            project={editorState.project}
            initialBundle={editorState.bundle}
            initialTab={editorState.tab}
            providers={providers}
            narrationCredentials={narrationCredentials}
            licenseState={licenseState}
            onBack={() => setEditorState(null)}
            onProjectSaved={(updated) => {
              setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
              setEditorState((prev) => (prev ? { ...prev, project: updated } : null));
            }}
          />
          </RouteBoundary>
        </Suspense>
        {backgroundUpdatePill}
        {updateOverlay}
        {ownerModal}
      </>
    );
  }

  const navItems: Array<{ id: MainDestination; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'home', label: copy.nav.home, icon: Home },
    { id: 'projects', label: copy.nav.projects, icon: FolderKanban },
    { id: 'create', label: copy.nav.create, icon: PlusSquare },
    { id: 'tools', label: copy.nav.tools, icon: Wrench },
    { id: 'settings', label: copy.nav.settings, icon: Settings },
  ];

  return (
    <div className="min-h-dvh-safe bg-[#06140F] text-[#ECFDF5] flex flex-col">
      {/* Premium Branded Top Bar */}
      <header className="sticky top-0 z-30 min-h-[54px] sm:min-h-[60px] pt-safe px-3.5 sm:px-6 lg:px-8 border-b border-[#E5B84B]/15 bg-[#06140F]/95 backdrop-blur-md flex items-center justify-between gap-2.5 sm:gap-6">
        <button
          type="button"
          onClick={() => navigateTo('home')}
          aria-label={copy.brand}
          className="py-1.5 whitespace-nowrap shrink-0 cursor-pointer focus:outline-none"
        >
          <BrandLogo size="sm" showTagline tagline={copy.tagline} />
        </button>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1.5 ${
                activeNav === item.id
                  ? 'text-[#ECFDF5] border-b-2 border-[#E5B84B]'
                  : 'text-[#93B8AA] hover:text-[#ECFDF5] border-b-2 border-transparent'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <PWAInstallButton lang={lang} />
          <div className="w-[122px] sm:w-[144px] shrink-0">
            <LanguageSelector
              value={lang}
              onChange={(nextLang) => void handleChangeLanguage(nextLang)}
              compact
              align="end"
              ariaLabel={copy.settings.interfaceLanguage}
            />
          </div>
        </div>
      </header>

      <OfflineIndicator lang={lang} />

      {/* Fix 1: সার্ভারে সংযোগ হয়নি — ঠিকানাসহ হলুদ ব্যানার, আবার চেষ্টা + কপি। */}
      {bootFailed && (
        <div className="bg-[#1A2414] border-b border-[#E5B84B]/25 px-4 py-2.5 text-xs text-[#FDE68A] flex flex-wrap items-center justify-center gap-2">
          <span className="break-all">
            সার্ভারে সংযোগ হয়নি (ঠিকানা: {bootFailed})। সংরক্ষিত তথ্য দেখাচ্ছি।
          </span>
          <button
            type="button"
            onClick={() => {
              setBootFailed(null);
              setBootRetryTick((t) => t + 1);
            }}
            className="min-h-[32px] px-3 rounded-lg bg-[#E5B84B] text-[#06140F] font-semibold cursor-pointer"
          >
            আবার চেষ্টা করুন
          </button>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(bootFailed).catch(() => undefined);
            }}
            className="min-h-[32px] px-3 rounded-lg bg-[#102A21] border border-[#E5B84B]/30 text-[#FDE68A] cursor-pointer"
          >
            ঠিকানা কপি করুন
          </button>
        </div>
      )}

      {/* Offline Grace Mode Advisory */}
      {licenseState.offlineGraceMode && (
        <div className="bg-[#1A2414] border-b border-[#E5B84B]/25 px-4 py-2 text-xs text-[#FDE68A] flex items-center justify-center gap-2">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>{copy.common.offlineGraceNotice}</span>
        </div>
      )}

      {/* Feature Permission Restriction Notice */}
      {permissionNotice && (
        <div className="bg-red-950/50 border-b border-red-500/30 px-4 py-2.5 text-xs text-red-200 flex items-center justify-center gap-2">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span>{permissionNotice}</span>
        </div>
      )}

      {/* Post-Update Completion Confirmation Banner */}
      {updateState.postUpdateSuccessVersion && (
        <div className="bg-emerald-950/60 border-b border-emerald-500/35 px-4 py-2 text-xs text-emerald-200 flex items-center justify-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            {copy.updates.postUpdateSuccess} ({updateState.postUpdateSuccessVersion})
          </span>
          <button
            type="button"
            onClick={() => dismissPostUpdateBanner()}
            aria-label={copy.common.close}
            className="ms-2 p-1 rounded hover:bg-emerald-900/50 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-2.5 sm:px-6 lg:px-8 pt-2.5 sm:pt-6 pb-20 md:pb-10 overflow-x-hidden">
        {activeNav === 'home' && (
          <HomeView
            lang={lang}
            projects={projects}
            templates={templates}
            loading={!bootLoaded}
            onQuickCodeImport={handleQuickCodeImport}
            onNavigateCreate={(mode) => navigateTo('create', mode)}
            onNavigateProjects={() => navigateTo('projects')}
            onOpenProject={(proj, tab) => openEditor(proj, tab || 'preview')}
            onUseTemplate={handleUseTemplate}
          />
        )}

        <Suspense fallback={<ViewLoading />}>
        {activeNav === 'projects' && (
          <ProjectsView
            lang={lang}
            projects={projects}
            onOpenProject={(proj) => openEditor(proj, 'preview')}
            onRenameProject={handleRenameProject}
            onDuplicateProject={handleDuplicateProject}
            onDeleteProject={handleDeleteProject}
          />
        )}

        {activeNav === 'create' && (
          <RouteBoundary onGoHome={() => navigateTo('home')}>
          <CreateView
            lang={lang}
            initialMode={createInitialMode}
            providers={providers}
            skills={skills}
            templates={templates}
            primaryProviderId={settings.primaryProviderId}
            autoRepairEnabled={settings.autoRepairOnImportError}
            licenseState={licenseState}
            narrationCredentials={narrationCredentials}
            onProjectSaved={(proj) =>
              setProjects((prev) => [proj, ...prev.filter((p) => p.id !== proj.id)])
            }
            onProjectCreatedAndPreview={handleProjectCreatedAndPreview}
            onNavigateSettings={() => navigateTo('settings')}
          />
          </RouteBoundary>
        )}

        {activeNav === 'tools' && (
          <RouteBoundary onGoHome={() => navigateTo('home')}>
          <ToolsView
            lang={lang}
            onCreateProjectFromTool={(proj) => {
              setProjects((prev) => [proj, ...prev]);
              openEditor(proj, 'preview');
            }}
          />
          </RouteBoundary>
        )}

        {activeNav === 'settings' && (
          <RouteBoundary onGoHome={() => navigateTo('home')}>
          <SettingsView
            lang={lang}
            settings={settings}
            providers={providers}
            narrationCredentials={narrationCredentials}
            licenseState={licenseState}
            updateState={updateState}
            verifiedAdminSession={verifiedAdminSession}
            onAdminSessionChange={setVerifiedAdminSession}
            onLanguageChanged={handleChangeLanguage}
            onSettingsUpdated={setSettings}
            onProvidersUpdated={setProviders}
            onNarrationUpdated={setNarrationCredentials}
            onLicenseUpdated={setLicenseState}
          />
          </RouteBoundary>
        )}
        </Suspense>
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 min-h-[60px] pb-safe bg-[#0B1F18]/95 backdrop-blur-md border-t border-[#E5B84B]/15 grid grid-cols-5 items-center">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              className={`relative flex flex-col items-center justify-center min-h-[56px] py-1.5 transition-colors cursor-pointer ${
                active ? 'text-[#E5B84B]' : 'text-[#7FA697] hover:text-[#ECFDF5]'
              }`}
            >
              {active && (
                <span className="absolute top-0 w-7 h-0.5 rounded-full bg-[#E5B84B]" />
              )}
              <Icon className="w-5 h-5" />
              <span
                className={`text-[11px] font-medium mt-1 truncate max-w-[64px] ${
                  active ? 'text-[#ECFDF5]' : ''
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {backgroundUpdatePill}
      {updateOverlay}
      {ownerModal}
    </div>
  );
}
