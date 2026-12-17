/**
 * Native Backend Bridge
 * Communicates with the local native backend gateway for physical file system storage,
 * Windows Explorer integration, SQLite database persistence, and local MCP stdio processes.
 */

import { MessageUsage } from '../types';

export type SkillPickerMode = 'folder' | 'files';
export interface NativeSkillFile { path: string; base64: string }

declare global {
  interface Window {
    openAgentSkillSelection?: (mode: SkillPickerMode) => Promise<NativeSkillFile[] | null>;
  }
}

export interface NativeHealthInfo {
  status: string;
  platform: string;
  nodeVersion: string;
  outputDir: string;
  database: {
    engine: string;
    filePath: string;
    fileSizeBytes: number;
    projectsCount: number;
    nodesCount: number;
    edgesCount: number;
    reclaimableBytes?: number;
    freePageRatio?: number;
    autoVacuumMode?: number;
  };
}

export interface SaveImageResponse {
  success: boolean;
  absolutePath: string;
  relativePath: string;
  filename: string;
  fileSize: number;
  url: string;
}

export class NativeBackendBridge {
  private static cachedHealth: NativeHealthInfo | null = null;
  private static isBackendAvailable: boolean | null = null;

  static get hasSkillPicker(): boolean {
    return typeof window !== 'undefined' && typeof window.openAgentSkillSelection === 'function';
  }

  static selectSkillFiles(mode: SkillPickerMode) {
    return window.openAgentSkillSelection?.(mode) ?? Promise.resolve(null);
  }

  static getBaseUrl(): string {
    if (typeof window !== 'undefined' && window.location?.origin && !window.location.origin.includes('null')) {
      return window.location.origin;
    }
    return 'http://127.0.0.1:5173';
  }

  /**
   * Check if native backend is available
   */
  static async checkHealth(): Promise<{ available: boolean; info?: NativeHealthInfo }> {
    try {
      const res = await fetch(`${this.getBaseUrl()}/api/native/health`, { method: 'GET' });
      if (res.ok) {
        const info = (await res.json()) as NativeHealthInfo;
        this.cachedHealth = info;
        this.isBackendAvailable = true;
        return { available: true, info };
      }
    } catch {
      // Backend not running
    }
    this.isBackendAvailable = false;
    return { available: false };
  }

  static isAvailable(): boolean {
    return this.isBackendAvailable === true;
  }

  /** Resolve a persisted absolute output path to a local same-origin URL. */
  static async resolveOutputUrl(localPath?: string, expectedDataUrl?: string): Promise<string | null> {
    if (!localPath || this.isBackendAvailable === false) return null;
    const info = this.cachedHealth || (await this.checkHealth()).info;
    if (!info?.outputDir) return null;
    const normalize = (value: string) => value.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
    const root = normalize(info.outputDir);
    const file = normalize(localPath);
    if (file !== root && !file.startsWith(root + '/')) return null;
    const relative = file.slice(root.length).replace(/^\/+/, '');
    if (!relative) return null;
    const segments = relative.split('/');
    if (segments.some((segment) => !segment || segment === '.' || segment === '..')) return null;
    const encoded = segments.map((segment) => encodeURIComponent(segment)).join('/');
    const outputUrl = '/outputs/' + encoded;
    try {
      let expectedSha256: string | null = null;
      if (expectedDataUrl?.startsWith('data:image/')) {
        if (!globalThis.crypto?.subtle) return null;
        const dataResponse = await fetch(expectedDataUrl);
        if (!dataResponse.ok) return null;
        const bytes = await dataResponse.arrayBuffer();
        const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
        expectedSha256 = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
      }
      const verifyQuery = expectedSha256 ? '?verify=sha256' : '';
      const response = await fetch(this.getBaseUrl() + outputUrl + verifyQuery, {
        method: 'HEAD',
        signal: AbortSignal.timeout(2500),
      });
      if (!response.ok) return null;
      if (expectedSha256 && response.headers.get('x-content-sha256')?.toLowerCase() !== expectedSha256) return null;
      return outputUrl;
    } catch {
      return null;
    }
  }

