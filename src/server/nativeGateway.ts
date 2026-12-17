import { IncomingMessage, ServerResponse } from 'http';
import { FileService } from './fileService';
import { SqliteService } from './sqliteService';
import { McpProcessManager } from './mcpService';
import { CollabService } from './collabService';
import { DesktopAgentBridgeService } from './agentBridgeService';
import { CanvasMcpBridgeService } from './canvasMcpBridgeService';
import { isLocalRequest } from '../../server/requestSecurity.js';
import { selectWindowsDirectory } from './folderPicker';

export class NativeGateway {
  /**
   * Main router for all native / backend API calls
   */
  static async handleRequest(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    const url = req.url || '';
    if (!url.startsWith('/api/native/')) {
      return false;
    }

    const pathname = url.split('?')[0];
    const searchParams = new URL(url, 'http://localhost').searchParams;

    if (!isLocalRequest(req)) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Native endpoints are available to local clients only' }));
      return true;
    }

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return true;
    }

    const sendJson = (statusCode: number, data: any) => {
      res.writeHead(statusCode, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
    };

    const parseBody = async (): Promise<any> => {
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 64 * 1024 * 1024) throw Object.assign(new Error('Request body exceeds 64 MiB'), { statusCode: 413 });
        chunks.push(Buffer.from(chunk));
      }
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        return raw ? JSON.parse(raw) : {};
      } catch {
        throw Object.assign(new Error('Malformed JSON request body'), { statusCode: 400 });
      }
    };

    try {
      // 1. Health check
      if (pathname === '/api/native/health') {
        const stats = SqliteService.getStats();
        sendJson(200, {
          status: 'ok',
          platform: process.platform,
          nodeVersion: process.version,
          outputDir: FileService.getOutputDir(),
          database: stats,
        });
        return true;
      }

      // 2. File & Shell operations
      if (pathname === '/api/native/fs/save-image' && req.method === 'POST') {
        const body = await parseBody();
        const result = await FileService.saveImage(body);
        sendJson(200, result);
        return true;
      }

      if (pathname === '/api/native/shell/reveal' && req.method === 'POST') {
        const body = await parseBody();
        const targetPath = body.path || body.filePath;
        if (typeof targetPath !== 'string' || !targetPath.trim()) { sendJson(400, { error: 'Missing path' }); return true; }
        const result = await FileService.revealInExplorer(targetPath);
        sendJson(200, result);
        return true;
      }

      if (pathname === '/api/native/shell/open-folder' && req.method === 'POST') {
        const body = await parseBody();
        const result = body.folder
          ? await FileService.revealInExplorer(body.folder)
          : await FileService.openOutputsDirectory();
        sendJson(200, result);
        return true;
      }

      if (pathname === '/api/native/fs/history-images' && req.method === 'GET') {
        const requestedLimit = Number(searchParams.get('limit') || '60');
        const limit = Number.isFinite(requestedLimit) ? Math.max(1, Math.min(500, Math.floor(requestedLimit))) : 60;
        const images = FileService.listGeneratedImages(limit);
        sendJson(200, { success: true, count: images.length, images });
        return true;
      }

      if (pathname === '/api/native/fs/history-images' && req.method === 'DELETE') {
        const body = await parseBody();
        const result = FileService.deleteGeneratedImages(body.relativePaths);
        sendJson(200, { success: result.failedRelativePaths.length === 0, ...result });
        return true;
      }

      if (pathname === '/api/native/dialog/select-directory' && req.method === 'POST') {
        const body = await parseBody();
        const initialDirectory = typeof body.initialDirectory === 'string' ? body.initialDirectory : '';
        const selectedDirectory = await selectWindowsDirectory(initialDirectory);
        if (!selectedDirectory) {
          sendJson(200, { success: false, canceled: true });
          return true;
        }
        const outputDir = FileService.setOutputDir(selectedDirectory);
        sendJson(200, { success: true, outputDir });
        return true;
      }

      if (pathname === '/api/native/fs/output-dir') {
        if (req.method === 'POST') {
          const body = await parseBody();
          const newDir = FileService.setOutputDir(body.outputDir);
          sendJson(200, { success: true, outputDir: newDir });
        } else {
          sendJson(200, { success: true, outputDir: FileService.getOutputDir() });
        }
        return true;
      }

      // 3. SQLite Database operations
      if (pathname === '/api/native/sqlite/sync' && req.method === 'POST') {
        const body = await parseBody();
        const result = SqliteService.syncProject(body);
        sendJson(200, result);
        return true;
      }

      if (pathname === '/api/native/sqlite/project/viewport' && req.method === 'POST') {
        const body = await parseBody();
        const result = SqliteService.updateProjectViewport(body.projectId, body.viewport, body.updatedAt);
        sendJson(result.success ? 200 : 400, result);
        return true;
      }

      if (pathname === '/api/native/sqlite/project' && req.method === 'DELETE') {
        const id = searchParams.get('id');
        if (!id) { sendJson(400, { error: 'Missing id query parameter' }); return true; }
        sendJson(200, SqliteService.deleteProject(id));
        return true;
      }

      if (pathname === '/api/native/sqlite/project' && req.method === 'GET') {
        const id = searchParams.get('id');
        if (!id) {
          sendJson(400, { error: 'Missing id query parameter' });
          return true;
        }
        const proj = SqliteService.getProject(id);
        sendJson(200, { success: Boolean(proj), data: proj });
        return true;
      }

      if (pathname === '/api/native/sqlite/stats' && req.method === 'GET') {
        const stats = SqliteService.getStats();
        sendJson(200, stats);
        return true;
      }

      if (pathname === '/api/native/sqlite/backup' && req.method === 'POST') {
        const backup = SqliteService.createBackup();
        sendJson(200, backup);
        return true;
      }

      if (pathname === '/api/native/sqlite/space' && req.method === 'GET') {
        sendJson(200, { success: true, space: SqliteService.getSpaceUsage() });
        return true;
      }

      if (pathname === '/api/native/sqlite/maintenance' && req.method === 'POST') {
        const body = await parseBody();
        const result = SqliteService.reclaimSpace({
          force: body?.force !== false,
          reason: typeof body?.reason === 'string' ? body.reason : 'manual',
        });
        sendJson(200, result);
        return true;
      }

      // 4. MCP Client (stdio / http / sse) operations
      if (pathname === '/api/native/mcp/connect' && req.method === 'POST') {
        const body = await parseBody();
        const result = await McpProcessManager.connect(body);
        sendJson(200, result);
        return true;
      }

      if (pathname === '/api/native/mcp/disconnect' && req.method === 'POST') {
        const body = await parseBody();
        const serverId = typeof body?.serverId === 'string' ? body.serverId : '';
        if (!serverId) {
          sendJson(400, { success: false, message: 'Missing serverId' });
          return true;
        }
        const result = McpProcessManager.disconnect(serverId);
        sendJson(200, result);
        return true;
      }

      if (pathname === '/api/native/mcp/call' && req.method === 'POST') {
        const body = await parseBody();
        const result = await McpProcessManager.callTool(body.serverId, body.toolName, body.arguments || {});
        sendJson(200, { success: true, result });
        return true;
      }

      if (pathname === '/api/native/mcp/status' && req.method === 'GET') {
        const list = McpProcessManager.getRunningStatus();
        sendJson(200, { success: true, servers: list });
        return true;
      }

      // 4.5. Canvas MCP Server (External Agent -> 应象 Canvas) status & controls
      if (pathname === '/api/native/canvas-mcp/info' && req.method === 'GET') {
        const hostHeader = req.headers.host || '127.0.0.1:17351';
        const originHint = `http://${hostHeader}`;
        sendJson(200, { success: true, ...CanvasMcpBridgeService.getStatus(originHint) });
        return true;
      }

      if (pathname === '/api/native/canvas-mcp/config' && req.method === 'POST') {
        const body = await parseBody();
        if (typeof body?.enabled === 'boolean') {
          CanvasMcpBridgeService.setEnabled(body.enabled);
        }
        const hostHeader = req.headers.host || '127.0.0.1:17351';
        sendJson(200, { success: true, ...CanvasMcpBridgeService.getStatus(`http://${hostHeader}`) });
        return true;
      }

      // 5. Collab rooms overview
      if (pathname === '/api/native/collab/rooms' && req.method === 'GET') {
        sendJson(200, { success: true, activeRooms: CollabService.getActiveRoomsCount() });
        return true;
      }

      // 6. Desktop Agent Bridge (WorkBuddy / Claude / Codex proxying)
      if (pathname === '/api/native/agent/call' && req.method === 'POST') {
        const body = await parseBody();
        const wantsStream = String(req.headers.accept || '').includes('application/x-ndjson');
        const abortController = new AbortController();
        const onClientDisconnect = () => {
          if (!res.writableEnded) {
            abortController.abort();
          }
        };
        req.once('aborted', onClientDisconnect);
        res.once('close', onClientDisconnect);

        try {
          if (wantsStream) {
            res.writeHead(200, {
              'Content-Type': 'application/x-ndjson; charset=utf-8',
              'Cache-Control': 'no-cache',
            });
            const result = await DesktopAgentBridgeService.callAgent(body, {
              signal: abortController.signal,
              onProgress: (progress) => {
                if (!res.destroyed && !res.writableEnded) {
                  res.write(JSON.stringify({ type: 'progress', ...progress }) + '\n');
                }
              },
            });
            if (!res.destroyed && !res.writableEnded) {
              res.write(JSON.stringify({ type: 'result', result }) + '\n');
              res.end();
            }
          } else {
            const result = await DesktopAgentBridgeService.callAgent(body, {
              signal: abortController.signal,
            });
            if (!abortController.signal.aborted && !res.destroyed && !res.writableEnded) {
              if (!result.success) {
                sendJson(502, result);
              } else {
                sendJson(200, result);
              }
            }
          }
        } finally {
          req.off('aborted', onClientDisconnect);
          res.off('close', onClientDisconnect);
        }
        return true;
      }

      if (pathname === '/api/native/agent/test' && req.method === 'POST') {
        const body = await parseBody();
        const result = await DesktopAgentBridgeService.testConnectivity(body);
        sendJson(200, result);
        return true;
      }

      // 7. HTTPS Update Manifest Proxy (avoids browser CORS on GitHub Releases redirects)
      if (pathname === '/api/native/updates/check' && req.method === 'GET') {
        const targetRaw = (searchParams.get('url') || '').trim();
        let targetUrl: URL;
        try {
          targetUrl = new URL(targetRaw);
        } catch {
          sendJson(400, { error: '更新清单地址不是有效 URL。' });
          return true;
        }
        if (targetUrl.protocol !== 'https:' || targetUrl.username || targetUrl.password) {
          sendJson(400, { error: '更新清单必须使用 HTTPS 且不能包含凭据。' });
          return true;
        }
        const upstream = await fetch(targetUrl.toString(), {
          method: 'GET',
          headers: { Accept: 'application/json', 'User-Agent': 'Yingxiang-Desktop-Updater' },
          redirect: 'follow',
          signal: AbortSignal.timeout(12_000),
        });
        if (upstream.url) {
          const finalUrl = new URL(upstream.url);
          if (finalUrl.protocol !== 'https:' || finalUrl.username || finalUrl.password) {
            sendJson(502, { error: '更新服务器跳转到了不安全的地址。' });
            return true;
          }
        }
        const text = await upstream.text();
        if (Buffer.byteLength(text, 'utf8') > 256 * 1024) {
          sendJson(502, { error: '更新清单体积超出限制。' });
          return true;
        }
        res.writeHead(upstream.status, {
          'Content-Type': upstream.headers.get('content-type') || 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(text);
        return true;
      }

      sendJson(404, { error: `Native route not found: ${pathname}` });
      return true;
    } catch (err: any) {
      console.error('[NativeGateway Error]', err);
      sendJson(Number(err.statusCode) || 500, { error: err.message || 'Internal Native Gateway Error' });
      return true;
    }
  }
}
