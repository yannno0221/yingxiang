import fs from 'fs';
import crypto from 'node:crypto';
import path from 'path';
import { execFile } from 'child_process';
import os from 'node:os';
import { resolveWritableOutputDirectory } from './outputDirectory';

export interface SaveImageOptions {
  dataUrlOrBase64: string;
  projectId?: string;
  nodeId?: string;
  filename?: string;
  format?: 'png' | 'webp' | 'jpeg' | 'jpg' | 'svg' | 'gif';
}

export interface SaveImageResult {
  success: boolean;
  absolutePath: string;
  relativePath: string;
  filename: string;
  fileSize: number;
  url: string;
}

async function readResponseLimited(response: Response, maxBytes: number): Promise<Buffer> {
  const contentLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > maxBytes) throw new Error('Remote image exceeds 64 MiB');
  if (!response.body) {
    const body = Buffer.from(await response.arrayBuffer());
    if (body.length > maxBytes) throw new Error('Remote image exceeds 64 MiB');
    return body;
  }
  const reader = response.body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) { await reader.cancel(); throw new Error('Remote image exceeds 64 MiB'); }
      chunks.push(Buffer.from(value));
    }
  } finally { reader.releaseLock(); }
  return Buffer.concat(chunks, total);
}

export class FileService {
  private static defaultOutputDir = '';
  private static outputHashCache = new Map<string, { size: number; modifiedAt: number; changedAt: number; sha256: string }>();
  private static outputHashPending = new Map<string, Promise<string>>();
  private static saveSequence = 0;

  static async getOutputFileSha256(filePath: string): Promise<string> {
    const outputRoot = path.resolve(this.getOutputDir());
    const resolvedPath = path.resolve(filePath);
    const relative = path.relative(outputRoot, resolvedPath);
    if (!relative || relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) throw new Error('Output hash path is outside the output directory');

    const stat = await fs.promises.stat(resolvedPath);
    if (!stat.isFile()) throw new Error('Output hash target is not a file');
    const key = process.platform === 'win32' ? resolvedPath.toLowerCase() : resolvedPath;
    const cached = this.outputHashCache.get(key);
    if (cached && cached.size === stat.size && cached.modifiedAt === stat.mtimeMs && cached.changedAt === stat.ctimeMs) return cached.sha256;
    const pending = this.outputHashPending.get(key);
    if (pending) return pending;

    const hashPromise = new Promise<string>((resolve, reject) => {
      const hash = crypto.createHash('sha256');
      const stream = fs.createReadStream(resolvedPath);
      stream.on('data', (chunk) => hash.update(chunk));
      stream.on('error', reject);
      stream.on('end', () => resolve(hash.digest('hex')));
    }).then(async (sha256) => {
      const after = await fs.promises.stat(resolvedPath);
      if (after.size !== stat.size || after.mtimeMs !== stat.mtimeMs || after.ctimeMs !== stat.ctimeMs) throw new Error('Output file changed during hash verification');
      this.outputHashCache.set(key, { size: stat.size, modifiedAt: stat.mtimeMs, changedAt: stat.ctimeMs, sha256 });
      if (this.outputHashCache.size > 256) {
        const firstKey = this.outputHashCache.keys().next().value;
        if (firstKey) this.outputHashCache.delete(firstKey);
      }
      return sha256;
    }).finally(() => this.outputHashPending.delete(key));
    this.outputHashPending.set(key, hashPromise);
    return hashPromise;
  }

