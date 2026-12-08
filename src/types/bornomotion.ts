export type UILanguage = 'bn' | 'en' | 'hi' | 'ur' | 'ne';

export interface OwnerBootstrapState {
  completed: boolean;
  ownerEmail: string;
  ownerUid?: string;
  bootstrappedAt?: string;
  lastLoginAt?: string;
}

export interface OwnerAuditLog {
  id: string;
  timestamp: string;
  actorUid: string;
  actorEmail: string;
  event:
    | 'bootstrap_completed'
    | 'bootstrap_rejected'
    | 'owner_login'
    | 'admin_login'
    | 'login_rejected'
    | 'admin_created'
    | 'admin_updated'
    | 'admin_revoked'
    | 'owner_email_changed'
    | 'key_rotated'
    | 'update_published'
    | 'update_disabled'
    | 'update_rolled_back';
  detail: string;
}

export type BengaliFontFamily =
  | 'Noto Sans Bengali'
  | 'Hind Siliguri'
  | 'Anek Bangla'
  | 'Tiro Bangla';

export type ProjectType =
  | 'bornomotion-scenes'
  | 'html-css-js'
  | 'react'
  | 'remotion'
  | 'canvas'
  | 'svg'
  | 'static-page';

export type AspectRatio = '9:16' | '16:9' | '1:1' | '4:5';
export type AutoAspectRatio = 'Auto' | AspectRatio;

export type DurationPreset =
  | 'Auto'
  | '15s'
  | '30s'
  | '45s'
  | '60s'
  | '90s'
  | '2m'
  | '3m'
  | '5m'
  | '10m';

export type ContentLanguage =
  | 'Auto'
  | 'Bengali'
  | 'English'
  | 'Bengali+English'
  | 'Hindi'
  | 'Urdu'
  | 'Nepali';

export type VisualStylePreset =
  | 'Auto'
  | 'Cinematic'
  | 'Motion Graphics'
  | 'Documentary'
  | '2D/3D Cartoon'
  | 'Explainer'
  | 'Typography Storytelling'
  | 'Stickman Story';

export type VoiceSelectionMode = 'Auto' | NarrationProviderId;
export type VisualAssetsMode =
  | 'Auto'
  | 'Vector & Kinetic'
  | 'Gradient & Typography'
  | 'Character & Scene';
export type MusicSfxMode = 'Auto' | MusicStyle;
export type SubtitlesMode = 'Auto' | 'enabled' | 'disabled';
export type TransitionsMode = 'Auto' | 'fade' | 'slide' | 'cut' | 'zoom';

export interface AutoDecisionRecord {
  key:
    | 'duration'
    | 'aspectRatio'
    | 'visualStyle'
    | 'theme'
    | 'language'
    | 'provider'
    | 'voice'
    | 'assets'
    | 'music'
    | 'subtitles'
    | 'transitions';
  mode: 'auto' | 'manual';
  resolvedValue: string;
  reason: string;
}

export type ProjectTheme =
  | 'Auto'
  | 'Religious'
  | 'Tech'
  | 'Motivational'
  | 'Creative'
  | 'Emotional'
  | 'Food'
  | 'Education'
  | 'Story'
  | 'Health'
  | 'Advertisement';

export type CameraMotion =
  | 'static'
  | 'zoom-in'
  | 'zoom-out'
  | 'pan-left'
  | 'pan-right'
  | 'drift-up'
  | 'kinetic-pulse'
  | 'zoom_in'
  | 'zoom_out'
  | 'pan_left_to_right'
  | 'pan_right_to_left'
  | 'tilt_up'
  | 'tilt_down'
  | 'ken_burns'
  | 'parallax'
  | 'orbit_slow'
  | 'push_in_fast'
  | 'crash_zoom'
  | 'drift'
  | 'roll'
  | 'handheld'
  | 'rack_focus'
  | 'dolly_zoom'
  | 'tilt_shift'
  | 'speed_ramp'
  | 'punch_in'
  | 'jump_cut_zoom'
  | 'whip_zoom'
  | 'slow_mo_push'
  | 'floating_3d'
  | 'dutch_angle'
  | 'stutter'
  | 'bounce_zoom_beat'
  | 'reverse_motion';

