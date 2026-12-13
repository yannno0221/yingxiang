import http, { IncomingMessage, ServerResponse } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { NativeGateway } from './nativeGateway';
import { CollabService } from './collabService';
import { FileService } from './fileService';
import { SqliteService } from './sqliteService';
import { CanvasMcpBridgeService } from './canvasMcpBridgeService';
import { isLocalRequest, proxyRequest, resolvePathWithin } from '../../server/requestSecurity.js';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

export interface BackendServerOptions {
  staticDir?: string;
  databasePath?: string;
  outputDir?: string;
  allowLocalProxyTargets?: boolean;
  canvasMcpStdioScriptPath?: string;
  desktopExecutablePath?: string;
  appVersion?: string;
}

const sendJson = (res: ServerResponse, statusCode: number, body: unknown) => {
  if (res.headersSent || res.destroyed) return;
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
};

const serveFile = (res: ServerResponse, filePath: string) => {
  const extension = path.extname(filePath).toLowerCase();
  const isHtml = extension === '.html';
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[extension] || 'application/octet-stream',
    'Cache-Control': isHtml ? 'no-cache' : 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
  });
  fs.createReadStream(filePath).pipe(res);
};

export function createBackendServer(options: BackendServerOptions = {}) {
  const staticDir = options.staticDir ? path.resolve(options.staticDir) : null;
  if (options.databasePath) SqliteService.setDatabasePath(options.databasePath);
  if (options.outputDir) FileService.setOutputDir(options.outputDir);
  CanvasMcpBridgeService.configureRuntime({
    stdioScriptPath: options.canvasMcpStdioScriptPath,
    desktopExecutablePath: options.desktopExecutablePath,
    appVersion: options.appVersion,
  });

  const server = http.createServer(async (req, res) => {
    const requestUrl = req.url || '/';

    if (req.method === 'OPTIONS' && requestUrl.startsWith('/api/')) {
      if (!isLocalRequest(req)) {
        sendJson(res, 403, { error: 'Local API endpoints are only available to same-origin loopback clients' });
        return;
      }
      res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, X-Target-URL' });
      res.end();
      return;
    }

    if (requestUrl === '/api/health' || requestUrl === '/healthz') {
      sendJson(res, 200, { status: 'healthy', version: '1.0.0', platform: process.platform });
      return;
    }

    if (requestUrl.startsWith('/api/proxy')) {
      if (!isLocalRequest(req)) {
        sendJson(res, 403, { error: { message: 'Local proxy accepts same-origin loopback requests only' } });
        return;
      }
      const targetUrl = typeof req.headers['x-target-url'] === 'string'
        ? req.headers['x-target-url']
        : new URL(requestUrl, 'http://localhost').searchParams.get('url');
      if (!targetUrl) {
        sendJson(res, 400, { error: { message: 'Missing x-target-url header or url query param' } });
        return;
      }
      await proxyRequest(req, res, targetUrl, {
        requireSameOrigin: true,
        allowLocalTargets: options.allowLocalProxyTargets ?? true,
        rateLimit: { max: 120, windowMs: 60_000 },
      });
      return;
    }

    if (requestUrl === '/api/mcp' || requestUrl.startsWith('/api/mcp/') || requestUrl.startsWith('/api/mcp?')) {
      const handled = await CanvasMcpBridgeService.handleHttpRequest(req, res);
      if (handled) return;
    }

    if (requestUrl.startsWith('/api/native/')) {
      if (!isLocalRequest(req)) {
        sendJson(res, 403, { error: 'Native endpoints are available to same-origin loopback clients only' });
        return;
      }
      const handled = await NativeGateway.handleRequest(req, res);
      if (handled) return;
    }

    const pathname = new URL(requestUrl, 'http://localhost').pathname;
    if (pathname.startsWith('/outputs/')) {
      const relative = pathname.replace(/^\/outputs\//, '');
      const filePath = resolvePathWithin(FileService.getOutputDir(), relative);
      if (filePath && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        const extension = path.extname(filePath).toLowerCase();
        const stat = fs.statSync(filePath);
        const headers: Record<string, string | number> = {
          'Content-Type': MIME_TYPES[extension] || 'application/octet-stream',
          'Content-Length': stat.size,
          'X-Content-Type-Options': 'nosniff',
        };
        const verifyOutputHash = new URL(requestUrl, 'http://localhost').searchParams.get('verify') === 'sha256';
        if (req.method === 'HEAD' && verifyOutputHash) {
          try { headers['X-Content-SHA256'] = await FileService.getOutputFileSha256(filePath); }
          catch { sendJson(res, 404, { error: 'Image not found' }); return; }
        }
        res.writeHead(200, headers);
        if (req.method === 'HEAD') res.end();
        else fs.createReadStream(filePath).pipe(res);
        return;
      }
      sendJson(res, 404, { error: 'Image not found' });
      return;
    }

    if (staticDir) {
      const requestedPath = pathname === '/' ? '/index.html' : pathname;
      const filePath = resolvePathWithin(staticDir, requestedPath);
      if (filePath && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        serveFile(res, filePath);
        return;
      }
      const indexPath = path.join(staticDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        serveFile(res, indexPath);
        return;
      }
    }

    sendJson(res, 404, { error: 'Not Found' });
  });

  server.on('upgrade', (req, socket, head) => {
    if (req.url?.startsWith('/api/native/canvas-bridge/ws') && isLocalRequest(req)) {
      CanvasMcpBridgeService.handleBridgeUpgrade(req, socket, head);
      return;
    }
    if (req.url?.startsWith('/api/collab/ws') && isLocalRequest(req)) {
      CollabService.handleUpgrade(req, socket, head);
      return;
    }
    socket.destroy();
  });

  return server;
}
