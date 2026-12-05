import type { ProjectFile } from '../src/types/bornomotion.ts';

function inferLang(p: string): ProjectFile['language'] {
  const lower = p.toLowerCase();
  if (lower.endsWith('.tsx')) return 'tsx';
  if (lower.endsWith('.jsx')) return 'jsx';
  if (lower.endsWith('.ts')) return 'typescript';
  if (lower.endsWith('.js') || lower.endsWith('.mjs')) return 'javascript';
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.svg')) return 'svg';
  if (lower.endsWith('.srt')) return 'srt';
  if (lower.endsWith('.md')) return 'markdown';
  return 'asset';
}

function isBlockedPrivateIpOrHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '::1' ||
    h === '0.0.0.0' ||
    h === '169.254.169.254' ||
    h.endsWith('.local') ||
    h.endsWith('.internal')
  ) {
    return true;
  }
  const octets = h.split('.').map(Number);
  if (octets.length === 4 && octets.every((n) => !Number.isNaN(n))) {
    if (octets[0] === 10 || octets[0] === 127) return true;
    if (octets[0] === 169 && octets[1] === 254) return true;
    if (octets[0] === 192 && octets[1] === 168) return true;
    if (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) return true;
  }
  return false;
}

export function parseGitHubRepoUrl(rawUrl: string): {
  owner: string;
  repo: string;
  branch?: string;
  subPath?: string;
} {
  const parsed = new URL(rawUrl.trim());
  if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== 'github.com') {
    throw new Error('Only https://github.com/<owner>/<repo> URLs are supported.');
  }
  const parts = parsed.pathname.replace(/^\/+|\/+$/g, '').split('/');
  if (parts.length < 2) {
    throw new Error('GitHub URL must include owner and repository name.');
  }
  const owner = parts[0];
  const repo = parts[1].replace(/\.git$/i, '');
  let branch: string | undefined;
  let subPath: string | undefined;
  if (parts[2] === 'tree' && parts[3]) {
    branch = parts[3];
    if (parts.length > 4) subPath = parts.slice(4).join('/');
  }
  return { owner, repo, branch, subPath };
}

export async function fetchGitHubProjectFiles(params: {
  repoUrl: string;
  branch?: string;
  subPath?: string;
  token?: string;
}): Promise<{ files: ProjectFile[]; resolvedBranch: string; repoName: string }> {
  const parsed = parseGitHubRepoUrl(params.repoUrl);
  const branch = params.branch?.trim() || parsed.branch;
  const subPath = (params.subPath?.trim() || parsed.subPath || '').replace(/^\/+|\/+$/g, '');

  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'BornoMotion-Studio',
  };
  if (params.token?.trim()) {
    headers.Authorization = `Bearer ${params.token.trim()}`;
  }

  // Fetch repo metadata to get default branch if unspecified
  const repoInfoRes = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`,
    { headers },
  );
  if (!repoInfoRes.ok) {
    throw new Error(`GitHub repository lookup failed (HTTP ${repoInfoRes.status}). Check URL or private token.`);
  }
  const repoInfo = (await repoInfoRes.json()) as { default_branch?: string; full_name?: string };
  const targetBranch = branch || repoInfo.default_branch || 'main';

  const treeRes = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}/git/trees/${encodeURIComponent(targetBranch)}?recursive=1`,
    { headers },
  );
  if (!treeRes.ok) {
    throw new Error(`Could not list repository tree for branch "${targetBranch}" (HTTP ${treeRes.status}).`);
  }
  const treeData = (await treeRes.json()) as {
    tree?: Array<{ path: string; type: string; size?: number }>;
  };

  const allowedExt = /\.(tsx|ts|jsx|js|mjs|html|htm|css|json|svg|srt|md)$/i;
  const candidates = (treeData.tree ?? [])
    .filter((item) => item.type === 'blob')
    .filter((item) => !item.path.includes('node_modules/') && !item.path.includes('dist/'))
    .filter((item) => (!subPath ? true : item.path.startsWith(`${subPath}/`) || item.path === subPath))
    .filter((item) => allowedExt.test(item.path))
    .filter((item) => (item.size ?? 0) <= 350_000)
    .slice(0, 35);

  if (candidates.length === 0) {
    throw new Error('No supported code files (.html, .tsx, .jsx, .js, .css, .svg, .json) found in this repository path.');
  }

  const files: ProjectFile[] = [];
  for (const item of candidates) {
    const rawUrl = `https://raw.githubusercontent.com/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}/${encodeURIComponent(targetBranch)}/${item.path}`;
    const fileRes = await fetch(rawUrl, {
      headers: params.token?.trim() ? { Authorization: `Bearer ${params.token.trim()}` } : undefined,
    });
    if (!fileRes.ok) continue;
    const content = await fileRes.text();
    const relPath = subPath && item.path.startsWith(`${subPath}/`)
      ? item.path.slice(subPath.length + 1)
      : item.path;
    files.push({
      path: relPath,
      content,
      language: inferLang(relPath),
      sizeBytes: content.length,
    });
  }

  return {
    files,
    resolvedBranch: targetBranch,
    repoName: repoInfo.full_name || `${parsed.owner}/${parsed.repo}`,
  };
}

export async function fetchPublicUrlSource(rawUrl: string): Promise<{
  files: ProjectFile[];
  originUrl: string;
}> {
  const parsed = new URL(rawUrl.trim());
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// or https:// URLs are permitted.');
  }
  if (isBlockedPrivateIpOrHost(parsed.hostname)) {
    throw new Error('Blocked private or internal network host.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(parsed.toString(), {
      signal: controller.signal,
      headers: { 'User-Agent': 'BornoMotion-Source-Importer/1.0' },
      redirect: 'follow',
    });
    if (!res.ok) {
      throw new Error(`Remote URL returned HTTP ${res.status}. Only publicly accessible pages without login or paywall can be imported.`);
    }
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const body = await res.text();
    if (body.length > 600_000) {
      throw new Error('Source page exceeds 600KB import limit.');
    }

    if (contentType.includes('image/svg') || parsed.pathname.endsWith('.svg')) {
      return {
        originUrl: parsed.toString(),
        files: [{ path: 'imported.svg', content: body, language: 'svg' }],
      };
    }

    if (contentType.includes('javascript') || parsed.pathname.endsWith('.js')) {
      return {
        originUrl: parsed.toString(),
        files: [{ path: 'imported.js', content: body, language: 'javascript' }],
      };
    }

    const files: ProjectFile[] = [
      { path: 'index.html', content: body, language: 'html', sizeBytes: body.length },
    ];

    // Fetch up to 3 same-origin stylesheets referenced in the HTML
    const linkMatches = [...body.matchAll(/<link[^>]+rel=["']stylesheet["'][^>]+href=["']([^"']+)["']/gi)].slice(0, 3);
    for (const m of linkMatches) {
      try {
        const assetUrl = new URL(m[1], parsed);
        if (assetUrl.origin === parsed.origin && !isBlockedPrivateIpOrHost(assetUrl.hostname)) {
          const cssRes = await fetch(assetUrl.toString());
          if (cssRes.ok) {
            const cssText = await cssRes.text();
            if (cssText.length < 250_000) {
              const name = assetUrl.pathname.split('/').pop() || 'imported.css';
              files.push({ path: name, content: cssText, language: 'css' });
            }
          }
        }
      } catch {
        // Ignore individual asset failure
      }
    }

    return { originUrl: parsed.toString(), files };
  } finally {
    clearTimeout(timer);
  }
}
