/**
 * Production Full-Stack Web Server
 * Serves static dist build, proxy CORS API calls, and handles WebSocket collaboration.
 * Ready for Docker, Cloud VPS, Railway, Render, or Any Cloud Host.
 */
import http from 'http';
import fs from 'fs';
import path from 'path';
import { proxyRequest, resolvePathWithin } from './requestSecurity.js';
import { PublicCollabGateway, createCollabToken } from './collabGateway.js';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_VERSION = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../package.json'), 'utf8')).version;

const PORT = Number(process.env.PORT || 8080);
const DIST_DIR = path.resolve(process.env.WEB_DIST_DIR || path.resolve(__dirname, '../dist'));

const collabSecret = process.env.COLLAB_SECRET || '';
const collabAdminToken = process.env.COLLAB_ADMIN_TOKEN || '';
const collabOrigins = (process.env.COLLAB_ALLOWED_ORIGINS || '').split(',').map((origin) => origin.trim()).filter(Boolean);
const collabGateway = new PublicCollabGateway({ secret: collabSecret, allowedOrigins: collabOrigins });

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
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.end(JSON.stringify({ status: 'healthy', uptime: process.uptime(), version: APP_VERSION, collaboration: { enabled: Boolean(collabSecret), activeRooms: collabGateway.activeRooms() } }));
    return;
  }

  // 3. Issue short-lived room tokens only to an operator holding COLLAB_ADMIN_TOKEN.
  if (url === '/api/collab/token' && req.method === 'POST') {
    if (!collabAdminToken || req.headers['x-collab-admin-token'] !== collabAdminToken) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Collaboration token issuance is not authorized' }));
      return;
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of req) { size += chunk.length; if (size > 4096) { res.writeHead(413); res.end(); return; } chunks.push(chunk); }
    try {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
      const roomId = body.roomId;
      const expiresInSec = Math.max(60, Math.min(86400, Number(body.expiresInSec || 3600)));
      const token = createCollabToken(roomId, Date.now() + expiresInSec * 1000, collabSecret);
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ roomId, expiresAt: Date.now() + expiresInSec * 1000, token }));
    } catch (error) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }));
    }
    return;
  }

  // 4. Restricted remote AI proxy (same-origin frontend only; host allowlist in requestSecurity.js)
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

  // Public browser mode deliberately has no desktop filesystem, SQLite, MCP,
  // or native-agent gateway. Return JSON 404 instead of the SPA HTML so feature
  // detection and clients can degrade cleanly.
  const requestedPath = new URL(url, 'http://localhost').pathname;
  if (requestedPath.startsWith('/api/')) {
    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.end(JSON.stringify({ error: 'This API is not available in public web mode; browser data is stored in IndexedDB.' }));
    return;
  }

  // 5. Static Asset Serving (SPA fallback to index.html)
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

// Token-gated, room-aware collaboration. Disabled automatically when COLLAB_SECRET is absent.
server.on('upgrade', (req, socket, head) => {
  if (req.url?.startsWith('/api/collab/ws')) collabGateway.handleUpgrade(req, socket, head);
  else socket.destroy();
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`====================================================`);
  console.log(`🚀 公共网页版生产服务已启动！`);
  console.log(`📡 监听地址: http://0.0.0.0:${PORT}`);
  console.log(`🌍 任何公网访客均可直接访问此端口进行空间化创作！`);
  console.log(`====================================================`);
});