  /**
   * Get current output directory
   */
  static getOutputDir(): string {
    if (!this.defaultOutputDir) {
      const preferred = resolveWritableOutputDirectory();
      const candidates = [
        preferred,
        path.join(os.homedir(), 'Documents', 'AI Infinite Canvas', 'outputs'),
        path.resolve(process.cwd(), 'outputs'),
        path.join(os.tmpdir(), 'AI Infinite Canvas', 'outputs'),
      ];
      for (const candidate of [...new Set(candidates)]) {
        try {
          fs.mkdirSync(candidate, { recursive: true });
          fs.accessSync(candidate, fs.constants.W_OK);
          this.defaultOutputDir = candidate;
          break;
        } catch {
          // Fall through to a writable per-user or app-local directory.
        }
      }
    }
    if (!this.defaultOutputDir) throw new Error('No writable image output directory is available');
    if (!fs.existsSync(this.defaultOutputDir)) {
      fs.mkdirSync(this.defaultOutputDir, { recursive: true });
    }
    return this.defaultOutputDir;
  }

  /**
   * Set custom output directory
   */
  static setOutputDir(customDir: string): string {
    if (typeof customDir !== 'string' || !customDir.trim()) throw new Error('Output directory must be a non-empty path');
    const resolved = path.resolve(customDir.trim());
    fs.mkdirSync(resolved, { recursive: true });
    fs.accessSync(resolved, fs.constants.W_OK);
    this.defaultOutputDir = resolved;
    return this.defaultOutputDir;
  }

  /**
   * Save an image (Base64/DataURL) directly to local physical disk
   */
  static async saveImage(options: SaveImageOptions): Promise<SaveImageResult> {
    if (!options || typeof options.dataUrlOrBase64 !== 'string' || !options.dataUrlOrBase64.trim()) {
      throw new Error('Image data is required');
    }
    const supportedFormats = ['png', 'webp', 'jpeg', 'jpg', 'svg', 'gif'];
    if (options.format !== undefined && !supportedFormats.includes(options.format)) throw new Error('Unsupported image format');
    if (options.format === 'svg' && !/^data:image\/svg|<svg/i.test(options.dataUrlOrBase64)) throw new Error('SVG format requires SVG image data');
    if (options.dataUrlOrBase64.length > 90 * 1024 * 1024) throw new Error('Image payload exceeds 64 MiB');
    const outputDir = this.getOutputDir();
    const today = new Date().toISOString().slice(0, 10);
    const targetDir = path.join(outputDir, today);

    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    // Determine extension and binary buffer
    let ext: string = options.format === 'jpeg' ? 'jpg' : options.format || 'png';
    let buffer: Buffer;

    if (/^https?:\/\//i.test(options.dataUrlOrBase64)) {
      // Remote HTTP/HTTPS image URL: fetch the actual image binary
      try {
        const resp = await fetch(options.dataUrlOrBase64, { signal: AbortSignal.timeout(20_000), redirect: 'error' });
        if (resp.ok) {
          buffer = await readResponseLimited(resp, 64 * 1024 * 1024);
          const ct = (resp.headers.get('content-type') || '').toLowerCase();
          if (ct.includes('gif')) ext = 'gif';
          else if (ct.includes('svg')) ext = 'svg';
          else if (ct.includes('webp')) ext = 'webp';
          else if (ct.includes('jpeg') || ct.includes('jpg')) ext = 'jpg';
          else if (options.format) ext = options.format === 'jpeg' ? 'jpg' : options.format;
        } else {
          throw new Error(`HTTP ${resp.status}`);
        }
      } catch (error) {
        throw new Error(`Unable to download image: ${error instanceof Error ? error.message : String(error)}`);
      }
    } else {
      let base64Data = options.dataUrlOrBase64;
      const dataUrlMatch = options.dataUrlOrBase64.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
      if (dataUrlMatch) {
        const mime = dataUrlMatch[1].toLowerCase();
        if (mime.includes('gif')) ext = 'gif';
        else if (mime.includes('svg')) ext = 'svg';
        else if (mime.includes('webp')) ext = 'webp';
        else if (mime.includes('jpeg') || mime.includes('jpg')) ext = 'jpg';
        else ext = 'png';
        base64Data = dataUrlMatch[2];
        buffer = Buffer.from(base64Data, 'base64');
        if (buffer.length > 64 * 1024 * 1024) throw new Error('Image payload exceeds 64 MiB');
      } else if (options.dataUrlOrBase64.startsWith('data:image/svg+xml;utf8,')) {
        ext = 'svg';
        const rawSvg = decodeURIComponent(options.dataUrlOrBase64.replace('data:image/svg+xml;utf8,', ''));
        buffer = Buffer.from(rawSvg, 'utf-8');
        if (buffer.length > 64 * 1024 * 1024) throw new Error('Image payload exceeds 64 MiB');
      } else if (options.dataUrlOrBase64.includes('<svg')) {
        ext = 'svg';
        buffer = Buffer.from(options.dataUrlOrBase64, 'utf-8');
        if (buffer.length > 64 * 1024 * 1024) throw new Error('Image payload exceeds 64 MiB');
      } else {
        buffer = Buffer.from(base64Data, 'base64');
        if (buffer.length > 64 * 1024 * 1024) throw new Error('Image payload exceeds 64 MiB');
      }
    }

    const timestamp = Date.now();
    const safeNodeId = (options.nodeId || 'gen').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16);
    const seq = (++this.saveSequence) % 100000;
    let filename = `canvas_${timestamp}_${safeNodeId}_${seq}.${ext}`;
    if (options.filename !== undefined) {
      const requestedName = options.filename.trim();
      if (!requestedName || requestedName !== path.basename(requestedName) ||
          !/^[a-zA-Z0-9 _().-]{1,160}$/.test(requestedName) || requestedName === '.' || requestedName === '..') {
        throw new Error('Filename must be a simple file name without path separators');
      }
      const base = path.parse(requestedName).name;
      filename = `${base || 'image'}.${ext}`;
    }
    const absolutePath = path.resolve(targetDir, filename);
    const relativeTarget = path.relative(path.resolve(targetDir), absolutePath);
    if (relativeTarget.startsWith('..') || path.isAbsolute(relativeTarget)) throw new Error('Image path escapes output directory');

