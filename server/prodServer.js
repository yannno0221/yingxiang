/**
 * Production Full-Stack Web Server
 * Serves static dist build, proxy CORS API calls, and handles WebSocket collaboration.
 * Ready for Docker, Cloud VPS, Railway, Render, or Any Cloud Host.
 */
import http from 'http';
import fs from 'fs';
import path from 'path';
import { proxyRequest, resolvePathWithin } from './requestSecurity.js';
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

const server = http.createServer(async (req, res) => {
  const url = req.url || '/';

  // 1. CORS Preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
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

  // 3. Restricted remote AI proxy (same-origin frontend only; host allowlist in requestSecurity.js)
  if (url.startsWith('/api/proxy')) {
    const headerTarget = req.headers['x-target-url'];
    const targetUrl = (typeof headerTarget === 'string' ? headerTarget : null) ||
      new URL(url, 'http://localhost').searchParams.get('url');
    if (!targetUrl) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { message: 'Missing x-target-url header or url query param' } }));
      return;
    }
    await proxyRequest(req, res, targetUrl, { requireSameOrigin: true, rateLimit: { max: 120, windowMs: 60_000 } });
    return;
  }

  // 4. Static Asset Serving (SPA fallback to index.html)
  const requestedPath = new URL(url, 'http://localhost').pathname;
  let filePath = resolvePathWithin(DIST_DIR, requestedPath);
  if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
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

// Public collaboration is disabled until authenticated, room-aware collaboration is wired end-to-end.
server.on('upgrade', (_req, socket) => socket.destroy());

server.listen(PORT, '0.0.0.0', () => {
  console.log(`====================================================`);
  console.log(`🚀 公共网页版生产服务已启动！`);
  console.log(`📡 监听地址: http://0.0.0.0:${PORT}`);
  console.log(`🌍 任何公网访客均可直接访问此端口进行空间化创作！`);
  console.log(`====================================================`);
});