export type CaptionStyle =
  | 'default'
  | 'word-highlight'
  | 'soft-slide-up'
  | 'caption-box'
  | 'word_highlight'
  | 'soft_slide_up'
  | 'caption_box'
  | 'zoom_punch'
  | 'word_pop'
  | 'word_grow'
  | 'highlight_sweep'
  | 'elastic';

export type CaptionAlign = 'left' | 'center' | 'right';

export type MusicStyle =
  | 'none'
  | 'nature'
  | 'ambient-pad'
  | 'cinematic-drone'
  | 'rain'
  | 'night-crickets'
  | 'ocean'
  | 'forest'
  | 'soft-hum'
  | 'deep-space'
  | 'calm-strings-pad'
  | 'ambient_pad'
  | 'cinematic_drone'
  | 'rain_ambience'
  | 'night_crickets'
  | 'soft_hum'
  | 'deep_space'
  | 'calm_strings_pad';

export type NarrationProviderId = 'none' | 'elevenlabs' | 'cartesia';

export interface SceneElementItem {
  type: string;
  animation?: string;
  text?: string;
  label?: string;
  x?: number;
  y?: number;
  size?: number;
  color?: string;
  start?: number;
  end?: number;
  from?: number;
  to?: number;
  suffix?: string;
  value?: number;
}

export interface SceneSfxItem {
  type: string;
  at?: number;
  volume?: number;
  duration?: number;
}

export interface SceneItem {
  /** one optional SVG per spoken phrase (caption page); null = keep the previous picture */
  phrasePics?: Array<string | null>;
  illustrationSvg?: string;
  imageDataUrl?: string;
  imagePrompt?: string;
  backgroundStyle?: string;
  id: string;
  title: string;
  durationSec: number;
  narration: string;
  onScreenText: string;
  arabicText?: string;
  referenceText?: string;
  subtitleText: string;
  camera: CameraMotion;
  visualPrompt: string;
  backgroundType: 'gradient' | 'solid' | 'image' | 'video-frame';
  backgroundColor: string;
  accentColor?: string;
  mediaDataUrl?: string;
  transition: string;
  textAnimation?: string;
  captionAnimation?: string;
  /** ক্যাপশনের Y অবস্থান (0–1)। না দিলে নিচে ডিফল্ট জায়গায় বসে। */
  captionY?: number;
  /** Fix 6: প্রিভিউ এডিট ওভারলে থেকে মূল লেখার Y অবস্থান (0–1) ও ফন্ট স্কেল। */
  textY?: number;
  fontScale?: number;
  fx?: string;
  effects?: string[];
  fxIntensity?: number;
  look?: string;
  elements?: SceneElementItem[];
  sfx?: SceneSfxItem[];
  highlightedKeyword?: string;
  pose?: string;
  motionKeyframes?: string[];
  audioCue?: string;
  soundEffect?: string;
  /** Script-to-scene mapping: which SRT cue / sentence this scene visualizes. */
  sourceUnitId?: string;
  /** Verbatim source text (SRT cue or sentence) this scene covers. */
  sourceText?: string;
  /** Skill responsible for this scene (one of the plan's skillIds). */
  requiredSkill?: string;
  /** Short semantic visual concept (subject + location + metaphor). */
  visualConcept?: string;
  /** SRT cue timing when this scene comes from a subtitle cue. */
  srtStartSec?: number;
  srtEndSec?: number;
  /** Scene recipe id + slots (see server/sceneRecipes.ts) — applied by enforceRhythm. */
  recipe?: string;
  slots?: Record<string, unknown>;
}

export interface ProjectVisualSettings {
  title: string;
  topic: string;
  aspectRatio: AspectRatio;
  fps: 24 | 30;
  primaryColor: string;
  secondaryGoldColor: string;
  backgroundColor: string;
  textColor: string;
  accentColor: string;
  highlightColor: string;
  autoColorPalette: boolean;
  captionEnabled: boolean;
  captionSize: number;
  captionBackground: string;
  captionTextColor: string;
  captionStyle: CaptionStyle;
  /** false = পুরো ভিডিওতে একই স্টাইল। ডিফল্ট (undefined/true) = সিন অনুযায়ী অটো বৈচিত্র্য। */
  captionAutoVariety?: boolean;
  captionAlign: CaptionAlign;
  endCardEnabled: boolean;
  endCardText: string;
  endCardDurationSec: number;
  logoDataUrl?: string;
  logoPosition: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  fontFamily: BengaliFontFamily | 'Amiri' | 'Plus Jakarta Sans';
}

