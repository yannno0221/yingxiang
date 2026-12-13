import { spawn, ChildProcess } from 'child_process';
import http from 'node:http';
import https from 'node:https';

export interface McpProcessConfig {
  id: string;
  name: string;
  type: 'stdio' | 'sse' | 'http';
  endpoint: string; // executable path/command or HTTP/SSE URL
  args?: string[];
  env?: Record<string, string>;
  headers?: Record<string, string>;
}

export interface McpTool {
  name: string;
  description?: string;
  inputSchema?: Record<string, any>;
}

interface PendingRpc {
  resolve: (value: any) => void;
  reject: (reason?: any) => void;
  timer: NodeJS.Timeout;
}

interface StdioEntry {
  kind: 'stdio';
  name: string;
  process: ChildProcess;
  buffer: string;
  rpcId: number;
  pending: Map<number, PendingRpc>;
  tools: McpTool[];
}

interface HttpEntry {
  kind: 'http';
  name: string;
  endpoint: string;
  headers: Record<string, string>;
  sessionId?: string;
  rpcId: number;
  tools: McpTool[];
}

interface SseEntry {
  kind: 'sse';
  name: string;
  sseUrl: string;
  postUrl: string;
  headers: Record<string, string>;
  rpcId: number;
  pending: Map<number, PendingRpc>;
  tools: McpTool[];
  req?: http.ClientRequest;
  res?: http.IncomingMessage;
}

type ManagedMcpEntry = StdioEntry | HttpEntry | SseEntry;

const BLOCKED_HTTP_HEADERS = new Set(['host', 'content-length', 'connection', 'transfer-encoding']);

function sanitizeHeaders(headers?: Record<string, string>): Record<string, string> {
  const result: Record<string, string> = {};
  if (!headers || typeof headers !== 'object') return result;
  for (const [key, value] of Object.entries(headers)) {
    const cleanKey = String(key || '').trim();
    if (!cleanKey || BLOCKED_HTTP_HEADERS.has(cleanKey.toLowerCase())) continue;
    if (/[\r\n\0]/.test(cleanKey) || /[\r\n\0]/.test(String(value ?? ''))) {
      throw new Error(`MCP header "${cleanKey}" contains control characters`);
    }
    result[cleanKey] = String(value ?? '');
  }
  return result;
}

function sanitizeEnv(env?: Record<string, string>): Record<string, string> {
  const result: Record<string, string> = {};
  if (!env || typeof env !== 'object') return result;
  for (const [key, value] of Object.entries(env)) {
    const cleanKey = String(key || '').trim();
    if (!cleanKey || !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(cleanKey)) {
      throw new Error(`MCP env variable name "${cleanKey}" is invalid`);
    }
    const cleanVal = String(value ?? '');
    if (/[\0]/.test(cleanVal)) {
      throw new Error(`MCP env variable "${cleanKey}" contains NUL byte`);
    }
    result[cleanKey] = cleanVal;
  }
  return result;
}

function parseHttpUrl(rawUrl: string): URL {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error('MCP endpoint URL is invalid');
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('MCP URL must use http:// or https:// without embedded credentials');
  }
  return url;
}

function extractSseJsonRpc(rawText: string, expectedId?: number): any {
  const blocks = rawText.split(/\r?\n\r?\n/);
  for (const block of blocks) {
    const dataLines = block
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trimStart());
    if (!dataLines.length) continue;
    const joined = dataLines.join('\n').trim();
    if (!joined || joined === '[DONE]') continue;
    try {
      const parsed = JSON.parse(joined);
      if (expectedId === undefined || parsed?.id === expectedId || parsed?.error || parsed?.result !== undefined) {
        return parsed;
      }
    } catch {
      // skip non-json SSE data
    }
  }
  return null;
}

