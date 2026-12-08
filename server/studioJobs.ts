// server/studioJobs.ts — background Studio jobs.
//
// Why this exists (Foysal, 2026-12-08): exiting the app killed the work — or
// so it felt. The plan generation itself already survives a disconnect (the
// turn runs in a detached promise in the studio-stream handler), but the
// result lived ONLY in an in-memory map (15-minute prune, wiped by any
// server restart) and the phone kept no record of the requestId, so after
// reopening the app the user could never find the finished job. Plan-first
// plans were lost entirely — a plan is never saved anywhere else.
//
// This module is the durable half of the fix: job records are persisted in
// the same JSON store as projects (server/storage.ts), keyed per device, so
// the phone can list and resume its jobs after an app exit.
//
// Honest limits (do not paper over these):
// - Jobs survive an APP exit, but NOT a server restart/redeploy: the store
//   file lives on Render's ephemeral disk — the same durability as projects
//   today. A job that was 'running' when the server restarts is marked
//   'failed' at boot (reconcileInterruptedJobs) so the phone shows a retry
//   instead of a forever spinner.
// - This covers plan/project generation (the server turn). MP4 export still
//   records in real time on the device (MediaRecorder over a canvas stream)
//   and cannot run in the background — that needs a server-side renderer,
//   which does not exist.
import type { AgentTaskPlan, BornoProject } from '../src/types/bornomotion.ts';

export type StudioJobStatus = 'running' | 'completed' | 'failed';

export interface StudioJobStage {
  stage: string;
  status: 'running' | 'done';
  labelBn: string;
  labelEn: string;
}

export interface StudioJobResultSummary {
  intent: 'chat' | 'plan' | 'create' | 'edit';
  reply: string;
  /** Plan-first turns: the plan itself (it is saved nowhere else). */
  plan?: AgentTaskPlan;
  /** Create turns: only the id — the full project is hydrated from the store on read. */
  projectId?: string;
  suggestedVideoPrompt?: string;
  diffSummary?: string;
  providerId?: string;
  providerName?: string;
  modelId?: string;
}

export interface PersistedStudioJob {
  requestId: string;
  deviceId: string;
  /** The user's original message, so the phone can show what the job was for. */
  message: string;
  status: StudioJobStatus;
  startedAt: number;
  updatedAt: number;
  stages: StudioJobStage[];
  result?: StudioJobResultSummary;
  error?: { message: string; hintBn?: string };
}

/** Terminal jobs older than this are dropped from the store. */
export const STUDIO_JOB_TTL_MS = 24 * 60 * 60 * 1000;
/** Per-device cap, then a global cap — the store file is rewritten whole on every save. */
export const STUDIO_JOB_MAX_PER_DEVICE = 5;
export const STUDIO_JOB_MAX_TOTAL = 20;

export const STUDIO_JOB_INTERRUPTED_ERROR_BN =
  'সার্ভার পুনরায় চালু হয়েছে, তাই এই কাজটি মাঝপথে থেমে গেছে। অনুগ্রহ করে আবার চেষ্টা করুন।';
export const STUDIO_JOB_INTERRUPTED_ERROR_EN =
  'The server restarted while this job was running, so it stopped midway. Please try again.';

/**
 * Shrink a full turn result to what a resumed job needs. Returns undefined
 * when the payload is not a recognisable turn result.
 */
export function buildJobResultSummary(result: unknown): StudioJobResultSummary | undefined {
  if (!result || typeof result !== 'object') return undefined;
  const r = result as Record<string, unknown>;
  const intent = r.intent;
  if (intent !== 'chat' && intent !== 'plan' && intent !== 'create' && intent !== 'edit') {
    return undefined;
  }
  const summary: StudioJobResultSummary = {
    intent,
    reply: typeof r.reply === 'string' ? r.reply : '',
  };
  if (r.plan && typeof r.plan === 'object') summary.plan = r.plan as AgentTaskPlan;
  const project = r.project as { id?: unknown } | undefined;
  if (project && typeof project.id === 'string') summary.projectId = project.id;
  if (typeof r.suggestedVideoPrompt === 'string') summary.suggestedVideoPrompt = r.suggestedVideoPrompt;
  if (typeof r.diffSummary === 'string') summary.diffSummary = r.diffSummary;
  if (typeof r.providerId === 'string') summary.providerId = r.providerId;
  if (typeof r.providerName === 'string') summary.providerName = r.providerName;
  if (typeof r.modelId === 'string') summary.modelId = r.modelId;
  return summary;
}

