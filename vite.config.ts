import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import zlib from 'zlib';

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

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), localApiProxyPlugin()],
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