export interface ProjectAudioSettings {
  narrationProvider: NarrationProviderId;
  voiceId: string;
  voiceModel: string;
  voiceoverDataUrl?: string;
  voiceoverFileName?: string;
  musicStyle: MusicStyle;
  musicDataUrl?: string;
  musicFileName?: string;
  musicVolume: number;
  sfxVolume: number;
  autoSfx: boolean;
  fadeOutEnabled: boolean;
  fadeStartSec: number;
}

export interface ProjectFile {
  path: string;
  content: string;
  language:
    | 'html'
    | 'css'
    | 'javascript'
    | 'typescript'
    | 'tsx'
    | 'jsx'
    | 'json'
    | 'svg'
    | 'srt'
    | 'markdown'
    | 'asset';
  isBinaryDataUrl?: boolean;
  mimeType?: string;
  sizeBytes?: number;
}

export interface ProjectCheckpoint {
  id: string;
  createdAt: string;
  label: string;
  author: 'user' | 'agent' | 'system';
  summary: string;
  diffSummary?: string;
  snapshot: {
    projectType: ProjectType;
    entryFile: string;
    scenes: SceneItem[];
    files: ProjectFile[];
    visual: ProjectVisualSettings;
    audio: ProjectAudioSettings;
  };
}

export interface ImportMetadata {
  sourceType: 'paste' | 'file' | 'zip' | 'github' | 'url' | 'ai-code' | 'prompt' | 'template' | 'tool';
  sourceOrigin?: string;
  detectedFramework: string;
  isStaticContent: boolean;
  dependencies: Record<string, string>;
  warnings: string[];
  licenseNotice?: string;
}

export interface BornoProject {
  id: string;
  name: string;
  description: string;
  projectType: ProjectType;
  entryFile: string;
  theme: ProjectTheme;
  language: ContentLanguage;
  createdAt: string;
  updatedAt: string;
  visual: ProjectVisualSettings;
  audio: ProjectAudioSettings;
  scenes: SceneItem[];
  files: ProjectFile[];
  checkpoints: ProjectCheckpoint[];
  importMeta?: ImportMetadata;
  isUserTemplate?: boolean;
  skillId?: string;
  /** Deterministic quality score (server/qualityGate.ts), carried from the plan so it survives project creation. */
  qualityReport?: unknown;
}

export interface ProjectTemplate {
  id: string;
  name: string;
  nameBn: string;
  description: string;
  descriptionBn: string;
  theme: ProjectTheme;
  aspectRatio: AspectRatio;
  projectType: ProjectType;
  entryFile: string;
  visual: ProjectVisualSettings;
  audio: ProjectAudioSettings;
  scenes: SceneItem[];
  files: ProjectFile[];
}

export type ProviderProtocol =
  | 'gemini-native'
  | 'openai-compatible'
  | 'anthropic-compatible'
  | 'custom';

export interface ProviderCapabilities {
  text: boolean;
  vision: boolean;
  toolCalling: boolean;
  jsonOutput: boolean;
  reasoning: boolean;
  imageAudioVideo: boolean;
  contextLength: number;
  maxOutput: number;
}

export interface KeyPoolEntry {
  id: string;
  label: string;
  maskedKey: string;
  priority: number;
  enabled: boolean;
  status: 'unverified' | 'active' | 'rate_limited' | 'auth_error' | 'quota_exceeded' | 'disabled';
  lastUsedAt?: string;
  lastError?: string;
}

export type ErrorClassification =
  | '429_rate_limit'
  | '401_403_auth'
  | '402_quota'
  | 'permission_denied'
  | '5xx_server'
  | 'timeout'
  | 'network'
  | 'invalid_request'
  | 'invalid_json'
  | 'model_unavailable'
  | 'no_compatible_provider'
  | 'no_active_provider';

