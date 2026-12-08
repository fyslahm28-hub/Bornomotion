// Tests for background Studio jobs (server/studioJobs.ts + storage persistence):
// result-summary extraction, project hydration, pruning caps, boot
// reconciliation, per-device storage, and the server/client wiring.
// Run: npx tsx --test tests/studio-background-jobs.test.ts
//
// NOTE: the on-disk store is isolated to a temp dir. storage.ts resolves its
// data dir at import time, so the cwd MUST change before the dynamic imports
// below. No live provider is needed — everything here is pure persistence
// plus static wiring checks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const REPO_ROOT = process.cwd();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'borno-jobs-test-'));
process.chdir(tmp);

const {
  STUDIO_JOB_MAX_PER_DEVICE,
  STUDIO_JOB_MAX_TOTAL,
  STUDIO_JOB_TTL_MS,
  buildJobResultSummary,
  hydrateJobResult,
  pruneStudioJobList,
  reconcileInterruptedJobs,
  toStudioJobListItem,
} = await import('../server/studioJobs.ts');
const {
  getPersistedStudioJob,
  listPersistedStudioJobsByDevice,
  reconcileInterruptedStudioJobs,
  upsertPersistedStudioJob,
} = await import('../server/storage.ts');
import type { PersistedStudioJob } from '../server/studioJobs.ts';
import type { AgentTaskPlan, BornoProject } from '../src/types/bornomotion.ts';

const DEV_A = 'DEV-TEST-AAAA';
const DEV_B = 'DEV-TEST-BBBB';

let n = 0;
const mkJob = (over: Partial<PersistedStudioJob> = {}): PersistedStudioJob => {
  n += 1;
  // Real current timestamps (never future-dated): the store is shared by
  // every test in this file, and future dates would skew pruning order.
  const now = Date.now();
  return {
    requestId: `req-test-${n}`,
    deviceId: DEV_A,
    message: 'একটা মজার বিড়ালের ভিডিও বানাও',
    status: 'completed',
    startedAt: now,
    updatedAt: now,
    stages: [],
    ...over,
  };
};

const mkPlan = (): AgentTaskPlan => ({
  taskId: 'task-test',
  topic: 'একটি মজার বিড়ালের গল্প',
  summary: 'A short 2-scene Bengali comedy story',
  estimatedDurationSec: 12,
  aspectRatio: '9:16',
  language: 'Bengali',
  theme: 'Story',
  steps: [],
  proposedScenes: [],
});

const mkProject = (id: string): BornoProject => ({
  id,
  title: 'Test project',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  projectType: 'video',
  entryFile: 'index.html',
  scenes: [],
  files: [],
  visual: {},
  audio: {},
}) as unknown as BornoProject;

test('buildJobResultSummary keeps intent/reply/plan/project id, drops the full project', () => {
  const plan = mkPlan();
  const summary = buildJobResultSummary({
    ok: true,
    intent: 'create',
    reply: 'ভিডিও তৈরি!',
    plan,
    project: mkProject('bm-test-1'),
    suggestedVideoPrompt: 'cat story',
    providerId: 'free-model',
    providerName: 'FreeModel',
    modelId: 'm-1',
  });
  assert.ok(summary);
  assert.equal(summary.intent, 'create');
  assert.equal(summary.reply, 'ভিডিও তৈরি!');
  assert.equal(summary.plan, plan);
  assert.equal(summary.projectId, 'bm-test-1');
  assert.equal(summary.suggestedVideoPrompt, 'cat story');
  assert.equal(summary.providerId, 'free-model');
  assert.equal('project' in (summary as unknown as Record<string, unknown>), false);
});

test('buildJobResultSummary keeps a plan-first plan and returns undefined for garbage', () => {
  const plan = mkPlan();
  const summary = buildJobResultSummary({ intent: 'plan', reply: 'প্ল্যান প্রস্তুত', plan });
  assert.ok(summary);
  assert.equal(summary.intent, 'plan');
  assert.equal(summary.plan, plan);
  assert.equal(summary.projectId, undefined);

  assert.equal(buildJobResultSummary(null), undefined);
  assert.equal(buildJobResultSummary('not an object'), undefined);
  assert.equal(buildJobResultSummary({ intent: 'dance', reply: 'x' }), undefined);
  assert.equal(buildJobResultSummary({ reply: 'no intent' }), undefined);
});

