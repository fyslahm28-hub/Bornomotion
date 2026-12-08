import { normalizeAndEnrichProject } from './src/utils/importEnrich.ts';
import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import type {
  AppSettings,
  BornoProject,
  ContentLanguage,
  ProjectCheckpoint,
  ProjectFile,
  ProviderConfig,
} from './src/types/bornomotion.ts';
import { BUILTIN_TEMPLATES, DEFAULT_PROVIDERS } from './server/defaults.ts';
import {
  addEncryptedProviderKey,
  getConversation,
  getNarrationCredentialsState,
  getPersistedStudioJob,
  listConversations,
  listPersistedStudioJobsByDevice,
  loadStore,
  reconcileInterruptedStudioJobs,
  rotateEncryptedSecretsToActiveKey,
  sanitizeProvidersForClient,
  saveStore,
  upsertPersistedStudioJob,
} from './server/storage.ts';
import {
  buildJobResultSummary,
  hydrateJobResult,
  toStudioJobListItem,
} from './server/studioJobs.ts';
import { decryptSecret, encryptSecret, redactSecretsFromText } from './server/cryptoVault.ts';
import { startLicenseFirestoreSync } from './server/licenseFirestore.ts';
import { startProviderFirestoreSync } from './server/providerFirestore.ts';
import { startAppReleaseFirestoreSync } from './server/appReleaseFirestore.ts';
import {
  AgentExecutionError,
  applyPrimaryProviderSwitch,
  connectAndVerifyProviderKey,
  discoverProviderModels,
  extractAgentErrorDiagnostics,
  getCentralAgentReadiness,
  validateExternalHttpsUrl,
  type AgentRequiredCapability,
} from './server/providerManager.ts';
import {
  bundleProjectForSandbox,
  parseRawPastedCodeToFiles,
} from './server/codeEngine.ts';
import {
  extractBornoSceneJsonAttempt,
  hydrateBornoSceneProjectIfNeeded,
  normalizeImportedHtmlCssJsProject,
} from './src/utils/bornoCatalog.ts';
import {
  htmlCssJsTotalDurationSec,
  normalizeHtmlCssJsProjectFiles,
  parseHtmlCssJsProjectJsonText,
} from './src/utils/htmlCssJsRunner.ts';
import {
  fetchGitHubProjectFiles,
  fetchPublicUrlSource,
} from './server/importRoutes.ts';
import {
  runAgentStep,
  runAudioToScenesOrSrt,
  runAutoRepairCode,
  runBuiltInAgentTask,
  runMasterOrchestratorPlan,
  runTargetedProjectEdit,
  runConversationalStudioTurn,
} from './server/orchestrator.ts';
import { approvePendingPlan, runConversationTurn } from './server/conversationAgent.ts';
import {
  appendStudioAssistantError,
  appendStudioAssistantReply,
  appendStudioUserMessage,
  historyForTurn,
  markStudioPlanConsumed,
  resolveStudioConversation,
} from './server/studioMemory.ts';
import { getPublicSkillList } from './server/skills.ts';
import {
  OWNER_EMAIL,
  activateLicenseForDevice,
  adminDeleteLicense,
  adminGenerateLicenses,
  adminListLicenses,
  adminRenewLicense,
  adminResetDevices,
  adminUpdateLicense,
  adminUpdateRenewalRequestStatus,
  appendOwnerAuditLog,
  bootstrapOwnerWithFirebaseToken,
  claimInitialAdminPasscode,
  deactivateDeviceFromLicense,
  getActiveOwnerEmail,
  getAdminAuthStatus,
  getPublicAdminStatus,
  getPublicAppCheckSiteKey,
  getServerSecurityConfigStatus,
  issueAdminToken,
  loginAdminPasscode,
  ownerChangeOwnerEmail,
  ownerManageAdminAccount,
  submitRenewalRequest,
  validateLicenseForDevice,
  verifyAdminRequestAuth,
  verifyFirebaseAdminIdToken,
  verifyFirebaseAppCheckToken,
  type AdminTokenClaims,
} from './server/licenseService.ts';
import {
  appendUploadChunk,
  getMp4RenderJob,
  listDiagnosticLogs,
  recordDiagnosticLog,
  startMp4RenderJob,
  waitForMp4RenderJob,
} from './server/renderService.ts';
import {
  attachUploadedApkToRelease,
  createDraftRelease,
  deleteUnpublishedRelease,
  disableRelease,
  getExternalApkProxyInfo,
  getHostedApkStreamInfo,
  getPublicUpdateCheck,
  inspectApkBuffer,
  listAllReleases,
  publishRelease,
  resolveSafeApkDiskPath,
  rollbackToRelease,
  sanitizeReleaseId,
  updateDraftOrReleaseMetadata,
  verifyReleaseIntegrity,
} from './server/updateService.ts';

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  // Hydrate license records from Firestore (when configured) so the
  // generator and validator share one durable license database across
  // restarts, then keep it refreshed in the background.
  startLicenseFirestoreSync(loadStore, saveStore);
  // Hydrate providers + encrypted keys from Firestore (when configured) so
  // user-added providers survive restarts on ephemeral filesystems.
  startProviderFirestoreSync(loadStore, saveStore);
  // Hydrate published update records from Firestore (when configured) so
  // the active update manifest survives restarts on ephemeral filesystems.
  startAppReleaseFirestoreSync(loadStore, saveStore);

  // Background Studio jobs left 'running' by a server restart can never
  // finish (their detached turn promise died with the old process) — mark
  // them failed honestly so the phone shows a retry, not a forever spinner.
  try {
    const interrupted = reconcileInterruptedStudioJobs();
    if (interrupted > 0) {
      console.log(
        `[BornoMotion Studio Jobs] Marked ${interrupted} interrupted job(s) as failed after restart.`,
      );
    }
  } catch (err) {
    console.error(
      '[BornoMotion Studio Jobs] Failed to reconcile interrupted jobs:',
      err instanceof Error ? err.message : 'Unknown error',
    );
  }

  // Startup security check & zero-downtime key rotation
  const startupSec = getServerSecurityConfigStatus();
  if (startupSec.isProduction && !startupSec.productionReady) {
    console.error('[BornoMotion Security] Production configuration error:', startupSec.configErrors.join(' | '));
  }
  if (startupSec.encryptionConfigured && startupSec.encryptionValid && startupSec.previousKeysCount > 0) {
    try {
      const rot = rotateEncryptedSecretsToActiveKey();
      if (rot.rotatedCount > 0 || rot.failedCount > 0) {
        console.log(
          `[BornoMotion Vault] Key rotation complete: rotated=${rot.rotatedCount}, failed=${rot.failedCount}, activeKey=${rot.activeFingerprint}`,
        );
      }
    } catch (err) {
      console.error(
        '[BornoMotion Vault] Startup key rotation error:',
        err instanceof Error ? err.message : 'Unknown error',
      );
    }
  }

  const requireProductionSecurityReady: express.RequestHandler = async (req, res, next) => {
    const sec = getServerSecurityConfigStatus();
    if (sec.isProduction && !sec.productionReady) {
      return res.status(503).json({
        error: `Setup Pending: ${sec.configErrors.join(' ')}`,
        setupStatus: sec.setupStatus,
        security: {
          isProduction: sec.isProduction,
          setupStatus: sec.setupStatus,
          productionReady: sec.productionReady,
          appCheckConfigured: sec.appCheckConfigured,
          appCheckEnforced: sec.appCheckEnforced,
          configErrors: sec.configErrors,
          setupChecklist: sec.setupChecklist,
        },
      });
    }

    // In production, Firebase App Check attestation is strictly enforced with zero bypass
    if (sec.isProduction) {
      const appCheckToken = req.header('X-Firebase-AppCheck') || req.header('x-firebase-appcheck');
      let verified: { valid: boolean; reason?: string };
      try {
        verified = await verifyFirebaseAppCheckToken(appCheckToken);
      } catch (err) {
        // Never let an App Check verification failure crash the process.
        verified = {
          valid: false,
          reason: err instanceof Error ? err.message : 'Firebase App Check verification failed.',
        };
      }
      if (!verified.valid) {
        return res.status(401).json({
          error: verified.reason || 'Unauthorized: Valid Firebase App Check token is required in production.',
          errorCode: 'app_check_required',
          appCheckRequired: true,
        });
      }
    }

    next();
  };

  // Allow Capacitor Android WebView origins, configured APP_URL origin & standard same-origin requests
  const allowedOrigins = new Set([
    'https://app.bornomotion.local',
    'http://app.bornomotion.local',
    'https://localhost',
    'http://localhost',
    'capacitor://localhost',
  ]);
  const configuredAppUrl = process.env.APP_URL?.trim() || process.env.RENDER_EXTERNAL_URL?.trim();
  if (configuredAppUrl) {
    try {
      allowedOrigins.add(new URL(configuredAppUrl).origin);
    } catch {
      // ignore invalid APP_URL
    }
  }
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    // AI Studio previews run on *.run.app origins; allow them so the
    // owner/admin portal in the preview can reach this API.
    const isAiStudioPreview = !!origin && (origin.endsWith('.run.app') || origin === 'https://aistudio.google.com');
    if (origin && (allowedOrigins.has(origin) || isAiStudioPreview || origin.startsWith('http://localhost:') || origin.startsWith('https://localhost:'))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Range, X-File-Name, X-Firebase-AppCheck, X-Request-Id');
      res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Accept-Ranges, Content-Length, X-Content-Sha256');
    }
    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    next();
  });

  app.use(express.json({ limit: '60mb' }));

  // Health (sanitized public readiness — never exposes owner identity or secrets)
  app.get('/api/health', (_req, res) => {
    const sec = getServerSecurityConfigStatus();
    const publicSiteKey = getPublicAppCheckSiteKey();
    res.json({
      ok: true,
      service: 'BornoMotion Studio API',
      isProduction: sec.isProduction,
      setupStatus: sec.setupStatus,
      productionReady: sec.productionReady,
      geminiConfigured: sec.geminiConfigured,
      appCheckConfigured: sec.appCheckConfigured,
      appCheckEnforced: sec.appCheckEnforced,
      appCheckSiteKey: publicSiteKey || undefined,
      setupChecklist: sec.setupChecklist,
    });
  });

  // Agent Skill Directory
  app.get('/api/skills', (_req, res) => {
    res.json({ skills: getPublicSkillList() });
  });

  // Bootstrap all initial state
  app.get('/api/bootstrap', (_req, res) => {
    const store = loadStore();
    let hydratedAny = false;
    for (let i = 0; i < store.projects.length; i++) {
      const p = store.projects[i];
      if (p.projectType === 'bornomotion-scenes') {
        const hydrated = hydrateBornoSceneProjectIfNeeded(p);
        if (
          hydrated.scenes.length !== p.scenes.length ||
          hydrated.visual.aspectRatio !== p.visual.aspectRatio ||
          hydrated.visual.captionEnabled !== p.visual.captionEnabled
        ) {
          store.projects[i] = hydrated;
          hydratedAny = true;
        }
      }
    }
    if (hydratedAny) {
      saveStore(store);
    }
    res.json({
      projects: store.projects.slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      templates: BUILTIN_TEMPLATES,
      providers: sanitizeProvidersForClient(store),
      narrationCredentials: getNarrationCredentialsState(store),
      settings: store.settings,
      skills: getPublicSkillList(),
    });
  });

  // --- PROJECTS ---
  app.post('/api/projects', (req, res) => {
    try {
      const store = loadStore();
      const body = req.body as Partial<BornoProject>;
      const now = new Date().toISOString();
      const id = body.id || `bm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const rawProject: BornoProject = {
        id,
        name: (body.name || 'Untitled Project').trim(),
        description: body.description || '',
        projectType: body.projectType || 'bornomotion-scenes',
        entryFile: body.entryFile || 'project.json',
        theme: body.theme || 'Auto',
        language: body.language || 'Bengali',
        createdAt: now,
        updatedAt: now,
        visual: body.visual!,
        audio: body.audio!,
        scenes: body.scenes || [],
        files: body.files || [],
        checkpoints: body.checkpoints || [
          {
            id: `chk-${Date.now().toString(36)}`,
            createdAt: now,
            label: 'Initial Save',
            author: 'system',
            summary: 'Project created',
            snapshot: {
              projectType: body.projectType || 'bornomotion-scenes',
              entryFile: body.entryFile || 'project.json',
              scenes: structuredClone(body.scenes || []),
              files: structuredClone(body.files || []),
              visual: structuredClone(body.visual!),
              audio: structuredClone(body.audio!),
            },
          },
        ],
        importMeta: body.importMeta,
        isUserTemplate: Boolean(body.isUserTemplate),
        qualityReport: body.qualityReport,
        ...(body.skillId ? { skillId: body.skillId } : {}),
      };
      const project =
        rawProject.projectType === 'bornomotion-scenes'
          ? hydrateBornoSceneProjectIfNeeded(rawProject)
          : rawProject;
      store.projects.unshift(project);
      saveStore(store);
      res.json({ project });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create project.' });
    }
  });

  // Fetch one project by id — used when reopening a past conversation to
  // restore its active project into the Live Preview. (The client already
  // PUTs to this path; a GET was the missing piece.)
  app.get('/api/projects/:id', (req, res) => {
    const project = loadStore().projects.find((p) => p.id === req.params.id);
    if (!project) {
      return res.status(404).json({ error: 'Project not found.' });
    }
    res.json({ project });
  });

  /**
   * ক্লায়েন্ট থেকে আসা প্রজেক্ট JSON যাচাই করে সার্ভারের BornoProject বানায়।
   * ন্যূনতম আকার না মিললে null — তখন 404 যায়।
   */
  const restoreProjectFromClient = (
    raw: Partial<BornoProject> | undefined,
    id: string,
  ): BornoProject | null => {
    if (!raw || typeof raw !== 'object') return null;
    const hasScenes = Array.isArray(raw.scenes);
    const hasFiles = Array.isArray(raw.files);
    if (!raw.visual || (!hasScenes && !hasFiles)) return null;
    const now = new Date().toISOString();
    const base = {
      ...(raw as BornoProject),
      id,
      scenes: hasScenes ? raw.scenes! : [],
      files: hasFiles ? raw.files! : [],
      checkpoints: Array.isArray(raw.checkpoints) ? raw.checkpoints : [],
      createdAt: raw.createdAt || now,
      updatedAt: now,
    } as BornoProject;
    return base.projectType === 'bornomotion-scenes' ? hydrateBornoSceneProjectIfNeeded(base) : base;
  };

  app.put('/api/projects/:id', (req, res) => {
    const store = loadStore();
    const idx = store.projects.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      // সার্ভার রিস্টার্ট/স্লিপে ডিস্কের ডেটা মুছে গেলেও ফোনের প্রজেক্ট হারাবে না:
      // বডিতে পূর্ণ প্রজেক্ট থাকলে সেটাই সার্ভারে আবার বসিয়ে নেওয়া হয়।
      const restored = restoreProjectFromClient(req.body, req.params.id);
      if (!restored) {
        return res.status(404).json({
          error: 'Project not found.',
          hintBn: 'প্রজেক্টটি সার্ভারে নেই এবং পূর্ণ প্রজেক্ট পাঠানো হয়নি। এডিটর আবার খুলে সংরক্ষণ করুন।',
        });
      }
      store.projects.unshift(restored);
      saveStore(store);
      return res.json({ project: restored, restored: true });
    }
    const existing = store.projects[idx];
    const incoming = req.body as Partial<BornoProject>;
    const updated: BornoProject = {
      ...existing,
      ...incoming,
      id: existing.id,
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString(),
    };
    store.projects[idx] = updated;
    saveStore(store);
    res.json({ project: updated });
  });

  app.post('/api/projects/:id/checkpoint', (req, res) => {
    const store = loadStore();
    const project = store.projects.find((p) => p.id === req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found.' });
    const { label, summary, author, diffSummary } = req.body as {
      label?: string;
      summary?: string;
      author?: 'user' | 'agent' | 'system';
      diffSummary?: string;
    };
    const chk: ProjectCheckpoint = {
      id: `chk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      createdAt: new Date().toISOString(),
      label: label || 'Checkpoint',
      author: author || 'user',
      summary: summary || 'Saved project snapshot',
      diffSummary,
      snapshot: {
        projectType: project.projectType,
        entryFile: project.entryFile,
        scenes: structuredClone(project.scenes),
        files: structuredClone(project.files),
        visual: structuredClone(project.visual),
        audio: structuredClone(project.audio),
      },
    };
    project.checkpoints = [chk, ...project.checkpoints].slice(0, 25);
    project.updatedAt = new Date().toISOString();
    saveStore(store);
    res.json({ project, checkpoint: chk });
  });

  app.post('/api/projects/:id/restore/:checkpointId', (req, res) => {
    const store = loadStore();
    const project = store.projects.find((p) => p.id === req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found.' });
    const target = project.checkpoints.find((c) => c.id === req.params.checkpointId);
    if (!target) return res.status(404).json({ error: 'Checkpoint not found.' });

    // Auto-backup current state before restore
    const preRestore: ProjectCheckpoint = {
      id: `chk-pre-${Date.now().toString(36)}`,
      createdAt: new Date().toISOString(),
      label: 'Pre-Restore Backup',
      author: 'system',
      summary: `Backup before restoring "${target.label}"`,
      snapshot: {
        projectType: project.projectType,
        entryFile: project.entryFile,
        scenes: structuredClone(project.scenes),
        files: structuredClone(project.files),
        visual: structuredClone(project.visual),
        audio: structuredClone(project.audio),
      },
    };

    project.projectType = target.snapshot.projectType;
    project.entryFile = target.snapshot.entryFile;
    project.scenes = structuredClone(target.snapshot.scenes);
    project.files = structuredClone(target.snapshot.files);
    project.visual = structuredClone(target.snapshot.visual);
    project.audio = structuredClone(target.snapshot.audio);
    project.checkpoints = [preRestore, ...project.checkpoints].slice(0, 25);
    project.updatedAt = new Date().toISOString();
    saveStore(store);
    res.json({ project });
  });

  app.post('/api/projects/:id/duplicate', (req, res) => {
    const store = loadStore();
    const src = store.projects.find((p) => p.id === req.params.id);
    if (!src) return res.status(404).json({ error: 'Project not found.' });
    const now = new Date().toISOString();
    const copy: BornoProject = {
      ...structuredClone(src),
      id: `bm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${src.name} (Copy)`,
      createdAt: now,
      updatedAt: now,
      isUserTemplate: Boolean((req.body as { asTemplate?: boolean })?.asTemplate),
    };
    store.projects.unshift(copy);
    saveStore(store);
    res.json({ project: copy });
  });

  app.delete('/api/projects/:id', (req, res) => {
    const store = loadStore();
    const before = store.projects.length;
    store.projects = store.projects.filter((p) => p.id !== req.params.id);
    if (store.projects.length === before) {
      return res.status(404).json({ error: 'Project not found.' });
    }
    saveStore(store);
    res.json({ ok: true });
  });

  // --- PROVIDERS & ENCRYPTED KEY VAULT ---
  app.post('/api/providers', (req, res) => {
    try {
      const store = loadStore();
      const body = req.body as Partial<ProviderConfig> & { apiKey?: string };
      if (!body.name?.trim() || !body.baseUrl?.trim()) {
        return res.status(400).json({ error: 'Provider name and Base URL are required.' });
      }
      validateExternalHttpsUrl(body.baseUrl);
      const id = `custom-${Date.now().toString(36)}`;
      const provider: ProviderConfig = {
        id,
        name: body.name.trim(),
        protocol: body.protocol || 'openai-compatible',
        baseUrl: body.baseUrl.trim(),
        docsUrl: body.docsUrl?.trim() || '',
        apiVersion: body.apiVersion?.trim(),
        modelId: body.modelId?.trim() || 'gpt-4o-mini',
        availableModels: body.modelId ? [body.modelId.trim()] : [],
        customHeaders: body.customHeaders,
        enabled: true,
        priority: store.providers.length + 1,
        keyPool: [],
        capabilities: body.capabilities || {
          text: true,
          vision: false,
          toolCalling: true,
          jsonOutput: true,
          reasoning: false,
          imageAudioVideo: false,
          contextLength: 64000,
          maxOutput: 8192,
        },
        health: 'unknown',
      };
      store.providers.push(provider);
      saveStore(store);
      if (body.apiKey?.trim()) {
        const sec = getServerSecurityConfigStatus();
        if (sec.isProduction && !sec.encryptionValid) {
          return res.status(503).json({
            error: `Server configuration error: ${sec.configErrors.join(' ')}`,
            security: sec,
          });
        }
        addEncryptedProviderKey(id, 'Primary Key', body.apiKey.trim());
      }
      res.json({ providers: sanitizeProvidersForClient(loadStore()) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid provider config.' });
    }
  });

  app.put('/api/providers/:id', (req, res) => {
    try {
      const store = loadStore();
      const p = store.providers.find((item) => item.id === req.params.id);
      if (!p) return res.status(404).json({ error: 'Provider not found.' });
      const body = req.body as Partial<ProviderConfig>;
      if (body.baseUrl && body.baseUrl !== p.baseUrl && p.protocol !== 'gemini-native') {
        validateExternalHttpsUrl(body.baseUrl);
        p.baseUrl = body.baseUrl.trim();
      }
      if (typeof body.enabled === 'boolean') p.enabled = body.enabled;
      if (typeof body.priority === 'number') p.priority = body.priority;
      if (body.modelId !== undefined) p.modelId = body.modelId.trim();
      if (body.apiVersion !== undefined) p.apiVersion = body.apiVersion.trim();
      if (body.protocol && !p.isServerManaged) p.protocol = body.protocol;
      if (body.customHeaders !== undefined) p.customHeaders = body.customHeaders;
      if (body.capabilities) p.capabilities = body.capabilities;
      saveStore(store);
      res.json({ providers: sanitizeProvidersForClient(store) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Update failed.' });
    }
  });

  app.delete('/api/providers/:id', (req, res) => {
    const store = loadStore();
    if (req.params.id === 'gemini-server') {
      return res.status(400).json({ error: 'Built-in Gemini provider cannot be removed.' });
    }
    store.providers = store.providers.filter((p) => p.id !== req.params.id);
    delete store.encryptedProviderKeys[req.params.id];
    saveStore(store);
    res.json({ providers: sanitizeProvidersForClient(store) });
  });

  app.post('/api/providers/auto-connect', async (req, res) => {
    try {
      const { apiKey, providerId, label, baseUrl } = req.body as {
        apiKey?: string;
        providerId?: string;
        label?: string;
        baseUrl?: string;
      };
      if (!apiKey?.trim()) {
        return res.status(400).json({
          ok: false,
          ready: false,
          error: 'আগে API key দিন (Please enter an API key first).',
        });
      }
      const result = await connectAndVerifyProviderKey({
        apiKey,
        providerId,
        label,
        baseUrl,
      });
      const latest = loadStore();
      res.status(result.ok ? 200 : 400).json({
        ok: result.ok,
        ready: result.ready,
        keySaved: result.keySaved,
        result,
        error: result.error,
        providers: sanitizeProvidersForClient(latest),
        settings: latest.settings,
      });
    } catch (err) {
      const latest = loadStore();
      res.status(400).json({
        ok: false,
        ready: false,
        error: redactSecretsFromText(err instanceof Error ? err.message : 'Auto-connect failed.'),
        providers: sanitizeProvidersForClient(latest),
        settings: latest.settings,
      });
    }
  });

  app.post('/api/providers/:id/keys', async (req, res) => {
    try {
      const store = loadStore();
      const provider = store.providers.find((p) => p.id === req.params.id);
      if (!provider) return res.status(404).json({ error: 'Provider not found.' });
      const { label, apiKey, baseUrl } = req.body as {
        label?: string;
        apiKey?: string;
        baseUrl?: string;
      };
      if (!apiKey?.trim()) {
        return res.status(400).json({
          ok: false,
          ready: false,
          error: 'আগে API key দিন (Please enter an API key first).',
        });
      }

      const result = await connectAndVerifyProviderKey({
        providerId: provider.id,
        apiKey,
        label: label || `${provider.name} Key`,
        baseUrl,
      });
      const latest = loadStore();
      res.json({
        ok: result.ok,
        ready: result.ready,
        keySaved: result.keySaved,
        result,
        error: result.error,
        providers: sanitizeProvidersForClient(latest),
        settings: latest.settings,
      });
    } catch (err) {
      const latest = loadStore();
      res.status(400).json({
        ok: false,
        error: redactSecretsFromText(err instanceof Error ? err.message : 'Could not save API key.'),
        providers: sanitizeProvidersForClient(latest),
        settings: latest.settings,
      });
    }
  });

  app.delete('/api/providers/:id/keys/:keyId', (req, res) => {
    const store = loadStore();
    const list = store.encryptedProviderKeys[req.params.id] ?? [];
    store.encryptedProviderKeys[req.params.id] = list.filter((k) => k.id !== req.params.keyId);
    const provider = store.providers.find((p) => p.id === req.params.id);
    if (
      provider &&
      store.encryptedProviderKeys[req.params.id].length === 0 &&
      !(provider.id === 'gemini-server' && Boolean(process.env.GEMINI_API_KEY?.trim()))
    ) {
      provider.health = 'unknown';
      provider.lastError = undefined;
    }
    saveStore(store);
    res.json({ providers: sanitizeProvidersForClient(store) });
  });

  app.post('/api/providers/:id/models/discover', async (req, res) => {
    try {
      const { apiKey } = (req.body || {}) as { apiKey?: string };
      const models = await discoverProviderModels(req.params.id, apiKey?.trim() || undefined);
      res.json({ models, providers: sanitizeProvidersForClient(loadStore()) });
    } catch (err) {
      res.status(400).json({
        error: redactSecretsFromText(err instanceof Error ? err.message : 'Discovery failed.'),
      });
    }
  });

  app.post('/api/providers/:id/test', async (req, res) => {
    try {
      const { apiKey, baseUrl } = (req.body || {}) as { apiKey?: string; baseUrl?: string };
      const result = await connectAndVerifyProviderKey({
        providerId: req.params.id,
        apiKey: apiKey?.trim() || undefined,
        baseUrl: baseUrl?.trim() || undefined,
      });
      const latest = loadStore();
      if (!result.ok) {
        return res.status(400).json({
          ok: false,
          ready: false,
          keySaved: result.keySaved,
          error: result.error || 'Provider verification failed.',
          result,
          providers: sanitizeProvidersForClient(latest),
          settings: latest.settings,
        });
      }
      res.json({
        ok: true,
        ready: true,
        keySaved: result.keySaved,
        providerId: result.providerId,
        modelId: result.selectedModelId,
        discoveredModels: result.discoveredModels,
        capabilities: result.capabilities,
        latencyMs: result.latencyMs,
        reply: `Verified ${result.providerName} (${result.selectedModelId})`,
        providers: sanitizeProvidersForClient(latest),
        settings: latest.settings,
      });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: redactSecretsFromText(err instanceof Error ? err.message : 'Provider test failed.'),
        providers: sanitizeProvidersForClient(loadStore()),
      });
    }
  });

  app.post('/api/providers/reset', (_req, res) => {
    const store = loadStore();
    store.providers = structuredClone(DEFAULT_PROVIDERS);
    store.encryptedProviderKeys = {};
    store.settings.primaryProviderId = 'gemini-server';
    store.settings.failoverEnabled = true;
    saveStore(store);
    res.json({
      providers: sanitizeProvidersForClient(store),
      settings: store.settings,
    });
  });

  // --- NARRATION PROVIDERS (ELEVENLABS & CARTESIA) ---
  app.put('/api/narration/credentials', async (req, res) => {
    const store = loadStore();
    const body = req.body as {
      provider: 'elevenlabs' | 'cartesia';
      apiKey?: string;
      defaultVoiceId?: string;
      defaultModelId?: string;
    };
    let voices: Array<{ id: string; name: string }> = [];
    let verifyError: string | undefined;

    if (body.provider === 'elevenlabs') {
      if (body.apiKey?.trim()) {
        store.narrationSecrets.elevenlabsEncryptedKey = encryptSecret(body.apiKey.trim());
        store.narrationSecrets.elevenlabsStatus = 'unconfigured';
        store.narrationSecrets.elevenlabsLastError = undefined;
      }
      if (body.defaultVoiceId?.trim()) {
        store.narrationSecrets.elevenlabsDefaultVoiceId = body.defaultVoiceId.trim();
      }
      if (body.defaultModelId?.trim()) {
        store.narrationSecrets.elevenlabsDefaultModelId = body.defaultModelId.trim();
      } else if (!store.narrationSecrets.elevenlabsDefaultModelId) {
        store.narrationSecrets.elevenlabsDefaultModelId = 'eleven_multilingual_v2';
      }
      saveStore(store);

      // Automatically verify & discover voices when an API key is submitted
      if (body.apiKey?.trim()) {
        try {
          const r = await fetch('https://api.elevenlabs.io/v1/voices', {
            headers: { 'xi-api-key': body.apiKey.trim() },
          });
          if (!r.ok) {
            const errTxt = await r.text();
            throw new Error(`ElevenLabs HTTP ${r.status}: ${errTxt.slice(0, 140)}`);
          }
          const data = (await r.json()) as {
            voices?: Array<{ voice_id: string; name: string }>;
          };
          voices = (data.voices ?? [])
            .slice(0, 30)
            .map((v) => ({ id: v.voice_id, name: v.name }));
          if (voices.length > 0 && !body.defaultVoiceId?.trim()) {
            store.narrationSecrets.elevenlabsDefaultVoiceId = voices[0].id;
          }
          store.narrationSecrets.elevenlabsDefaultModelId =
            store.narrationSecrets.elevenlabsDefaultModelId || 'eleven_multilingual_v2';
          store.narrationSecrets.elevenlabsStatus = 'verified';
          store.narrationSecrets.elevenlabsVerifiedAt = new Date().toISOString();
          store.narrationSecrets.elevenlabsLastError = undefined;
          saveStore(store);
        } catch (err) {
          verifyError = redactSecretsFromText(
            err instanceof Error ? err.message : 'ElevenLabs verification failed.',
          );
          store.narrationSecrets.elevenlabsStatus = 'error';
          store.narrationSecrets.elevenlabsLastError = verifyError;
          saveStore(store);
        }
      }
    } else if (body.provider === 'cartesia') {
      if (body.apiKey?.trim()) {
        store.narrationSecrets.cartesiaEncryptedKey = encryptSecret(body.apiKey.trim());
        store.narrationSecrets.cartesiaStatus = 'unconfigured';
        store.narrationSecrets.cartesiaLastError = undefined;
      }
      if (body.defaultVoiceId?.trim()) {
        store.narrationSecrets.cartesiaDefaultVoiceId = body.defaultVoiceId.trim();
      }
      if (body.defaultModelId?.trim()) {
        store.narrationSecrets.cartesiaDefaultModelId = body.defaultModelId.trim();
      } else if (!store.narrationSecrets.cartesiaDefaultModelId) {
        store.narrationSecrets.cartesiaDefaultModelId = 'sonic-2';
      }
      saveStore(store);

      if (body.apiKey?.trim()) {
        try {
          const r = await fetch('https://api.cartesia.ai/voices', {
            headers: {
              'X-API-Key': body.apiKey.trim(),
              'Cartesia-Version': '2024-11-13',
            },
          });
          if (!r.ok) {
            const errTxt = await r.text();
            throw new Error(`Cartesia HTTP ${r.status}: ${errTxt.slice(0, 140)}`);
          }
          const data = (await r.json()) as
            | Array<{ id: string; name: string }>
            | { data?: Array<{ id: string; name: string }> };
          const list = Array.isArray(data) ? data : (data.data ?? []);
          voices = list.slice(0, 30).map((v) => ({ id: v.id, name: v.name }));
          if (voices.length > 0 && !body.defaultVoiceId?.trim()) {
            store.narrationSecrets.cartesiaDefaultVoiceId = voices[0].id;
          }
          store.narrationSecrets.cartesiaDefaultModelId =
            store.narrationSecrets.cartesiaDefaultModelId || 'sonic-2';
          store.narrationSecrets.cartesiaStatus = 'verified';
          store.narrationSecrets.cartesiaVerifiedAt = new Date().toISOString();
          store.narrationSecrets.cartesiaLastError = undefined;
          saveStore(store);
        } catch (err) {
          verifyError = redactSecretsFromText(
            err instanceof Error ? err.message : 'Cartesia verification failed.',
          );
          store.narrationSecrets.cartesiaStatus = 'error';
          store.narrationSecrets.cartesiaLastError = verifyError;
          saveStore(store);
        }
      }
    }
    res.json({
      ok: !verifyError,
      voices,
      error: verifyError,
      narrationCredentials: getNarrationCredentialsState(store),
    });
  });

  app.post('/api/narration/test', async (req, res) => {
    const store = loadStore();
    const { provider } = req.body as { provider: 'elevenlabs' | 'cartesia' };
    try {
      if (provider === 'elevenlabs') {
        const key = store.narrationSecrets.elevenlabsEncryptedKey
          ? decryptSecret(store.narrationSecrets.elevenlabsEncryptedKey)
          : null;
        if (!key) throw new Error('ElevenLabs API key not saved.');
        const r = await fetch('https://api.elevenlabs.io/v1/voices', {
          headers: { 'xi-api-key': key },
        });
        if (!r.ok) throw new Error(`ElevenLabs HTTP ${r.status}`);
        const data = (await r.json()) as { voices?: Array<{ voice_id: string; name: string }> };
        const voices = (data.voices ?? [])
          .slice(0, 30)
          .map((v) => ({ id: v.voice_id, name: v.name }));
        if (voices.length > 0 && !store.narrationSecrets.elevenlabsDefaultVoiceId) {
          store.narrationSecrets.elevenlabsDefaultVoiceId = voices[0].id;
        }
        store.narrationSecrets.elevenlabsStatus = 'verified';
        store.narrationSecrets.elevenlabsVerifiedAt = new Date().toISOString();
        store.narrationSecrets.elevenlabsLastError = undefined;
        saveStore(store);
        return res.json({
          ok: true,
          voices,
          narrationCredentials: getNarrationCredentialsState(store),
        });
      }

      const key = store.narrationSecrets.cartesiaEncryptedKey
        ? decryptSecret(store.narrationSecrets.cartesiaEncryptedKey)
        : null;
      if (!key) throw new Error('Cartesia API key not saved.');
      const r = await fetch('https://api.cartesia.ai/voices', {
        headers: {
          'X-API-Key': key,
          'Cartesia-Version': '2024-11-13',
        },
      });
      if (!r.ok) throw new Error(`Cartesia HTTP ${r.status}`);
      const data = (await r.json()) as Array<{ id: string; name: string }> | { data?: Array<{ id: string; name: string }> };
      const list = Array.isArray(data) ? data : (data.data ?? []);
      const voices = list.slice(0, 30).map((v) => ({ id: v.id, name: v.name }));
      if (voices.length > 0 && !store.narrationSecrets.cartesiaDefaultVoiceId) {
        store.narrationSecrets.cartesiaDefaultVoiceId = voices[0].id;
      }
      store.narrationSecrets.cartesiaStatus = 'verified';
      store.narrationSecrets.cartesiaVerifiedAt = new Date().toISOString();
      store.narrationSecrets.cartesiaLastError = undefined;
      saveStore(store);
      return res.json({
        ok: true,
        voices,
        narrationCredentials: getNarrationCredentialsState(store),
      });
    } catch (err) {
      const msg = redactSecretsFromText(
        err instanceof Error ? err.message : 'Verification failed.',
      );
      if (provider === 'elevenlabs') {
        store.narrationSecrets.elevenlabsStatus = 'error';
        store.narrationSecrets.elevenlabsLastError = msg;
      } else {
        store.narrationSecrets.cartesiaStatus = 'error';
        store.narrationSecrets.cartesiaLastError = msg;
      }
      saveStore(store);
      res.status(400).json({
        ok: false,
        error: msg,
        narrationCredentials: getNarrationCredentialsState(store),
      });
    }
  });

  app.post('/api/narration/tts', async (req, res) => {
    const store = loadStore();
    const { provider, text, voiceId, modelId } = req.body as {
      provider: 'elevenlabs' | 'cartesia';
      text: string;
      voiceId?: string;
      modelId?: string;
    };
    if (!text?.trim()) return res.status(400).json({ error: 'Narration text is required.' });
    try {
      if (provider === 'elevenlabs') {
        const key = store.narrationSecrets.elevenlabsEncryptedKey
          ? decryptSecret(store.narrationSecrets.elevenlabsEncryptedKey)
          : null;
        if (!key) throw new Error('ElevenLabs API key not configured.');
        const vId = voiceId || store.narrationSecrets.elevenlabsDefaultVoiceId || '21m00Tcm4TlvDq8ikWAM';
        const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(vId)}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'xi-api-key': key,
          },
          body: JSON.stringify({
            text: text.trim(),
            model_id: modelId || store.narrationSecrets.elevenlabsDefaultModelId || 'eleven_multilingual_v2',
          }),
        });
        if (!r.ok) throw new Error(`ElevenLabs TTS failed (HTTP ${r.status})`);
        const buf = Buffer.from(await r.arrayBuffer());
        return res.json({
          dataUrl: `data:audio/mpeg;base64,${buf.toString('base64')}`,
        });
      }

      const key = store.narrationSecrets.cartesiaEncryptedKey
        ? decryptSecret(store.narrationSecrets.cartesiaEncryptedKey)
        : null;
      if (!key) throw new Error('Cartesia API key not configured.');
      const vId = voiceId || store.narrationSecrets.cartesiaDefaultVoiceId;
      const r = await fetch('https://api.cartesia.ai/tts/bytes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': key,
          'Cartesia-Version': '2024-11-13',
        },
        body: JSON.stringify({
          model_id: modelId || store.narrationSecrets.cartesiaDefaultModelId || 'sonic-2',
          transcript: text.trim(),
          voice: { mode: 'id', id: vId },
          output_format: { container: 'wav', encoding: 'pcm_s16le', sample_rate: 44100 },
        }),
      });
      if (!r.ok) throw new Error(`Cartesia TTS failed (HTTP ${r.status})`);
      const buf = Buffer.from(await r.arrayBuffer());
      return res.json({
        dataUrl: `data:audio/wav;base64,${buf.toString('base64')}`,
      });
    } catch (err) {
      res.status(400).json({
        error: redactSecretsFromText(err instanceof Error ? err.message : 'TTS generation failed.'),
      });
    }
  });

  // --- CODE IMPORT, AUTO-DETECT, BUNDLE & INSTANT PREVIEW ---
  app.post('/api/code/bundle', async (req, res) => {
    try {
      const { files, width, height, fps, durationSec } = req.body as {
        files: ProjectFile[];
        width?: number;
        height?: number;
        fps?: number;
        durationSec?: number;
      };
      const bundle = await bundleProjectForSandbox({
        files: files || [],
        preferredWidth: width,
        preferredHeight: height,
        preferredFps: fps,
        preferredDurationSec: durationSec,
      });
      res.json({ bundle });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Bundle failed.' });
    }
  });

  app.post('/api/code/import-and-bundle', async (req, res) => {
    try {
      const {
        rawCode,
        files: incomingFiles,
        projectName,
        sourceType,
        sourceOrigin,
        aspectRatio,
        createProject,
      } = req.body as {
        rawCode?: string;
        files?: ProjectFile[];
        projectName?: string;
        sourceType?: 'paste' | 'file' | 'zip' | 'github' | 'url' | 'ai-code';
        sourceOrigin?: string;
        aspectRatio?: '16:9' | '9:16' | '1:1' | '4:5';
        createProject?: boolean;
      };

      // Validate explicit BornoMotion scene JSON attempts upfront so invalid JSON or empty scenes fail loudly in Bengali
      if (rawCode?.trim()) {
        const pasteAttempt = extractBornoSceneJsonAttempt(rawCode);
        if (pasteAttempt.isSceneJsonAttempt && pasteAttempt.errorBn) {
          return res.status(400).json({ error: pasteAttempt.errorBn });
        }
      }
      if (incomingFiles && incomingFiles.length > 0) {
        for (const f of incomingFiles) {
          if (!f.isBinaryDataUrl && f.path.toLowerCase().endsWith('.json') && !f.path.toLowerCase().endsWith('package.json')) {
            const fileAttempt = extractBornoSceneJsonAttempt(f.content);
            if (fileAttempt.isSceneJsonAttempt && fileAttempt.errorBn) {
              return res.status(400).json({ error: `${f.path}: ${fileAttempt.errorBn}` });
            }
          }
        }
      }

      const files = incomingFiles && incomingFiles.length > 0
        ? incomingFiles
        : parseRawPastedCodeToFiles(rawCode || '');

      if (files.length === 0) {
        return res.status(400).json({ error: 'No code or files found to import.' });
      }

      // An html-css-js project envelope carries its own timeline (scene
      // durations) and aspect ratio — find it (pasted JSON or an uploaded
      // .json file) and pass them to the bundler so the preview duration
      // and dimensions are right from the start.
      const htmlCssJsSource: Record<string, any> | null =
        parseHtmlCssJsProjectJsonText(rawCode || '') ??
        (incomingFiles ?? [])
          .map((f) => (!f.isBinaryDataUrl ? parseHtmlCssJsProjectJsonText(f.content) : null))
          .find((p) => p !== null) ??
        null;
      const envelopeAr =
        aspectRatio || htmlCssJsSource?.visual?.aspectRatio || htmlCssJsSource?.visual?.aspect_ratio;
      const envelopeDims =
        envelopeAr === '9:16'
          ? { width: 720, height: 1280 }
          : envelopeAr === '1:1'
            ? { width: 1080, height: 1080 }
            : envelopeAr === '4:5'
              ? { width: 1080, height: 1350 }
              : { width: 1280, height: 720 };
      const bundle = await bundleProjectForSandbox({
        files,
        ...(htmlCssJsSource
          ? {
              preferredDurationSec: htmlCssJsTotalDurationSec(htmlCssJsSource.scenes ?? []),
              preferredWidth: envelopeDims.width,
              preferredHeight: envelopeDims.height,
              preferredFps: htmlCssJsSource.visual?.fps === 24 ? 24 : 30,
            }
          : {}),
      });

      if (bundle.projectType === 'bornomotion-scenes' && !bundle.ok) {
        const msg =
          bundle.diagnostics[0]?.message ||
          'বর্ণমোশন সিন JSON ফরম্যাটটি সঠিক নয় বা কোনো সিন (scenes) পাওয়া যায়নি।';
        return res.status(400).json({ error: msg });
      }

      let project: BornoProject | undefined;
      if (createProject !== false) {
        const store = loadStore();
        const now = new Date().toISOString();
        const ar = aspectRatio || (bundle.height > bundle.width ? '9:16' : '16:9');
        const id = `bm-code-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;

        if (bundle.projectType === 'bornomotion-scenes') {
          const projectJsonFile =
            files.find((f) => f.path.replace(/^\/+/, '') === bundle.entryFile) ??
            files.find((f) => !f.isBinaryDataUrl && extractBornoSceneJsonAttempt(f.content).parsed);
          const attempt = extractBornoSceneJsonAttempt(projectJsonFile?.content || '');
          if (attempt.errorBn || !attempt.parsed) {
            return res.status(400).json({
              error:
                attempt.errorBn ||
                'বর্ণমোশন সিন JSON ফরম্যাটটি সঠিক নয় বা কোনো সিন (scenes) পাওয়া যায়নি।',
            });
          }
          const normalized = normalizeAndEnrichProject(attempt.parsed, {
            fallbackName: projectName?.trim() || `${bundle.detectedFramework} Import`,
            overrideName: projectName?.trim() || undefined,
            overrideAspectRatio: aspectRatio,
          });
          if (normalized.scenes.length === 0) {
            return res.status(400).json({
              error: 'বর্ণমোশন JSON ফাইলে কোনো সিন (scenes) পাওয়া যায়নি। অন্তত ১টি সিন যোগ করুন।',
            });
          }
          const canonicalFiles = files.map((f) =>
            f.path.replace(/^\/+/, '') === bundle.entryFile ? { ...f, path: 'project.json' } : f,
          );
          project = {
            id,
            name: normalized.name,
            description:
              normalized.description ||
              `Imported via ${sourceType || 'paste'} (${bundle.detectedFramework})`,
            projectType: 'bornomotion-scenes',
            entryFile: 'project.json',
            theme: normalized.theme,
            language: normalized.language,
            createdAt: now,
            updatedAt: now,
            visual: normalized.visual,
            audio: normalized.audio,
            scenes: normalized.scenes,
            files: canonicalFiles,
            checkpoints: [
              {
                id: `chk-import-${Date.now().toString(36)}`,
                createdAt: now,
                label: 'Initial Scene JSON Import',
                author: 'system',
                summary: `Imported ${normalized.scenes.length} scenes (${normalized.visual.aspectRatio})`,
                snapshot: {
                  projectType: 'bornomotion-scenes',
                  entryFile: 'project.json',
                  scenes: structuredClone(normalized.scenes),
                  files: structuredClone(canonicalFiles),
                  visual: structuredClone(normalized.visual),
                  audio: structuredClone(normalized.audio),
                },
              },
            ],
            importMeta: {
              sourceType: sourceType || 'paste',
              sourceOrigin,
              detectedFramework: bundle.detectedFramework,
              isStaticContent: false,
              dependencies: bundle.dependencies,
              warnings: bundle.warnings,
            },
          };
        } else if (bundle.projectType === 'html-css-js' && htmlCssJsSource) {
          // An html-css-js project envelope: the code files ARE the project.
          // Scenes stay as timeline metadata; the entry file is the HTML
          // entry (never project.json) so the preview runs the real code.
          const normalized = normalizeImportedHtmlCssJsProject(htmlCssJsSource, {
            fallbackName: projectName?.trim() || `${bundle.detectedFramework} Import`,
            overrideName: projectName?.trim() || undefined,
            overrideAspectRatio: aspectRatio,
            sourceType: sourceType || 'paste',
            sourceOrigin,
          });
          const codeFiles = normalizeHtmlCssJsProjectFiles(htmlCssJsSource.files);
          project = {
            ...normalized,
            id,
            entryFile: bundle.entryFile || normalized.entryFile,
            files: codeFiles,
            createdAt: now,
            updatedAt: now,
            importMeta: {
              sourceType: sourceType || 'paste',
              sourceOrigin,
              detectedFramework: bundle.detectedFramework,
              isStaticContent: bundle.isStaticContent,
              dependencies: bundle.dependencies,
              warnings: bundle.warnings,
            },
          };
        } else {
          const defaultVisual = {
            ...structuredClone(BUILTIN_TEMPLATES[1].visual),
          };
          defaultVisual.title = projectName?.trim() || defaultVisual.title || `${bundle.detectedFramework} Import`;
          defaultVisual.aspectRatio = aspectRatio || ar;
          defaultVisual.fps = 30;
          const importedAudio = structuredClone(BUILTIN_TEMPLATES[1].audio);

          project = {
            id,
            name: defaultVisual.title,
            description: `Imported via ${sourceType || 'paste'} (${bundle.detectedFramework})`,
            projectType: bundle.projectType,
            entryFile: bundle.entryFile,
            theme: 'Tech',
            language: 'Bengali+English',
            createdAt: now,
            updatedAt: now,
            visual: defaultVisual,
            audio: importedAudio,
            scenes: [],
            files,
            checkpoints: [
              {
                id: `chk-import-${Date.now().toString(36)}`,
                createdAt: now,
                label: 'Initial Code Import',
                author: 'system',
                summary: `Auto-detected ${bundle.detectedFramework} (${files.length} files)`,
                snapshot: {
                  projectType: bundle.projectType,
                  entryFile: bundle.entryFile,
                  scenes: [],
                  files: structuredClone(files),
                  visual: structuredClone(defaultVisual),
                  audio: structuredClone(importedAudio),
                },
              },
            ],
            importMeta: {
              sourceType: sourceType || 'paste',
              sourceOrigin,
              detectedFramework: bundle.detectedFramework,
              isStaticContent: bundle.isStaticContent,
              dependencies: bundle.dependencies,
              warnings: bundle.warnings,
            },
          };
        }
        store.projects.unshift(project);
        saveStore(store);
      }

      res.json({ bundle, project });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Code import failed.' });
    }
  });

  app.post('/api/import/github', async (req, res) => {
    try {
      const { repoUrl, branch, subPath, token } = req.body as {
        repoUrl: string;
        branch?: string;
        subPath?: string;
        token?: string;
      };
      const gh = await fetchGitHubProjectFiles({ repoUrl, branch, subPath, token });
      const bundle = await bundleProjectForSandbox({ files: gh.files });
      if (bundle.projectType === 'bornomotion-scenes' && !bundle.ok) {
        return res.status(400).json({
          error:
            bundle.diagnostics[0]?.message ||
            'বর্ণমোশন সিন JSON ফরম্যাটটি সঠিক নয় বা কোনো সিন (scenes) পাওয়া যায়নি।',
        });
      }
      const store = loadStore();
      const now = new Date().toISOString();
      const defaultVisual = structuredClone(BUILTIN_TEMPLATES[1].visual);
      defaultVisual.title = gh.repoName;

      const rawProject: BornoProject = {
        id: `bm-gh-${Date.now().toString(36)}`,
        name: gh.repoName,
        description: `GitHub (${gh.resolvedBranch}) · ${bundle.detectedFramework}`,
        projectType: bundle.projectType,
        entryFile: bundle.entryFile,
        theme: 'Tech',
        language: 'Bengali+English',
        createdAt: now,
        updatedAt: now,
        visual: defaultVisual,
        audio: structuredClone(BUILTIN_TEMPLATES[1].audio),
        scenes: [],
        files: gh.files,
        checkpoints: [
          {
            id: `chk-gh-${Date.now().toString(36)}`,
            createdAt: now,
            label: 'GitHub Repository Import',
            author: 'system',
            summary: `Imported ${gh.files.length} files from ${gh.repoName}@${gh.resolvedBranch}`,
            snapshot: {
              projectType: bundle.projectType,
              entryFile: bundle.entryFile,
              scenes: [],
              files: structuredClone(gh.files),
              visual: structuredClone(defaultVisual),
              audio: structuredClone(BUILTIN_TEMPLATES[1].audio),
            },
          },
        ],
        importMeta: {
          sourceType: 'github',
          sourceOrigin: `${repoUrl} (${gh.resolvedBranch})`,
          detectedFramework: bundle.detectedFramework,
          isStaticContent: bundle.isStaticContent,
          dependencies: bundle.dependencies,
          warnings: bundle.warnings,
        },
      };
      const project =
        rawProject.projectType === 'bornomotion-scenes'
          ? hydrateBornoSceneProjectIfNeeded(rawProject)
          : rawProject;
      store.projects.unshift(project);
      saveStore(store);
      res.json({ project, bundle });
    } catch (err) {
      res.status(400).json({
        error: redactSecretsFromText(err instanceof Error ? err.message : 'GitHub import failed.'),
      });
    }
  });

  app.post('/api/import/url', async (req, res) => {
    try {
      const { url } = req.body as { url: string };
      const fetched = await fetchPublicUrlSource(url);
      const bundle = await bundleProjectForSandbox({ files: fetched.files });
      if (bundle.projectType === 'bornomotion-scenes' && !bundle.ok) {
        return res.status(400).json({
          error:
            bundle.diagnostics[0]?.message ||
            'বর্ণমোশন সিন JSON ফরম্যাটটি সঠিক নয় বা কোনো সিন (scenes) পাওয়া যায়নি।',
        });
      }
      const store = loadStore();
      const now = new Date().toISOString();
      const parsedHost = new URL(fetched.originUrl).hostname;
      const defaultVisual = structuredClone(BUILTIN_TEMPLATES[2].visual);
      defaultVisual.title = `Source: ${parsedHost}`;

      const rawProject: BornoProject = {
        id: `bm-url-${Date.now().toString(36)}`,
        name: `Source: ${parsedHost}`,
        description: `Imported from ${fetched.originUrl}`,
        projectType: bundle.projectType,
        entryFile: bundle.entryFile,
        theme: 'Creative',
        language: 'Bengali+English',
        createdAt: now,
        updatedAt: now,
        visual: defaultVisual,
        audio: structuredClone(BUILTIN_TEMPLATES[2].audio),
        scenes: [],
        files: fetched.files,
        checkpoints: [
          {
            id: `chk-url-${Date.now().toString(36)}`,
            createdAt: now,
            label: 'URL Source Import',
            author: 'system',
            summary: `Imported accessible source from ${parsedHost}`,
            snapshot: {
              projectType: bundle.projectType,
              entryFile: bundle.entryFile,
              scenes: [],
              files: structuredClone(fetched.files),
              visual: structuredClone(defaultVisual),
              audio: structuredClone(BUILTIN_TEMPLATES[2].audio),
            },
          },
        ],
        importMeta: {
          sourceType: 'url',
          sourceOrigin: fetched.originUrl,
          detectedFramework: bundle.detectedFramework,
          isStaticContent: bundle.isStaticContent,
          dependencies: bundle.dependencies,
          warnings: bundle.warnings,
        },
      };
      const project =
        rawProject.projectType === 'bornomotion-scenes'
          ? hydrateBornoSceneProjectIfNeeded(rawProject)
          : rawProject;
      store.projects.unshift(project);
      saveStore(store);
      res.json({ project, bundle });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'URL import failed.' });
    }
  });

  // --- AUTONOMOUS AGENT ORCHESTRATOR & CENTRAL AGENT RUNTIME ---
  app.get('/api/agent/readiness', (_req, res) => {
    try {
      res.json(getCentralAgentReadiness());
    } catch (err) {
      res.status(500).json({
        centralServiceOnline: false,
        error: redactSecretsFromText(err instanceof Error ? err.message : 'Failed to inspect agent readiness.'),
      });
    }
  });

  app.post('/api/agent/execute', async (req, res) => {
    const body = (req.body || {}) as {
      agent?: import('./src/types/bornomotion.ts').AgentRole;
      prompt?: string;
      task?: string;
      context?: string;
      jsonMode?: boolean;
      providerId?: string;
      modelId?: string;
      requiredCapabilities?: AgentRequiredCapability[];
      timeoutMs?: number;
    };
    const role = body.agent || 'orchestrator';
    const promptText = (body.prompt || body.task || '').trim();
    if (!promptText) {
      return res.status(400).json({
        ok: false,
        status: 'TASK_FAILED',
        error: 'Agent task prompt is required.',
      });
    }
    try {
      const result = await runBuiltInAgentTask({
        agent: role,
        prompt: promptText,
        context: body.context,
        jsonMode: body.jsonMode,
        providerId: body.providerId,
        modelId: body.modelId,
        requiredCapabilities: body.requiredCapabilities,
        timeoutMs: body.timeoutMs,
      });
      res.json(result);
    } catch (err) {
      const diagnostics = extractAgentErrorDiagnostics(err, role);
      const statusCode = err instanceof AgentExecutionError ? err.statusCode : 400;
      res.status(statusCode >= 400 && statusCode < 600 ? statusCode : 400).json({
        ok: false,
        status: 'TASK_FAILED',
        error: diagnostics.message,
        hintBn: diagnostics.hintBn,
        diagnostics,
      });
    }
  });

  app.post('/api/agent/plan', async (req, res) => {
    try {
      const result = await runMasterOrchestratorPlan(req.body);
      res.json(result);
    } catch (err) {
      const diagnostics = extractAgentErrorDiagnostics(err, 'orchestrator');
      const statusCode = err instanceof AgentExecutionError ? err.statusCode : 400;
      res.status(statusCode >= 400 && statusCode < 600 ? statusCode : 400).json({
        ok: false,
        status: 'TASK_FAILED',
        error: diagnostics.message,
        hintBn: diagnostics.hintBn,
        diagnostics,
      });
    }
  });

  // Unified conversational agent: one persisted multi-turn chat that chats
  // naturally AND makes videos (routes into the real orchestrator / revise
  // paths — see server/conversationAgent.ts). JSON request/response only:
  // no SSE streaming, no background jobs; voice is record-then-send.
  app.post('/api/agent/chat', async (req, res) => {
    const body = (req.body || {}) as {
      conversationId?: string;
      message?: string;
      audioBase64?: { mimeType: string; data: string };
      providerId?: string;
      modelId?: string;
      language?: ContentLanguage;
      uiLanguage?: 'bn' | 'en';
    };
    const message = (body.message || '').trim();
    if (!message && !body.audioBase64) {
      return res.status(400).json({ ok: false, error: 'message is required.' });
    }
    try {
      const { state, reply, transcript } = await runConversationTurn({
        conversationId: body.conversationId,
        userMessage: message,
        audioBase64: body.audioBase64,
        providerId: body.providerId,
        modelId: body.modelId,
        language: body.language,
        uiLanguage: body.uiLanguage,
      });
      res.json({
        ok: true,
        conversationId: state.id,
        reply,
        transcript,
        awaitingApproval: state.awaitingApproval,
        activeProjectId: state.activeProjectId,
      });
    } catch (err) {
      const diagnostics = extractAgentErrorDiagnostics(err, 'orchestrator');
      const statusCode = err instanceof AgentExecutionError ? err.statusCode : 400;
      res.status(statusCode >= 400 && statusCode < 600 ? statusCode : 400).json({
        ok: false,
        error: diagnostics.message,
        hintBn: diagnostics.hintBn,
      });
    }
  });

  // Backend-enforced single approval for a pending plan (see
  // approvePendingPlan in server/conversationAgent.ts). Re-checks
  // awaitingApproval server-side, then creates the project for real.
  app.post('/api/agent/chat/approve', async (req, res) => {
    const body = (req.body || {}) as { conversationId?: string };
    if (!body.conversationId) {
      return res.status(400).json({ ok: false, error: 'conversationId is required.' });
    }
    try {
      const result = await approvePendingPlan(body.conversationId);
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(400).json({ ok: false, error: (err as Error).message });
    }
  });

  // Restore a persisted conversation (e.g. after reload) for the chat UI.
  app.get('/api/agent/chat/:conversationId', (req, res) => {
    const state = getConversation(req.params.conversationId);
    if (!state) {
      return res.status(404).json({ ok: false, error: 'Conversation not found.' });
    }
    res.json({ ok: true, conversation: state });
  });

  // Studio chat memory (see server/studioMemory.ts): list the past
  // conversations of one device, newest first, so the user can reopen and
  // continue one. The app has no per-user auth — memory is per device.
  app.get('/api/agent/conversations', (req, res) => {
    const deviceId =
      typeof req.query.deviceId === 'string' ? req.query.deviceId : undefined;
    res.json({ ok: true, conversations: listConversations(deviceId) });
  });

  // Restore one past Studio conversation (full message history) for the chat
  // UI. A conversation that belongs to another device is reported as
  // missing — one device can never read another device's conversations.
  app.get('/api/agent/conversations/:conversationId', (req, res) => {
    const state = getConversation(req.params.conversationId);
    const deviceId =
      typeof req.query.deviceId === 'string' ? req.query.deviceId : undefined;
    if (!state) {
      return res.status(404).json({ ok: false, error: 'Conversation not found.' });
    }
    if (state.deviceId && state.deviceId !== deviceId) {
      return res.status(404).json({ ok: false, error: 'Conversation not found.' });
    }
    res.json({ ok: true, conversation: state });
  });

  // Mark a plan-first plan as consumed after the user confirms it in the UI
  // (which creates the project via POST /api/projects, outside the
  // studio-stream turn): without this, reopening the conversation would
  // offer to create the same plan again.
  app.post('/api/agent/conversations/:conversationId/plan-consumed', (req, res) => {
    const body = (req.body || {}) as { projectId?: string; deviceId?: string };
    if (!body.projectId) {
      return res.status(400).json({ ok: false, error: 'projectId is required.' });
    }
    const ok = markStudioPlanConsumed(
      req.params.conversationId,
      body.projectId,
      body.deviceId,
    );
    if (!ok) {
      return res.status(404).json({ ok: false, error: 'Conversation not found.' });
    }
    res.json({ ok: true });
  });

  // Execute ONE plan step for real via its specialist agent.
  // The step record is 'done' only when the agent returned output;
  // failures return the step record with status 'failed' + the real error.
  app.post('/api/agent/step', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        stepId?: string;
        agent?: import('./src/types/bornomotion.ts').AgentRole;
        title?: string;
        description?: string;
        taskContext?: string;
        providerId?: string;
        modelId?: string;
      };
      if (!body.agent || !body.title) {
        return res.status(400).json({
          ok: false,
          status: 'TASK_FAILED',
          error: 'Agent step requires agent and title.',
          hintBn: 'এজেন্ট ধাপ চালাতে agent ও title লাগবে।',
        });
      }
      const result = await runAgentStep({
        stepId: body.stepId || `step-${Date.now().toString(36)}`,
        agent: body.agent,
        title: body.title,
        description: body.description || '',
        taskContext: body.taskContext || '',
        providerId: body.providerId,
        modelId: body.modelId,
      });
      res.json({ ok: true, status: 'TASK_SUCCESS', ...result });
    } catch (err) {
      const diagnostics = extractAgentErrorDiagnostics(
        err,
        (req.body?.agent as import('./src/types/bornomotion.ts').AgentRole) || 'orchestrator',
      );
      const statusCode = err instanceof AgentExecutionError ? err.statusCode : 400;
      res.status(statusCode >= 400 && statusCode < 600 ? statusCode : 400).json({
        ok: false,
        status: 'TASK_FAILED',
        error: diagnostics.message,
        hintBn: diagnostics.hintBn,
        diagnostics,
        stepRecord: (err as { stepRecord?: unknown }).stepRecord,
      });
    }
  });

  // In-memory job store for studio-stream idempotency & interruption recovery
  interface StudioStreamJobRecord {
    requestId: string;
    status: 'running' | 'completed' | 'failed';
    startedAt: number;
    updatedAt: number;
    stages: Array<{
      stage: string;
      status: 'running' | 'done';
      labelBn: string;
      labelEn: string;
    }>;
    resultPayload?: Record<string, unknown>;
    errorPayload?: Record<string, unknown>;
    promise?: Promise<void>;
    /**
     * Studio chat memory (server/studioMemory.ts): the device-scoped
     * conversation this turn belongs to, the persisted history loaded into
     * the turn, and whether the user's message was already appended — so a
     * failed job that is retried with the same requestId does not record
     * the same user message twice.
     */
    conversationId?: string;
    turnHistory?: Array<{ role: 'user' | 'assistant'; text: string }>;
    userAppended?: boolean;
  }
  const studioStreamJobs = new Map<string, StudioStreamJobRecord>();
  const pruneOldStudioJobs = () => {
    const cutoff = Date.now() - 15 * 60 * 1000;
    for (const [k, v] of studioStreamJobs.entries()) {
      if (v.updatedAt < cutoff && v.status !== 'running') {
        studioStreamJobs.delete(k);
      }
    }
  };

  app.get('/api/agent/studio-job/:requestId', (req, res) => {
    pruneOldStudioJobs();
    const requestId = String(req.params.requestId || '');
    const job = studioStreamJobs.get(requestId);
    if (job) {
      return res.json({
        ok: true,
        requestId: job.requestId,
        status: job.status,
        stages: job.stages,
        result: job.resultPayload,
        error: job.errorPayload,
      });
    }
    // In-memory record gone (15-min prune or server restart): fall back to
    // the persisted job so the phone can still resume it after an app exit.
    const persisted = getPersistedStudioJob(requestId);
    if (!persisted) {
      return res.status(404).json({ ok: false, error: 'Studio job not found.' });
    }
    const store = loadStore();
    res.json({
      ok: true,
      requestId: persisted.requestId,
      status: persisted.status,
      stages: persisted.stages,
      result:
        persisted.status === 'completed'
          ? hydrateJobResult(store.projects, persisted)
          : undefined,
      error: persisted.error
        ? { ok: false, error: persisted.error.message, hintBn: persisted.error.hintBn }
        : undefined,
    });
  });

  // Background jobs: list recent jobs for one device so the phone can resume
  // a job after exiting the app. The active requestId is also kept in
  // localStorage, but this list is the fallback when it is missing (for
  // example the user cancelled the stream, or the app was killed).
  app.get('/api/agent/studio-jobs', (req, res) => {
    const deviceId = String(req.query.deviceId || '').trim();
    if (!deviceId) {
      return res.status(400).json({ ok: false, error: 'deviceId is required.' });
    }
    const jobs = listPersistedStudioJobsByDevice(deviceId).map(toStudioJobListItem);
    res.json({ ok: true, jobs });
  });

  app.post('/api/agent/studio-stream', async (req, res) => {
    pruneOldStudioJobs();
    const body = (req.body || {}) as Parameters<typeof runConversationalStudioTurn>[0] & {
      requestId?: string;
      /** Studio chat memory: the conversation this turn belongs to. */
      conversationId?: string;
      /** Device that owns the conversation (licence device id); also used for background-job persistence (see server/studioJobs.ts). */
      deviceId?: string;
    };
    if (!body.message || !String(body.message).trim()) {
      return res.status(400).json({
        ok: false,
        error: 'Message is required.',
      });
    }

    const requestId =
      (typeof body.requestId === 'string' && body.requestId.trim()) ||
      `st-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const deviceId =
      typeof body.deviceId === 'string' ? body.deviceId.trim().slice(0, 128) : '';
    // Persisted job record, written on creation + terminal transitions only
    // (never per stage — the store file is rewritten whole on every save).
    // Best-effort: a failed write must never fail the turn itself.
    const persistJob = (
      status: 'running' | 'completed' | 'failed',
      extra: {
        startedAt?: number;
        stages?: StudioStreamJobRecord['stages'];
        result?: ReturnType<typeof buildJobResultSummary>;
        error?: { message: string; hintBn?: string };
      } = {},
    ) => {
      if (!deviceId) return;
      try {
        upsertPersistedStudioJob({
          requestId,
          deviceId,
          message: String(body.message || '').slice(0, 500),
          status,
          startedAt: extra.startedAt ?? Date.now(),
          updatedAt: Date.now(),
          stages: extra.stages ?? [],
          result: extra.result,
          error: extra.error,
        });
      } catch {
        // Best-effort persistence only; the in-memory job still works.
      }
    };

    res.status(200);
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.setHeader('X-Request-Id', requestId);
    req.socket?.setTimeout?.(0);
    req.socket?.setNoDelay?.(true);
    req.socket?.setKeepAlive?.(true, 15000);
    res.flushHeaders?.();

    // CRITICAL FIX: In Node 18/20/22+, `req.on('close')` fires as soon as the request
    // body finishes reading—NOT when the client disconnects! Listening to `req.on('close')`
    // caused `closed = true` before the async LLM call finished, silently dropping the
    // final `result` / `error` frame. Track actual client disconnect via `res.on('close')`
    // before `res.writableEnded`.
    let clientDisconnected = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientDisconnected = true;
      }
    });

    const emit = (payload: Record<string, unknown>): boolean => {
      if (clientDisconnected || res.writableEnded || res.destroyed) return false;
      try {
        res.write(`${JSON.stringify({ requestId, ...payload })}\n`);
        return true;
      } catch {
        clientDisconnected = true;
        return false;
      }
    };

    // Immediate opening ack frame + 10s heartbeat to prevent reverse-proxy idle timeouts
    emit({ type: 'open', timestamp: Date.now() });
    const heartbeatTimer = setInterval(() => {
      emit({ type: 'heartbeat', timestamp: Date.now() });
    }, 10000);

    try {
      // Idempotency protection: if a request with the same requestId is already completed
      // or in-flight, reuse it instead of generating a duplicate video project.
      let job = studioStreamJobs.get(requestId);
      if (job && job.status === 'completed' && job.resultPayload) {
        for (const st of job.stages) {
          emit({ type: 'stage', ...st });
        }
        emit({ type: 'result', ...job.resultPayload });
        return;
      }

      if (!job || job.status === 'failed') {
        const record: StudioStreamJobRecord = job ?? {
          requestId,
          status: 'running',
          startedAt: Date.now(),
          updatedAt: Date.now(),
          stages: [],
        };
        if (!job) studioStreamJobs.set(requestId, record);
        job = record;
        // Background-job persistence: the phone resumes this job by
        // requestId after an app exit, even though the stream is gone.
        persistJob('running', { startedAt: record.startedAt });

        // Studio chat memory: resolve (or start) the device-scoped
        // conversation once per job, load its persisted history into the
        // turn, and record the user's message. On a failed-job retry the
        // same job record is reused, so the user message is not recorded
        // twice. Persisted history wins over the client's in-memory
        // `history` fallback; the fallback covers the very first turn.
        if (!record.conversationId) {
          const conv = resolveStudioConversation(body.conversationId, body.deviceId);
          record.conversationId = conv.id;
          record.turnHistory = historyForTurn(conv);
          appendStudioUserMessage(conv, String(body.message));
          record.userAppended = true;
        }
        const turnHistory = record.turnHistory ?? [];

        record.promise = (async () => {
          try {
            const result = await runConversationalStudioTurn({
              ...body,
              history: turnHistory.length > 0 ? turnHistory : body.history,
              onProgress: (ev) => {
                record.updatedAt = Date.now();
                const idx = record.stages.findIndex((s) => s.stage === ev.stage);
                if (idx === -1) {
                  record.stages = [
                    ...record.stages.map((s) => ({ ...s, status: 'done' as const })),
                    ev,
                  ];
                } else {
                  record.stages[idx] = ev;
                }
                emit({ type: 'stage', ...ev });
              },
            });
            if (record.conversationId) {
              const conv = resolveStudioConversation(
                record.conversationId,
                body.deviceId,
              );
              appendStudioAssistantReply(conv, result);
            }
            record.status = 'completed';
            record.updatedAt = Date.now();
            record.resultPayload = {
              ...(result as unknown as Record<string, unknown>),
              conversationId: record.conversationId,
            };
            persistJob('completed', {
              startedAt: record.startedAt,
              stages: record.stages,
              result: buildJobResultSummary(result),
            });
          } catch (err) {
            const diagnostics = extractAgentErrorDiagnostics(err, 'orchestrator');
            if (record.conversationId) {
              const conv = resolveStudioConversation(
                record.conversationId,
                body.deviceId,
              );
              appendStudioAssistantError(conv, diagnostics.message);
            }
            record.status = 'failed';
            record.updatedAt = Date.now();
            record.errorPayload = {
              ok: false,
              error: diagnostics.message,
              hintBn: diagnostics.hintBn,
              diagnostics,
            };
            persistJob('failed', {
              startedAt: record.startedAt,
              stages: record.stages,
              error: { message: diagnostics.message, hintBn: diagnostics.hintBn },
            });
            recordDiagnosticLog({
              level: 'error',
              category: 'agent.studio_stream',
              message: `[${requestId}] ${diagnostics.errorCategory}: ${diagnostics.message}`,
              context: {
                requestId,
                errorCategory: diagnostics.errorCategory,
                providerId: diagnostics.providerId || 'none',
              },
            });
          }
        })();
      } else if (job.status === 'running') {
        for (const st of job.stages) {
          emit({ type: 'stage', ...st });
        }
      }

      await job.promise;

      if (job.status === 'completed' && job.resultPayload) {
        emit({ type: 'result', ...job.resultPayload });
      } else if (job.errorPayload) {
        emit({ type: 'error', ...job.errorPayload });
      }
    } catch (err) {
      const diagnostics = extractAgentErrorDiagnostics(err, 'orchestrator');
      emit({
        type: 'error',
        ok: false,
        error: diagnostics.message,
        hintBn: diagnostics.hintBn,
        diagnostics,
      });
    } finally {
      clearInterval(heartbeatTimer);
      if (!res.writableEnded && !res.destroyed) {
        res.end();
      }
    }
  });

  app.post('/api/agent/edit', async (req, res) => {
    try {
      const { projectId, instruction: rawInstruction, providerId, modelId, project: clientProject } =
        req.body as {
          projectId: string;
          instruction: string;
          providerId?: string;
          modelId?: string;
          /** ফোনে খোলা পূর্ণ প্রজেক্ট — সার্ভারে না থাকলে এটা থেকে পুনরুদ্ধার হয়। */
          project?: Partial<BornoProject>;
        };
      const instruction = String(rawInstruction || '').trim();
      if (!instruction) {
        return res.status(400).json({
          ok: false,
          status: 'TASK_FAILED',
          error: 'Instruction is required.',
          hintBn: 'কী বদলাতে চান তা লিখুন।',
        });
      }
      // শুধু প্রজেক্ট আইডি (যেমন bm-mxbr0ivo-lc06) পেস্ট করলে এজেন্টকে কিছু বলা হয় না।
      if (/^bm-[a-z0-9]+(-[a-z0-9]+)*$/i.test(instruction)) {
        return res.status(400).json({
          ok: false,
          status: 'TASK_FAILED',
          error: 'The text is a project ID, not an instruction.',
          hintBn:
            'প্রজেক্ট আইডি দিতে হবে না — প্রজেক্ট এমনিতেই খোলা আছে। শুধু লিখুন কী বদলাতে চান, যেমন "দ্বিতীয় দৃশ্যের লেখা ছোট করো"।',
        });
      }
      const store = loadStore();
      let project = store.projects.find((p) => p.id === projectId);
      if (!project) {
        const restored = restoreProjectFromClient(clientProject, projectId);
        if (!restored) {
          return res.status(404).json({
            ok: false,
            status: 'TASK_FAILED',
            error: 'Project not found.',
            hintBn: 'প্রজেক্টটি সার্ভারে নেই। এডিটরে ফিরে "সংরক্ষণ" চাপুন, তারপর আবার চেষ্টা করুন।',
          });
        }
        store.projects.unshift(restored);
        project = restored;
      }

      // Always create a checkpoint before applying agent edits
      const chk: ProjectCheckpoint = {
        id: `chk-agent-${Date.now().toString(36)}`,
        createdAt: new Date().toISOString(),
        label: 'Before AI Edit',
        author: 'agent',
        summary: `Instruction: ${instruction.slice(0, 80)}`,
        snapshot: {
          projectType: project.projectType,
          entryFile: project.entryFile,
          scenes: structuredClone(project.scenes),
          files: structuredClone(project.files),
          visual: structuredClone(project.visual),
          audio: structuredClone(project.audio),
        },
      };
      project.checkpoints = [chk, ...project.checkpoints].slice(0, 25);

      const editRes = await runTargetedProjectEdit({
        project,
        instruction,
        providerId,
        modelId,
      });

      if (editRes.visualPatch) {
        project.visual = { ...project.visual, ...editRes.visualPatch };
      }
      if (editRes.updatedScenes && editRes.updatedScenes.length > 0) {
        project.scenes = editRes.updatedScenes;
      }
      if (editRes.updatedFiles && editRes.updatedFiles.length > 0) {
        for (const uf of editRes.updatedFiles) {
          const idx = project.files.findIndex((f) => f.path === uf.path);
          if (idx !== -1) {
            project.files[idx] = { ...project.files[idx], content: uf.content };
          } else {
            project.files.push({
              path: uf.path,
              content: uf.content,
              language: uf.path.endsWith('.tsx')
                ? 'tsx'
                : uf.path.endsWith('.css')
                  ? 'css'
                  : uf.path.endsWith('.html')
                    ? 'html'
                    : 'javascript',
            });
          }
        }
      }
      project.updatedAt = new Date().toISOString();
      saveStore(store);

      res.json({
        ok: true,
        status: 'TASK_SUCCESS',
        project,
        explanation: editRes.explanation,
        diffSummary: editRes.diffSummary,
        providerId: editRes.providerId,
        providerName: editRes.providerName,
        modelId: editRes.modelId,
        latencyMs: editRes.latencyMs,
        failoverAttempted: editRes.failoverAttempted,
        agentRole: editRes.agentRole,
      });
    } catch (err) {
      const diagnostics = extractAgentErrorDiagnostics(err, 'design');
      const statusCode = err instanceof AgentExecutionError ? err.statusCode : 400;
      res.status(statusCode >= 400 && statusCode < 600 ? statusCode : 400).json({
        ok: false,
        status: 'TASK_FAILED',
        error: diagnostics.message,
        hintBn: diagnostics.hintBn,
        diagnostics,
      });
    }
  });

  app.post('/api/agent/repair', async (req, res) => {
    try {
      const { projectId, files, entryFile, errorLogs, skillId, providerId, modelId } = req.body as {
        projectId?: string;
        files: ProjectFile[];
        entryFile: string;
        errorLogs: string;
        skillId?: string;
        providerId?: string;
        modelId?: string;
      };
      const existingProj = projectId
        ? loadStore().projects.find((p) => p.id === projectId)
        : undefined;
      const repair = await runAutoRepairCode({
        files: files.filter((f) => !f.isBinaryDataUrl).map((f) => ({ path: f.path, content: f.content })),
        entryFile,
        errorLogs,
        providerId,
        modelId,
        skillId: skillId || existingProj?.skillId,
      });

      const nextFiles = files.map((f) => {
        const patched = repair.patchedFiles.find((p) => p.path === f.path);
        return patched ? { ...f, content: patched.content } : f;
      });
      const bundle = await bundleProjectForSandbox({ files: nextFiles });

      let updatedProject: BornoProject | undefined;
      if (projectId) {
        const store = loadStore();
        const proj = store.projects.find((p) => p.id === projectId);
        if (proj) {
          proj.checkpoints = [
            {
              id: `chk-repair-${Date.now().toString(36)}`,
              createdAt: new Date().toISOString(),
              label: 'Before AI Repair',
              author: 'agent' as const,
              summary: repair.diagnosis.slice(0, 80),
              snapshot: {
                projectType: proj.projectType,
                entryFile: proj.entryFile,
                scenes: structuredClone(proj.scenes),
                files: structuredClone(proj.files),
                visual: structuredClone(proj.visual),
                audio: structuredClone(proj.audio),
              },
            },
            ...proj.checkpoints,
          ].slice(0, 25);
          proj.files = nextFiles;
          proj.updatedAt = new Date().toISOString();
          saveStore(store);
          updatedProject = proj;
        }
      }

      res.json({
        ok: true,
        status: 'TASK_SUCCESS',
        diagnosis: repair.diagnosis,
        diffSummary: repair.diffSummary,
        files: nextFiles,
        bundle,
        project: updatedProject,
        providerId: repair.providerId,
        providerName: repair.providerName,
        modelId: repair.modelId,
        latencyMs: repair.latencyMs,
        failoverAttempted: repair.failoverAttempted,
      });
    } catch (err) {
      const diagnostics = extractAgentErrorDiagnostics(err, 'debugging');
      const statusCode = err instanceof AgentExecutionError ? err.statusCode : 400;
      res.status(statusCode >= 400 && statusCode < 600 ? statusCode : 400).json({
        ok: false,
        status: 'TASK_FAILED',
        error: diagnostics.message,
        hintBn: diagnostics.hintBn,
        diagnostics,
      });
    }
  });

  app.post('/api/agent/audio-analyze', async (req, res) => {
    try {
      const result = await runAudioToScenesOrSrt(req.body);
      res.json({ ok: true, status: 'TASK_SUCCESS', ...result });
    } catch (err) {
      const diagnostics = extractAgentErrorDiagnostics(err, 'audio');
      const statusCode = err instanceof AgentExecutionError ? err.statusCode : 400;
      res.status(statusCode >= 400 && statusCode < 600 ? statusCode : 400).json({
        ok: false,
        status: 'TASK_FAILED',
        error: diagnostics.message,
        hintBn: diagnostics.hintBn,
        diagnostics,
      });
    }
  });

  // --- SETTINGS ---
  app.put('/api/settings', (req, res) => {
    const store = loadStore();
    const patch = req.body as Partial<AppSettings>;
    const prevPrimary = store.settings.primaryProviderId;
    store.settings = { ...store.settings, ...patch };
    // A provider switch must take effect at generation time: revive the
    // new primary's keys and drop any stale model pin (see
    // applyPrimaryProviderSwitch) — no restart or manual store edit.
    if (typeof patch.primaryProviderId === 'string' && patch.primaryProviderId !== prevPrimary) {
      applyPrimaryProviderSwitch(store, patch.primaryProviderId);
    }
    saveStore(store);
    res.json({ settings: store.settings });
  });

  // --- USER LICENSE ACTIVATION & VALIDATION ---
  app.post('/api/license/activate', requireProductionSecurityReady, (req, res) => {
    const { licenseKey, deviceId, deviceLabel, userId, userEmail } = req.body as {
      licenseKey?: string;
      deviceId?: string;
      deviceLabel?: string;
      userId?: string;
      userEmail?: string;
    };
    if (!licenseKey?.trim() || !deviceId?.trim()) {
      return res.status(400).json({ error: 'License key and device ID are required.' });
    }
    const result = activateLicenseForDevice({
      licenseKey,
      deviceId,
      deviceLabel: deviceLabel || 'Browser Studio',
      userId,
      userEmail,
    });
    if (!result.activated) {
      return res.status(403).json(result);
    }
    res.json(result);
  });

  app.post('/api/license/validate', requireProductionSecurityReady, (req, res) => {
    const { licenseKey, deviceId } = req.body as {
      licenseKey?: string;
      deviceId?: string;
    };
    if (!licenseKey?.trim() || !deviceId?.trim()) {
      return res.status(400).json({ activated: false, errorCode: 'invalid', errorMessage: 'Missing key or device.' });
    }
    const result = validateLicenseForDevice({ licenseKey, deviceId });
    if (!result.activated) {
      return res.status(403).json(result);
    }
    res.json(result);
  });

  app.post('/api/license/deactivate', requireProductionSecurityReady, (req, res) => {
    const { licenseKey, deviceId } = req.body as {
      licenseKey?: string;
      deviceId?: string;
    };
    if (!licenseKey?.trim() || !deviceId?.trim()) {
      return res.status(400).json({ error: 'License key and device ID are required.' });
    }
    res.json(deactivateDeviceFromLicense({ licenseKey, deviceId }));
  });

  app.post('/api/license/request-renewal', requireProductionSecurityReady, (req, res) => {
    const { licenseKey, deviceId, requestedPlan, message } = req.body as {
      licenseKey?: string;
      deviceId?: string;
      requestedPlan?: 'trial' | '7d' | '30d' | '90d' | '1y' | 'lifetime' | 'custom';
      message?: string;
    };
    if (!licenseKey?.trim() || !deviceId?.trim()) {
      return res.status(400).json({ error: 'License key and device ID are required.' });
    }
    const request = submitRenewalRequest({
      licenseKey,
      deviceId,
      requestedPlan: requestedPlan || '30d',
      message: message || 'Renewal requested',
    });
    res.json({ request });
  });

  // --- OWNER-ONLY ADMIN AUTH & LICENSE CONTROL ---
  type AdminAuthedRequest = express.Request & { adminClaims?: AdminTokenClaims };

  const requireAdmin: express.RequestHandler = async (req, res, next) => {
    const claims = await verifyAdminRequestAuth(req.headers.authorization);
    if (!claims) {
      return res.status(401).json({ error: 'Unauthorized: Verified Owner or Admin session required.' });
    }
    (req as AdminAuthedRequest).adminClaims = claims;
    next();
  };

  const requireOwnerOnly: express.RequestHandler = async (req, res, next) => {
    const claims = await verifyAdminRequestAuth(req.headers.authorization);
    if (!claims) {
      return res.status(401).json({ error: 'Unauthorized: Verified Owner session required.' });
    }
    if (claims.adminRole !== 'owner') {
      return res.status(403).json({
        error: `Forbidden: Only Project Owner (${getActiveOwnerEmail()}) can perform this action.`,
      });
    }
    (req as AdminAuthedRequest).adminClaims = claims;
    next();
  };

  // Minimal public status (never exposes owner email or internal secrets to normal users)
  app.get('/api/admin/status', async (req, res) => {
    const claims = await verifyAdminRequestAuth(req.headers.authorization);
    if (claims) {
      return res.json({ ...getAdminAuthStatus(), role: claims.adminRole });
    }
    res.json(getPublicAdminStatus());
  });

  app.post('/api/admin/bootstrap-owner', requireProductionSecurityReady, async (req, res) => {
    try {
      const { idToken } = req.body as { idToken?: string };
      if (!idToken?.trim()) {
        return res.status(400).json({ error: 'Firebase ID token is required.' });
      }
      const result = await bootstrapOwnerWithFirebaseToken(idToken.trim());
      res.json(result);
    } catch (err) {
      res.status(403).json({
        error: err instanceof Error ? err.message : 'Owner Bootstrap denied.',
      });
    }
  });

  app.post('/api/admin/firebase-login', requireProductionSecurityReady, async (req, res) => {
    try {
      const { idToken } = req.body as { idToken?: string };
      if (!idToken?.trim()) {
        return res.status(400).json({ error: 'Firebase ID token is required.' });
      }
      const verified = await verifyFirebaseAdminIdToken(idToken.trim());
      if (!verified) {
        return res.status(403).json({
          error: `Access denied. Only verified Project Owner (${getActiveOwnerEmail() || OWNER_EMAIL}) or active approved Admins can access this panel.`,
        });
      }
      const token = issueAdminToken(verified.email, verified.role, verified.uid);
      res.json({
        token,
        admin: verified,
        status: getAdminAuthStatus(),
      });
    } catch (err) {
      res.status(401).json({ error: err instanceof Error ? err.message : 'Firebase Admin verification failed.' });
    }
  });

  app.get('/api/admin/admins', requireProductionSecurityReady, requireOwnerOnly, (_req, res) => {
    const store = loadStore();
    res.json({ admins: store.admins || [] });
  });

  app.post('/api/admin/admins', requireProductionSecurityReady, requireOwnerOnly, async (req, res) => {
    try {
      const claims = (req as AdminAuthedRequest).adminClaims!;
      const { uid, email, displayName, action } = req.body as {
        uid?: string;
        email?: string;
        displayName?: string;
        action?: 'upsert' | 'suspend' | 'activate' | 'revoke';
      };
      if (!email?.trim()) {
        return res.status(400).json({ error: 'Admin email is required.' });
      }
      const admins = await ownerManageAdminAccount({
        actorUid: claims.uid,
        actorEmail: claims.email,
        action: action || 'upsert',
        uid,
        email,
        displayName,
      });
      res.json({ admins });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Admin update failed.' });
    }
  });

  app.get('/api/admin/audit-logs', requireProductionSecurityReady, requireOwnerOnly, (_req, res) => {
    const store = loadStore();
    res.json({
      ownerBootstrap: store.ownerBootstrap,
      auditLogs: store.ownerAuditLogs || [],
    });
  });

  app.post('/api/admin/change-owner-email', requireProductionSecurityReady, requireOwnerOnly, async (req, res) => {
    try {
      const { idToken, newEmail } = req.body as { idToken?: string; newEmail?: string };
      if (!idToken?.trim() || !newEmail?.trim()) {
        return res.status(400).json({ error: 'Fresh Firebase ID token and new email are required.' });
      }
      const updated = await ownerChangeOwnerEmail({ idToken: idToken.trim(), newEmail: newEmail.trim() });
      res.json(updated);
    } catch (err) {
      res.status(403).json({ error: err instanceof Error ? err.message : 'Failed to change owner email.' });
    }
  });

  app.post('/api/admin/claim', requireProductionSecurityReady, (req, res) => {
    try {
      const { passcode } = req.body as { passcode?: string };
      const { token } = claimInitialAdminPasscode(passcode || '');
      res.json({ token, admin: { role: 'owner', email: getActiveOwnerEmail() }, status: getAdminAuthStatus() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Claim failed.' });
    }
  });

  app.post('/api/admin/login', requireProductionSecurityReady, (req, res) => {
    try {
      const { passcode } = req.body as { passcode?: string };
      const { token } = loginAdminPasscode(passcode || '');
      res.json({ token, admin: { role: 'owner', email: getActiveOwnerEmail() }, status: getAdminAuthStatus() });
    } catch (err) {
      res.status(401).json({ error: err instanceof Error ? err.message : 'Authentication failed.' });
    }
  });

  app.get('/api/admin/security/status', requireProductionSecurityReady, requireAdmin, (_req, res) => {
    res.json({ security: getServerSecurityConfigStatus() });
  });

  app.post('/api/admin/security/rotate-keys', requireProductionSecurityReady, requireOwnerOnly, (req, res) => {
    try {
      const claims = (req as AdminAuthedRequest).adminClaims!;
      const result = rotateEncryptedSecretsToActiveKey();
      appendOwnerAuditLog(
        claims.uid,
        claims.email,
        'key_rotated',
        `Master vault rotated ${result.rotatedCount} secret(s) under ${result.activeFingerprint}`,
      );
      saveStore(loadStore());
      res.json({ ...result, security: getServerSecurityConfigStatus() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Key rotation failed.' });
    }
  });

  app.get('/api/admin/licenses', requireProductionSecurityReady, requireAdmin, (_req, res) => {
    res.json(adminListLicenses());
  });

  app.post('/api/admin/licenses', requireProductionSecurityReady, requireAdmin, (req, res) => {
    try {
      const claims = (req as AdminAuthedRequest).adminClaims!;
      if (req.body?.keyScope === 'admin_grant' && claims.adminRole !== 'owner') {
        return res.status(403).json({ error: 'Only Project Owner can generate Admin Grant keys.' });
      }
      const created = adminGenerateLicenses(req.body);
      res.json({ created, ...adminListLicenses() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Generation failed.' });
    }
  });

  app.put('/api/admin/licenses/:id', requireProductionSecurityReady, requireAdmin, (req, res) => {
    try {
      const updated = adminUpdateLicense(req.params.id, req.body);
      res.json({ license: updated, ...adminListLicenses() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Update failed.' });
    }
  });

  app.post('/api/admin/licenses/:id/renew', requireProductionSecurityReady, requireAdmin, (req, res) => {
    try {
      const { plan, customDays } = req.body as {
        plan: 'trial' | '7d' | '30d' | '90d' | '1y' | 'lifetime' | 'custom';
        customDays?: number;
      };
      const updated = adminRenewLicense(req.params.id, plan || '30d', customDays);
      res.json({ license: updated, ...adminListLicenses() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Renewal failed.' });
    }
  });

  app.post('/api/admin/licenses/:id/reset-devices', requireProductionSecurityReady, requireAdmin, (req, res) => {
    try {
      const updated = adminResetDevices(req.params.id);
      res.json({ license: updated, ...adminListLicenses() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Reset failed.' });
    }
  });

  app.delete('/api/admin/licenses/:id', requireProductionSecurityReady, requireAdmin, (req, res) => {
    adminDeleteLicense(req.params.id);
    res.json(adminListLicenses());
  });

  app.put('/api/admin/renewal-requests/:id', requireProductionSecurityReady, requireAdmin, (req, res) => {
    const { status } = req.body as { status: 'approved' | 'dismissed' };
    adminUpdateRenewalRequestStatus(req.params.id, status || 'dismissed');
    res.json(adminListLicenses());
  });

  // --- MP4 BACKEND RENDERER, CHUNKED UPLOAD & MOBILE DIAGNOSTICS ---
  app.post('/api/render/upload-chunk', (req, res) => {
    try {
      const chunkBody = req.body as {
        uploadId?: string;
        chunkIndex?: number;
        totalChunks?: number;
      };
      console.log(
        `[MP4-RENDER][UPLOAD-CHUNK] ${req.method} ${req.originalUrl || req.url} | ` +
          `uploadId=${chunkBody.uploadId} chunk=${chunkBody.chunkIndex}/${chunkBody.totalChunks}`,
      );
      const { uploadId, chunkIndex, totalChunks, fileName, mimeType, chunkBase64 } = req.body as {
        uploadId: string;
        chunkIndex: number;
        totalChunks: number;
        fileName: string;
        mimeType: string;
        chunkBase64: string;
      };
      if (!uploadId || typeof chunkIndex !== 'number' || typeof totalChunks !== 'number' || !chunkBase64) {
        return res.status(400).json({ error: 'uploadId, chunkIndex, totalChunks, and chunkBase64 are required.' });
      }
      const session = appendUploadChunk({
        uploadId,
        chunkIndex,
        totalChunks,
        fileName: fileName || 'video.webm',
        mimeType: mimeType || 'video/webm',
        chunkBase64,
      });
      res.json({
        uploadId: session.uploadId,
        receivedCount: session.receivedChunks.length,
        totalChunks: session.totalChunks,
        complete: session.receivedChunks.length === session.totalChunks,
      });
    } catch (err) {
      res.status(400).json({ error: redactSecretsFromText(err instanceof Error ? err.message : 'Chunk upload failed.') });
    }
  });

  app.post('/api/render/mp4', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        projectId?: string;
        project?: BornoProject;
        rawSceneJson?: string;
        title?: string;
        videoBase64?: string;
        uploadId?: string;
        audioBase64?: string;
        srtText?: string;
        width?: number;
        height?: number;
        fps?: number;
        durationSec?: number;
        wait?: boolean;
      };

      // [MP4-RENDER] entry log: proves the HTTP request reached the server
      // at all — if this line never appears, the client failed before the
      // render endpoint (see [MP4-EXPORT-CLIENT] logs on the client side).
      const entryProject = (body.project ?? {}) as Partial<BornoProject> & {
        durationSec?: number;
      };
      const entryMode =
        body.uploadId || body.videoBase64
          ? 'hybrid-canvas-upload'
          : Array.isArray(entryProject.files) && entryProject.files.length > 0
            ? 'server-html-puppeteer'
            : 'server-scene-ffmpeg';
      console.log(
        `[MP4-RENDER][ENDPOINT-ENTRY] ${req.method} ${req.originalUrl || req.url} | ` +
          `projectId=${body.projectId || entryProject.id || 'none'} | ` +
          `resolution=${body.width || '?'}x${body.height || '?'} ` +
          `(aspect=${entryProject.visual?.aspectRatio || '?'}) | ` +
          `durationSec=${body.durationSec ?? entryProject.durationSec ?? '?'} | ` +
          `mode=${entryMode} | ` +
          `hasUploadId=${Boolean(body.uploadId)} | hasVideoBase64=${Boolean(body.videoBase64)} | ` +
          `sceneCount=${Array.isArray(entryProject.scenes) ? entryProject.scenes.length : 0} | ` +
          `fileCount=${Array.isArray(entryProject.files) ? entryProject.files.length : 0}`,
      );

      let resolvedProject = body.project;
      if (!resolvedProject && body.projectId) {
        const store = loadStore();
        resolvedProject = store.projects.find((p) => p.id === body.projectId);
      }
      if (!resolvedProject && body.rawSceneJson?.trim()) {
        const attempt = extractBornoSceneJsonAttempt(body.rawSceneJson);
        if (attempt.errorBn || !attempt.parsed) {
          return res.status(400).json({
            error:
              attempt.errorBn ||
              'Invalid BornoMotion scene JSON provided for MP4 rendering.',
          });
        }
        const normalized = normalizeAndEnrichProject(attempt.parsed, {
          fallbackName: body.title || 'BornoMotion Video',
        });
        const now = new Date().toISOString();
        resolvedProject = {
          id: body.projectId || `bm-render-${Date.now().toString(36)}`,
          name: normalized.name,
          description: normalized.description || 'Direct JSON MP4 render',
          projectType: 'bornomotion-scenes',
          entryFile: 'project.json',
          theme: normalized.theme,
          language: normalized.language,
          createdAt: now,
          updatedAt: now,
          visual: normalized.visual,
          audio: normalized.audio,
          scenes: normalized.scenes,
          files: [],
          checkpoints: [],
        };
      }

      const initialJob = await startMp4RenderJob({
        ...body,
        project: resolvedProject,
      });

      const job = body.wait
        ? await waitForMp4RenderJob(initialJob.jobId, 120000)
        : initialJob;

      if (body.wait && job.status === 'failed') {
        return res.status(400).json({
          error: job.error || 'MP4 rendering failed.',
          job,
        });
      }

      res.json({
        job: {
          jobId: job.jobId,
          status: job.status,
          progress: job.progress,
          outputFileName: job.outputFileName,
          outputSizeBytes: job.outputSizeBytes,
          width: job.width,
          height: job.height,
          fps: job.fps,
          expectedDurationSec: job.expectedDurationSec,
          verification: job.verification,
          error: job.error,
          logs: job.logs.slice(-15),
          downloadUrl:
            job.status === 'completed'
              ? `/api/render/${encodeURIComponent(job.jobId)}/download`
              : undefined,
        },
      });
    } catch (err) {
      res.status(400).json({
        error: redactSecretsFromText(
          err instanceof Error ? err.message : 'Could not start MP4 render.',
        ),
      });
    }
  });

  app.get('/api/render/:jobId', (req, res) => {
    const job = getMp4RenderJob(req.params.jobId);
    if (!job) return res.status(404).json({ error: 'Render job not found or expired.' });
    res.json({
      job: {
        jobId: job.jobId,
        status: job.status,
        progress: job.progress,
        outputFileName: job.outputFileName,
        outputSizeBytes: job.outputSizeBytes,
        width: job.width,
        height: job.height,
        fps: job.fps,
        expectedDurationSec: job.expectedDurationSec,
        verification: job.verification,
        error: job.error,
        logs: job.logs.slice(-15),
        downloadUrl:
          job.status === 'completed'
            ? `/api/render/${encodeURIComponent(job.jobId)}/download`
            : undefined,
      },
    });
  });

  app.get('/api/render/:jobId/download', (req, res) => {
    const job = getMp4RenderJob(req.params.jobId);
    if (!job || job.status !== 'completed' || !job.outputPath || !fs.existsSync(job.outputPath)) {
      return res.status(404).json({ error: 'Rendered MP4 file not available.' });
    }
    const stat = fs.statSync(job.outputPath);
    const totalSize = stat.size;
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader(
      'Content-Disposition',
      `${req.query.inline === '1' ? 'inline' : 'attachment'}; filename="${job.outputFileName}"`,
    );
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'no-store');

    const range = req.headers.range;
    if (range) {
      const m = /^bytes=(\d+)-(\d*)$/.exec(range.trim());
      if (m) {
        const start = Number(m[1]);
        const end = m[2] ? Math.min(Number(m[2]), totalSize - 1) : totalSize - 1;
        if (start < totalSize && start <= end) {
          res.status(206);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
          res.setHeader('Content-Length', String(end - start + 1));
          fs.createReadStream(job.outputPath, { start, end }).pipe(res);
          return;
        }
      }
    }

    res.setHeader('Content-Length', String(totalSize));
    fs.createReadStream(job.outputPath).pipe(res);
  });

  app.post('/api/diagnostics', (req, res) => {
    try {
      const body = req.body as {
        platform?: 'android' | 'pwa' | 'web';
        level?: 'error' | 'warn' | 'info';
        category?: string;
        message?: string;
        context?: Record<string, string | number | boolean>;
        deviceInfo?: Record<string, string | number | boolean>;
      };
      if (!body.message?.trim()) {
        return res.status(400).json({ error: 'Diagnostic message is required.' });
      }
      const entry = recordDiagnosticLog({
        platform: body.platform || 'web',
        level: body.level || 'info',
        category: body.category || 'client',
        message: body.message,
        context: body.context,
        deviceInfo: body.deviceInfo,
      });
      res.json({ ok: true, id: entry.id });
    } catch {
      res.status(400).json({ error: 'Failed to store diagnostic entry.' });
    }
  });

  app.get('/api/admin/diagnostics', requireProductionSecurityReady, requireAdmin, (_req, res) => {
    res.json({ entries: listDiagnosticLogs(80) });
  });

  // --- IN-APP AUTO UPDATE SYSTEM (PUBLIC MANIFEST, HTTP RANGE APK STREAM & ADMIN RELEASES) ---
  app.get('/api/updates/manifest', (req, res) => {
    const currentVersionCode = Number(req.query.currentVersionCode);
    const currentVersionName = typeof req.query.currentVersionName === 'string' ? req.query.currentVersionName : undefined;
    const channel = req.query.channel === 'beta' ? 'beta' : 'stable';

    const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    const configuredAppUrl = process.env.APP_URL?.trim();
    const requestOrigin = configuredAppUrl?.startsWith('https://')
      ? configuredAppUrl
      : host
        ? `${forwardedProto || (req.secure ? 'https' : 'http')}://${host}`
        : undefined;

    res.setHeader('Cache-Control', 'no-store');
    res.json(
      getPublicUpdateCheck({
        currentVersionCode: Number.isFinite(currentVersionCode) ? currentVersionCode : undefined,
        currentVersionName,
        channel,
        requestOrigin,
      }),
    );
  });

  app.get('/api/updates/apk/:releaseId', async (req, res) => {
    try {
      const claims = await verifyAdminRequestAuth(req.headers.authorization);
      let info: ReturnType<typeof getHostedApkStreamInfo>;
      try {
        info = getHostedApkStreamInfo(req.params.releaseId, Boolean(claims));
      } catch (hostedErr) {
        // Fix 4 (ফলো-আপ): হোস্ট করা APK ফাইল সার্ভার ডিস্কে নেই (Render ফ্রি ডিস্ক
        // ephemeral; CI শুধু GitHub রিলিজ বানায়, বাইনারি আপলোড করে না) — তখন
        // GitHub রিলিজের বাইরের URL-এ রিডাইরেক্ট করি, 404 দেওয়ার বদলে।
        // ফোনে নেটিভ ডাউনলোডার রিডাইরেক্ট মেনে নেয় (CORS নেই)।
        try {
          const external = getExternalApkProxyInfo(req.params.releaseId, Boolean(claims));
          return res.redirect(302, external.url);
        } catch {
          throw hostedErr;
        }
      }

      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Disposition', `attachment; filename="${info.fileName}"`);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('X-Content-Sha256', info.sha256);
      res.setHeader('Cache-Control', 'no-store');

      const rangeHeader = req.headers.range;
      if (rangeHeader) {
        const match = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader.trim());
        if (!match) {
          res.setHeader('Content-Range', `bytes */${info.sizeBytes}`);
          return res.status(416).end();
        }
        const start = Number(match[1]);
        const end = match[2] ? Math.min(Number(match[2]), info.sizeBytes - 1) : info.sizeBytes - 1;
        if (start >= info.sizeBytes || start > end) {
          res.setHeader('Content-Range', `bytes */${info.sizeBytes}`);
          return res.status(416).end();
        }
        const chunkSize = end - start + 1;
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${info.sizeBytes}`);
        res.setHeader('Content-Length', String(chunkSize));
        fs.createReadStream(info.filePath, { start, end }).pipe(res);
        return;
      }

      res.setHeader('Content-Length', String(info.sizeBytes));
      fs.createReadStream(info.filePath).pipe(res);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'APK not found.' });
    }
  });

  app.get('/api/admin/updates', requireProductionSecurityReady, requireAdmin, (_req, res) => {
    res.json({ releases: listAllReleases() });
  });

  app.post('/api/admin/updates', requireProductionSecurityReady, requireAdmin, (req, res) => {
    try {
      const claims = (req as AdminAuthedRequest).adminClaims!;
      const body = req.body as {
        versionName: string;
        versionCode: number;
        channel?: 'stable' | 'beta';
        apkUrl?: string;
        apkSizeBytes?: number;
        sha256?: string;
        signingCertSha256: string;
        changelog: string;
        minSupportedVersionCode?: number;
        mandatory?: boolean;
      };
      const release = createDraftRelease({
        actorUid: claims.uid,
        actorEmail: claims.email,
        ...body,
      });
      res.json({ release, releases: listAllReleases() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create release draft.' });
    }
  });

  app.put('/api/admin/updates/:releaseId', requireProductionSecurityReady, requireAdmin, (req, res) => {
    try {
      const release = updateDraftOrReleaseMetadata(req.params.releaseId, req.body || {});
      res.json({ release, releases: listAllReleases() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update release.' });
    }
  });

  app.post('/api/admin/updates/:releaseId/upload-apk', requireProductionSecurityReady, requireAdmin, async (req, res) => {
    try {
      const { fileName, apkBase64 } = req.body as { fileName?: string; apkBase64?: string };
      if (!apkBase64) {
        return res.status(400).json({ error: 'apkBase64 payload is required.' });
      }
      const result = await attachUploadedApkToRelease({
        releaseId: req.params.releaseId,
        fileName: fileName || 'release.apk',
        apkBase64,
      });
      res.json({ ...result, releases: listAllReleases() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'APK upload failed.' });
    }
  });

  app.post(
    '/api/admin/updates/:releaseId/upload-apk-binary',
    requireProductionSecurityReady,
    requireAdmin,
    express.raw({ type: ['application/octet-stream', 'application/vnd.android.package-archive'], limit: '250mb' }),
    async (req, res) => {
      try {
        const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        const inspection = await inspectApkBuffer(buffer);
        const safeId = sanitizeReleaseId(req.params.releaseId);
        const store = loadStore();
        const rel = store.appReleases.find((r) => r.id === safeId);
        if (!rel) return res.status(404).json({ error: 'Release not found.' });

        const diskName = `${safeId}.apk`;
        const diskPath = resolveSafeApkDiskPath(diskName);
        fs.writeFileSync(diskPath, buffer);

        rel.hostedApkFileName = diskName;
        rel.apkUrl = `/api/updates/apk/${encodeURIComponent(safeId)}`;
        rel.apkSizeBytes = inspection.sizeBytes;
        rel.sha256 = inspection.sha256;
        rel.verified = false;
        rel.verificationNotes = `APK inspected (${inspection.entryCount} entries, signature block: ${inspection.hasSignatureArtifacts ? 'present' : 'not detected'}). Run Verify APK & Manifest before publishing.`;
        rel.updatedAt = new Date().toISOString();
        saveStore(store);

        res.json({ release: rel, inspection, releases: listAllReleases() });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Binary APK upload failed.' });
      }
    },
  );

  app.post('/api/admin/updates/:releaseId/verify', requireProductionSecurityReady, requireAdmin, async (req, res) => {
    try {
      const release = await verifyReleaseIntegrity(req.params.releaseId);
      res.json({ release, releases: listAllReleases() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Verification failed.' });
    }
  });

  app.post('/api/admin/updates/:releaseId/publish', requireProductionSecurityReady, requireAdmin, async (req, res) => {
    try {
      const claims = (req as AdminAuthedRequest).adminClaims!;
      const release = await publishRelease({
        releaseId: req.params.releaseId,
        actorUid: claims.uid,
        actorEmail: claims.email,
      });
      res.json({ release, releases: listAllReleases() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Publish failed.' });
    }
  });

  app.post('/api/admin/updates/:releaseId/disable', requireProductionSecurityReady, requireAdmin, (req, res) => {
    try {
      const claims = (req as AdminAuthedRequest).adminClaims!;
      const release = disableRelease({
        releaseId: req.params.releaseId,
        actorUid: claims.uid,
        actorEmail: claims.email,
      });
      res.json({ release, releases: listAllReleases() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Disable failed.' });
    }
  });

  app.post('/api/admin/updates/:releaseId/rollback', requireProductionSecurityReady, requireAdmin, async (req, res) => {
    try {
      const claims = (req as AdminAuthedRequest).adminClaims!;
      const release = await rollbackToRelease({
        releaseId: req.params.releaseId,
        actorUid: claims.uid,
        actorEmail: claims.email,
      });
      res.json({ release, releases: listAllReleases() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Rollback failed.' });
    }
  });

  app.delete('/api/admin/updates/:releaseId', requireProductionSecurityReady, requireAdmin, (req, res) => {
    try {
      deleteUnpublishedRelease(req.params.releaseId);
      res.json({ releases: listAllReleases() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Delete failed.' });
    }
  });

  const httpServer = http.createServer(app);

  // Vite dev middleware or static dist serving
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`BornoMotion Studio running on http://localhost:${PORT}`);
  });
}

startServer();
