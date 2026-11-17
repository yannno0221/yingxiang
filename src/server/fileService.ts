import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';

export interface SaveImageOptions {
  dataUrlOrBase64: string;
  projectId?: string;
  nodeId?: string;
  filename?: string;
  format?: 'png' | 'webp' | 'jpeg' | 'jpg' | 'svg';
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

    // Determine extension and clean base64
    let ext = options.format || 'png';
    let base64Data = options.dataUrlOrBase64;

    const dataUrlMatch = options.dataUrlOrBase64.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
    if (dataUrlMatch) {
      const mime = dataUrlMatch[1].toLowerCase();
      if (mime.includes('webp')) ext = 'webp';
      else if (mime.includes('jpeg') || mime.includes('jpg')) ext = 'jpg';
      else if (mime.includes('svg')) ext = 'svg';
      else ext = 'png';
      base64Data = dataUrlMatch[2];
    }

    const timestamp = Date.now();
    const safeNodeId = (options.nodeId || 'gen').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16);
    const filename = options.filename || `canvas_${timestamp}_${safeNodeId}.${ext}`;
    const absolutePath = path.join(targetDir, filename);

    const buffer = Buffer.from(base64Data, 'base64');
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