function httpRequestJson(
  urlStr: string,
  method: string,
  headers: Record<string, string>,
  body?: string,
  timeoutMs = 15000
): Promise<{ status: number; headers: http.IncomingHttpHeaders; rawBody: string }> {
  const url = parseHttpUrl(urlStr);
  const transport = url.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const reqHeaders: Record<string, string> = {
      ...headers,
    };
    if (body !== undefined) {
      reqHeaders['Content-Type'] = reqHeaders['Content-Type'] || 'application/json';
      reqHeaders['Content-Length'] = String(Buffer.byteLength(body, 'utf8'));
    }
    const req = transport.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || undefined,
        path: url.pathname + url.search,
        method,
        headers: reqHeaders,
        timeout: timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        res.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > 16 * 1024 * 1024) {
            req.destroy(new Error('MCP HTTP response exceeded 16 MiB'));
            return;
          }
          chunks.push(Buffer.from(chunk));
        });
        res.on('end', () => {
          resolve({
            status: res.statusCode || 500,
            headers: res.headers,
            rawBody: Buffer.concat(chunks).toString('utf8'),
          });
        });
      }
    );
    req.on('timeout', () => req.destroy(new Error('MCP HTTP request timed out')));
    req.on('error', reject);
    if (body !== undefined) req.write(body, 'utf8');
    req.end();
  });
}

export function validateMcpProcessConfig(config: McpProcessConfig): void {
  if (!config || typeof config.id !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(config.id)) {
    throw new Error('MCP server id is invalid');
  }
  if (!['stdio', 'sse', 'http'].includes(config.type)) {
    throw new Error('Unsupported MCP transport type');
  }
  if (typeof config.endpoint !== 'string' || !config.endpoint.trim()) {
    throw new Error('MCP executable or endpoint URL is required');
  }
  if (config.type === 'stdio') {
    const args = config.args || [];
    if (!Array.isArray(args) || args.some((arg) => typeof arg !== 'string' || arg.length > 4096)) {
      throw new Error('MCP arguments are invalid');
    }
    if (/[\r\n\0]/.test(config.endpoint) || args.some((arg) => /[\r\n\0]/.test(arg))) {
      throw new Error('MCP executable or arguments contain control characters');
    }
    const needsWindowsShell = process.platform === 'win32' && !/\.(?:exe|com)$/i.test(config.endpoint);
    if (needsWindowsShell && /[&|<>^%!;()]/.test([config.endpoint, ...args].join(' '))) {
      throw new Error('MCP shell command contains unsupported operators');
    }
    sanitizeEnv(config.env);
  } else {
    parseHttpUrl(config.endpoint.trim());
    sanitizeHeaders(config.headers);
  }
}

export class McpProcessManager {
  private static entries: Map<string, ManagedMcpEntry> = new Map();

  /**
   * Connect to any MCP server (stdio / http / sse)
   */
  static async connect(
    config: McpProcessConfig
  ): Promise<{ success: boolean; message: string; tools: McpTool[] }> {
    try {
      validateMcpProcessConfig(config);
    } catch (error) {
      return { success: false, message: error instanceof Error ? error.message : String(error), tools: [] };
    }

    if (config.type === 'http') {
      return this.connectStreamableHttp(config);
    }
    if (config.type === 'sse') {
      return this.connectSse(config);
    }
    return this.connectStdio(config);
  }

