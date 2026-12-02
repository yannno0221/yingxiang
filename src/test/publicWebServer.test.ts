// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn, ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-canvas-public-web-'));
const distDir = path.join(tempDir, 'dist');
const rootHtml = '<!doctype html><html><body><div id="root">web-smoke-ready</div></body></html>';
const packageVersion = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8')).version;
let serverProcess: ChildProcess | null = null;
let baseUrl = '';

async function reservePort(): Promise<number> {
  const server = net.createServer();
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Could not reserve a web test port');
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return address.port;
}

async function waitForServer(url: string): Promise<void> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 60; attempt++) {
    if (serverProcess?.exitCode !== null && serverProcess?.exitCode !== undefined) {
      throw new Error('Public web server exited before becoming healthy');
    }
    try {
      const response = await fetch(url + '/api/health', { signal: AbortSignal.timeout(500) });
      if (response.ok) return;
    } catch (error) { lastError = error; }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('Public web server did not start: ' + String(lastError));
}

describe('public production Web server', () => {
  beforeAll(async () => {
    fs.mkdirSync(distDir, { recursive: true });
    fs.writeFileSync(path.join(distDir, 'index.html'), rootHtml, 'utf8');
    fs.writeFileSync(path.join(distDir, 'app.js'), 'window.webSmokeReady = true;', 'utf8');
    const port = await reservePort();
    baseUrl = 'http://127.0.0.1:' + port;
    serverProcess = spawn(process.execPath, [path.resolve('server/prodServer.js')], {
      cwd: process.cwd(),
      windowsHide: true,
      stdio: 'ignore',
      env: {
        ...process.env,
        PORT: String(port),
        WEB_DIST_DIR: distDir,
        COLLAB_SECRET: '',
        COLLAB_ADMIN_TOKEN: '',
        COLLAB_ALLOWED_ORIGINS: '',
      },
    });
    await waitForServer(baseUrl);
  }, 10000);

  afterAll(async () => {
    if (serverProcess && serverProcess.exitCode === null) {
      const exited = new Promise<void>((resolve) => serverProcess?.once('exit', () => resolve()));
      serverProcess.kill();
      await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 3000))]);
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('serves the production client and supports SPA routes', async () => {
    const [root, route, asset] = await Promise.all([
      fetch(baseUrl + '/'),
      fetch(baseUrl + '/projects/web-smoke'),
      fetch(baseUrl + '/app.js'),
    ]);
    expect(root.status).toBe(200);
    expect(root.headers.get('content-type')).toContain('text/html');
    expect(await root.text()).toContain('web-smoke-ready');
    expect(route.status).toBe(200);
    expect(await route.text()).toContain('web-smoke-ready');
    expect(asset.headers.get('content-type')).toContain('text/javascript');
    expect(await asset.text()).toContain('webSmokeReady');
  });

  it('reports health and explicitly rejects desktop-only APIs in browser mode', async () => {
    const health = await fetch(baseUrl + '/api/health');
    expect(health.status).toBe(200);
    expect(health.headers.get('cache-control')).toBe('no-store');
    expect(await health.json()).toMatchObject({ status: 'healthy', version: packageVersion });

    const nativeHealth = await fetch(baseUrl + '/api/native/health');
    expect(nativeHealth.status).toBe(404);
    expect(nativeHealth.headers.get('content-type')).toContain('application/json');
    expect(await nativeHealth.json()).toMatchObject({ error: expect.stringContaining('public web mode') });
  });

  it('keeps the same-origin AI proxy route available and validates missing targets', async () => {
    const response = await fetch(baseUrl + '/api/proxy', { method: 'POST' });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { message: expect.stringContaining('Missing') } });
  });
});