    fs.writeFileSync(absolutePath, buffer, { flag: 'wx' });

    const relativePath = path.relative(process.cwd(), absolutePath);

    return {
      success: true,
      absolutePath,
      relativePath,
      filename,
      fileSize: buffer.length,
      url: `/outputs/${today}/${filename}`,
    };
  }

  /**
   * Real Windows Explorer Reveal (explorer.exe /select,"<absolutePath>")
   */
  static async revealInExplorer(filePathOrFolder: string): Promise<{ success: boolean; message: string }> {
    const resolved = path.resolve(filePathOrFolder);

    return new Promise((resolve) => {
      if (process.platform === 'win32') {
        const isFile = fs.existsSync(resolved) && fs.statSync(resolved).isFile();
        const args = isFile ? [`/select,`, resolved] : [resolved];

        execFile('explorer.exe', args, (err) => {
          if (err) {
            // Explorer.exe often returns non-zero even when successfully opened
            resolve({ success: true, message: `已在资源管理器中定位: ${resolved}` });
          } else {
            resolve({ success: true, message: `已在资源管理器中定位: ${resolved}` });
          }
        });
      } else if (process.platform === 'darwin') {
        execFile('open', ['-R', resolved], (err) => {
          resolve({ success: !err, message: err ? err.message : `Revealed in Finder: ${resolved}` });
        });
      } else {
        execFile('xdg-open', [path.dirname(resolved)], (err) => {
          resolve({ success: !err, message: err ? err.message : `Opened file manager: ${resolved}` });
        });
      }
    });
  }

  /**
   * Open the root outputs directory in Explorer
   */
  static async openOutputsDirectory(): Promise<{ success: boolean; message: string }> {
    return this.revealInExplorer(this.getOutputDir());
  }

  /**
   * Scan generated images from local output directory
   */
  static listGeneratedImages(limit = 100): Array<{ filename: string; absolutePath: string; relativePath: string; url: string; mtime: number; size: number }> {
    const outputDir = this.getOutputDir();
    const results: Array<{ filename: string; absolutePath: string; relativePath: string; url: string; mtime: number; size: number }> = [];

    const walk = (dir: string) => {
      let entries: fs.Dirent[];
      try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(fullPath);
        } else if (entry.isFile() && /\.(png|jpe?g|webp|svg|gif)$/i.test(entry.name)) {
          try {
            const stat = fs.statSync(fullPath);
            const relativePath = path.relative(outputDir, fullPath).split(path.sep).join('/');
            const encodedPath = relativePath.split('/').map(encodeURIComponent).join('/');
            results.push({ filename: entry.name, absolutePath: fullPath, relativePath, url: `/outputs/${encodedPath}`, mtime: stat.mtimeMs, size: stat.size });
          } catch { /* A file may disappear while the gallery is being scanned. */ }
        }
      }
    };

    walk(outputDir);
    const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(500, Math.floor(limit))) : 100;
    return results.sort((a, b) => b.mtime - a.mtime).slice(0, safeLimit);
  }

  /** Delete only image files explicitly selected from the configured output directory. */
  static deleteGeneratedImages(relativePaths: unknown): { deletedRelativePaths: string[]; failedRelativePaths: string[] } {
    const requested = Array.isArray(relativePaths) ? relativePaths.slice(0, 500) : [];
    const outputDir = path.resolve(this.getOutputDir());
    const deletedRelativePaths: string[] = [];
    const failedRelativePaths: string[] = [];
    const seen = new Set<string>();

    for (const candidate of requested) {
      if (typeof candidate !== 'string') continue;
      const normalized = candidate.trim().replace(/\\/g, '/');
      const parts = normalized.split('/');
      if (!normalized || normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized) || parts.some((part) => !part || part === '.' || part === '..' || /[:<>"|?*]/.test(part))) {
        failedRelativePaths.push(candidate);
        continue;
      }
      const relativePath = parts.join('/');
      if (seen.has(relativePath)) continue;
      seen.add(relativePath);

      const extension = path.extname(relativePath).toLowerCase();
      if (!/\.(png|jpe?g|webp|svg|gif)$/.test(extension)) {
        failedRelativePaths.push(candidate);
        continue;
      }
      const targetPath = path.resolve(outputDir, ...parts);
      const lexicalRelative = path.relative(outputDir, targetPath);
      if (!lexicalRelative || (lexicalRelative === '..' || lexicalRelative.startsWith('..' + path.sep)) || path.isAbsolute(lexicalRelative) || !fs.existsSync(targetPath)) {
        failedRelativePaths.push(candidate);
        continue;
      }

      try {
        let parentPath = outputDir;
        for (const part of parts.slice(0, -1)) {
          parentPath = path.join(parentPath, part);
          const parentStat = fs.lstatSync(parentPath);
          if (parentStat.isSymbolicLink() || !parentStat.isDirectory()) throw new Error('Image parent path is not a regular directory');
        }
        const targetStat = fs.lstatSync(targetPath);
        if (targetStat.isSymbolicLink() || !targetStat.isFile()) {
          failedRelativePaths.push(candidate);
          continue;
        }
        const outputRootRealPath = fs.realpathSync(outputDir);
        const targetRealPath = fs.realpathSync(targetPath);
        const realRelative = path.relative(outputRootRealPath, targetRealPath);
        if (!realRelative || realRelative === '..' || realRelative.startsWith('..' + path.sep) || path.isAbsolute(realRelative)) {
          failedRelativePaths.push(candidate);
          continue;
        }
        fs.unlinkSync(targetPath);
        deletedRelativePaths.push(relativePath);
      } catch {
        failedRelativePaths.push(candidate);
      }
    }

    return { deletedRelativePaths, failedRelativePaths };
  }
}
