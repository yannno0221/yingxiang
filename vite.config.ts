import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import zlib from 'zlib';
import fs from 'fs';
import { NativeGateway } from './src/server/nativeGateway';
import { CollabService } from './src/server/collabService';
import { FileService } from './src/server/fileService';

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
        // Handle CORS Preflight
        if (req.method === 'OPTIONS') {
          res.writeHead(204, {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
            'Access-Control-Allow-Headers': '*',
          });
          res.end();
          return;
        }

        const targetUrl =
          (req.headers['x-target-url'] as string) ||
          (req.url ? new URL(req.url, 'http://localhost').searchParams.get('url') : null);

        if (!targetUrl) {
          res.writeHead(400, {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
          });
          res.end(JSON.stringify({ error: { message: 'Missing x-target-url header or url query param' } }));
          return;
        }

        const processRequest = async (bodyBuffer: Buffer) => {
          try {
            const forwardHeaders: Record<string, string> = {};
            for (const [key, value] of Object.entries(req.headers)) {
              const lower = key.toLowerCase();
              if (
                lower !== 'host' &&
                lower !== 'x-target-url' &&
                lower !== 'connection' &&
                lower !== 'content-length' &&
                lower !== 'origin' &&
                lower !== 'referer' &&
                lower !== 'accept-encoding'
              ) {
                if (typeof value === 'string') forwardHeaders[key] = value;
              }
            }

            const isBodyAllowed =
              !['GET', 'HEAD'].includes(req.method?.toUpperCase() || '') && bodyBuffer.length > 0;

            const response = await fetch(targetUrl, {
              method: req.method || 'GET',
              headers: forwardHeaders,
              body: isBodyAllowed ? bodyBuffer : undefined,
            });

            const rawBuffer = Buffer.from(await response.arrayBuffer());
            let finalBuffer = rawBuffer;

            // Auto-decompress if upstream responded with gzip/br/deflate
            const contentEncoding = (response.headers.get('content-encoding') || '').toLowerCase();
            if (contentEncoding.includes('gzip')) {
              try {
                finalBuffer = zlib.gunzipSync(rawBuffer);
              } catch (e) {
                console.warn('[Proxy Decompress Error - gzip]', e);
              }
            } else if (contentEncoding.includes('br')) {
              try {
                finalBuffer = zlib.brotliDecompressSync(rawBuffer);
              } catch (e) {
                console.warn('[Proxy Decompress Error - br]', e);
              }
            } else if (contentEncoding.includes('deflate')) {
              try {
                finalBuffer = zlib.inflateSync(rawBuffer);
              } catch (e) {
                console.warn('[Proxy Decompress Error - deflate]', e);
              }
            }

            const respHeaders: Record<string, string> = {
              'Access-Control-Allow-Origin': '*',
              'Content-Type': response.headers.get('content-type') || 'application/json',
            };

            res.writeHead(response.status, respHeaders);
            res.end(finalBuffer);
          } catch (err: any) {
            console.error('[API Proxy Error]', err);
            res.writeHead(502, {
              'Content-Type': 'application/json',
              'Access-Control-Allow-Origin': '*',
            });
            res.end(
              JSON.stringify({
                error: {
                  message: `本地代理转发至 [${targetUrl}] 失败: ${err.message || err}`,
                },
              })
            );
          }
        };

        if (req.readableEnded) {
          processRequest(Buffer.alloc(0));
        } else {
          const chunks: Buffer[] = [];
          req.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
          req.on('end', () => processRequest(Buffer.concat(chunks)));
          req.on('error', (err) => {
            res.writeHead(500, { 'Access-Control-Allow-Origin': '*' });
            res.end(JSON.stringify({ error: { message: err.message } }));
          });
        }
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

        // 1. Native API Routing
        if (url.startsWith('/api/native/')) {
          const handled = await NativeGateway.handleRequest(req, res);
          if (handled) return;
        }

        // 2. Static Outputs Serving
        if (url.startsWith('/outputs/')) {
          const relative = url.replace(/^\/outputs\//, '').split('?')[0];
          const filePath = path.join(FileService.getOutputDir(), relative);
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
            res.writeHead(200, {
              'Content-Type': mimeTypes[ext] || 'application/octet-stream',
              'Access-Control-Allow-Origin': '*',
            });
            fs.createReadStream(filePath).pipe(res);
            return;
          }
        }

        next();
      });

      // 3. WebSocket Upgrade for Real-time Collaboration
      if (server.httpServer) {
        server.httpServer.on('upgrade', (req, socket, head) => {
          if (req.url?.startsWith('/api/collab/ws')) {
            CollabService.handleUpgrade(req, socket, head);
          }
        });
      }
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), localApiProxyPlugin(), nativeBackendPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    host: true,
  },
});