export type ProviderLifecycleStage =
  | 'NO_KEY'
  | 'KEY_SAVED'
  | 'CONNECTION_FAILED'
  | 'CONNECTION_VERIFIED'
  | 'PROVIDER_ACTIVE'
  | 'MODEL_AVAILABLE'
  | 'AGENT_READY'
  | 'DISABLED';

export interface ProviderRuntimeStatus {
  keySaved: boolean;
  keyDecryptable: boolean;
  connectionVerified: boolean;
  providerActive: boolean;
  modelAvailable: boolean;
  agentReady: boolean;
  stage: ProviderLifecycleStage;
  reason?: string;
}

export interface AgentAttemptDiagnostic {
  providerId: string;
  providerName: string;
  modelId: string;
  httpStatus?: number;
  errorClass?: ErrorClassification;
  message?: string;
  retriedWithoutJsonFormat?: boolean;
}

export interface AgentErrorDiagnostics {
  agent: AgentRole;
  agentName: string;
  providerId: string;
  providerName: string;
  modelId: string;
  errorCategory: ErrorClassification;
  httpStatus?: number;
  message: string;
  /** Fix 9: বাংলায় করণীয় নির্দেশনা — সার্ভার এরর বডিতে { error, hintBn } হিসেবেও যায়। */
  hintBn?: string;
  failoverAttempted: boolean;
  compatibleProviderAvailable: boolean;
  compatibleProvidersCount: number;
  attempts: AgentAttemptDiagnostic[];
}

export interface BuiltInAgentReadiness {
  role: AgentRole;
  name: string;
  nameBn: string;
  ready: boolean;
  status: 'AGENT_READY' | 'NOT_READY';
  requiredCapabilities: string[];
  selectedProviderId: string | null;
  selectedProviderName: string | null;
  selectedModelId: string | null;
  compatibleProvidersCount: number;
  reason?: string;
}

export interface AgentReadinessSnapshot {
  checkedAt: string;
  centralServiceOnline: boolean;
  activeProvidersCount: number;
  readyProvidersCount: number;
  anyAgentReady: boolean;
  primaryProviderId: string;
  failoverEnabled: boolean;
  providers: Array<{
    id: string;
    name: string;
    enabled: boolean;
    modelId: string;
    runtimeStatus: ProviderRuntimeStatus;
  }>;
  agents: BuiltInAgentReadiness[];
}

export interface ProviderConfig {
  id: string;
  name: string;
  protocol: ProviderProtocol;
  baseUrl: string;
  docsUrl: string;
  apiVersion?: string;
  modelId: string;
  availableModels: string[];
  customHeaders?: Record<string, string>;
  enabled: boolean;
  priority: number;
  isServerManaged?: boolean;
  serverKeyConfigured?: boolean;
  keyPool: KeyPoolEntry[];
  capabilities: ProviderCapabilities;
  health: 'unknown' | 'healthy' | 'degraded' | 'error';
  lastLatencyMs?: number;
  lastCheckedAt?: string;
  lastError?: string;
  lastErrorClass?: ErrorClassification;
  quotaNote?: string;
  runtimeStatus?: ProviderRuntimeStatus;
}

export interface NarrationCredentialsState {
  elevenlabs: {
    configured: boolean;
    maskedKey: string;
    defaultVoiceId: string;
    defaultModelId: string;
    lastVerifiedAt?: string;
    lastError?: string;
    status: 'unconfigured' | 'verified' | 'error';
  };
  cartesia: {
    configured: boolean;
    maskedKey: string;
    defaultVoiceId: string;
    defaultModelId: string;
    lastVerifiedAt?: string;
    lastError?: string;
    status: 'unconfigured' | 'verified' | 'error';
  };
}

export type AgentRole =
  | 'orchestrator'
  | 'research'
  | 'script'
  | 'storyboard'
  | 'coding'
  | 'design'
  | 'animation'
  | 'audio'
  | 'debugging'
  | 'qa';

export type TaskStatus =
  | 'queued'
  | 'planning'
  | 'running'
  | 'waiting'
  | 'rendering'
  | 'verifying'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type AgentToolName =
  | 'inspect_project'
  | 'list_files'
  | 'read_file'
  | 'write_file'
  | 'patch_file'
  | 'validate_code'
  | 'install_dependency'
  | 'run_build'
  | 'render_preview'
  | 'render_video'
  | 'inspect_media'
  | 'read_logs'
  | 'create_checkpoint';

