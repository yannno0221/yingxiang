import { IncomingMessage, ServerResponse } from 'http';
import { FileService } from './fileService';
import { SqliteService } from './sqliteService';
import { McpProcessManager } from './mcpService';
import { CollabService } from './collabService';
import { DesktopAgentBridgeService } from './agentBridgeService';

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

    // CORS headers
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', '*');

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
      return new Promise((resolve) => {
        const chunks: Buffer[] = [];
        req.on('data', (c) => chunks.push(Buffer.from(c)));
        req.on('end', () => {
          try {
            const raw = Buffer.concat(chunks).toString('utf8');
            resolve(raw ? JSON.parse(raw) : {});
          } catch {
            resolve({});
          }
        });
        req.on('error', () => resolve({}));
      });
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
          mcpProcesses: McpProcessManager.getRunningStatus(),
          collabRooms: CollabService.getActiveRoomsCount(),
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
        const limit = Number(searchParams.get('limit') || '60');
        const images = FileService.listGeneratedImages(limit);
        sendJson(200, { success: true, count: images.length, images });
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

      // 4. MCP Stdio / Tools operations
      if (pathname === '/api/native/mcp/connect' && req.method === 'POST') {
        const body = await parseBody();
        const result = await McpProcessManager.connectStdio(body);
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

      // 5. Collab rooms overview
      if (pathname === '/api/native/collab/rooms' && req.method === 'GET') {
        sendJson(200, { success: true, activeRooms: CollabService.getActiveRoomsCount() });
        return true;
      }

      // 6. Desktop Agent Bridge (WorkBuddy / Claude / Codex proxying)
      if (pathname === '/api/native/agent/call' && req.method === 'POST') {
        const body = await parseBody();
        const result = await DesktopAgentBridgeService.callAgent(body);
        if (!result.success) {
          sendJson(502, result);
        } else {
          sendJson(200, result);
        }
        return true;
      }

      if (pathname === '/api/native/agent/test' && req.method === 'POST') {
        const body = await parseBody();
        const result = await DesktopAgentBridgeService.testConnectivity(body);
        sendJson(200, result);
        return true;
      }

      sendJson(404, { error: `Native route not found: ${pathname}` });
      return true;
    } catch (err: any) {
      console.error('[NativeGateway Error]', err);
      sendJson(500, { error: err.message || 'Internal Native Gateway Error' });
      return true;
    }
  }
}
