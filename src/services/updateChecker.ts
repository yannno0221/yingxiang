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
  fetcher: typeof fetch = fetch,
): Promise<UpdateCheckResult> {
  const url = manifestUrl.trim();
  if (!url) return { status: 'unconfigured', message: '发布清单地址尚未配置。' };
  let parsedUrl: URL;
  try { parsedUrl = new URL(url); }
  catch { throw new Error('更新清单地址不是有效 URL。'); }
  if (parsedUrl.protocol !== 'https:') throw new Error('更新清单必须使用 HTTPS。');

  const response = await fetcher(parsedUrl.toString(), {
    method: 'GET',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error(`检查更新失败：HTTP ${response.status}`);
  const body = await response.json() as Partial<UpdateManifest>;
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
