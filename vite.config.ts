import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'fs';
import { NativeGateway } from './src/server/nativeGateway';
import { CollabService } from './src/server/collabService';
import { FileService } from './src/server/fileService';
import { CanvasMcpBridgeService } from './src/server/canvasMcpBridgeService';
import { isLocalRequest, proxyRequest, resolvePathWithin } from './server/requestSecurity.js';

/**
 * Local API Proxy Middleware
 * Bypasses browser CORS restrictions when making requests to remote AI providers
 * (e.g. api.openai.com, api.siliconflow.cn, deepseek, or custom endpoints)
 */
function localApiProxyPlugin(): Plugin {
  return {
    name: 'local-api-proxy',
    configureServer(server) {
      server.middlewares.use('/api/proxy', async (req, res) => {
        if (!isLocalRequest(req)) {
          res.writeHead(403, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: { message: 'Local proxy accepts same-origin loopback requests only' } }));
          return;
        }
        if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
        const targetUrl = (req.headers['x-target-url'] as string) ||
          (req.url ? new URL(req.url, 'http://localhost').searchParams.get('url') : null);
        if (!targetUrl) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: { message: 'Missing x-target-url header or url query param' } }));
          return;
        }
        await proxyRequest(req, res, targetUrl, { allowLocalTargets: true });
      });
    },
  };
}

function nativeBackendPlugin(): Plugin {
  return {
    name: 'native-backend-plugin',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url || '';

        // 1. Canvas MCP HTTP/SSE Routing
        if (url === '/api/mcp' || url.startsWith('/api/mcp/') || url.startsWith('/api/mcp?')) {
          const handled = await CanvasMcpBridgeService.handleHttpRequest(req, res);
          if (handled) return;
        }

        // 2. Native API Routing
        if (url.startsWith('/api/native/')) {
          if (!isLocalRequest(req)) {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Native endpoints are available to local clients only' }));
            return;
          }
          const handled = await NativeGateway.handleRequest(req, res);
          if (handled) return;
        }

        // 2. Static Outputs Serving
        if (url.startsWith('/outputs/')) {
          const relative = new URL(url, 'http://localhost').pathname.replace(/^\/outputs\//, '');
          const filePath = resolvePathWithin(FileService.getOutputDir(), relative);
          if (!filePath) { res.writeHead(404); res.end(); return; }
          if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
            const ext = path.extname(filePath).toLowerCase();
            const mimeTypes: Record<string, string> = {
              '.png': 'image/png',
              '.jpg': 'image/jpeg',
              '.jpeg': 'image/jpeg',
              '.webp': 'image/webp',
              '.svg': 'image/svg+xml',
              '.gif': 'image/gif',
            };
            const stat = fs.statSync(filePath);
            const headers: Record<string, string | number> = {
              'Content-Type': mimeTypes[ext] || 'application/octet-stream',
              'Content-Length': stat.size,
            };
            const verifyOutputHash = new URL(url, 'http://localhost').searchParams.get('verify') === 'sha256';
            if (req.method === 'HEAD' && verifyOutputHash) {
              try { headers['X-Content-SHA256'] = await FileService.getOutputFileSha256(filePath); }
              catch { res.writeHead(404); res.end(); return; }
            }
            res.writeHead(200, headers);
            if (req.method === 'HEAD') res.end();
            else fs.createReadStream(filePath).pipe(res);
            return;
          }
        }

        next();
      });

      // 3. WebSocket Upgrade for Real-time Collaboration & Canvas MCP Bridge
      if (server.httpServer) {
        server.httpServer.on('upgrade', (req, socket, head) => {
          if (req.url?.startsWith('/api/native/canvas-bridge/ws')) {
            if (!isLocalRequest(req)) { socket.destroy(); return; }
            CanvasMcpBridgeService.handleBridgeUpgrade(req, socket, head);
            return;
          }
          if (req.url?.startsWith('/api/collab/ws')) {
            if (!isLocalRequest(req)) { socket.destroy(); return; }
            CollabService.handleUpgrade(req, socket, head);
          }
        });
      }
    },
  };
}

// https://vitejs.dev/config/
const packageMetadata = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8')) as { version: string };

export default defineConfig({
  plugins: [react(), localApiProxyPlugin(), nativeBackendPlugin()],
  define: { __APP_VERSION__: JSON.stringify(packageMetadata.version) },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    host: '127.0.0.1',
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('/node_modules/')) return;
          if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'vendor-react';
          if (id.includes('/node_modules/lucide-react/')) return 'vendor-icons';
          if (id.includes('/node_modules/dexie/')) return 'vendor-storage';
          if (id.includes('/node_modules/')) return 'vendor-utils';
        },
      },
    },
  },
});
