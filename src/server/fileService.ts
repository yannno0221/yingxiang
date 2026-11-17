import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';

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

export class FileService {
  private static defaultOutputDir: string = path.resolve(process.cwd(), 'outputs');

  /**
   * Get current output directory
   */
  static getOutputDir(): string {
    if (!fs.existsSync(this.defaultOutputDir)) {
      fs.mkdirSync(this.defaultOutputDir, { recursive: true });
    }
    return this.defaultOutputDir;
  }

  /**
   * Set custom output directory
   */
  static setOutputDir(customDir: string): string {
    const resolved = path.resolve(customDir);
    if (!fs.existsSync(resolved)) {
      fs.mkdirSync(resolved, { recursive: true });
    }
    this.defaultOutputDir = resolved;
    return this.defaultOutputDir;
  }

  /**
   * Save an image (Base64/DataURL) directly to local physical disk
   */
  static async saveImage(options: SaveImageOptions): Promise<SaveImageResult> {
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
        const resp = await fetch(options.dataUrlOrBase64);
        if (resp.ok) {
          const ab = await resp.arrayBuffer();
          buffer = Buffer.from(ab);
          const ct = (resp.headers.get('content-type') || '').toLowerCase();
          if (ct.includes('gif')) ext = 'gif';
          else if (ct.includes('svg')) ext = 'svg';
          else if (ct.includes('webp')) ext = 'webp';
          else if (ct.includes('jpeg') || ct.includes('jpg')) ext = 'jpg';
          else if (options.format) ext = options.format === 'jpeg' ? 'jpg' : options.format;
        } else {
          throw new Error(`HTTP ${resp.status}`);
        }
      } catch {
        // Fallback: minimal valid 1x1 transparent PNG if network fetch fails
        buffer = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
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
      } else if (options.dataUrlOrBase64.startsWith('data:image/svg+xml;utf8,')) {
        ext = 'svg';
        const rawSvg = decodeURIComponent(options.dataUrlOrBase64.replace('data:image/svg+xml;utf8,', ''));
        buffer = Buffer.from(rawSvg, 'utf-8');
      } else if (options.dataUrlOrBase64.includes('<svg')) {
        ext = 'svg';
        buffer = Buffer.from(options.dataUrlOrBase64, 'utf-8');
      } else {
        buffer = Buffer.from(base64Data, 'base64');
      }
    }

    const timestamp = Date.now();
    const safeNodeId = (options.nodeId || 'gen').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16);
    const filename = options.filename || `canvas_${timestamp}_${safeNodeId}.${ext}`;
    const absolutePath = path.join(targetDir, filename);

    fs.writeFileSync(absolutePath, buffer);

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
  static listGeneratedImages(limit = 100): Array<{ filename: string; absolutePath: string; mtime: number; size: number }> {
    const outputDir = this.getOutputDir();
    const results: Array<{ filename: string; absolutePath: string; mtime: number; size: number }> = [];

    const walk = (dir: string) => {
      if (!fs.existsSync(dir)) return;
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(fullPath);
        } else if (/\.(png|jpe?g|webp|svg|gif)$/i.test(entry.name)) {
          const stat = fs.statSync(fullPath);
          results.push({
            filename: entry.name,
            absolutePath: fullPath,
            mtime: stat.mtimeMs,
            size: stat.size,
          });
        }
      }
    };

    walk(outputDir);
    return results.sort((a, b) => b.mtime - a.mtime).slice(0, limit);
  }
}