export interface AgentStepLog {
  id: string;
  timestamp: string;
  agent: AgentRole;
  tool?: AgentToolName;
  providerId: string;
  modelId: string;
  status: TaskStatus;
  message: string;
  detail?: string;
  filesChanged?: string[];
  diffPreview?: string;
  diagnostics?: AgentErrorDiagnostics;
}

export interface AgentTaskPlan {
  taskId: string;
  topic: string;
  summary: string;
  estimatedDurationSec: number;
  aspectRatio: AspectRatio;
  language: ContentLanguage;
  theme: ProjectTheme;
  steps: {
    id: string;
    agent: AgentRole;
    title: string;
    description: string;
    status: 'pending' | 'running' | 'done' | 'failed';
    /** Real execution proof — 'done' only when the named execution returned output. */
    executionId?: string;
    providerId?: string;
    providerName?: string;
    modelId?: string;
    latencyMs?: number;
    outputRef?: string;
    error?: string;
  }[];
  proposedScenes: SceneItem[];
  skillId?: string;
  skillName?: string;
  skillReason?: string;
  /** Multi-skill productions: primary skill first, supporting skills after. */
  skillIds?: string[];
  resolvedVisualStyle?: Exclude<VisualStylePreset, 'Auto'>;
  resolvedMusicStyle?: MusicStyle;
  resolvedNarrationProvider?: NarrationProviderId;
  resolvedSubtitlesEnabled?: boolean;
  resolvedTransition?: 'fade' | 'slide' | 'cut' | 'zoom';
  resolvedAssetsMode?: Exclude<VisualAssetsMode, 'Auto'>;
  autoDecisions?: AutoDecisionRecord[];
  characterBible?: SkillCharacterBibleEntry[];
  beats?: SkillBeatEntry[];
  posePlan?: SkillPosePlanEntry[];
  /** Deterministic quality score (server/qualityGate.ts). */
  qualityReport?: unknown;
  /** Script-to-scene coverage (server/scriptMapping.ts). */
  scriptCoverage?: {
    totalUnits: number;
    mappedUnits: number;
    unmappedUnitIds: string[];
    scenesWithoutUnit: string[];
    duplicatedUnitIds: string[];
    complete: boolean;
  };
  /** Script Engine review report (server/scriptEngine.ts) — genre, scores, issues. */
  scriptReview?: unknown;
  /** Agent-side QA report (server/qaChecks.ts) — never claims a failed check passed. */
  qaReport?: {
    passed: boolean;
    failedIds: string[];
    summaryBn: string;
    checks: { id: string; name: string; passed: boolean; detail: string }[];
  };
  /** Truthful execution summary across plan steps. */
  agentExecution?: {
    total: number;
    done: number;
    failed: number;
    allDone: boolean;
  };
}

/**
 * Unified Conversational Agent — intents for the persisted chat engine
 * (server/conversationAgent.ts). 'conversation' is the fail-safe: the chat
 * never blocks because classification failed.
 */
export type AgentIntent =
  | 'conversation'
  | 'question'
  | 'brainstorm'
  | 'explanation'
  | 'video_create'
  | 'video_edit'
  | 'video_status'
  | 'voice_conversation';

export interface ConversationMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  /** Set only on assistant messages that carried a plan/approval/progress payload. */
  attachment?:
    | { type: 'video_plan'; plan: AgentTaskPlan }
    | { type: 'approval_request'; planSnapshotId: string }
    | { type: 'video_result'; projectId: string }
    | { type: 'error'; message: string };
  /** A ready-to-produce prompt the assistant suggested for this turn. */
  suggestedVideoPrompt?: string;
}

export interface ConversationState {
  id: string;
  createdAt: string;
  updatedAt: string;
  /**
   * Device that owns this conversation (licence device id, e.g. DEV-...).
   * The app has no per-user auth, so memory is scoped per device, not per
   * user — conversations never sync across devices. Absent for legacy
   * conversations created before device scoping (e.g. voice turns), which
   * stay visible to any device that knows their id.
   */
  deviceId?: string;
  /** Short title for the conversation list, derived from the first user message. */
  title?: string;
  messages: ConversationMessage[];
  currentIntent: AgentIntent;
  /** Set once a plan exists for this conversation and is awaiting the user's one approval. */
  pendingPlan?: AgentTaskPlan;
  pendingPlanSnapshotId?: string;
  awaitingApproval: boolean;
  /** Set once approved + a project has been created from the plan. */
  activeProjectId?: string;
}

