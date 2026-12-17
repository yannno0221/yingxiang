export const DEFAULT_GITHUB_REPO = 'yannno0221/yingxiang';
export const GITHUB_RELEASES_PAGE_URL = `https://github.com/${DEFAULT_GITHUB_REPO}/releases`;
export const DEFAULT_UPDATE_MANIFEST_URL = `https://github.com/${DEFAULT_GITHUB_REPO}/releases/latest/download/latest.json`;

export interface UpdateManifest {
  version: string;
  downloadUrl: string;
  sha256: string;
  releaseNotes?: string;
  publishedAt?: string;
}

export type UpdateCheckResult =
  | { status: 'unconfigured'; message: string }
  | { status: 'current'; currentVersion: string; latestVersion: string; manifest: UpdateManifest }
  | { status: 'available'; currentVersion: string; latestVersion: string; manifest: UpdateManifest };

export function getEffectiveUpdateManifestUrl(
  userConfiguredUrl?: string,
  envManifestUrl?: string,
): string {
  const userUrl = (userConfiguredUrl || '').trim();
  if (userUrl) return userUrl;
  const envUrl = (envManifestUrl || '').trim();
  if (envUrl) return envUrl;
  return DEFAULT_UPDATE_MANIFEST_URL;
}

export function createDefaultUpdateFetcher(): typeof fetch {
  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const requestUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const desktopNetFetch =
      typeof window !== 'undefined'
        ? (window as Window & {
            desktopNetFetch?: (payload: {
              url: string;
              method?: string;
              headers?: Record<string, string>;
              timeoutMs?: number;
              cache?: RequestCache;
              credentials?: RequestCredentials;
            }) => Promise<{ status: number; statusText: string; headers: [string, string][]; body: Uint8Array }>;
          }).desktopNetFetch
        : undefined;

    if (typeof desktopNetFetch === 'function') {
      const result = await desktopNetFetch({
        url: requestUrl,
        method: init?.method || 'GET',
        headers: { Accept: 'application/json' },
        timeoutMs: 12_000,
        cache: 'no-store',
        credentials: 'omit',
      });
      return new Response(new Uint8Array(result.body).buffer, {
        status: result.status,
        statusText: result.statusText,
        headers: new Headers(result.headers),
      });
    }

    try {
      return await fetch(input, { ...init, credentials: init?.credentials || 'omit' });
    } catch (directError) {
      if (
        typeof window !== 'undefined' &&
        ['127.0.0.1', 'localhost', '::1'].includes(window.location?.hostname || '')
      ) {
        return fetch(`/api/native/updates/check?url=${encodeURIComponent(requestUrl)}`, {
          method: 'GET',
          cache: 'no-store',
          signal: init?.signal,
        });
      }
      throw directError;
    }
  };
}

export function compareSemver(left: string, right: string): number {
  const parse = (value: string) => {
    const match = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(value.trim());
    if (!match) throw new Error(`版本号格式无效：${value}`);
    return { core: match.slice(1, 4).map(Number), prerelease: match[4] || '' };
  };
  const a = parse(left);
  const b = parse(right);
  for (let index = 0; index < 3; index += 1) {
    if (a.core[index] !== b.core[index]) return a.core[index] > b.core[index] ? 1 : -1;
  }
  if (a.prerelease === b.prerelease) return 0;
  if (!a.prerelease) return 1;
  if (!b.prerelease) return -1;
  return a.prerelease.localeCompare(b.prerelease, undefined, { numeric: true });
}

export async function checkForUpdates(
  currentVersion: string,
  manifestUrl: string,
  fetcher: typeof fetch = createDefaultUpdateFetcher(),
): Promise<UpdateCheckResult> {
  const url = manifestUrl.trim();
  if (!url) return { status: 'unconfigured', message: '发布清单地址尚未配置。' };
  let parsedUrl: URL;
  try { parsedUrl = new URL(url); }
  catch { throw new Error('更新清单地址不是有效 URL。'); }
  if (parsedUrl.protocol !== 'https:') throw new Error('更新清单必须使用 HTTPS。');

  const doFetch = (cacheBust = false) => {
    const targetUrl = new URL(parsedUrl.toString());
    if (cacheBust) {
      targetUrl.searchParams.set('_t', String(Date.now()));
    }
    return fetcher(targetUrl.toString(), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      credentials: 'omit',
      signal: AbortSignal.timeout(12_000),
    });
  };
  let response = await doFetch(false);
  if (!response.ok && (response.status === 400 || response.status >= 500)) {
    response = await doFetch(true);
  }
  if (!response.ok) {
    if (response.status === 404) {
      throw new Error('检查更新失败：HTTP 404（当前更新源暂无已发布版本清单）');
    }
    let detail = '';
    if (typeof response.text === 'function') {
      const raw = await response.text().catch(() => '');
      const plain = raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      if (plain) detail = `（${plain.slice(0, 120)}）`;
    }
    throw new Error(`检查更新失败：HTTP ${response.status}${detail}`);
  }
  let body: Partial<UpdateManifest>;
  try {
    body = await response.json() as Partial<UpdateManifest>;
  } catch {
    throw new Error('更新清单返回的不是有效的 JSON 格式。');
  }
  if (typeof body.version !== 'string' || typeof body.downloadUrl !== 'string' || typeof body.sha256 !== 'string') {
    throw new Error('更新清单缺少 version、downloadUrl 或 SHA-256 校验值。');
  }
  if (!/^[a-f0-9]{64}$/i.test(body.sha256.trim())) throw new Error('更新清单中的 SHA-256 校验值无效。');
  let downloadUrl: URL;
  try { downloadUrl = new URL(body.downloadUrl, parsedUrl); }
  catch { throw new Error('更新清单中的下载地址无效。'); }
  if (downloadUrl.protocol !== 'https:') throw new Error('安装包下载地址必须使用 HTTPS。');
  const manifest: UpdateManifest = {
    version: body.version,
    downloadUrl: downloadUrl.toString(),
    sha256: body.sha256.trim().toLowerCase(),
    ...(typeof body.releaseNotes === 'string' ? { releaseNotes: body.releaseNotes } : {}),
    ...(typeof body.publishedAt === 'string' ? { publishedAt: body.publishedAt } : {}),
  };
  const isAvailable = compareSemver(manifest.version, currentVersion) > 0;
  return isAvailable
    ? { status: 'available', currentVersion, latestVersion: manifest.version, manifest }
    : { status: 'current', currentVersion, latestVersion: manifest.version, manifest };
}
