/**
 * Production Full-Stack Web Server
 * Serves static dist build, proxy CORS API calls, and handles WebSocket collaboration.
 * Ready for Docker, Cloud VPS, Railway, Render, or Any Cloud Host.
 */
import http from 'http';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 8080);
const DIST_DIR = path.resolve(__dirname, '../dist');

const MIME_TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

// Simple In-memory Collab Room Manager for public web
const rooms = new Map();

function handleWsUpgrade(req, socket, head) {
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }

  import('crypto').then(({ default: crypto }) => {
    const acceptValue = crypto
      .createHash('sha1')
      .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
      .digest('base64');

    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${acceptValue}\r\n\r\n`
    );

    const client = { socket, roomId: 'default', user: { id: `u_${Date.now()}` } };

    socket.on('data', (chunk) => {
      // Basic broadcast to same room
      for (const [s, c] of rooms.entries()) {
        if (s !== socket && s.writable && !s.destroyed) {
          try { s.write(chunk); } catch {}
        }
      }
    });

    socket.on('close', () => rooms.delete(socket));
    socket.on('error', () => rooms.delete(socket));
    rooms.set(socket, client);
  });
}

const server = http.createServer(async (req, res) => {
  const url = req.url || '/';

  // 1. CORS Preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': '*',
    });
    res.end();
    return;
  }

  // 2. Health check
  if (url === '/api/health' || url === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'healthy', uptime: process.uptime(), version: '1.0.0' }));
    return;
  }

  // 3. Remote AI CORS Proxy (/api/proxy)
  if (url.startsWith('/api/proxy')) {
    const targetUrl =
      (req.headers['x-target-url']) ||
      new URL(url, 'http://localhost').searchParams.get('url');

    if (!targetUrl) {
      res.writeHead(400, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
      res.end(JSON.stringify({ error: { message: 'Missing x-target-url header' } }));
      return;
    }

    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', async () => {
      try {
        const bodyBuffer = Buffer.concat(chunks);
        const forwardHeaders = {};
        for (const [k, v] of Object.entries(req.headers)) {
          const lk = k.toLowerCase();
          if (!['host', 'x-target-url', 'connection', 'content-length', 'origin', 'referer', 'accept-encoding'].includes(lk)) {
            if (typeof v === 'string') forwardHeaders[k] = v;
          }
        }

        const isBodyAllowed = !['GET', 'HEAD'].includes(req.method || '') && bodyBuffer.length > 0;
        const upstream = await fetch(targetUrl, {
          method: req.method,
          headers: forwardHeaders,
          body: isBodyAllowed ? bodyBuffer : undefined,
        });

        const raw = Buffer.from(await upstream.arrayBuffer());
        let finalBuf = raw;
        const encoding = (upstream.headers.get('content-encoding') || '').toLowerCase();
        if (encoding.includes('gzip')) {
          try { finalBuf = zlib.gunzipSync(raw); } catch {}
        }

        res.writeHead(upstream.status, {
          'Access-Control-Allow-Origin': '*',
          'Content-Type': upstream.headers.get('content-type') || 'application/json',
        });
        res.end(finalBuf);
      } catch (err) {
        res.writeHead(502, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
        res.end(JSON.stringify({ error: { message: `Proxy Error: ${err.message}` } }));
      }
    });
    return;
  }

  // 4. Static Asset Serving (SPA fallback to index.html)
  let filePath = path.join(DIST_DIR, url.split('?')[0]);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
    });
    fs.createReadStream(filePath).pipe(res);
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('Not Found');
});

server.on('upgrade', (req, socket, head) => {
  if (req.url?.startsWith('/api/collab/ws')) {
    handleWsUpgrade(req, socket, head);
  } else {
    socket.destroy();
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`====================================================`);
  console.log(`🚀 公共网页版生产服务已启动！`);
  console.log(`📡 监听地址: http://0.0.0.0:${PORT}`);
  console.log(`🌍 任何公网访客均可直接访问此端口进行空间化创作！`);
  console.log(`====================================================`);
});