/** Lightweight list entry for the "past conversations" UI — no message bodies. */
export interface ConversationSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  /** First ~80 chars of the last message, for the list preview. */
  lastSnippet: string;
  activeProjectId?: string;
}

export interface SkillCharacterBibleEntry {
  name: string;
  role: string;
  personality: string;
  silhouette: string;
  proportions: string;
  facialFeatures: string;
  hairOrHijab: string;
  garmentAndPalette: string;
  posture: string;
  signatureExpressions: string[];
}

export interface SkillBeatEntry {
  id: string;
  title: string;
  durationSec: number;
  kineticText: string;
  highlightKeyword: string;
  visualConcept: string;
}

export interface SkillPosePlanEntry {
  sceneId: string;
  setName: string;
  characters: Array<{
    name: string;
    pose: string;
    movement: string;
    appearance: string;
  }>;
}

export interface PublicSkillSummary {
  id: string;
  nameEn: string;
  nameBn: string;
  descriptionBn: string;
  useWhen: string[];
  styleDefaults: {
    aspectRatio?: AspectRatio;
    fps?: 24 | 30;
    durationSec?: number;
    fontFamily?: BengaliFontFamily | string;
    backgroundColor?: string;
    accentColor?: string;
    brandBoxText?: string;
    styleName?: string;
    captionStyle?: CaptionStyle;
  };
}

export type LicensePlanType =
  | 'trial'
  | '7d'
  | '30d'
  | '90d'
  | '1y'
  | 'lifetime'
  | 'custom';

export type LicenseStatus = 'active' | 'inactive' | 'expired' | 'suspended' | 'revoked';

export type LicenseKeyScope = 'user' | 'admin_grant';

export interface FeaturePermissions {
  aiVideoStudio: boolean;
  codeImportAutoPreview: boolean;
  aiAgents: boolean;
  voiceoverStudio: boolean;
  animationStudio: boolean;
  advancedRendering: boolean;
  exportQuality: boolean;
  premiumTools: boolean;
}

export interface LicenseDeviceRecord {
  deviceId: string;
  deviceLabel: string;
  userId?: string;
  status?: 'active' | 'revoked';
  activatedAt: string;
  lastSeenAt: string;
}

export interface LicenseRecord {
  id: string;
  /** Plaintext key is NEVER persisted in Firestore/server storage; only returned once on generation */
  key?: string;
  licenseKeyHash: string;
  licenseKeyMasked: string;
  keyScope: LicenseKeyScope;
  userId?: string;
  assignedEmail?: string;
  label: string;
  assignedTo?: string;
  plan: LicensePlanType;
  status: LicenseStatus;
  createdAt: string;
  activatedAt?: string | null;
  expiresAt: string | null; // null = lifetime
  maxDevices: number;
  devices: LicenseDeviceRecord[];
  permissions: FeaturePermissions;
  notes?: string;
}

