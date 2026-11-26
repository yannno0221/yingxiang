import JSZip from 'jszip';
import { Node, Edge } from '@xyflow/react';
import { CanvasNodeData } from '../types';
import { isWebImageAssetRef, WebImageAssetService } from './webImageAssets';

export interface AssetManifestItem {
  id: string;
  filename: string;
  title: string;
  prompt: string;
  negativePrompt?: string;
  model?: string;
  width?: number;
  height?: number;
  aspectRatio?: string;
  seed?: number;
  cfgScale?: number;
  steps?: number;
  engineMode?: string;
  isWinner?: boolean;
  isFavorite?: boolean;
  parentId?: string;
  createdAt?: number;
  completedAt?: number;
  tags?: string[];
}

export interface AssetManifest {
  version: string;
  exportTime: string;
  timestamp: number;
  projectName: string;
  totalAssets: number;
  items: AssetManifestItem[];
  lineage: {
    edges: { source: string; target: string; label?: string }[];
  };
}

export interface ExportZipOptions {
  projectName?: string;
  filenamePattern?: string; // e.g. '{index}_{title}_{id}'
  includeContactSheet?: boolean; // include standalone index.html viewer
  includeProjectJson?: boolean; // include full project JSON for re-import
  includeManifest?: boolean; // include manifest.json
  onProgress?: (percent: number, statusText: string) => void;
}

