import http from 'http';
import fs from 'fs';
import path from 'path';
import { NativeGateway } from './nativeGateway';
import { CollabService } from './collabService';
import { FileService } from './fileService';
import { isLocalRequest, resolvePathWithin } from '../../server/requestSecurity.js';

const PORT = Number(process.env.PORT || 5174);

export function createBackendServer() {
  const server = http.createServer(async (req, res) => {
    // 1. Check Native API
    const handled = await NativeGateway.handleRequest(req, res);
    if (handled) return;

    // 2. Static outputs serving
    const url = req.url || '';
    if (url.startsWith('/outputs/')) {
      const relative = new URL(url, 'http://localhost').pathname.replace(/^\/outputs\//, '');
      const filePath = resolvePathWithin(FileService.getOutputDir(), relative);
      if (filePath && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        const ext = path.extname(filePath).toLowerCase();
        const mimeTypes: Record<string, string> = {
          '.png': 'image/png',
          '.jpg': 'image/jpeg',
          '.jpeg': 'image/jpeg',
          '.webp': 'image/webp',
          '.svg': 'image/svg+xml',
          '.gif': 'image/gif',
        };
        res.writeHead(200, {
          'Content-Type': mimeTypes[ext] || 'application/octet-stream',
        });
        fs.createReadStream(filePath).pipe(res);
        return;
      }
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not Found' }));
  });

  // Handle WebSocket upgrade for live collaboration
  server.on('upgrade', (req, socket, head) => {
    if (req.url?.startsWith('/api/collab/ws') && isLocalRequest(req)) {
      CollabService.handleUpgrade(req, socket, head);
    } else {
      socket.destroy();
    }
  });

  return server;
}

// If executed directly via node
if (process.argv[1] && process.argv[1].endsWith('index.ts')) {
  const server = createBackendServer();
  server.listen(PORT, () => {
    console.log(`[Native Backend Server] Running on http://127.0.0.1:${PORT}`);
    console.log(`[Native Backend Server] Outputs directory: ${FileService.getOutputDir()}`);
  });
}
