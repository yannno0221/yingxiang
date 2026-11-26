// @vitest-environment node
import fs from 'node:fs';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FileService } from '../server/fileService';
import { createBackendServer } from '../server/index';
import { SqliteService } from '../server/sqliteService';

describe('Packaged desktop backend server', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-canvas-desktop-'));
  const staticDir = path.join(tempRoot, 'dist');
  const outputDir = path.join(tempRoot, 'outputs');
  const databasePath = path.join(tempRoot, 'data', 'workspace.sqlite');
  const originalOutputDir = path.resolve(process.cwd(), 'outputs');
  const originalDatabasePath = SqliteService.getDatabasePath();
  let server: ReturnType<typeof createBackendServer>;
  let baseUrl = '';

  beforeAll(async () => {
    fs.mkdirSync(staticDir, { recursive: true });
    fs.mkdirSync(outputDir, { recursive: true });
    fs.writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html><title>desktop-shell</title>');
    fs.writeFileSync(path.join(staticDir, 'app.js'), 'window.ready = true;');
    fs.writeFileSync(path.join(outputDir, 'result.png'), Buffer.from([137, 80, 78, 71]));

    server = createBackendServer({ staticDir, databasePath, outputDir });
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', () => {
        const address = server.address();
        if (!address || typeof address === 'string') return reject(new Error('No loopback address'));
        baseUrl = `http://127.0.0.1:${address.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    if (server?.listening) await new Promise<void>((resolve) => server.close(() => resolve()));
    SqliteService.close();
    SqliteService.setDatabasePath(originalDatabasePath);
    FileService.setOutputDir(originalOutputDir);
    fs.rmSync(tempRoot, { recursive: true, force: true });
  });

  it('serves the production renderer and SPA routes', async () => {
    const root = await fetch(`${baseUrl}/`);
    expect(root.status).toBe(200);
    expect(await root.text()).toContain('desktop-shell');

    const route = await fetch(`${baseUrl}/projects/demo`);
    expect(route.status).toBe(200);
    expect(await route.text()).toContain('desktop-shell');

    const asset = await fetch(`${baseUrl}/app.js`);
    expect(asset.headers.get('content-type')).toContain('text/javascript');
    expect(await asset.text()).toContain('window.ready');
  });

  it('runs the native API against per-user SQLite and output paths', async () => {
    const health = await fetch(`${baseUrl}/api/native/health`);
    expect(health.status).toBe(200);
    expect(await health.json()).toMatchObject({
      status: 'ok',
      database: { filePath: databasePath, engine: 'node:sqlite' },
      outputDir,
    });

    const outputHead = await fetch(`${baseUrl}/outputs/result.png?verify=sha256`, { method: 'HEAD' });
    expect(outputHead.status).toBe(200);
    expect(outputHead.headers.get('content-length')).toBe('4');
    expect(outputHead.headers.get('x-content-sha256')).toBe(crypto.createHash('sha256').update(Buffer.from([137, 80, 78, 71])).digest('hex'));
    expect(await outputHead.arrayBuffer()).toHaveProperty('byteLength', 0);

    const output = await fetch(`${baseUrl}/outputs/result.png`);
    expect(output.status).toBe(200);
    expect(output.headers.get('content-type')).toBe('image/png');
    expect(Buffer.from(await output.arrayBuffer())).toEqual(Buffer.from([137, 80, 78, 71]));
  });

  it('updates viewport metadata in SQLite without syncing the node graph', async () => {
    const initialProject = {
      project: { id: 'viewport-project', title: 'Viewport project', viewport: { x: 0, y: 0, zoom: 1 }, createdAt: 1, updatedAt: 1 },
      nodes: [],
      edges: [],
    };
    const syncResponse = await fetch(baseUrl + '/api/native/sqlite/sync', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(initialProject),
    });
    expect(syncResponse.status).toBe(200);

    const viewport = { x: 240, y: -80, zoom: 0.6 };
    const updateResponse = await fetch(baseUrl + '/api/native/sqlite/project/viewport', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectId: 'viewport-project', viewport, updatedAt: 10 }),
    });
    expect(updateResponse.status).toBe(200);
    expect(await updateResponse.json()).toMatchObject({ success: true });

    const projectResponse = await fetch(baseUrl + '/api/native/sqlite/project?id=viewport-project');
    expect((await projectResponse.json()).data.project.viewport).toEqual(viewport);
  });

  it('rejects cross-origin requests and only exposes safe output files', async () => {
    const crossOrigin = await fetch(`${baseUrl}/api/native/health`, { headers: { Origin: 'http://attacker.invalid' } });
    expect(crossOrigin.status).toBe(403);

    const missingImage = await fetch(`${baseUrl}/outputs/%2e%2e%2fsecret.png`);
    expect(missingImage.status).toBe(404);

    const missingProxyTarget = await fetch(`${baseUrl}/api/proxy`);
    expect(missingProxyTarget.status).toBe(400);
  });
});