export interface AdminUserRecord {
  uid: string;
  email: string;
  displayName: string;
  role: 'owner' | 'admin';
  adminKeyHash: string;
  active: boolean;
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface LicenseActivityLog {
  id: string;
  timestamp: string;
  licenseId: string;
  licenseKeyMasked: string;
  userId?: string;
  action:
    | 'generated'
    | 'activated'
    | 'deactivated'
    | 'validated'
    | 'suspended'
    | 'revoked'
    | 'renewed'
    | 'reactivated'
    | 'device_reset'
    | 'permissions_updated'
    | 'renewal_requested'
    | 'rejected';
  deviceId?: string;
  detail: string;
}

export interface LicenseRenewalRequest {
  id: string;
  licenseKeyMasked: string;
  licenseId?: string;
  deviceId: string;
  requestedPlan: LicensePlanType;
  message: string;
  createdAt: string;
  status: 'pending' | 'approved' | 'dismissed';
}

export interface ClientLicenseState {
  activated: boolean;
  licenseKind?: 'legacy-abng' | 'server';
  legacyKeyHash?: string;
  licenseId?: string;
  licenseKey: string;
  licenseKeyMasked?: string;
  keyScope?: LicenseKeyScope;
  plan?: LicensePlanType;
  status?: LicenseStatus;
  expiresAt?: string | null;
  maxDevices?: number;
  devices?: LicenseDeviceRecord[];
  permissions?: FeaturePermissions;
  lastValidatedAt?: string;
  offlineLeaseToken?: string;
  offlineLeaseUntil?: string;
  offlineGraceMode?: boolean;
  errorCode?:
    | 'invalid'
    | 'inactive'
    | 'expired'
    | 'suspended'
    | 'revoked'
    | 'already_activated'
    | 'device_limit_reached'
    | 'device_deactivated'
    | 'user_mismatch'
    | 'app_check_required'
    | 'setup_pending'
    | 'network';
  errorMessage?: string;
}

export interface AppSettings {
  uiLanguage: UILanguage;
  preferredBengaliFont: BengaliFontFamily;
  autoRepairOnImportError: boolean;
  failoverEnabled: boolean;
  primaryProviderId: string;
  lastUsedProviderId: string;
}

export interface CodeDiagnostic {
  file: string;
  line?: number;
  column?: number;
  message: string;
  severity: 'error' | 'warning';
}

export interface BundledPreviewResult {
  ok: boolean;
  projectType: ProjectType;
  entryFile: string;
  detectedFramework: string;
  isStaticContent: boolean;
  dependencies: Record<string, string>;
  durationSec: number;
  fps: number;
  width: number;
  height: number;
  sandboxHtml: string;
  diagnostics: CodeDiagnostic[];
  warnings: string[];
}

export type AppReleaseStatus = 'draft' | 'published' | 'disabled' | 'archived';
export type UpdateChannel = 'stable' | 'beta';

export interface AppReleaseRecord {
  id: string;
  versionName: string;
  versionCode: number;
  channel: UpdateChannel;
  apkUrl: string;
  hostedApkFileName?: string;
  apkSizeBytes: number;
  sha256: string;
  signingCertSha256: string;
  releaseDate: string;
  changelog: string;
  minSupportedVersionCode: number;
  mandatory: boolean;
  status: AppReleaseStatus;
  isActiveManifest: boolean;
  verified: boolean;
  verifiedAt?: string;
  verificationNotes?: string;
  createdByUid: string;
  createdByEmail: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicUpdateManifest {
  releaseId: string;
  versionName: string;
  versionCode: number;
  channel: UpdateChannel;
  apkUrl: string;
  apkSizeBytes: number;
  sha256: string;
  signingCertSha256: string;
  releaseDate: string;
  changelog: string;
  minSupportedVersionCode: number;
  mandatory: boolean;
}

export interface UpdateCheckResponse {
  checkedAt: string;
  currentVersionCode: number;
  currentVersionName: string;
  latestVersionCode: number;
  latestVersionName: string;
  updateAvailable: boolean;
  mandatoryEffective: boolean;
  belowMinSupported: boolean;
  manifest: PublicUpdateManifest | null;
}

export type UpdateDownloadStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'up_to_date'
  | 'downloading'
  | 'paused'
  | 'verifying'
  | 'ready_to_install'
  | 'needs_permission'
  | 'installing'
  | 'error';

export interface UpdateDownloadProgress {
  status: UpdateDownloadStatus;
  downloadedBytes: number;
  totalBytes: number;
  percent: number;
  filePath?: string;
  errorMessage?: string;
  canResume?: boolean;
}

export interface UpdateVerificationResult {
  valid: boolean;
  sha256Match: boolean;
  certMatch: boolean;
  packageMatch: boolean;
  versionAllowed: boolean;
  actualSha256?: string;
  actualCertSha256?: string;
  expectedCertSha256?: string;
  errorCode?:
    | 'sha256_mismatch'
    | 'cert_mismatch'
    | 'package_mismatch'
    | 'downgrade_blocked'
    | 'file_missing'
    | 'permission_denied'
    | 'invalid_apk';
  reason?: string;
}

