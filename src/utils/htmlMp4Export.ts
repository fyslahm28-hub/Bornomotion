/**
 * Client helper for rendering an html-css-js project to a real MP4 on the
 * server (headless Chrome, frame-exact). Lives in its own module — NOT in
 * videoExporter.ts — because it needs the Capacitor bridge (fetch helpers),
 * and videoExporter is bundled standalone by scripts/render-check.mjs,
 * whose importmap cannot resolve @capacitor/*.
 */
import type { BornoProject } from '../types/bornomotion';
import { fetchWithRetry, resolveApiUrl } from './androidBridge';
import {
  htmlCssJsTotalDurationSec,
  resolveHtmlRenderDimensions,
} from './htmlCssJsRunner';

export interface CodeProjectMp4Result {
  blob: Blob;
  fileName: string;
  audioKind?: 'narration' | 'music' | 'silence';
  width: number;
  height: number;
  fps: number;
  durationSec: number;
}

/**
 * Renders an html-css-js project to a real MP4 on the server (headless
 * Chrome, frame-exact via window.__bornoSeek). Throws with a clear Bengali
 * message when the server cannot render — for example when the server has
 * no Chrome (Render free tier) — so callers can fall back to the ZIP
 * bundle instead of handing the user a fake video. Same ~3.5 min poll
 * budget as the scene server-transcode path.
 */
export async function exportCodeProjectMp4ViaServer(
  project: BornoProject,
  opts: {
    title?: string;
    onProgress?: (pct: number) => void;
    isCancelled?: () => boolean;
  } = {},
): Promise<CodeProjectMp4Result> {
  const dims = resolveHtmlRenderDimensions(project.visual.aspectRatio || '16:9');
  const durationSec = htmlCssJsTotalDurationSec(project.scenes ?? []);
  console.log(
    `[MP4-EXPORT-CLIENT][START] projectId=${project.id || 'none'} | title=${project.name} | ` +
      `aspectRatio=${project.visual?.aspectRatio} | computedDims=${dims.width}x${dims.height} | ` +
      `durationSec=${durationSec}s | sceneCount=${project.scenes?.length ?? 0} | fileCount=${project.files?.length ?? 0}`,
  );
  try {
    await fetchWithRetry(resolveApiUrl('/api/health'), { cache: 'no-store' }, 2);
  } catch {
    // The server may still answer the render call even if /api/health failed.
  }
  const renderUrl = resolveApiUrl('/api/render/mp4');
  console.log(
    `[MP4-EXPORT-CLIENT][FETCH-REQUEST] method=POST url=${renderUrl} | ` +
      `dims=${dims.width}x${dims.height} | durationSec=${durationSec}s`,
  );
  try {
    const startRes = await fetchWithRetry(renderUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: project.id,
        project,
        title: opts.title || `${project.name}_1080p`,
        audioBase64: project.audio.voiceoverDataUrl || undefined,
        width: dims.width,
        height: dims.height,
        fps: project.visual.fps,
        durationSec,
      }),
    });
    console.log(
      `[MP4-EXPORT-CLIENT][FETCH-RESPONSE] method=POST url=${renderUrl} | ` +
        `status=${startRes.status} ${startRes.statusText} | ok=${startRes.ok}`,
    );
    if (!startRes.ok) {
      const data = (await startRes.json().catch(() => null)) as { error?: string } | null;
      console.error(
        `[MP4-EXPORT-CLIENT][FETCH-NON-OK] url=${renderUrl} | status=${startRes.status} | body=${(data?.error || '(unreadable body)').slice(0, 500)}`,
      );
      throw new Error(data?.error || 'MP4 সার্ভার শুরু হয়নি।');
    }
    const startData = await startRes.json();
    const jobId = startData.job?.jobId as string | undefined;
    if (!jobId) throw new Error('MP4 সার্ভার job শুরু করতে পারেনি।');
    for (let poll = 0; poll < 300; poll++) {
      if (opts.isCancelled?.()) throw new Error('Export cancelled.');
      await new Promise((r) => setTimeout(r, 700));
      const pollRes = await fetch(resolveApiUrl(`/api/render/${encodeURIComponent(jobId)}`));
      if (!pollRes.ok) {
        console.error(
          `[MP4-EXPORT-CLIENT][FETCH-NON-OK] url=${resolveApiUrl(`/api/render/${encodeURIComponent(jobId)}`)} | status=${pollRes.status} | poll=${poll}`,
        );
        throw new Error('MP4 সার্ভারের সাথে যোগাযোগ ছিন্ন হয়েছে।');
      }
      const pollData = await pollRes.json();
      const job = pollData.job;
      if (typeof job?.progress === 'number') {
        opts.onProgress?.(Math.max(0, Math.min(98, job.progress)));
      }
      if (job?.status === 'completed' && job.downloadUrl) {
        const downloadUrl = resolveApiUrl(job.downloadUrl);
        const mp4Res = await fetchWithRetry(downloadUrl);
        if (!mp4Res.ok) {
          console.error(
            `[MP4-EXPORT-CLIENT][FETCH-NON-OK] url=${downloadUrl} | status=${mp4Res.status} | download`,
          );
          throw new Error('MP4 ডাউনলোড করা যায়নি।');
        }
        const blob = await mp4Res.blob();
        if (blob.size <= 1024) throw new Error('MP4 ফাইল খালি এসেছে।');
        return {
          blob,
          fileName: job.outputFileName || `${project.name}_1080p.mp4`,
          audioKind: job.verification?.audioKind,
          width: job.width ?? dims.width,
          height: job.height ?? dims.height,
          fps: job.fps ?? project.visual.fps,
          durationSec: job.expectedDurationSec ?? durationSec,
        };
      }
      if (job?.status === 'failed') {
        throw new Error(job.error || 'সার্ভার MP4 বানাতে পারেনি।');
      }
    }
    throw new Error('MP4 রেন্ডার সময় শেষ হয়ে গেছে — আবার চেষ্টা করুন।');
  } catch (err) {
    // Cancellation is not a failure — log nothing for it.
    if (opts.isCancelled?.()) throw err;
    console.error(
      `[MP4-EXPORT-CLIENT][SERVER-MP4-FAILED] projectId=${project.id || 'none'} | reason=${
        err instanceof Error ? err.message : String(err)
      }`,
    );
    throw err;
  }
}