test('hydrateJobResult rebuilds the client result shape and hydrates the project', () => {
  const project = mkProject('bm-test-2');
  const job = mkJob({
    result: { intent: 'create', reply: 'done', plan: mkPlan(), projectId: 'bm-test-2' },
  });
  const result = hydrateJobResult([project], job);
  assert.ok(result);
  assert.equal(result.ok, true);
  assert.equal(result.intent, 'create');
  assert.equal(result.reply, 'done');
  assert.ok(result.plan);
  assert.equal((result.project as BornoProject).id, 'bm-test-2');
  assert.equal('projectId' in result, false);
});

test('hydrateJobResult omits a deleted project and returns undefined without a result', () => {
  const job = mkJob({
    result: { intent: 'create', reply: 'done', projectId: 'bm-gone' },
  });
  const result = hydrateJobResult([], job);
  assert.ok(result);
  assert.equal('project' in result, false);
  assert.equal(result.reply, 'done');

  assert.equal(hydrateJobResult([], mkJob({ status: 'running', result: undefined })), undefined);
});

test('pruneStudioJobList drops stale terminal jobs but never a running one', () => {
  const now = Date.now();
  const oldCompleted = mkJob({ requestId: 'old-done', updatedAt: now - STUDIO_JOB_TTL_MS - 1000 });
  const oldRunning = mkJob({
    requestId: 'old-running',
    status: 'running',
    updatedAt: now - STUDIO_JOB_TTL_MS - 1000,
  });
  const fresh = mkJob({ requestId: 'fresh' });
  const kept = pruneStudioJobList([oldCompleted, oldRunning, fresh], now);
  assert.deepEqual(
    kept.map((j) => j.requestId).sort(),
    ['fresh', 'old-running'],
  );
});

test('pruneStudioJobList caps per device (newest kept) and total', () => {
  const now = Date.now();
  const many: PersistedStudioJob[] = [];
  for (let i = 0; i < STUDIO_JOB_MAX_PER_DEVICE + 3; i++) {
    many.push(mkJob({ requestId: `dev-a-${i}`, updatedAt: now - i * 1000 }));
  }
  for (let i = 0; i < STUDIO_JOB_MAX_TOTAL; i++) {
    many.push(mkJob({ requestId: `dev-b-${i}`, deviceId: DEV_B, updatedAt: now - i * 1000 }));
  }
  const kept = pruneStudioJobList(many, now);
  assert.ok(kept.length <= STUDIO_JOB_MAX_TOTAL);
  assert.equal(kept.filter((j) => j.deviceId === DEV_A).length, STUDIO_JOB_MAX_PER_DEVICE);
  // Newest of device A survives, oldest is dropped.
  assert.ok(kept.some((j) => j.requestId === 'dev-a-0'));
  assert.ok(!kept.some((j) => j.requestId === `dev-a-${STUDIO_JOB_MAX_PER_DEVICE + 2}`));
});

test('reconcileInterruptedJobs fails running jobs honestly and leaves the rest alone', () => {
  const { jobs, changed } = reconcileInterruptedJobs([
    mkJob({ requestId: 'run-1', status: 'running' }),
    mkJob({ requestId: 'done-1', status: 'completed' }),
    mkJob({ requestId: 'fail-1', status: 'failed', error: { message: 'old' } }),
  ]);
  assert.equal(changed, 1);
  const interrupted = jobs.find((j) => j.requestId === 'run-1');
  assert.equal(interrupted?.status, 'failed');
  assert.ok(interrupted?.error?.hintBn?.includes('সার্ভার পুনরায় চালু'));
  assert.equal(jobs.find((j) => j.requestId === 'done-1')?.status, 'completed');
  assert.equal(jobs.find((j) => j.requestId === 'fail-1')?.error?.message, 'old');
});