  /**
   * Save image data directly to local disk
   */
  static async saveImageToDisk(payload: {
    dataUrlOrBase64: string;
    projectId?: string;
    nodeId?: string;
    filename?: string;
    format?: 'png' | 'webp' | 'jpeg' | 'svg' | 'gif';
  }): Promise<SaveImageResponse | null> {
    try {
      const res = await fetch(`${this.getBaseUrl()}/api/native/fs/save-image`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        return (await res.json()) as SaveImageResponse;
      }
    } catch {
      // Offline fallback
    }
    return null;
  }

  /**
   * Reveal file in Windows Explorer (explorer.exe /select, "<path>")
   */
  static async revealInExplorer(filePath: string): Promise<{ success: boolean; message: string }> {
    try {
      const res = await fetch(`${this.getBaseUrl()}/api/native/shell/reveal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filePath }),
      });
      if (res.ok) {
        return await res.json();
      }
    } catch {
      // ignore
    }
    return { success: false, message: '无法连接到本地后端服务执行资源管理器定位' };
  }

  /**
   * Open the output folder in Explorer
   */
  static async openOutputFolder(folder?: string): Promise<{ success: boolean; message: string }> {
    try {
      const res = await fetch(`${this.getBaseUrl()}/api/native/shell/open-folder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folder }),
      });
      if (res.ok) {
        return await res.json();
      }
    } catch {
      // ignore
    }
    return { success: false, message: '无法打开本地文件夹' };
  }

  /**
   * Open the native Windows folder picker and apply the selected output directory.
   */
  static async chooseOutputDirectory(initialDirectory = ''): Promise<{ success: boolean; canceled?: boolean; outputDir?: string; message?: string }> {
    try {
      const res = await fetch(`${this.getBaseUrl()}/api/native/dialog/select-directory`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ initialDirectory }),
      });
      const data = await res.json();
      if (res.ok) return data;
      return { success: false, message: data?.error || '无法打开文件夹选择器' };
    } catch {
      return { success: false, message: '无法连接本地桌面服务打开文件夹选择器' };
    }
  }

  /**
   * Get current output directory
   */
  static async getOutputDir(): Promise<string> {
    try {
      const res = await fetch(`${this.getBaseUrl()}/api/native/fs/output-dir`);
      if (res.ok) {
        const data = await res.json();
        if (this.cachedHealth && data.outputDir) this.cachedHealth.outputDir = data.outputDir;
        return data.outputDir;
      }
    } catch {
      // ignore
    }
    return 'D:\\AI Infinite Canvas\\outputs';
  }

  /**
   * Set custom output directory
   */
  static async setOutputDir(outputDir: string): Promise<{ success: boolean; outputDir: string }> {
    try {
      const res = await fetch(`${this.getBaseUrl()}/api/native/fs/output-dir`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ outputDir }),
      });
      if (res.ok) {
        const result = await res.json();
        if (result.success && result.outputDir && this.cachedHealth) this.cachedHealth.outputDir = result.outputDir;
        return result;
      }
    } catch (e: any) {
      return { success: false, outputDir };
    }
    return { success: false, outputDir };
  }

  /**
   * Sync complete canvas project to local SQLite database
   */
  static async syncToSqlite(payload: {
    project: any;
    nodes: any[];
    edges: any[];
  }): Promise<{ success: boolean; message: string }> {
    try {
      const res = await fetch(`${this.getBaseUrl()}/api/native/sqlite/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        return await res.json();
      }
    } catch (e: any) {
      return { success: false, message: e.message || 'SQLite 同步失败' };
    }
    return { success: false, message: 'SQLite 同步失败' };
  }

  static async updateSqliteViewport(
    projectId: string,
    viewport: { x: number; y: number; zoom: number },
    updatedAt = Date.now(),
  ): Promise<{ success: boolean; message: string }> {
    try {
      const res = await fetch(`${this.getBaseUrl()}/api/native/sqlite/project/viewport`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, viewport, updatedAt }),
      });
      return await res.json();
    } catch (error: any) {
      return { success: false, message: error?.message || 'SQLite 视口同步失败' };
    }
  }

  /**
   * Get SQLite database stats
   */
  static async deleteSqliteProject(projectId: string): Promise<{ success: boolean; message: string }> {
    try {
      const query = new URLSearchParams({ id: projectId });
      const response = await fetch(this.getBaseUrl() + '/api/native/sqlite/project?' + query.toString(), { method: 'DELETE' });
      const data = await response.json().catch(() => ({}));
      return response.ok ? data : { success: false, message: data?.error || 'SQLite project removal failed' };
    } catch (error) {
      return { success: false, message: error instanceof Error ? error.message : String(error) };
    }
  }

  static async getSqliteStats(): Promise<any> {
    try {
      const res = await fetch(`${this.getBaseUrl()}/api/native/sqlite/stats`);
      if (res.ok) {
        return await res.json();
      }
    } catch {
      // ignore
    }
    return null;
  }

  /**
   * Create an instant snapshot backup in SQLite data directory
   */
  static async createSqliteBackup(): Promise<{ success: boolean; backupPath: string; size: number }> {
    try {
      const res = await fetch(`${this.getBaseUrl()}/api/native/sqlite/backup`, { method: 'POST' });
      if (res.ok) {
        return await res.json();
      }
    } catch {
      // ignore
    }
    return { success: false, backupPath: '', size: 0 };
  }

  /**
   * Reclaim free pages inside the local SQLite file (VACUUM) after legacy
   * Base64 image payloads were migrated to lightweight asset references.
   */
  static async reclaimSqliteSpace(force = true): Promise<{
    success: boolean;
    message: string;
    skipped?: boolean;
    beforeBytes: number;
    afterBytes: number;
    reclaimedBytes: number;
  }> {
    try {
      const res = await fetch(`${this.getBaseUrl()}/api/native/sqlite/maintenance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force, reason: 'manual' }),
      });
      if (res.ok) {
        return await res.json();
      }
    } catch {
      // ignore
    }
    return { success: false, message: '数据库空间回收失败', beforeBytes: 0, afterBytes: 0, reclaimedBytes: 0 };
  }

  /**
   * Connect to real local or remote MCP server (stdio / http / sse)
   */
  static async connectMcp(config: {
    id: string;
    name: string;
    type: 'stdio' | 'sse' | 'http';
    endpoint: string;
    args?: string[];
    env?: Record<string, string>;
    headers?: Record<string, string>;
  }): Promise<{ success: boolean; message: string; tools: any[] }> {
    try {
      const res = await fetch(`${this.getBaseUrl()}/api/native/mcp/connect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });
      if (res.ok) {
        return await res.json();
      }
      const errData = await res.json().catch(() => ({}));
      return { success: false, message: errData?.error || `HTTP ${res.status}`, tools: [] };
    } catch (e: any) {
      return { success: false, message: e.message || '连接 MCP 服务失败', tools: [] };
    }
  }

  /**
   * Connect to real local stdio MCP process (legacy alias)
   */
  static async connectMcpStdio(config: {
    id: string;
    name: string;
    endpoint: string;
    args?: string[];
    env?: Record<string, string>;
  }): Promise<{ success: boolean; message: string; tools: any[] }> {
    return this.connectMcp({ ...config, type: 'stdio' });
  }

  /**
   * Disconnect an active MCP server
   */
  static async disconnectMcp(serverId: string): Promise<{ success: boolean; message: string }> {
    try {
      const res = await fetch(`${this.getBaseUrl()}/api/native/mcp/disconnect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serverId }),
      });
      if (res.ok) {
        return await res.json();
      }
    } catch (e: any) {
      return { success: false, message: e.message };
    }
    return { success: false, message: '断开 MCP 服务失败' };
  }

  /**
   * Query running MCP servers and registered tools
   */
  static async getMcpStatus(): Promise<Array<{
    id: string;
    name?: string;
    type?: 'stdio' | 'http' | 'sse';
    pid?: number;
    toolsCount: number;
    tools: string[];
    toolDefinitions?: any[];
  }>> {
    try {
      const res = await fetch(`${this.getBaseUrl()}/api/native/mcp/status`);
      if (res.ok) {
        const data = await res.json();
        return Array.isArray(data.servers) ? data.servers : [];
      }
    } catch {
      // ignore when backend offline
    }
    return [];
  }

  /**
   * Call a tool on an active MCP server
   */
  static async callMcpTool(serverId: string, toolName: string, args: Record<string, any>): Promise<any> {
    const res = await fetch(`${this.getBaseUrl()}/api/native/mcp/call`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ serverId, toolName, arguments: args }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.success) {
      return data.result;
    }
    throw new Error(data?.error || data?.message || `MCP Tool Call Error (HTTP ${res.status})`);
  }

  /**
   * Fetch Canvas MCP Server (External Agent -> 应象) runtime info and logs
   */
  static async getCanvasMcpInfo(): Promise<{
    success: boolean;
    enabled: boolean;
    canvasConnected: boolean;
    connectedClients: number;
    activeProjectId: string | null;
    activeProjectName: string | null;
    httpUrl: string;
    sseUrl: string;
    bridgeUrl: string;
    stdioScriptPath: string;
    desktopExecutablePath: string;
    tools: Array<{ name: string; description: string; inputSchema: Record<string, unknown> }>;
    logs: Array<{ id: string; toolName: string; timestamp: number; success: boolean; durationMs: number; summary: string }>;
  } | null> {
    try {
      const res = await fetch(`${this.getBaseUrl()}/api/native/canvas-mcp/info`);
      if (res.ok) {
        return await res.json();
      }
    } catch {
      // ignore
    }
    return null;
  }

  static async setCanvasMcpEnabled(enabled: boolean): Promise<boolean> {
    try {
      const res = await fetch(`${this.getBaseUrl()}/api/native/canvas-mcp/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  /**
   * Call local desktop agent (WorkBuddy / Claude / Codex)
   */
  static async callDesktopAgent(
    params: {
      agentType: 'codebuddy-cli' | 'workbuddy' | 'claude-cli' | 'codex-cli' | 'custom-local';
      bridgeType: 'http-proxy' | 'cli-pipe' | 'acp-stdio';
      endpoint?: string;
      cliCommand?: string;
      messages: { role: string; content: string; imageUrl?: string }[];
      model?: string;
      systemPrompt?: string;
      mcpServers?: Array<{ name: string; command: string; args: string[]; env?: Array<{ name: string; value: string }> }>;
    },
    options?: {
      signal?: AbortSignal;
      onProgress?: (progress: { thinking?: string; content?: string; isThinking?: boolean }) => void;
    }
  ): Promise<{
    success: boolean;
    content: string;
    thinking?: string;
    stopped?: boolean;
    agentName: string;
    suggestedPrompts: string[];
    usage?: MessageUsage;
    error?: string;
  }> {
    if (options?.signal?.aborted) {
      const abortErr = typeof DOMException !== 'undefined'
        ? new DOMException('已终止思考', 'AbortError')
        : Object.assign(new Error('已终止思考'), { name: 'AbortError' });
      throw abortErr;
    }
    let res: Response;
    try {
      res = await fetch(`${this.getBaseUrl()}/api/native/agent/call`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(options?.onProgress ? { Accept: 'application/x-ndjson, application/json' } : {}),
        },
        body: JSON.stringify(params),
        ...(options?.signal ? { signal: options.signal } : {}),
      });
    } catch (fetchErr: any) {
      if (options?.signal?.aborted || fetchErr?.name === 'AbortError') {
        throw fetchErr;
      }
      throw new Error(
        `无法连接到本地原生后端网关 (${fetchErr.message || '网络断开'})。请确认本地服务已启动并在后台运行。`
      );
    }

    if (!res.ok) {
      let errMsg = `本地宿主 Agent 响应异常 (${res.status})`;
      try {
        const errJson = await res.json();
        errMsg = errJson.error || errJson.message || errMsg;
      } catch {}
      throw new Error(errMsg);
    }

    const contentType = res.headers?.get?.('content-type') || '';
    if (contentType.includes('application/x-ndjson') && res.body?.getReader) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let finalResult: any = null;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const line of lines) {
          if (!line.trim()) continue;
          let evt: any;
          try { evt = JSON.parse(line); } catch { continue; }
          if (evt.type === 'progress') {
            options?.onProgress?.({
              thinking: evt.thinking,
              content: evt.content,
              isThinking: evt.isThinking,
            });
          } else if (evt.type === 'result') {
            finalResult = evt.result;
          }
        }
      }
      if (buffer.trim()) {
        try {
          const evt = JSON.parse(buffer.trim());
          if (evt.type === 'result') finalResult = evt.result;
        } catch {}
      }
      if (!finalResult) {
        throw new Error('本地宿主 Agent 未返回有效结果');
      }
      if (!finalResult.success && !finalResult.stopped) {
        throw new Error(finalResult.error || '本地宿主 Agent 处理失败');
      }
      return finalResult;
    }

    const data = await res.json();
    if (!data.success && !data.stopped) {
      throw new Error(data.error || '本地宿主 Agent 处理失败');
    }
    return data;
  }

  /**
   * Test local desktop agent connectivity
   */
  static async testDesktopAgent(params: {
    agentType: string;
    bridgeType: 'http-proxy' | 'cli-pipe' | 'acp-stdio';
    endpoint?: string;
    cliCommand?: string;
  }): Promise<{ ok: boolean; message: string; latencyMs: number }> {
    try {
      const res = await fetch(`${this.getBaseUrl()}/api/native/agent/test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      if (res.ok) {
        return await res.json();
      }
      let errMsg = `本地服务探测返回 HTTP ${res.status}`;
      try {
        const errJson = await res.json();
        errMsg = errJson.message || errJson.error || errMsg;
      } catch {}
      return {
        ok: false,
        message: errMsg,
        latencyMs: 0,
      };
    } catch (err: any) {
      return {
        ok: false,
        message: `无法连接到本地原生后端网关 (${err.message || '网络连接失败'})。请检查后台服务是否已启动。`,
        latencyMs: 0,
      };
    }
  }

  /**
   * List generated physical history images
   */
  static async getHistoryImages(limit = 100): Promise<Array<{ filename: string; absolutePath: string; relativePath: string; url: string; mtime: number; size: number }>> {
    try {
      const res = await fetch(`${this.getBaseUrl()}/api/native/fs/history-images?limit=${limit}`);
      if (res.ok) {
        const data = await res.json();
        return Array.isArray(data.images) ? data.images : [];
      }
    } catch {
      // Output folder access is optional on Web hosts and while the native bridge is offline.
    }
    return [];
  }

  static async deleteHistoryImages(relativePaths: string[]): Promise<{ success: boolean; deletedRelativePaths: string[]; failedRelativePaths: string[] }> {
    try {
      const res = await fetch(`${this.getBaseUrl()}/api/native/fs/history-images`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ relativePaths }),
      });
      if (res.ok) {
        const data = await res.json();
        return {
          success: Boolean(data.success),
          deletedRelativePaths: Array.isArray(data.deletedRelativePaths) ? data.deletedRelativePaths : [],
          failedRelativePaths: Array.isArray(data.failedRelativePaths) ? data.failedRelativePaths : [],
        };
      }
    } catch {
      // Deletion is only available through the same-origin local file gateway.
    }
    return { success: false, deletedRelativePaths: [], failedRelativePaths: relativePaths };
  }
}
