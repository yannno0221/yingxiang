import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { IncomingMessage, ServerResponse } from 'node:http';
import { Duplex } from 'node:stream';
import { CANVAS_MCP_TOOLS } from './canvasMcpTools';
import { isLocalRequest } from '../../server/requestSecurity.js';

interface BridgeClient {
  id: string;
  socket: Duplex;
  connectedAt: number;
  activeProjectId?: string;
  activeProjectName?: string;
}

interface PendingBridgeCall {
  resolve: (value: any) => void;
  reject: (reason?: any) => void;
  timer: NodeJS.Timeout;
}

interface SseSession {
  id: string;
  res: ServerResponse;
  createdAt: number;
}

export interface CanvasMcpCallLog {
  id: string;
  toolName: string;
  timestamp: number;
  success: boolean;
  durationMs: number;
  summary: string;
}

export interface CanvasMcpRuntimeConfig {
  enabled: boolean;
  bridgeUrl?: string;
  stdioScriptPath?: string;
  desktopExecutablePath?: string;
}

const MAX_FRAME_BYTES = 16 * 1024 * 1024;
const MAX_LOGS = 40;
const SUPPORTED_PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];

function isLoopbackMcpRequest(req: IncomingMessage): boolean {
  if (isLocalRequest(req)) return true;
  const remote = String(req.socket?.remoteAddress || '').toLowerCase().replace(/^\[|\]$/g, '');
  const isLocalIp = remote === '::1' || remote.startsWith('127.') || remote.startsWith('::ffff:127.');
  if (!isLocalIp) return false;
  if (!req.headers.origin) return true;
  try {
    const origin = new URL(req.headers.origin);
    const host = origin.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    return ['localhost', '127.0.0.1', '::1'].includes(host) && ['http:', 'https:'].includes(origin.protocol);
  } catch {
    return false;
  }
}

function negotiateProtocolVersion(requested?: unknown): string {
  const ver = typeof requested === 'string' ? requested.trim() : '';
  return SUPPORTED_PROTOCOL_VERSIONS.includes(ver) ? ver : '2024-11-05';
}

/**
 * Hub managing:
 * 1) The live WebSocket connection from the Renderer canvas UI (/api/native/canvas-bridge/ws)
 * 2) Standard MCP Streamable HTTP (/api/mcp) & Classic SSE (/api/mcp/sse + /api/mcp/messages)
 *    so external Agents can directly control the 应象 canvas.
 */
export class CanvasMcpBridgeService {
  private static clients: Map<string, BridgeClient> = new Map();
  private static pendingCalls: Map<string, PendingBridgeCall> = new Map();
  private static sseSessions: Map<string, SseSession> = new Map();
  private static callLogs: CanvasMcpCallLog[] = [];
  private static enabled = true;
  private static serverMeta: {
    bridgeUrl?: string;
    stdioScriptPath?: string;
    desktopExecutablePath?: string;
    appVersion?: string;
  } = {};

  static configureRuntime(meta: {
    bridgeUrl?: string;
    stdioScriptPath?: string;
    desktopExecutablePath?: string;
    appVersion?: string;
  }) {
    this.serverMeta = { ...this.serverMeta, ...meta };
  }

  static setEnabled(enabled: boolean) {
    this.enabled = Boolean(enabled);
  }

  static isEnabled(): boolean {
    return this.enabled;
  }

  static getStatus(originHint?: string) {
    const latestClient = this.getActiveClient();
    const baseUrl = this.serverMeta.bridgeUrl || originHint || 'http://127.0.0.1:17351';
    return {
      enabled: this.enabled,
      canvasConnected: Boolean(latestClient),
      connectedClients: this.clients.size,
      activeProjectId: latestClient?.activeProjectId || null,
      activeProjectName: latestClient?.activeProjectName || null,
      httpUrl: `${baseUrl.replace(/\/+$/, '')}/api/mcp`,
      sseUrl: `${baseUrl.replace(/\/+$/, '')}/api/mcp/sse`,
      bridgeUrl: baseUrl.replace(/\/+$/, ''),
      stdioScriptPath: this.resolveDefaultStdioScriptPath(),
      desktopExecutablePath: this.serverMeta.desktopExecutablePath || '',
      tools: CANVAS_MCP_TOOLS,
      logs: [...this.callLogs],
    };
  }