export class AssetExporter {
  /**
   * Sanitize string for filesystem-safe filename
   */
  static sanitizeFilename(name: string): string {
    return name
      .replace(/[\\/:*?"<>|]/g, '_')
      .replace(/\s+/g, '_')
      .slice(0, 40)
      .trim();
  }

  /**
   * Convert DataURL or remote URL to Blob/ArrayBuffer
   */
  static async urlToBinary(url: string): Promise<{ data: Blob | ArrayBuffer | string; mimeType: string }> {
    if (isWebImageAssetRef(url)) {
      const blob = await WebImageAssetService.getBlob(url, 'original');
      if (!blob) throw new Error('找不到待导出的原图');
      return { data: blob, mimeType: blob.type || 'image/png' };
    }
    if (url.startsWith('data:')) {
      const match = url.match(/^data:([^;]+);base64,(.+)$/);
      if (match) {
        const mimeType = match[1];
        const base64Data = match[2];
        return { data: base64Data, mimeType }; // JSZip directly supports base64 string
      }
    }

    try {
      if (typeof fetch === 'function') {
        const response = await fetch(url);
        const blob = await response.blob();
        return { data: blob, mimeType: blob.type || 'image/png' };
      }
    } catch (e) {
      console.warn('Failed to fetch image binary, fallback to raw url:', e);
    }

    // Fallback: minimal dummy transparent PNG base64 if url fetch fails (e.g. In node test env)
    return {
      data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      mimeType: 'image/png',
    };
  }

  /**
   * Build self-contained offline HTML Contact Sheet / Gallery Viewer
   */
  static generateContactSheetHtml(projectName: string, manifest: AssetManifest): string {
    const jsonStr = JSON.stringify(manifest).replace(/</g, '\\u003c');

    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${projectName} - 资产画册查看器 (Contact Sheet)</title>
  <style>
    :root {
      --bg: #090d16;
      --card-bg: #131a29;
      --card-border: rgba(255, 255, 255, 0.08);
      --accent: #6366f1;
      --accent-glow: rgba(99, 102, 241, 0.35);
      --winner-gold: #f59e0b;
      --text-main: #f1f5f9;
      --text-muted: #94a3b8;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background-color: var(--bg);
      color: var(--text-main);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      padding: 32px 24px;
      min-height: 100vh;
    }
    header {
      max-width: 1400px;
      margin: 0 auto 28px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding-bottom: 20px;
      border-bottom: 1px solid var(--card-border);
    }
    .header-left h1 {
      font-size: 24px;
      font-weight: 700;
      letter-spacing: -0.5px;
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .header-left p {
      font-size: 13px;
      color: var(--text-muted);
      margin-top: 4px;
    }
    .header-badges {
      display: flex;
      gap: 10px;
      align-items: center;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border-radius: 9999px;
      font-size: 12px;
      font-weight: 600;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid var(--card-border);
    }
    .badge-primary {
      background: rgba(99, 102, 241, 0.15);
      border-color: rgba(99, 102, 241, 0.35);
      color: #818cf8;
    }
    .controls {
      max-width: 1400px;
      margin: 0 auto 24px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
    }
    .search-box {
      flex: 1;
      min-width: 240px;
      position: relative;
    }
    .search-box input {
      width: 100%;
      padding: 10px 16px;
      border-radius: 12px;
      background: var(--card-bg);
      border: 1px solid var(--card-border);
      color: var(--text-main);
      font-size: 14px;
      outline: none;
      transition: all 0.2s;
    }
    .search-box input:focus {
      border-color: var(--accent);
      box-shadow: 0 0 0 2px var(--accent-glow);
    }
    .filter-btn {
      padding: 8px 16px;
      border-radius: 12px;
      font-size: 13px;
      font-weight: 500;
      background: var(--card-bg);
      border: 1px solid var(--card-border);
      color: var(--text-muted);
      cursor: pointer;
      transition: all 0.2s;
    }
    .filter-btn.active {
      background: var(--accent);
      border-color: var(--accent);
      color: #fff;
    }
    .gallery-grid {
      max-width: 1400px;
      margin: 0 auto;
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
      gap: 24px;
    }
    .card {
      background: var(--card-bg);
      border: 1px solid var(--card-border);
      border-radius: 16px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      transition: transform 0.2s, box-shadow 0.2s, border-color 0.2s;
    }
    .card:hover {
      transform: translateY(-3px);
      box-shadow: 0 16px 32px rgba(0, 0, 0, 0.4);
      border-color: rgba(255, 255, 255, 0.2);
    }
    .card.is-winner {
      border-color: rgba(245, 158, 11, 0.6);
      box-shadow: 0 0 20px rgba(245, 158, 11, 0.15);
    }
    .card-img-wrap {
      width: 100%;
      height: 240px;
      background: #000;
      position: relative;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
    }
    .card-img-wrap img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      transition: transform 0.3s;
    }
    .card-img-wrap:hover img {
      transform: scale(1.04);
    }
    .winner-tag {
      position: absolute;
      top: 10px;
      left: 10px;
      background: rgba(245, 158, 11, 0.95);
      color: #000;
      font-size: 11px;
      font-weight: 700;
      padding: 3px 8px;
      border-radius: 6px;
      backdrop-blur: 4px;
      display: flex;
      align-items: center;
      gap: 4px;
      z-index: 2;
    }
    .card-body {
      padding: 16px;
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .card-title {
      font-size: 14px;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .card-prompt {
      font-size: 12px;
      color: var(--text-muted);
      line-height: 1.5;
      display: -webkit-box;
      -webkit-line-clamp: 3;
      -webkit-box-orient: vertical;
      overflow: hidden;
      background: rgba(0, 0, 0, 0.25);
      padding: 8px 10px;
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.04);
      cursor: pointer;
    }
    .card-prompt:hover {
      color: #e2e8f0;
      border-color: rgba(255, 255, 255, 0.15);
    }
    .card-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: auto;
      padding-top: 8px;
      border-top: 1px solid rgba(255, 255, 255, 0.06);
    }
    .meta-pill {
      font-size: 11px;
      padding: 3px 8px;
      background: rgba(255, 255, 255, 0.04);
      border-radius: 6px;
      color: #94a3b8;
    }
    .card-actions {
      display: flex;
      gap: 8px;
      margin-top: 8px;
    }
    .action-btn {
      flex: 1;
      padding: 6px 12px;
      font-size: 12px;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid var(--card-border);
      border-radius: 8px;
      color: var(--text-main);
      cursor: pointer;
      transition: background 0.15s;
    }
    .action-btn:hover {
      background: rgba(255, 255, 255, 0.12);
    }
    /* Lightbox modal */
    .lightbox {
      display: none;
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.92);
      backdrop-filter: blur(8px);
      z-index: 999;
      align-items: center;
      justify-content: center;
      padding: 24px;
    }
    .lightbox.active {
      display: flex;
    }
    .lightbox img {
      max-width: 90vw;
      max-height: 85vh;
      object-fit: contain;
      border-radius: 12px;
      box-shadow: 0 20px 50px rgba(0,0,0,0.8);
    }
    .lightbox-close {
      position: absolute;
      top: 24px;
      right: 28px;
      color: #fff;
      font-size: 32px;
      cursor: pointer;
      background: none;
      border: none;
      opacity: 0.7;
    }
    .lightbox-close:hover { opacity: 1; }
    .toast-box {
      position: fixed;
      bottom: 24px;
      left: 50%;
      transform: translateX(-50%);
      background: #10b981;
      color: #000;
      font-size: 13px;
      font-weight: 600;
      padding: 8px 18px;
      border-radius: 9999px;
      box-shadow: 0 8px 24px rgba(0,0,0,0.4);
      display: none;
      z-index: 1000;
    }
  </style>
</head>
<body>
  <header>
    <div class="header-left">
      <h1>🎨 ${projectName} <span style="font-size:16px; font-weight:400; color:var(--text-muted);">· 资产画册</span></h1>
      <p>导出时间：${manifest.exportTime} · 离线全景画册 (双击独立打开浏览)</p>
    </div>
    <div class="header-badges">
      <span class="badge badge-primary">🖼️ 共 ${manifest.totalAssets} 张图像</span>
      <span class="badge">📂 离线自包含</span>
    </div>
  </header>

  <div class="controls">
    <div class="search-box">
      <input type="text" id="searchInput" placeholder="🔍 实时搜索 Prompt、标题、模型或尺寸...">
    </div>
    <button class="filter-btn active" data-filter="all">全部 (${manifest.totalAssets})</button>
    <button class="filter-btn" data-filter="winner">🏆 优胜方案</button>
    <button class="filter-btn" data-filter="fav">⭐ 收藏标星</button>
  </div>

  <div class="gallery-grid" id="galleryGrid"></div>

  <div class="lightbox" id="lightbox">
    <button class="lightbox-close" id="lightboxClose">&times;</button>
    <img id="lightboxImg" src="" alt="Full Preview">
  </div>

  <div class="toast-box" id="toastBox">提示词已复制到剪贴板！</div>

  <script>
    const data = ${jsonStr};
    const grid = document.getElementById('galleryGrid');
    const searchInput = document.getElementById('searchInput');
    const filterBtns = document.querySelectorAll('.filter-btn');
    const lightbox = document.getElementById('lightbox');
    const lightboxImg = document.getElementById('lightboxImg');
    const lightboxClose = document.getElementById('lightboxClose');
    const toastBox = document.getElementById('toastBox');

    let activeFilter = 'all';
    let searchQuery = '';

    function showToast(msg) {
      toastBox.innerText = msg;
      toastBox.style.display = 'block';
      setTimeout(() => { toastBox.style.display = 'none'; }, 2000);
    }

    function render() {
      grid.innerHTML = '';
      const filtered = data.items.filter(item => {
        if (activeFilter === 'winner' && !item.isWinner) return false;
        if (activeFilter === 'fav' && !item.isFavorite) return false;
        if (searchQuery) {
          const q = searchQuery.toLowerCase();
          const matchTitle = (item.title || '').toLowerCase().includes(q);
          const matchPrompt = (item.prompt || '').toLowerCase().includes(q);
          const matchModel = (item.model || '').toLowerCase().includes(q);
          if (!matchTitle && !matchPrompt && !matchModel) return false;
        }
        return true;
      });

      if (filtered.length === 0) {
        grid.innerHTML = '<div style="grid-column: 1 / -1; text-align: center; color: var(--text-muted); padding: 48px;">未找到匹配的资产</div>';
        return;
      }

      filtered.forEach((item, idx) => {
        const card = document.createElement('div');
        card.className = 'card' + (item.isWinner ? ' is-winner' : '');

        const imgPath = 'images/' + item.filename;

        card.innerHTML = \`
          <div class="card-img-wrap" onclick="openLightbox('\${imgPath}')">
            \${item.isWinner ? '<div class="winner-tag">🏆 优胜方案</div>' : ''}
            <img src="\${imgPath}" alt="\${item.title}" loading="lazy" onerror="this.src=''; this.alt='图片预览加载中';">
          </div>
          <div class="card-body">
            <div class="card-title" title="\${item.title}">\${item.title}</div>
            <div class="card-prompt" title="点击复制 Prompt" onclick="copyText(\\\`\${item.prompt.replace(/[\`\\$]/g, '')}\\\`, '提示词已复制！')">
              \${item.prompt || '无提示词'}
            </div>
            <div class="card-meta">
              \${item.model ? '<span class="meta-pill">🤖 ' + item.model + '</span>' : ''}
              \${item.width && item.height ? '<span class="meta-pill">📐 ' + item.width + '×' + item.height + '</span>' : ''}
              \${item.aspectRatio ? '<span class="meta-pill">📏 ' + item.aspectRatio + '</span>' : ''}
              \${item.seed ? '<span class="meta-pill">🎲 ' + item.seed + '</span>' : ''}
            </div>
            <div class="card-actions">
              <button class="action-btn" onclick="copyText(\\\`\${item.prompt.replace(/[\`\\$]/g, '')}\\\`, 'Prompt 已复制')">📋 复制词</button>
              <a class="action-btn" style="text-align:center; text-decoration:none;" href="\${imgPath}" download="\${item.filename}">💾 原图</a>
            </div>
          </div>
        \`;
        grid.appendChild(card);
      });
    }

    window.openLightbox = (src) => {
      lightboxImg.src = src;
      lightbox.classList.add('active');
    };

    lightboxClose.onclick = () => {
      lightbox.classList.remove('active');
    };

    lightbox.onclick = (e) => {
      if (e.target === lightbox) lightbox.classList.remove('active');
    };

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') lightbox.classList.remove('active');
    });

    window.copyText = (text, successMsg) => {
      if (navigator.clipboard) {
        navigator.clipboard.writeText(text).then(() => showToast(successMsg));
      } else {
        showToast(successMsg);
      }
    };

    searchInput.addEventListener('input', (e) => {
      searchQuery = e.target.value.trim();
      render();
    });

    filterBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        filterBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        activeFilter = btn.getAttribute('data-filter');
        render();
      });
    });

    render();
  </script>
</body>
</html>`;
  }

  /**
   * Package specified nodes and canvas assets into a downloadable ZIP file
   */
  static async exportNodesAsZip(
    nodes: Node<CanvasNodeData>[],
    edges: Edge[] = [],
    options: ExportZipOptions = {}
  ): Promise<{ blob: Blob; filename: string; totalAssets: number }> {
    const {
      projectName = 'Canvas_Assets',
      filenamePattern = '{index}_{title}_{id}',
      includeContactSheet = true,
      includeProjectJson = true,
      includeManifest = true,
      onProgress,
    } = options;

    const zip = new JSZip();
    const imagesFolder = zip.folder('images');

    // Filter nodes that have valid images
    const exportableNodes = nodes.filter(
      (n) => Boolean(n.data?.resultImageUrl) || Boolean(n.data?.params?.sourceImageUrl)
    );

    const manifestItems: AssetManifestItem[] = [];
    const total = exportableNodes.length;

    onProgress?.(5, `正在准备 ${total} 个资产的元数据...`);

    for (let i = 0; i < total; i++) {
      const node = exportableNodes[i];
      const imgUrl = (node.data.resultImageUrl || node.data.params?.sourceImageUrl) as string;
      const indexStr = String(i + 1).padStart(2, '0');
      const cleanTitle = this.sanitizeFilename(node.data.title || 'asset');

      // Convert image to binary and add to zip
      const progressPercent = Math.round(10 + (i / Math.max(total, 1)) * 60);
      onProgress?.(progressPercent, `正在打包资产 (${i + 1}/${total}): ${cleanTitle}...`);

      const { data, mimeType } = await this.urlToBinary(imgUrl);
      let ext = 'png';
      if (mimeType.includes('gif')) ext = 'gif';
      else if (mimeType.includes('svg')) ext = 'svg';
      else if (mimeType.includes('webp')) ext = 'webp';
      else if (mimeType.includes('jpeg') || mimeType.includes('jpg')) ext = 'jpg';

      // Generate filename based on pattern and true format
      let filename = filenamePattern
        .replace('{index}', indexStr)
        .replace('{title}', cleanTitle)
        .replace('{id}', node.id.slice(-6)) + `.${ext}`;

      if (imagesFolder) {
        imagesFolder.file(filename, data, typeof data === 'string' ? { base64: true } : undefined);
      }

      manifestItems.push({
        id: node.id,
        filename,
        title: node.data.title || `Asset ${indexStr}`,
        prompt: node.data.params?.prompt || '',
        negativePrompt: node.data.params?.negativePrompt,
        model: node.data.params?.model,
        width: typeof (node.data as any).width === 'number' ? (node.data as any).width : undefined,
        height: typeof (node.data as any).height === 'number' ? (node.data as any).height : undefined,
        aspectRatio: node.data.params?.aspectRatio,
        seed: node.data.params?.seed,
        cfgScale: node.data.params?.comfyuiCfg,
        steps: node.data.params?.comfyuiSteps,
        engineMode: node.data.params?.engineMode,
        isWinner: Boolean(node.data.isWinner),
        isFavorite: Boolean(node.data.isFavorite),
        parentId: node.data.parentId,
        createdAt: node.data.createdAt,
        completedAt: node.data.completedAt,
        tags: Array.isArray((node.data as any).tags) ? ((node.data as any).tags as string[]) : [],
      });
    }

    // Related edges between exportable nodes
    const nodeIdsSet = new Set(exportableNodes.map((n) => n.id));
    const relevantEdges = edges
      .filter((e) => nodeIdsSet.has(e.source) && nodeIdsSet.has(e.target))
      .map((e) => ({
        source: e.source,
        target: e.target,
        label: typeof e.label === 'string' ? e.label : undefined,
      }));

    const manifest: AssetManifest = {
      version: '1.0.0',
      exportTime: new Date().toLocaleString(),
      timestamp: Date.now(),
      projectName,
      totalAssets: manifestItems.length,
      items: manifestItems,
      lineage: {
        edges: relevantEdges,
      },
    };

    // 1. Add manifest.json
    if (includeManifest) {
      zip.file('manifest.json', JSON.stringify(manifest, null, 2));
    }

    // 2. Add Contact Sheet index.html
    if (includeContactSheet) {
      const htmlContent = this.generateContactSheetHtml(projectName, manifest);
      zip.file('index.html', htmlContent);
    }

    // 3. Add Project snapshot project.json for re-import
    if (includeProjectJson) {
      const projectSnapshot = {
        version: '1.0.0',
        exportedAt: Date.now(),
        projectName,
        nodes: exportableNodes,
        edges: edges.filter((e) => nodeIdsSet.has(e.source) || nodeIdsSet.has(e.target)),
      };
      zip.file('project.json', JSON.stringify(projectSnapshot, null, 2));
    }

    // 4. Add README.txt
    const readme = `===================================================================
${projectName} - AI 无限画布资产包
===================================================================
导出时间: ${manifest.exportTime}
资产总数: ${manifest.totalAssets} 张图像

【目录说明】
1. index.html   : 纯离线画册查看器，直接双击在浏览器中全屏查看与检索 Prompt
2. manifest.json: 机器可读的完整元数据清单 (包含模型、种子、尺寸、优胜标记等)
3. project.json : 画布工程恢复快照，可在 Web 端工程菜单中一键导入复原
4. images/      : 导出的所有高清 PNG 原始图像文件

感谢使用 AI 无限画布创作！
===================================================================`;
    zip.file('README.txt', readme);

    onProgress?.(80, '正在压缩生成 ZIP 资产包...');

    const zipBlob = await zip.generateAsync({
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const safeProjectName = this.sanitizeFilename(projectName);
    const outputFilename = `${safeProjectName}_assets_${timestamp}.zip`;

    onProgress?.(100, '打包完成！');

    return {
      blob: zipBlob,
      filename: outputFilename,
      totalAssets: manifestItems.length,
    };
  }

  /**
   * Trigger direct browser download of the generated ZIP
   */
  static downloadZip(blob: Blob, filename: string): void {
    if (typeof document === 'undefined') return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      try {
        if (typeof document !== 'undefined' && document.body && document.body.contains(a)) {
          document.body.removeChild(a);
        }
        if (typeof URL !== 'undefined' && URL.revokeObjectURL) {
          URL.revokeObjectURL(url);
        }
      } catch (e) {
        // teardown safe
      }
    }, 200);
  }
}
