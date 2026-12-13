import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { CANVAS_MCP_TOOLS } from './canvasMcpTools';

const SUPPORTED_PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];

function negotiateProtocolVersion(requested: unknown): string {
  const ver = typeof requested === 'string' ? requested.trim() : '';
  return SUPPORTED_PROTOCOL_VERSIONS.includes(ver) ? ver : '2024-11-05';
}

function getDiscoveryFileCandidates(): string[] {
  const candidates: string[] = [];
  if (process.env.YINGXIANG_BRIDGE_FILE) {
    candidates.push(process.env.YINGXIANG_BRIDGE_FILE);
  }
  const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  candidates.push(path.join(appData, 'AI Infinite Canvas', 'mcp-bridge.json'));
  candidates.push(path.join(os.homedir(), '.config', 'AI Infinite Canvas', 'mcp-bridge.json'));
  candidates.push(path.join(os.homedir(), 'Library', 'Application Support', 'AI Infinite Canvas', 'mcp-bridge.json'));
  return candidates;
}

function readDiscoveredBridgeUrl(): string | null {
  for (const filePath of getDiscoveryFileCandidates()) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (typeof parsed?.bridgeUrl === 'string' && /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(parsed.bridgeUrl)) {
        return parsed.bridgeUrl.replace(/\/+$/, '');
      }
    } catch {
      // ignore invalid discovery file
    }
  }
  return null;
}

function postJsonRpc(urlStr: string, rpcBody: unknown, timeoutMs = 125000): Promise<any> {
  const url = new URL(urlStr);
  const transport = url.protocol === 'https:' ? https : http;
  const payload = JSON.stringify(rpcBody);
  return new Promise((resolve, reject) => {
    const req = transport.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || undefined,
        path: url.pathname + url.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': String(Buffer.byteLength(payload, 'utf8')),
        },
        timeout: timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          if ((res.statusCode || 500) >= 400) {
            reject(new Error(`HTTP ${res.statusCode}: ${raw.slice(0, 200)}`));
            return;
          }
          try {
            resolve(JSON.parse(raw));
          } catch {
            reject(new Error(`Invalid JSON from Yingxiang bridge: ${raw.slice(0, 200)}`));
          }
        });
      }
    );
    req.on('timeout', () => req.destroy(new Error('Request to Yingxiang bridge timed out')));
    req.on('error', reject);
    req.write(payload, 'utf8');
    req.end();
  });
}

async function resolveWorkingBridgeUrl(): Promise<string> {
  const explicit = process.env.YINGXIANG_BRIDGE_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, '');

  const discovered = readDiscoveredBridgeUrl();
  const candidates = Array.from(
    new Set([
      ...(discovered ? [discovered] : []),
      'http://127.0.0.1:17351',
      'http://127.0.0.1:5173',
    ])
  );

  for (const baseUrl of candidates) {
    try {
      const probe = await postJsonRpc(`${baseUrl}/api/mcp`, { jsonrpc: '2.0', id: 'probe', method: 'ping' }, 1500);
      if (probe && !probe.error) {
        return baseUrl;
      }
    } catch {
      // try next candidate
    }
  }

  return candidates[0];
}

function writeResponse(message: unknown) {
  process.stdout.write(JSON.stringify(message) + '\n');
}

async function handleIncomingRpc(rpc: any) {
  if (!rpc || typeof rpc !== 'object') return;
  const id = rpc.id ?? null;
  const method = rpc.method;

  if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
    return;
  }

  if (method === 'initialize') {
    writeResponse({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: negotiateProtocolVersion(rpc.params?.protocolVersion),
        capabilities: { tools: { listChanged: false } },
        serverInfo: {
          name: 'yingxiang-canvas',
          version: '1.8.2',
        },
        instructions:
          'You are connected to 应象 (Yingxiang) AI Infinite Canvas Workbench with unrestricted full-control MCP access over the entire application.',
      },
    });
    return;
  }

  if (method === 'ping') {
    writeResponse({ jsonrpc: '2.0', id, result: {} });
    return;
  }

  if (method === 'tools/list') {
    writeResponse({
      jsonrpc: '2.0',
      id,
      result: {
        tools: CANVAS_MCP_TOOLS,
      },
    });
    return;
  }

  if (method === 'tools/call') {
    try {
      const bridgeUrl = await resolveWorkingBridgeUrl();
      const toolName = String(rpc.params?.name || '');
      const isLongTool =
        toolName === 'canvas_trigger_generation' ||
        toolName === 'canvas_create_image_node' ||
        toolName === 'canvas_create_text_node' ||
        toolName === 'canvas_image_pipeline' ||
        toolName === 'canvas_expand_prompt_matrix' ||
        toolName === 'canvas_frame_manage' ||
        toolName === 'app_assistant_and_ui';
      const timeoutMs =
        typeof rpc.params?.arguments?.timeoutMs === 'number'
          ? Math.max(10000, Math.min(300000, rpc.params.arguments.timeoutMs + 10000))
          : isLongTool
          ? 185000
          : 125000;
      const forwarded = await postJsonRpc(`${bridgeUrl}/api/mcp`, rpc, timeoutMs);
      if (forwarded?.error) {
        writeResponse({ jsonrpc: '2.0', id, error: forwarded.error });
      } else {
        writeResponse({ jsonrpc: '2.0', id, result: forwarded?.result ?? { content: [{ type: 'text', text: 'ok' }] } });
      }
    } catch (err: any) {
      writeResponse({
        jsonrpc: '2.0',
        id,
        result: {
          isError: true,
          content: [
            {
              type: 'text',
              text: `无法连接到应象本地画布服务（${err?.message || '连接失败'}）。请确认已启动「应象」桌面客户端或本地工作台。`,
            },
          ],
        },
      });
    }
    return;
  }

  if (id !== null && id !== undefined) {
    writeResponse({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${String(method)}` },
    });
  }
}

export function startCanvasMcpStdioServer() {
  let buffer = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk: string) => {
    buffer += chunk;
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            void handleIncomingRpc(item);
          }
        } else {
          void handleIncomingRpc(parsed);
        }
      } catch {
        // ignore invalid line
      }
    }
  });
}

// Auto-start only when executed directly (avoid running during unit test imports)
const isDirectExecution =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  Boolean(process.argv[1]) &&
  /canvas-mcp-server|canvasMcpStdio/i.test(process.argv[1]);

if (isDirectExecution) {
  startCanvasMcpStdioServer();
}
