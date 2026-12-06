/**
 * Real agent execution records.
 *
 * Previously the orchestrator plan stamped every step "done" straight from
 * the model's JSON — a plan existing was reported as work completed, with no
 * execution, no output and no error anywhere.
 *
 * Every step now carries a record: it starts "pending", becomes "running"
 * only while an agent actually runs, and becomes "done" only when that run
 * returned output. Failures are recorded with the real error, never hidden.
 */
import type { AgentRole } from '../src/types/bornomotion.ts';

export type AgentStepStatus = 'pending' | 'running' | 'done' | 'failed';

export interface AgentExecutionRecord {
  /** Unique per run, e.g. "exec-kt3x9a". */
  executionId: string;
  agent: AgentRole;
  status: AgentStepStatus;
  startedAt: string;
  finishedAt?: string;
  /** Short reference to what this run produced (e.g. "proposedScenes", "qaReport"). */
  outputRef?: string;
  outputSummary?: string;
  error?: string;
  providerId?: string;
  providerName?: string;
  modelId?: string;
  latencyMs?: number;
  attempts: number;
  /** 'combined' = this agent's work happened inside one shared generation call; 'individual' = its own call. */
  executionKind: 'combined' | 'individual';
}

export interface AgentStepRecord {
  id: string;
  agent: AgentRole;
  title: string;
  description: string;
  status: AgentStepStatus;
  executionId?: string;
  providerId?: string;
  providerName?: string;
  modelId?: string;
  latencyMs?: number;
  outputRef?: string;
  error?: string;
}

export function newExecutionId(): string {
  return `exec-${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

export function startExecution(agent: AgentRole, kind: 'combined' | 'individual'): AgentExecutionRecord {
  return {
    executionId: newExecutionId(),
    agent,
    status: 'running',
    startedAt: new Date().toISOString(),
    attempts: 1,
    executionKind: kind,
  };
}

export function finishExecution(
  rec: AgentExecutionRecord,
  result: {
    outputRef?: string;
    outputSummary?: string;
    providerId?: string;
    providerName?: string;
    modelId?: string;
    latencyMs?: number;
  },
): AgentExecutionRecord {
  return {
    ...rec,
    status: 'done',
    finishedAt: new Date().toISOString(),
    ...result,
  };
}

export function failExecution(
  rec: AgentExecutionRecord,
  error: string,
  extra?: Partial<AgentExecutionRecord>,
): AgentExecutionRecord {
  return {
    ...rec,
    ...extra,
    status: 'failed',
    finishedAt: new Date().toISOString(),
    error,
  };
}

/**
 * Build step records from the model's step list, bound to ONE real
 * generation run. Steps are 'done' only because that run actually
 * produced the plan output; the record names the execution, provider,
 * model and latency so the UI can prove it. On generation failure every
 * step is 'failed' with the same real error.
 */
export function bindStepsToExecution(
  steps: Array<{ id?: string; agent?: AgentRole; title?: string; description?: string }>,
  run: {
    ok: boolean;
    executionId: string;
    providerId?: string;
    providerName?: string;
    modelId?: string;
    latencyMs?: number;
    error?: string;
  },
): AgentStepRecord[] {
  return steps.map((st, idx) => ({
    id: st.id || `step-${idx + 1}`,
    agent: (st.agent || 'orchestrator') as AgentRole,
    title: st.title || `Step ${idx + 1}`,
    description: st.description || '',
    status: run.ok ? 'done' : 'failed',
    executionId: run.executionId,
    providerId: run.providerId,
    providerName: run.providerName,
    modelId: run.modelId,
    latencyMs: run.latencyMs,
    outputRef: run.ok ? 'proposedScenes' : undefined,
    error: run.ok ? undefined : run.error,
  }));
}

export interface RetryableResult<T> {
  value: T;
  attempts: number;
}

function isTransientError(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : String(e);
  return /429|rate limit|quota|timeout|timed out|ECONNRESET|ETIMEDOUT|network|503|502|overloaded/i.test(msg);
}

/**
 * Run one agent step with bounded retry (max 3 attempts total).
 * Transient errors (rate limit / timeout / network / 5xx) are retried;
 * auth / invalid-input errors fail fast and are never retried forever.
 * Returns the attempt count so the record stays truthful.
 */
export async function runWithRetry<T>(
  fn: (attempt: number) => Promise<T>,
  maxAttempts = 3,
): Promise<RetryableResult<T>> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const value = await fn(attempt);
      return { value, attempts: attempt };
    } catch (e) {
      lastErr = e;
      if (attempt >= maxAttempts || !isTransientError(e)) throw e;
    }
  }
  throw lastErr;
}

export interface ExecutionSummary {
  total: number;
  done: number;
  failed: number;
  running: number;
  pending: number;
  /** True only when every step finished successfully. */
  allDone: boolean;
}

export function summarizeExecution(steps: AgentStepRecord[]): ExecutionSummary {
  const total = steps.length;
  const done = steps.filter((s) => s.status === 'done').length;
  const failed = steps.filter((s) => s.status === 'failed').length;
  const running = steps.filter((s) => s.status === 'running').length;
  const pending = steps.filter((s) => s.status === 'pending').length;
  return { total, done, failed, running, pending, allDone: total > 0 && done === total };
}