test('toStudioJobListItem summarises without payloads', () => {
  const item = toStudioJobListItem(
    mkJob({
      message: 'চায়ের উপকারিতা নিয়ে ভিডিও',
      result: { intent: 'plan', reply: 'ok', plan: mkPlan() },
    }),
  );
  assert.equal(item.message, 'চায়ের উপকারিতা নিয়ে ভিডিও');
  assert.equal(item.intent, 'plan');
  assert.equal(item.hasPlan, true);
  assert.equal(item.hasProject, false);
  assert.equal(item.projectId, undefined);
  assert.equal('plan' in item, false);
});

test('storage round-trip: upsert/get/list are per-device and newest first', () => {
  const jobA1 = mkJob({ requestId: 'store-a1', deviceId: DEV_A, updatedAt: Date.now() - 1000 });
  const jobA2 = mkJob({ requestId: 'store-a2', deviceId: DEV_A });
  const jobB1 = mkJob({ requestId: 'store-b1', deviceId: DEV_B });
  upsertPersistedStudioJob(jobA1);
  upsertPersistedStudioJob(jobA2);
  upsertPersistedStudioJob(jobB1);

  assert.equal(getPersistedStudioJob('store-a1')?.message, jobA1.message);
  assert.equal(getPersistedStudioJob('no-such-job'), undefined);

  const listA = listPersistedStudioJobsByDevice(DEV_A);
  const idsA = listA.map((j) => j.requestId);
  assert.ok(idsA.includes('store-a1'));
  assert.ok(idsA.includes('store-a2'));
  assert.ok(!idsA.includes('store-b1'));
  // Newest first.
  assert.ok(idsA.indexOf('store-a2') < idsA.indexOf('store-a1'));

  // Upsert updates in place instead of duplicating.
  upsertPersistedStudioJob({ ...jobA1, status: 'failed' });
  assert.equal(getPersistedStudioJob('store-a1')?.status, 'failed');
  assert.equal(
    listPersistedStudioJobsByDevice(DEV_A).filter((j) => j.requestId === 'store-a1').length,
    1,
  );
});

test('storage boot reconciliation flips an interrupted running job to failed', () => {
  upsertPersistedStudioJob(mkJob({ requestId: 'store-interrupted', status: 'running' }));
  upsertPersistedStudioJob(mkJob({ requestId: 'store-done', status: 'completed' }));
  const changed = reconcileInterruptedStudioJobs();
  assert.ok(changed >= 1);
  const job = getPersistedStudioJob('store-interrupted');
  assert.equal(job?.status, 'failed');
  assert.ok(job?.error?.hintBn?.includes('সার্ভার পুনরায় চালু'));
  assert.equal(getPersistedStudioJob('store-done')?.status, 'completed');
});

test('server wiring: studio-stream persists jobs and exposes the resume endpoints', () => {
  const serverCode = fs.readFileSync(
    path.join(REPO_ROOT, 'server.ts'),
    'utf8',
  );
  assert.ok(
    serverCode.includes("app.get('/api/agent/studio-jobs'"),
    'server.ts must expose GET /api/agent/studio-jobs for the resume list',
  );
  assert.ok(
    serverCode.includes('upsertPersistedStudioJob'),
    'studio-stream must persist jobs via upsertPersistedStudioJob',
  );
  assert.ok(
    serverCode.includes('hydrateJobResult('),
    'the single-job endpoint must hydrate persisted results from the store',
  );
  assert.ok(
    serverCode.includes('reconcileInterruptedStudioJobs()'),
    'server.ts must reconcile interrupted jobs at boot',
  );
});

test('client wiring: CreateView sends deviceId and resumes jobs on return', () => {
  const clientCode = fs.readFileSync(
    path.join(REPO_ROOT, 'src/components/CreateView.tsx'),
    'utf8',
  );
  assert.ok(
    clientCode.includes('getOrCreateDeviceInfo'),
    'CreateView must send the device id with studio-stream turns',
  );
  assert.ok(
    clientCode.includes('bornomotion-studio-active-job'),
    'CreateView must remember the active job for resume after an app exit',
  );
  assert.ok(
    clientCode.includes('resumeInterruptedStudioJobs'),
    'CreateView must resume interrupted jobs on mount / foreground',
  );
  assert.ok(
    clientCode.includes('/api/agent/studio-jobs?deviceId='),
    'CreateView must list the device jobs as a resume fallback',
  );
});
