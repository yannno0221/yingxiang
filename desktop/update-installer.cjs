const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Transform, Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');

const DEFAULT_MAX_DOWNLOAD_BYTES = 350 * 1024 * 1024;

function validateUpdatePayload(payload) {
  const version = String(payload?.version || '').trim();
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) {
    throw new Error('Update version is invalid');
  }
  let downloadUrl;
  try {
    downloadUrl = new URL(String(payload?.downloadUrl || ''));
  } catch {
    throw new Error('Update download URL is invalid');
  }
  if (downloadUrl.protocol !== 'https:' || downloadUrl.username || downloadUrl.password) {
    throw new Error('Update download URL must use HTTPS and must not include credentials');
  }
  const sha256 = String(payload?.sha256 || '').trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(sha256)) throw new Error('Update SHA-256 checksum is missing or invalid');
  return { version, downloadUrl: downloadUrl.toString(), sha256 };
}

async function downloadVerifiedInstaller(payload, options = {}) {
  const update = validateUpdatePayload(payload);
  const fetcher = options.fetcher || fetch;
  const temporaryRoot = path.resolve(options.temporaryRoot || os.tmpdir());
  const maxBytes = Number(options.maxBytes) > 0 ? Number(options.maxBytes) : DEFAULT_MAX_DOWNLOAD_BYTES;
  const timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : 5 * 60 * 1000;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(new Error('Update download timed out')), timeoutMs);
  let temporaryDirectory;
  try {
    const response = await fetcher(update.downloadUrl, { method: 'GET', redirect: 'follow', signal: controller.signal });
    if (!response.ok) throw new Error(`Update download failed with HTTP ${response.status}`);
    if (response.url) {
      const finalUrl = new URL(response.url);
      if (finalUrl.protocol !== 'https:' || finalUrl.username || finalUrl.password) {
        throw new Error('Update server redirected the package to an insecure URL');
      }
    }

    const contentLength = Number(response.headers?.get?.('content-length') || 0);
    if (contentLength > maxBytes) throw new Error(`Update package exceeds ${maxBytes} bytes`);
    if (!response.body) throw new Error('Update response has no download body');

    const totalBytes = Number.isFinite(contentLength) && contentLength > 0 ? contentLength : 0;
    const onProgress = typeof options.onProgress === 'function' ? options.onProgress : null;
    let lastProgressAt = 0;
    let lastReportedPercent = -1;
    const emitProgress = (phase, written, force = false) => {
      if (!onProgress) return;
      const now = Date.now();
      const percent = totalBytes > 0 ? Math.min(100, Math.floor((written / totalBytes) * 100)) : null;
      if (!force && now - lastProgressAt < 120 && (percent === null || percent === lastReportedPercent)) {
        return;
      }
      lastProgressAt = now;
      if (percent !== null) lastReportedPercent = percent;
      try {
        onProgress({ phase, bytesWritten: written, totalBytes, percent });
      } catch {
        // Ignore renderer listener failures while downloading
      }
    };

    await fs.promises.mkdir(temporaryRoot, { recursive: true });
    temporaryDirectory = await fs.promises.mkdtemp(path.join(temporaryRoot, 'yingxiang-update-'));
    const installerPath = path.join(temporaryDirectory, `Yingxiang-${update.version}-Setup.exe`);
    const hash = crypto.createHash('sha256');
    let bytesWritten = 0;
    emitProgress('downloading', 0, true);
    const limitAndHash = new Transform({
      transform(chunk, _encoding, callback) {
        bytesWritten += chunk.length;
        if (bytesWritten > maxBytes) {
          callback(new Error(`Update package exceeds ${maxBytes} bytes`));
          return;
        }
        hash.update(chunk);
        emitProgress('downloading', bytesWritten, false);
        callback(null, chunk);
      },
    });

    await pipeline(
      Readable.fromWeb(response.body),
      limitAndHash,
      fs.createWriteStream(installerPath, { flags: 'wx', mode: 0o700 }),
      { signal: controller.signal }
    );
    if (bytesWritten === 0) throw new Error('Update package is empty');
    emitProgress('verifying', bytesWritten, true);
    const actualSha256 = hash.digest('hex');
    if (actualSha256 !== update.sha256) throw new Error('Update package SHA-256 verification failed');
    return { installerPath, temporaryDirectory, bytesWritten, sha256: actualSha256, version: update.version };
  } catch (error) {
    if (temporaryDirectory) await fs.promises.rm(temporaryDirectory, { recursive: true, force: true }).catch(() => {});
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = { DEFAULT_MAX_DOWNLOAD_BYTES, validateUpdatePayload, downloadVerifiedInstaller };
