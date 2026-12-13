// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createBackendServer } from '../server';
import { McpProcessManager } from '../server/mcpService';
import { CanvasMcpBridgeService } from '../server/canvasMcpBridgeService';

describe('Bidirectional MCP Backend (External Agent -> Canvas & Assistant -> External MCP)', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-canvas-mcp-test-'));
  let backendServer: http.Server;
  let backendUrl = '';

  beforeAll(async () => {
    backendServer = createBackendServer({
      databasePath: path.join(tempDir, 'workspace.sqlite'),
      outputDir: path.join(tempDir, 'outputs'),
      appVersion: '1.8.1',
    });
    await new Promise<void>((resolve) => {
      backendServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = backendServer.address();
    if (!addr || typeof addr === 'string') throw new Error('Failed to bind backend test server');
    backendUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    for (const srv of McpProcessManager.getRunningStatus()) {
      McpProcessManager.disconnect(srv.id);
    }
    await new Promise<void>((resolve) => backendServer.close(() => resolve()));
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  describe('MCP #1: External Agent -> 应象 Canvas MCP Server', () => {
    it('supports Streamable HTTP (/api/mcp) initialize, tools/list, and live WebSocket bridge tools/call', async () => {
      // Connect a simulated Canvas Renderer WebSocket bridge
      const wsUrl = backendUrl.replace(/^http:/, 'ws:') + '/api/native/canvas-bridge/ws';
      const ws = new WebSocket(wsUrl);
      await new Promise<void>((resolve, reject) => {
        ws.addEventListener('open', () => {
          ws.send(JSON.stringify({ type: 'hello', activeProjectId: 'proj-1', activeProjectName: '赛博画布' }));
          resolve();
        });
        ws.addEventListener('error', (err) => reject(err));
      });

      ws.addEventListener('message', (event) => {
        const msg = JSON.parse(String(event.data));
        if (msg.type === 'tool_call') {
          ws.send(
            JSON.stringify({
              type: 'tool_result',
              requestId: msg.requestId,
              ok: true,
              result: {
                echoedTool: msg.toolName,
                args: msg.args,
                createdNodeId: 'node-created-1',
              },
            })
          );
        }
      });

      // 1. Initialize (including 2025-03-26 negotiation & Mcp-Session-Id header)
      const initRes = await fetch(`${backendUrl}/api/mcp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:5173',
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } }),
      });
      expect(initRes.status).toBe(200);
      expect(initRes.headers.get('mcp-session-id')).toBeTruthy();
      expect(initRes.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
      expect(initRes.headers.get('access-control-expose-headers')).toContain('Mcp-Session-Id');
      const initJson = await initRes.json();
      expect(initJson.result.serverInfo.name).toBe('yingxiang-canvas');
      expect(initJson.result.protocolVersion).toBe('2025-03-26');

      // 1b. Batch JSON-RPC request support
      const batchRes = await fetch(`${backendUrl}/api/mcp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify([
          { jsonrpc: '2.0', id: 11, method: 'ping', params: {} },
          { jsonrpc: '2.0', id: 12, method: 'tools/list', params: {} },
        ]),
      });
      expect(batchRes.status).toBe(200);
      const batchJson = await batchRes.json();
      expect(Array.isArray(batchJson)).toBe(true);
      expect(batchJson).toHaveLength(2);

      // 2. List tools (full takeover suite >= 20 tools)
      const listRes = await fetch(`${backendUrl}/api/mcp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }),
      });
      const listJson = await listRes.json();
      const toolNames = listJson.result.tools.map((t: any) => t.name);
      expect(toolNames.length).toBeGreaterThanOrEqual(20);
      expect(toolNames).toContain('canvas_get_state');
      expect(toolNames).toContain('canvas_create_image_node');
      expect(toolNames).toContain('canvas_trigger_generation');
      expect(toolNames).toContain('app_projects');
      expect(toolNames).toContain('app_settings');
      expect(toolNames).toContain('app_models');
      expect(toolNames).toContain('app_assistant_and_ui');
      expect(toolNames).toContain('canvas_frame_manage');
      expect(toolNames).toContain('canvas_image_pipeline');

      // 3. Call tool over bridge
      const callRes = await fetch(`${backendUrl}/api/mcp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 3,
          method: 'tools/call',
          params: { name: 'canvas_create_image_node', arguments: { prompt: 'cyberpunk neon alley' } },
        }),
      });
      const callJson = await callRes.json();
      expect(callJson.result.isError).toBeUndefined();
      const parsedText = JSON.parse(callJson.result.content[0].text);
      expect(parsedText.echoedTool).toBe('canvas_create_image_node');
      expect(parsedText.args.prompt).toBe('cyberpunk neon alley');
      expect(parsedText.createdNodeId).toBe('node-created-1');

      // 4. Respect enable/disable toggle via /api/native/canvas-mcp/config
      const disableRes = await fetch(`${backendUrl}/api/native/canvas-mcp/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: false }),
      });
      expect(disableRes.status).toBe(200);
      const disabledCall = await fetch(`${backendUrl}/api/mcp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 4,
          method: 'tools/call',
          params: { name: 'canvas_get_state', arguments: {} },
        }),
      });
      const disabledJson = await disabledCall.json();
      expect(disabledJson.result.isError).toBe(true);
      expect(disabledJson.result.content[0].text).toContain('暂停');

      CanvasMcpBridgeService.setEnabled(true);
      ws.close();
      await new Promise((r) => setTimeout(r, 50));
    });

    it('supports classic SSE MCP transport (/api/mcp/sse + /api/mcp/messages)', async () => {
      const controller = new AbortController();
      const sseRes = await fetch(`${backendUrl}/api/mcp/sse`, { signal: controller.signal });
      expect(sseRes.status).toBe(200);
      const reader = sseRes.body!.getReader();
      const decoder = new TextDecoder();

      let sseBuffer = '';
      let messagesPath = '';
      let rpcMessage: any = null;

      const readUntil = async (predicate: () => boolean) => {
        const deadline = Date.now() + 4000;
        while (!predicate() && Date.now() < deadline) {
          const { value, done } = await reader.read();
          if (done) break;
          sseBuffer += decoder.decode(value, { stream: true });
          const blocks = sseBuffer.split('\n\n');
          sseBuffer = blocks.pop() || '';
          for (const block of blocks) {
            const lines = block.split('\n');
            const eventLine = lines.find((l) => l.startsWith('event:'));
            const dataLine = lines.find((l) => l.startsWith('data:'));
            if (!eventLine || !dataLine) continue;
            const ev = eventLine.slice(6).trim();
            const data = dataLine.slice(5).trim();
            if (ev === 'endpoint') messagesPath = data;
            if (ev === 'message') rpcMessage = JSON.parse(data);
          }
        }
      };

      await readUntil(() => Boolean(messagesPath));
      expect(messagesPath).toContain('/api/mcp/messages?sessionId=');

      const postRes = await fetch(`${backendUrl}${messagesPath}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 10, method: 'tools/list', params: {} }),
      });
      expect(postRes.status).toBe(202);

      await readUntil(() => Boolean(rpcMessage));
      expect(rpcMessage.id).toBe(10);
      expect(rpcMessage.result.tools.length).toBeGreaterThanOrEqual(10);

      controller.abort();
    });

    it('runs the standalone stdio Canvas MCP server (desktop-build/canvas-mcp-server.cjs) against the bridge', async () => {
      const bundledScript = path.resolve(process.cwd(), 'desktop-build', 'canvas-mcp-server.cjs');
      expect(fs.existsSync(bundledScript)).toBe(true);

      const wsUrl = backendUrl.replace(/^http:/, 'ws:') + '/api/native/canvas-bridge/ws';
      const ws = new WebSocket(wsUrl);
      await new Promise<void>((resolve) => {
        ws.addEventListener('open', () => {
          ws.send(JSON.stringify({ type: 'hello', activeProjectId: 'proj-stdio', activeProjectName: 'Stdio Project' }));
          resolve();
        });
      });
      ws.addEventListener('message', (event) => {
        const msg = JSON.parse(String(event.data));
        if (msg.type === 'tool_call') {
          ws.send(
            JSON.stringify({
              type: 'tool_result',
              requestId: msg.requestId,
              ok: true,
              result: { via: 'stdio-bridge', noteId: 'note-stdio-1' },
            })
          );
        }
      });

      const child = spawn(process.execPath, [bundledScript], {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
        env: { ...process.env, YINGXIANG_BRIDGE_URL: backendUrl },
      });

      const responses: any[] = [];
      let stdoutBuf = '';
      child.stdout.on('data', (chunk: Buffer) => {
        stdoutBuf += chunk.toString('utf8');
        const lines = stdoutBuf.split('\n');
        stdoutBuf = lines.pop() || '';
        for (const line of lines) {
          if (line.trim()) responses.push(JSON.parse(line));
        }
      });

      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }) + '\n');
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }) + '\n');
      child.stdin.write(
        JSON.stringify({
          jsonrpc: '2.0',
          id: 3,
          method: 'tools/call',
          params: { name: 'canvas_create_sticky_note', arguments: { content: 'hello from stdio mcp' } },
        }) + '\n'
      );

      for (let i = 0; i < 60 && responses.length < 3; i++) {
        await new Promise((r) => setTimeout(r, 50));
      }

      child.kill();
      ws.close();

      expect(responses).toHaveLength(3);
      expect(responses.find((r) => r.id === 1)?.result.serverInfo.name).toBe('yingxiang-canvas');
      expect(responses.find((r) => r.id === 2)?.result.tools.length).toBeGreaterThanOrEqual(10);
      const callData = JSON.parse(responses.find((r) => r.id === 3)?.result.content[0].text);
      expect(callData.via).toBe('stdio-bridge');
      expect(callData.noteId).toBe('note-stdio-1');
    });
  });

  describe('MCP #2: Assistant MCP Client (stdio / Streamable HTTP / SSE)', () => {
    it('connects to a real stdio MCP server, lists tools, invokes tools/call, and disconnects', async () => {
      const fixturePath = path.join(tempDir, 'mock-stdio-mcp.mjs');
      fs.writeFileSync(
        fixturePath,
        `
        let buf = '';
        process.stdin.setEncoding('utf8');
        process.stdin.on('data', (chunk) => {
          buf += chunk;
          const lines = buf.split('\\n');
          buf = lines.pop() || '';
          for (const line of lines) {
            if (!line.trim()) continue;
            const msg = JSON.parse(line);
            if (msg.method === 'initialize') {
              process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'mock-stdio', version: '1.0' } } }) + '\\n');
            } else if (msg.method === 'tools/list') {
              process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { tools: [{ name: 'echo_prompt', description: 'Echo input text', inputSchema: { type: 'object', properties: { text: { type: 'string' } } } }] } }) + '\\n');
            } else if (msg.method === 'tools/call') {
              process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { content: [{ type: 'text', text: 'STDIO:' + (msg.params?.arguments?.text || '') }] } }) + '\\n');
            }
          }
        });
        `,
        'utf8'
      );

      const connectRes = await McpProcessManager.connect({
        id: 'test-stdio-srv',
        name: 'Test Stdio MCP',
        type: 'stdio',
        endpoint: process.execPath,
        args: [fixturePath],
      });
      expect(connectRes.success).toBe(true);
      expect(connectRes.tools).toHaveLength(1);
      expect(connectRes.tools[0].name).toBe('echo_prompt');

      const toolResult = await McpProcessManager.callTool('test-stdio-srv', 'echo_prompt', { text: 'hello' });
      expect(toolResult.content[0].text).toBe('STDIO:hello');

      const disc = McpProcessManager.disconnect('test-stdio-srv');
      expect(disc.success).toBe(true);
      expect(McpProcessManager.getRunningStatus().some((s) => s.id === 'test-stdio-srv')).toBe(false);
    });

    it('connects to a real Streamable HTTP MCP server with Mcp-Session-Id and custom headers', async () => {
      let seenAuth = '';
      const mockHttpMcp = http.createServer(async (req, res) => {
        seenAuth = String(req.headers.authorization || '');
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(Buffer.from(chunk));
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (body.method === 'notifications/initialized') {
          res.writeHead(202);
          res.end();
          return;
        }
        res.writeHead(200, {
          'Content-Type': 'application/json',
          'Mcp-Session-Id': 'sess-http-42',
        });
        if (body.method === 'initialize') {
          res.end(JSON.stringify({ jsonrpc: '2.0', id: body.id, result: { protocolVersion: '2024-11-05', capabilities: { tools: {} } } }));
          return;
        }
        if (body.method === 'tools/list') {
          res.end(JSON.stringify({ jsonrpc: '2.0', id: body.id, result: { tools: [{ name: 'search_docs', description: 'Search docs' }] } }));
          return;
        }
        if (body.method === 'tools/call') {
          res.end(
            JSON.stringify({
              jsonrpc: '2.0',
              id: body.id,
              result: {
                content: [{ type: 'text', text: `HTTP(${req.headers['mcp-session-id']}): ${body.params.arguments.q}` }],
              },
            })
          );
        }
      });

      await new Promise<void>((resolve) => mockHttpMcp.listen(0, '127.0.0.1', () => resolve()));
      const addr = mockHttpMcp.address();
      if (!addr || typeof addr === 'string') throw new Error('Failed to start HTTP MCP mock');

      try {
        const res = await McpProcessManager.connect({
          id: 'test-http-srv',
          name: 'Test HTTP MCP',
          type: 'http',
          endpoint: `http://127.0.0.1:${addr.port}/mcp`,
          headers: { Authorization: 'Bearer secret-token' },
        });
        expect(res.success).toBe(true);
        expect(seenAuth).toBe('Bearer secret-token');
        expect(res.tools[0].name).toBe('search_docs');

        const callRes = await McpProcessManager.callTool('test-http-srv', 'search_docs', { q: 'monochrome' });
        expect(callRes.content[0].text).toBe('HTTP(sess-http-42): monochrome');
      } finally {
        McpProcessManager.disconnect('test-http-srv');
        await new Promise<void>((resolve) => mockHttpMcp.close(() => resolve()));
      }
    });

    it('connects to a real Classic SSE MCP server (GET /sse + POST /messages)', async () => {
      let sseResponse: http.ServerResponse | null = null;
      const mockSseMcp = http.createServer(async (req, res) => {
        if (req.url === '/sse' && req.method === 'GET') {
          sseResponse = res;
          res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
          res.write('event: endpoint\ndata: /messages\n\n');
          return;
        }
        if (req.url === '/messages' && req.method === 'POST') {
          const chunks: Buffer[] = [];
          for await (const chunk of req) chunks.push(Buffer.from(chunk));
          const rpc = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          res.writeHead(202);
          res.end();
          if (rpc.method === 'initialize') {
            sseResponse?.write(`event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', id: rpc.id, result: { protocolVersion: '2024-11-05' } })}\n\n`);
          } else if (rpc.method === 'tools/list') {
            sseResponse?.write(`event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', id: rpc.id, result: { tools: [{ name: 'sse_ping', description: 'Ping over SSE' }] } })}\n\n`);
          } else if (rpc.method === 'tools/call') {
            sseResponse?.write(`event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', id: rpc.id, result: { content: [{ type: 'text', text: 'SSE_PONG:' + rpc.params.arguments.msg }] } })}\n\n`);
          }
        }
      });

      await new Promise<void>((resolve) => mockSseMcp.listen(0, '127.0.0.1', () => resolve()));
      const addr = mockSseMcp.address();
      if (!addr || typeof addr === 'string') throw new Error('Failed to start SSE MCP mock');

      try {
        const res = await McpProcessManager.connect({
          id: 'test-sse-srv',
          name: 'Test SSE MCP',
          type: 'sse',
          endpoint: `http://127.0.0.1:${addr.port}/sse`,
        });
        expect(res.success).toBe(true);
        expect(res.tools[0].name).toBe('sse_ping');

        const callRes = await McpProcessManager.callTool('test-sse-srv', 'sse_ping', { msg: 'ok' });
        expect(callRes.content[0].text).toBe('SSE_PONG:ok');
      } finally {
        McpProcessManager.disconnect('test-sse-srv');
        (sseResponse as http.ServerResponse | null)?.end();
        await new Promise<void>((resolve) => mockSseMcp.close(() => resolve()));
      }
    });
  });
});