  private static resolveDefaultStdioScriptPath(): string {
    if (this.serverMeta.stdioScriptPath) return this.serverMeta.stdioScriptPath;
    const candidate = path.resolve(process.cwd(), 'desktop-build', 'canvas-mcp-server.cjs');
    if (fs.existsSync(candidate)) return candidate;
    return path.join(os.homedir(), 'AppData', 'Roaming', 'AI Infinite Canvas', 'bin', 'canvas-mcp-server.cjs');
  }

  private static getActiveClient(): BridgeClient | null {
    let latest: BridgeClient | null = null;
    for (const client of this.clients.values()) {
      if (!client.socket.destroyed && client.socket.writable) {
        if (!latest || client.connectedAt >= latest.connectedAt) {
          latest = client;
        }
      }
    }
    return latest;
  }

  private static pushLog(entry: CanvasMcpCallLog) {
    this.callLogs.unshift(entry);
    if (this.callLogs.length > MAX_LOGS) {
      this.callLogs.length = MAX_LOGS;
    }
  }

  /**
   * Handle WebSocket upgrade from Renderer canvas bridge
   */
  static handleBridgeUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer) {
    const key = req.headers['sec-websocket-key'];
    if (!key) {
      socket.destroy();
      return;
    }

    const acceptValue = crypto
      .createHash('sha1')
      .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
      .digest('base64');

    socket.write(
      [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${acceptValue}`,
        '\r\n',
      ].join('\r\n')
    );

    const clientId = `canvas-bridge-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const client: BridgeClient = {
      id: clientId,
      socket,
      connectedAt: Date.now(),
    };
    this.clients.set(clientId, client);

    let buffer = Buffer.from(head || Buffer.alloc(0));

    const cleanup = () => {
      this.clients.delete(clientId);
    };

    socket.on('data', (chunk: Buffer) => {
      buffer = Buffer.concat([buffer, chunk]);
      while (buffer.length >= 2) {
        const firstByte = buffer[0];
        const secondByte = buffer[1];
        const opcode = firstByte & 0x0f;
        const isMasked = Boolean(secondByte & 0x80);
        if (!isMasked) {
          cleanup();
          socket.destroy();
          return;
        }

        let payloadLength = secondByte & 0x7f;
        let offset = 2;
        if (payloadLength === 126) {
          if (buffer.length < 4) break;
          payloadLength = buffer.readUInt16BE(2);
          offset = 4;
        } else if (payloadLength === 127) {
          if (buffer.length < 10) break;
          const large = buffer.readBigUInt64BE(2);
          if (large > BigInt(MAX_FRAME_BYTES)) {
            cleanup();
            socket.destroy();
            return;
          }
          payloadLength = Number(large);
          offset = 10;
        }

        if (payloadLength > MAX_FRAME_BYTES) {
          cleanup();
          socket.destroy();
          return;
        }

        if (buffer.length < offset + 4) break;
        const maskingKey = buffer.subarray(offset, offset + 4);
        offset += 4;

        if (buffer.length < offset + payloadLength) break;
        const payload = buffer.subarray(offset, offset + payloadLength);
        buffer = buffer.subarray(offset + payloadLength);

        for (let i = 0; i < payload.length; i++) {
          payload[i] ^= maskingKey[i % 4];
        }

        if (opcode === 0x08) {
          cleanup();
          socket.end();
          return;
        }
        if (opcode === 0x09) {
          this.sendWsFrame(socket, 0x0a, payload);
          continue;
        }
        if (opcode === 0x01) {
          try {
            const msg = JSON.parse(payload.toString('utf8'));
            this.handleClientMessage(client, msg);
          } catch {
            // ignore malformed JSON
          }
        }
      }
    });

    socket.on('close', cleanup);
    socket.on('error', cleanup);
    if (head && head.length > 0) socket.emit('data', Buffer.alloc(0));
  }

  private static handleClientMessage(client: BridgeClient, msg: any) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'hello' || msg.type === 'state_sync') {
      client.activeProjectId = typeof msg.activeProjectId === 'string' ? msg.activeProjectId : undefined;
      client.activeProjectName = typeof msg.activeProjectName === 'string' ? msg.activeProjectName : undefined;
      return;
    }

    if (msg.type === 'tool_result' && typeof msg.requestId === 'string') {
      const pending = this.pendingCalls.get(msg.requestId);
      if (!pending) return;
      clearTimeout(pending.timer);
      this.pendingCalls.delete(msg.requestId);
      if (msg.ok) {
        pending.resolve(msg.result);
      } else {
        pending.reject(new Error(msg.error || 'Canvas tool execution failed'));
      }
    }
  }

  private static sendWsFrame(socket: Duplex, opcode: number, payload: Buffer) {
    if (socket.destroyed || !socket.writable) return;
    const length = payload.length;
    let header: Buffer;
    if (length < 126) {
      header = Buffer.alloc(2);
      header[0] = 0x80 | (opcode & 0x0f);
      header[1] = length;
    } else if (length <= 0xffff) {
      header = Buffer.alloc(4);
      header[0] = 0x80 | (opcode & 0x0f);
      header[1] = 126;
      header.writeUInt16BE(length, 2);
    } else {
      header = Buffer.alloc(10);
      header[0] = 0x80 | (opcode & 0x0f);
      header[1] = 127;
      header.writeBigUInt64BE(BigInt(length), 2);
    }
    try {
      socket.write(Buffer.concat([header, payload]));
    } catch {
      // ignore socket errors
    }
  }

  /**
   * Execute a Canvas MCP tool by dispatching it over the live WebSocket bridge
   * to the open 应象 Renderer instance.
   */
  static async callCanvasTool(
    toolName: string,
    args: Record<string, any> = {},
    timeoutMs = 120000
  ): Promise<{ content: Array<{ type: 'text'; text: string }>; isError?: boolean }> {
    const startedAt = Date.now();

    if (!this.enabled) {
      const message = '外部 Agent 画布 MCP 接入已在应象设置中暂停。请在「应象 -> MCP 管理」中开启后再试。';
      this.pushLog({
        id: `log-${startedAt}`,
        toolName,
        timestamp: startedAt,
        success: false,
        durationMs: Date.now() - startedAt,
        summary: message,
      });
      return { content: [{ type: 'text', text: message }], isError: true };
    }

    const toolExists = CANVAS_MCP_TOOLS.some((t) => t.name === toolName);
    if (!toolExists) {
      return {
        content: [{ type: 'text', text: `未知的画布 MCP 工具: ${toolName}` }],
        isError: true,
      };
    }

    const client = this.getActiveClient();
    if (!client) {
      const message = '应象画布前端窗口当前未连接。请先打开应象桌面端（或本机工作台页面）后再调用画布工具。';
      this.pushLog({
        id: `log-${startedAt}`,
        toolName,
        timestamp: startedAt,
        success: false,
        durationMs: Date.now() - startedAt,
        summary: message,
      });
      return { content: [{ type: 'text', text: message }], isError: true };
    }

    const requestId = `rpc-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    const isLongTool =
      toolName === 'canvas_trigger_generation' ||
      toolName === 'canvas_create_image_node' ||
      toolName === 'canvas_create_text_node' ||
      toolName === 'canvas_image_pipeline' ||
      toolName === 'canvas_expand_prompt_matrix' ||
      toolName === 'canvas_frame_manage' ||
      toolName === 'app_assistant_and_ui';
    const effectiveTimeout =
      typeof args?.timeoutMs === 'number'
        ? Math.max(5000, Math.min(300000, args.timeoutMs + 5000))
        : isLongTool
        ? 180000
        : timeoutMs;

    try {
      const result = await new Promise<any>((resolve, reject) => {
        const timer = setTimeout(() => {
          this.pendingCalls.delete(requestId);
          reject(new Error(`画布工具调用超时 (${toolName})`));
        }, effectiveTimeout);

        this.pendingCalls.set(requestId, { resolve, reject, timer });

        const payload = Buffer.from(
          JSON.stringify({
            type: 'tool_call',
            requestId,
            toolName,
            args: args || {},
          }),
          'utf8'
        );
        this.sendWsFrame(client.socket, 0x01, payload);
      });

      const durationMs = Date.now() - startedAt;
      const text = typeof result === 'string' ? result : JSON.stringify(result, null, 2);
      this.pushLog({
        id: requestId,
        toolName,
        timestamp: startedAt,
        success: true,
        durationMs,
        summary: text.slice(0, 140),
      });
      return {
        content: [{ type: 'text', text }],
      };
    } catch (error) {
      const durationMs = Date.now() - startedAt;
      const message = error instanceof Error ? error.message : String(error);
      this.pushLog({
        id: requestId,
        toolName,
        timestamp: startedAt,
        success: false,
        durationMs,
        summary: message.slice(0, 140),
      });
      return {
        content: [{ type: 'text', text: message }],
        isError: true,
      };
    }
  }

  /**
   * Process a standard MCP JSON-RPC 2.0 request and return a JSON-RPC response (or null for notifications)
   */
  static async handleMcpJsonRpc(rpc: any): Promise<any | null> {
    if (!rpc || typeof rpc !== 'object') {
      return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid JSON-RPC request' } };
    }
    const id = rpc.id ?? null;
    const method = rpc.method;

    if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
      return null;
    }

    if (method === 'initialize') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: negotiateProtocolVersion(rpc.params?.protocolVersion),
          capabilities: { tools: { listChanged: false } },
          serverInfo: {
            name: 'yingxiang-canvas',
            version: this.serverMeta.appVersion || '1.8.2',
          },
          instructions:
            'You are connected to 应象 (Yingxiang) AI Infinite Canvas Workbench with unrestricted full-control MCP access over projects, canvas nodes, edges, generation/editing pipelines, frames, prompt matrices, macros, local assets, settings, model providers, and the built-in assistant.',
        },
      };
    }

    if (method === 'ping') {
      return { jsonrpc: '2.0', id, result: {} };
    }

    if (method === 'tools/list') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          tools: CANVAS_MCP_TOOLS,
        },
      };
    }

    if (method === 'tools/call') {
      const toolName = String(rpc.params?.name || '');
      const args = (rpc.params?.arguments && typeof rpc.params.arguments === 'object') ? rpc.params.arguments : {};
      const result = await this.callCanvasTool(toolName, args);
      return {
        jsonrpc: '2.0',
        id,
        result,
      };
    }

    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${String(method)}` },
    };
  }

  /**
   * Handle HTTP MCP endpoints:
   * - POST /api/mcp           (Streamable HTTP MCP)
   * - GET  /api/mcp/sse       (Classic SSE MCP)
   * - POST /api/mcp/messages  (Classic SSE message POST)
   */
  static async handleHttpRequest(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    const rawUrl = req.url || '';
    const pathname = rawUrl.split('?')[0];
    if (pathname !== '/api/mcp' && pathname !== '/api/mcp/sse' && pathname !== '/api/mcp/messages') {
      return false;
    }

    if (!isLoopbackMcpRequest(req)) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Canvas MCP endpoint accepts local loopback clients only' }));
      return true;
    }

    const reqOrigin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
    const corsHeaders: Record<string, string> = reqOrigin
      ? {
          'Access-Control-Allow-Origin': reqOrigin,
          'Access-Control-Expose-Headers': 'Mcp-Session-Id',
          Vary: 'Origin',
        }
      : {
          'Access-Control-Expose-Headers': 'Mcp-Session-Id',
        };

    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        ...corsHeaders,
        'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Mcp-Session-Id, Accept',
      });
      res.end();
      return true;
    }

    // Classic SSE stream endpoint
    if (pathname === '/api/mcp/sse' && req.method === 'GET') {
      const sessionId = `mcp-sse-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      res.writeHead(200, {
        ...corsHeaders,
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      });
      this.sseSessions.set(sessionId, { id: sessionId, res, createdAt: Date.now() });
      res.write(`event: endpoint\ndata: /api/mcp/messages?sessionId=${encodeURIComponent(sessionId)}\n\n`);

      const keepAlive = setInterval(() => {
        if (!res.writableEnded) {
          res.write(': keepalive\n\n');
        }
      }, 25000);

      req.on('close', () => {
        clearInterval(keepAlive);
        this.sseSessions.delete(sessionId);
      });
      return true;
    }

    // Read JSON body
    const readJsonBody = async () => {
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 8 * 1024 * 1024) throw Object.assign(new Error('Request too large'), { statusCode: 413 });
        chunks.push(Buffer.from(chunk));
      }
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      return raw ? JSON.parse(raw) : null;
    };

    // Classic SSE message POST endpoint
    if (pathname === '/api/mcp/messages' && req.method === 'POST') {
      const searchParams = new URL(rawUrl, 'http://localhost').searchParams;
      const sessionId = searchParams.get('sessionId') || '';
      const session = this.sseSessions.get(sessionId);
      if (!session || session.res.writableEnded) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'SSE session not found or closed' }));
        return true;
      }

      try {
        const rpc = await readJsonBody();
        const response = await this.handleMcpJsonRpc(rpc);
        if (response) {
          session.res.write(`event: message\ndata: ${JSON.stringify(response)}\n\n`);
        }
        res.writeHead(202, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ accepted: true }));
      } catch (err: any) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err?.message || 'Invalid JSON' }));
      }
      return true;
    }

    // Streamable HTTP MCP endpoint (/api/mcp)
    if (pathname === '/api/mcp' && req.method === 'POST') {
      try {
        const payload = await readJsonBody();
        const incomingSessionId = typeof req.headers['mcp-session-id'] === 'string' ? req.headers['mcp-session-id'] : '';
        const sessionId = incomingSessionId || `mcp-http-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

        if (Array.isArray(payload)) {
          const responses = (await Promise.all(payload.map((item) => this.handleMcpJsonRpc(item)))).filter(Boolean);
          if (responses.length === 0) {
            res.writeHead(202, { ...corsHeaders, 'Mcp-Session-Id': sessionId });
            res.end();
            return true;
          }
          res.writeHead(200, {
            ...corsHeaders,
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            'Mcp-Session-Id': sessionId,
          });
          res.end(JSON.stringify(responses));
          return true;
        }

        const response = await this.handleMcpJsonRpc(payload);
        if (!response) {
          res.writeHead(202, { ...corsHeaders, 'Mcp-Session-Id': sessionId });
          res.end();
          return true;
        }
        res.writeHead(200, {
          ...corsHeaders,
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
          'Mcp-Session-Id': sessionId,
        });
        res.end(JSON.stringify(response));
      } catch (err: any) {
        res.writeHead(400, { ...corsHeaders, 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            jsonrpc: '2.0',
            id: null,
            error: { code: -32700, message: err?.message || 'Parse error' },
          })
        );
      }
      return true;
    }

    if (pathname === '/api/mcp' && req.method === 'DELETE') {
      res.writeHead(200, { ...corsHeaders, 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ closed: true }));
      return true;
    }

    if (pathname === '/api/mcp' && req.method === 'GET') {
      const accept = String(req.headers.accept || '').toLowerCase();
      if (accept.includes('text/event-stream')) {
        res.writeHead(200, {
          ...corsHeaders,
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
        });
        res.write(': streamable-http-ready\n\n');
        const keepAlive = setInterval(() => {
          if (!res.writableEnded) res.write(': keepalive\n\n');
        }, 25000);
        req.on('close', () => clearInterval(keepAlive));
        return true;
      }
      res.writeHead(200, { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          name: 'yingxiang-canvas',
          protocol: 'MCP Streamable HTTP / SSE',
          toolsCount: CANVAS_MCP_TOOLS.length,
          status: this.getStatus(),
        })
      );
      return true;
    }

    res.writeHead(405, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return true;
  }
}