/**
 * Rebuild the full result payload the client expects from a persisted job:
 * same shape as the live turn result ({ ok, intent, reply, plan?, project?,
 * suggestedVideoPrompt?, diffSummary?, provider* }), with the project
 * hydrated from the store by id. Returns undefined when the job has no
 * result (still running / failed). When the project was deleted meanwhile,
 * the result is returned without `project` — the client already handles a
 * missing project by showing the reply without a preview.
 */
export function hydrateJobResult(
  projects: BornoProject[],
  job: PersistedStudioJob,
): Record<string, unknown> | undefined {
  if (!job.result) return undefined;
  const { projectId, ...rest } = job.result;
  const out: Record<string, unknown> = { ok: true, ...rest };
  if (projectId) {
    const project = projects.find((p) => p.id === projectId);
    if (project) out.project = project;
  }
  return out;
}

export interface StudioJobListItem {
  requestId: string;
  message: string;
  status: StudioJobStatus;
  startedAt: number;
  updatedAt: number;
  intent?: StudioJobResultSummary['intent'];
  hasPlan: boolean;
  hasProject: boolean;
  projectId?: string;
}

/** Light summary for GET /api/agent/studio-jobs — no payloads, no plan. */
export function toStudioJobListItem(job: PersistedStudioJob): StudioJobListItem {
  return {
    requestId: job.requestId,
    message: job.message,
    status: job.status,
    startedAt: job.startedAt,
    updatedAt: job.updatedAt,
    intent: job.result?.intent,
    hasPlan: Boolean(job.result?.plan),
    hasProject: Boolean(job.result?.projectId),
    projectId: job.result?.projectId,
  };
}

/**
 * Pure pruning: drop terminal jobs older than the TTL, keep the newest N per
 * device and N total. Running jobs are never pruned by age — a long turn
 * must not vanish while it is still working.
 */
export function pruneStudioJobList(
  jobs: PersistedStudioJob[],
  now = Date.now(),
): PersistedStudioJob[] {
  const fresh = jobs.filter((j) => j.status === 'running' || now - j.updatedAt < STUDIO_JOB_TTL_MS);
  const sorted = [...fresh].sort(
    (a, b) => b.updatedAt - a.updatedAt || b.startedAt - a.startedAt,
  );
  const perDevice = new Map<string, number>();
  const capped: PersistedStudioJob[] = [];
  for (const job of sorted) {
    const count = perDevice.get(job.deviceId) ?? 0;
    if (count >= STUDIO_JOB_MAX_PER_DEVICE) continue;
    perDevice.set(job.deviceId, count + 1);
    capped.push(job);
    if (capped.length >= STUDIO_JOB_MAX_TOTAL) break;
  }
  return capped;
}

/**
 * Boot reconciliation: a job still 'running' in the store means the server
 * died mid-turn (restart/redeploy) — the detached promise is gone, so the
 * job can never finish. Mark it failed with an honest message instead of
 * leaving the phone on a forever spinner.
 */
export function reconcileInterruptedJobs(
  jobs: PersistedStudioJob[],
  now = Date.now(),
): { jobs: PersistedStudioJob[]; changed: number } {
  let changed = 0;
  const next = jobs.map((job) => {
    if (job.status !== 'running') return job;
    changed += 1;
    return {
      ...job,
      status: 'failed' as const,
      updatedAt: now,
      error: {
        message: STUDIO_JOB_INTERRUPTED_ERROR_EN,
        hintBn: STUDIO_JOB_INTERRUPTED_ERROR_BN,
      },
    };
  });
  return { jobs: next, changed };
}