  /**
   * Connect to / Spawn a real MCP stdio process
   */
  static async connectStdio(config: McpProcessConfig): Promise<{ success: boolean; message: string; tools: McpTool[] }> {
    try {
      validateMcpProcessConfig({ ...config, type: 'stdio' });
    } catch (error) {
      return { success: false, message: error instanceof Error ? error.message : String(error), tools: [] };
    }

    const existing = this.entries.get(config.id);
    if (existing && existing.kind === 'stdio') {
      return { success: true, message: `已连接运行中的 MCP 服务: ${config.name}`, tools: existing.tools };
    }
    if (existing) {
      this.kill(config.id);
    }

    try {
      const command = config.endpoint.trim();
      const args = config.args || [];
      const extraEnv = sanitizeEnv(config.env);

      const child = spawn(command, args, {
        stdio: ['pipe', 'pipe', 'pipe'],
        shell: process.platform === 'win32' && !/\.(?:exe|com)$/i.test(command),
        windowsHide: true,
        env: { ...process.env, ...extraEnv },
      });

      const entry: StdioEntry = {
        kind: 'stdio',
        name: config.name,
        process: child,
        buffer: '',
        rpcId: 1,
        pending: new Map<number, PendingRpc>(),
        tools: [],
      };

      this.entries.set(config.id, entry);

      child.stdout.on('data', (chunk: Buffer) => {
        entry.buffer += chunk.toString('utf8');
        if (entry.buffer.length > 4 * 1024 * 1024) {
          console.error(`[MCP ${config.name}] Output buffer exceeded 4 MiB; terminating process`);
          this.kill(config.id);
          return;
        }
        const lines = entry.buffer.split('\n');
        entry.buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          try {
            const msg = JSON.parse(trimmed);
            if (msg.id !== undefined && entry.pending.has(msg.id)) {
              const p = entry.pending.get(msg.id)!;
              clearTimeout(p.timer);
              entry.pending.delete(msg.id);
              if (msg.error) {
                p.reject(new Error(msg.error.message || 'MCP RPC Error'));
              } else {
                p.resolve(msg.result);
              }
            }
          } catch {
            // non-json output
          }
        }
      });

      child.stderr.on('data', (errChunk: Buffer) => {
        console.warn(`[MCP ${config.name} STDERR]`, errChunk.toString('utf8'));
      });

      const rejectPending = (error: Error) => {
        for (const pending of entry.pending.values()) {
          clearTimeout(pending.timer);
          pending.reject(error);
        }
        entry.pending.clear();
      };
      child.on('exit', (code) => {
        console.info(`[MCP ${config.name}] Exited with code ${code}`);
        rejectPending(new Error(`MCP process exited with code ${code}`));
        if (this.entries.get(config.id) === entry) {
          this.entries.delete(config.id);
        }
      });
      child.on('error', (error) => rejectPending(error));

      await this.sendRpc(config.id, 'initialize', {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        clientInfo: { name: 'Yingxiang-Canvas', version: '1.8.1' },
      });

      if (child.stdin && !child.stdin.destroyed) {
        child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
      }

      const listRes = await this.sendRpc(config.id, 'tools/list', {});
      const tools = (listRes?.tools as McpTool[]) || [];
      entry.tools = tools;

      return {
        success: true,
        message: `MCP 子进程启动成功 (${config.name})，共注册 ${tools.length} 个工具`,
        tools,
      };
    } catch (err: any) {
      this.kill(config.id);
      return {
        success: false,
        message: `启动 MCP 进程失败 [${config.endpoint}]: ${err.message}`,
        tools: [],
      };
    }
  }

  /**
   * Connect to a Streamable HTTP MCP server
   */
  static async connectStreamableHttp(
    config: McpProcessConfig
  ): Promise<{ success: boolean; message: string; tools: McpTool[] }> {
    const existing = this.entries.get(config.id);
    if (existing) this.kill(config.id);

    try {
      const endpoint = config.endpoint.trim();
      const headers = sanitizeHeaders(config.headers);
      const entry: HttpEntry = {
        kind: 'http',
        name: config.name,
        endpoint,
        headers,
        rpcId: 1,
        tools: [],
      };
      this.entries.set(config.id, entry);

      await this.sendHttpRpc(entry, 'initialize', {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        clientInfo: { name: 'Yingxiang-Canvas', version: '1.8.1' },
      });

      // Best-effort initialized notification
      await httpRequestJson(
        entry.endpoint,
        'POST',
        {
          ...entry.headers,
          Accept: 'application/json, text/event-stream',
          ...(entry.sessionId ? { 'Mcp-Session-Id': entry.sessionId } : {}),
        },
        JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
        5000
      ).catch(() => {});

      const listRes = await this.sendHttpRpc(entry, 'tools/list', {});
      const tools = (listRes?.tools as McpTool[]) || [];
      entry.tools = tools;

      return {
        success: true,
        message: `已连接 Streamable HTTP MCP (${config.name})，共注册 ${tools.length} 个工具`,
        tools,
      };
    } catch (err: any) {
      this.kill(config.id);
      return {
        success: false,
        message: `连接 HTTP MCP 失败 [${config.endpoint}]: ${err.message}`,
        tools: [],
      };
    }
  }

  /**
   * Connect to an SSE MCP server (GET /sse -> endpoint event -> POST JSON-RPC)
   */
  static async connectSse(
    config: McpProcessConfig
  ): Promise<{ success: boolean; message: string; tools: McpTool[] }> {
    const existing = this.entries.get(config.id);
    if (existing) this.kill(config.id);

    const sseUrl = config.endpoint.trim();
    const headers = sanitizeHeaders(config.headers);
    const parsedUrl = parseHttpUrl(sseUrl);
    const transport = parsedUrl.protocol === 'https:' ? https : http;

    const entry: SseEntry = {
      kind: 'sse',
      name: config.name,
      sseUrl,
      postUrl: '',
      headers,
      rpcId: 1,
      pending: new Map(),
      tools: [],
    };
    this.entries.set(config.id, entry);

    try {
      const endpointReady = new Promise<string>((resolve, reject) => {
        const timeout = setTimeout(() => {
          reject(new Error('等待 SSE endpoint 事件超时'));
        }, 8000);

        const req = transport.request(
          {
            protocol: parsedUrl.protocol,
            hostname: parsedUrl.hostname,
            port: parsedUrl.port || undefined,
            path: parsedUrl.pathname + parsedUrl.search,
            method: 'GET',
            headers: {
              ...headers,
              Accept: 'text/event-stream',
            },
          },
          (res) => {
            entry.res = res;
            if ((res.statusCode || 500) >= 400) {
              clearTimeout(timeout);
              reject(new Error(`SSE 端点返回 HTTP ${res.statusCode}`));
              return;
            }

            let sseBuffer = '';
            res.on('data', (chunk: Buffer) => {
              sseBuffer += chunk.toString('utf8');
              if (sseBuffer.length > 4 * 1024 * 1024) {
                this.kill(config.id);
                return;
              }
              const events = sseBuffer.split(/\r?\n\r?\n/);
              sseBuffer = events.pop() || '';
              for (const rawEvent of events) {
                const lines = rawEvent.split(/\r?\n/);
                let eventType = 'message';
                const dataParts: string[] = [];
                for (const line of lines) {
                  if (line.startsWith('event:')) eventType = line.slice(6).trim();
                  else if (line.startsWith('data:')) dataParts.push(line.slice(5).trimStart());
                }
                const dataStr = dataParts.join('\n').trim();
                if (!dataStr) continue;

                if (eventType === 'endpoint') {
                  try {
                    const resolvedPostUrl = new URL(dataStr, sseUrl).toString();
                    parseHttpUrl(resolvedPostUrl);
                    entry.postUrl = resolvedPostUrl;
                    clearTimeout(timeout);
                    resolve(resolvedPostUrl);
                  } catch (err) {
                    clearTimeout(timeout);
                    reject(err);
                  }
                  continue;
                }

                if (eventType === 'message') {
                  try {
                    const msg = JSON.parse(dataStr);
                    if (msg.id !== undefined && entry.pending.has(msg.id)) {
                      const p = entry.pending.get(msg.id)!;
                      clearTimeout(p.timer);
                      entry.pending.delete(msg.id);
                      if (msg.error) p.reject(new Error(msg.error.message || 'MCP SSE RPC Error'));
                      else p.resolve(msg.result);
                    }
                  } catch {
                    // ignore non-json SSE messages
                  }
                }
              }
            });

            res.on('close', () => {
              clearTimeout(timeout);
              for (const p of entry.pending.values()) {
                clearTimeout(p.timer);
                p.reject(new Error('MCP SSE stream closed'));
              }
              entry.pending.clear();
              if (this.entries.get(config.id) === entry) {
                this.entries.delete(config.id);
              }
            });
          }
        );

        entry.req = req;
        req.on('error', (err) => {
          clearTimeout(timeout);
          reject(err);
        });
        req.end();
      });

      await endpointReady;

      await this.sendSseRpc(entry, 'initialize', {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        clientInfo: { name: 'Yingxiang-Canvas', version: '1.8.1' },
      });

      await httpRequestJson(
        entry.postUrl,
        'POST',
        entry.headers,
        JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
        5000
      ).catch(() => {});

      const listRes = await this.sendSseRpc(entry, 'tools/list', {});
      const tools = (listRes?.tools as McpTool[]) || [];
      entry.tools = tools;

      return {
        success: true,
        message: `已连接 SSE MCP (${config.name})，共注册 ${tools.length} 个工具`,
        tools,
      };
    } catch (err: any) {
      this.kill(config.id);
      return {
        success: false,
        message: `连接 SSE MCP 失败 [${config.endpoint}]: ${err.message}`,
        tools: [],
      };
    }
  }

  private static async sendHttpRpc(
    entry: HttpEntry,
    method: string,
    params: any,
    timeoutMs = 15000
  ): Promise<any> {
    const id = entry.rpcId++;
    const payload = JSON.stringify({ jsonrpc: '2.0', id, method, params });
    const response = await httpRequestJson(
      entry.endpoint,
      'POST',
      {
        ...entry.headers,
        Accept: 'application/json, text/event-stream',
        ...(entry.sessionId ? { 'Mcp-Session-Id': entry.sessionId } : {}),
      },
      payload,
      timeoutMs
    );

    const sessionHeader = response.headers['mcp-session-id'];
    if (typeof sessionHeader === 'string' && sessionHeader.trim()) {
      entry.sessionId = sessionHeader.trim();
    }

    if (response.status >= 400) {
      throw new Error(`HTTP ${response.status}: ${response.rawBody.slice(0, 300)}`);
    }

    const contentType = String(response.headers['content-type'] || '').toLowerCase();
    let msg: any = null;
    if (contentType.includes('text/event-stream')) {
      msg = extractSseJsonRpc(response.rawBody, id);
    } else if (response.rawBody.trim()) {
      try {
        msg = JSON.parse(response.rawBody);
      } catch {
        msg = extractSseJsonRpc(response.rawBody, id);
      }
    }

    if (!msg) {
      throw new Error(`MCP HTTP 响应未包含有效的 JSON-RPC 结果 (${method})`);
    }
    if (msg.error) {
      throw new Error(msg.error.message || 'MCP HTTP RPC Error');
    }
    return msg.result;
  }

  private static async sendSseRpc(
    entry: SseEntry,
    method: string,
    params: any,
    timeoutMs = 15000
  ): Promise<any> {
    if (!entry.postUrl) throw new Error('MCP SSE endpoint 尚未建立');
    const id = entry.rpcId++;
    const payload = JSON.stringify({ jsonrpc: '2.0', id, method, params });

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        entry.pending.delete(id);
        reject(new Error(`MCP SSE RPC 超时 (${method})`));
      }, timeoutMs);

      entry.pending.set(id, { resolve, reject, timer });

      httpRequestJson(entry.postUrl, 'POST', entry.headers, payload, timeoutMs)
        .then((res) => {
          if (res.status >= 400) {
            if (entry.pending.has(id)) {
              clearTimeout(timer);
              entry.pending.delete(id);
              reject(new Error(`MCP SSE POST HTTP ${res.status}: ${res.rawBody.slice(0, 200)}`));
            }
            return;
          }
          // Some SSE servers return JSON directly in POST 200 response instead of pushing via SSE stream
          if (res.rawBody.trim()) {
            try {
              const parsed = JSON.parse(res.rawBody);
              if (parsed && (parsed.result !== undefined || parsed.error) && entry.pending.has(id)) {
                clearTimeout(timer);
                entry.pending.delete(id);
                if (parsed.error) reject(new Error(parsed.error.message || 'MCP SSE RPC Error'));
                else resolve(parsed.result);
              }
            } catch {
              // Result will arrive via SSE stream
            }
          }
        })
        .catch((err) => {
          if (entry.pending.has(id)) {
            clearTimeout(timer);
            entry.pending.delete(id);
            reject(err);
          }
        });
    });
  }

  /**
   * Send JSON-RPC call to a running process or remote MCP session
   */
  static async sendRpc(configId: string, method: string, params: any, timeoutMs = 15000): Promise<any> {
    const entry = this.entries.get(configId);
    if (!entry) throw new Error(`MCP 服务 [${configId}] 未连接`);

    if (entry.kind === 'http') {
      return this.sendHttpRpc(entry, method, params, timeoutMs);
    }
    if (entry.kind === 'sse') {
      return this.sendSseRpc(entry, method, params, timeoutMs);
    }

    const id = entry.rpcId++;
    const payload = JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n';

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        entry.pending.delete(id);
        reject(new Error(`MCP RPC 超时 (${method})`));
      }, timeoutMs);

      entry.pending.set(id, { resolve, reject, timer });
      if (entry.process.stdin && !entry.process.stdin.destroyed) {
        entry.process.stdin.write(payload);
      } else {
        clearTimeout(timer);
        entry.pending.delete(id);
        reject(new Error('MCP 进程标准输入流不可用'));
      }
    });
  }

  /**
   * Call a specific tool on an MCP server
   */
  static async callTool(configId: string, toolName: string, args: Record<string, any>): Promise<any> {
    return this.sendRpc(
      configId,
      'tools/call',
      {
        name: toolName,
        arguments: args,
      },
      30000
    );
  }

  /**
   * Disconnect / Terminate a running MCP entry
   */
  static disconnect(configId: string): { success: boolean; message: string } {
    const had = this.entries.has(configId);
    this.kill(configId);
    return {
      success: true,
      message: had ? `已断开 MCP 服务 [${configId}]` : `MCP 服务 [${configId}] 未处于连接状态`,
    };
  }

  static kill(configId: string) {
    const entry = this.entries.get(configId);
    if (!entry) return;
    if (entry.kind === 'stdio') {
      for (const p of entry.pending.values()) {
        clearTimeout(p.timer);
        p.reject(new Error('MCP process disconnected'));
      }
      entry.pending.clear();
      try {
        entry.process.kill();
      } catch {
        // ignore
      }
    } else if (entry.kind === 'sse') {
      for (const p of entry.pending.values()) {
        clearTimeout(p.timer);
        p.reject(new Error('MCP SSE disconnected'));
      }
      entry.pending.clear();
      try {
        entry.res?.destroy();
        entry.req?.destroy();
      } catch {
        // ignore
      }
    }
    this.entries.delete(configId);
  }

  /**
   * List all running MCP servers and their tools
   */
  static getRunningStatus(): Array<{
    id: string;
    name: string;
    type: 'stdio' | 'http' | 'sse';
    pid?: number;
    toolsCount: number;
    tools: string[];
    toolDefinitions: McpTool[];
  }> {
    const list: Array<{
      id: string;
      name: string;
      type: 'stdio' | 'http' | 'sse';
      pid?: number;
      toolsCount: number;
      tools: string[];
      toolDefinitions: McpTool[];
    }> = [];
    for (const [id, entry] of this.entries.entries()) {
      list.push({
        id,
        name: entry.name,
        type: entry.kind,
        pid: entry.kind === 'stdio' ? entry.process.pid : undefined,
        toolsCount: entry.tools.length,
        tools: entry.tools.map((t) => t.name),
        toolDefinitions: entry.tools,
      });
    }
    return list;
  }
}
