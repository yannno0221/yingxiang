// @vitest-environment node
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const { downloadVerifiedInstaller, validateUpdatePayload } = require('../../desktop/update-installer.cjs') as {
  downloadVerifiedInstaller: (payload: { version: string; downloadUrl: string; sha256: string }, options?: {
    fetcher?: typeof fetch;
    temporaryRoot?: string;
    maxBytes?: number;
    timeoutMs?: number;
    onProgress?: (progress: { phase: 'downloading' | 'verifying'; bytesWritten: number; totalBytes: number; percent: number | null }) => void;
  }) => Promise<{ installerPath: string; temporaryDirectory: string; bytesWritten: number; sha256: string; version: string }>;
  validateUpdatePayload: (payload: unknown) => { version: string; downloadUrl: string; sha256: string };
};

const tempRoots: string[] = [];
afterEach(async () => {
  await Promise.all(tempRoots.splice(0).map((root) => fs.rm(root, { recursive: true, force: true })));
});

describe('verified desktop installer update', () => {
  it('accepts only HTTPS installers with a valid version and SHA-256', () => {
    expect(validateUpdatePayload({ version: '1.8.0', downloadUrl: 'https://updates.example.com/app.exe', sha256: 'A'.repeat(64) }))
      .toMatchObject({ version: '1.8.0', sha256: 'a'.repeat(64) });
    expect(() => validateUpdatePayload({ version: 'latest', downloadUrl: 'https://updates.example.com/app.exe', sha256: 'a'.repeat(64) })).toThrow(/version/);
    expect(() => validateUpdatePayload({ version: '1.8.0', downloadUrl: 'http://updates.example.com/app.exe', sha256: 'a'.repeat(64) })).toThrow(/HTTPS/);
  });

  it('streams a verified package into a generated temp folder', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'yingxiang-update-test-'));
    tempRoots.push(root);
    const bytes = Buffer.from('signed installer fixture bytes');
    const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
    const fetcher = vi.fn().mockResolvedValue(new Response(bytes, { status: 200 }));

    const result = await downloadVerifiedInstaller({
      version: '1.8.0',
      downloadUrl: 'https://updates.example.com/releases/yingxiang.exe',
      sha256,
    }, { fetcher: fetcher as unknown as typeof fetch, temporaryRoot: root });

    expect(result.version).toBe('1.8.0');
    expect(result.sha256).toBe(sha256);
    expect(result.bytesWritten).toBe(bytes.length);
    expect(path.dirname(result.installerPath)).toBe(result.temporaryDirectory);
    expect(await fs.readFile(result.installerPath)).toEqual(bytes);
    expect(fetcher).toHaveBeenCalledWith('https://updates.example.com/releases/yingxiang.exe', expect.objectContaining({ redirect: 'follow' }));
  });

  it('deletes the partial download and refuses to return a package with a checksum mismatch', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'yingxiang-update-test-'));
    tempRoots.push(root);
    const fetcher = vi.fn().mockResolvedValue(new Response(Buffer.from('tampered installer'), { status: 200 }));

    await expect(downloadVerifiedInstaller({
      version: '1.8.0',
      downloadUrl: 'https://updates.example.com/releases/yingxiang.exe',
      sha256: '0'.repeat(64),
    }, { fetcher: fetcher as unknown as typeof fetch, temporaryRoot: root })).rejects.toThrow(/SHA-256 verification failed/);
    expect(await fs.readdir(root)).toEqual([]);
  });

  it('aborts downloads that exceed the configured package size limit', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'yingxiang-update-test-'));
    tempRoots.push(root);
    const fetcher = vi.fn().mockResolvedValue(new Response(Buffer.from('too long'), { status: 200 }));

    await expect(downloadVerifiedInstaller({
      version: '1.8.0',
      downloadUrl: 'https://updates.example.com/releases/yingxiang.exe',
      sha256: crypto.createHash('sha256').update('too long').digest('hex'),
    }, { fetcher: fetcher as unknown as typeof fetch, temporaryRoot: root, maxBytes: 3 })).rejects.toThrow(/exceeds/);
    expect(await fs.readdir(root)).toEqual([]);
  });

  it('rejects a download response redirected to an insecure URL', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'yingxiang-update-test-'));
    tempRoots.push(root);
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      url: 'http://updates.example.com/installer.exe',
      headers: new Headers(),
      body: new Response(Buffer.from('installer')).body,
    });

    await expect(downloadVerifiedInstaller({
      version: '1.8.0',
      downloadUrl: 'https://updates.example.com/releases/installer.exe',
      sha256: crypto.createHash('sha256').update('installer').digest('hex'),
    }, { fetcher: fetcher as unknown as typeof fetch, temporaryRoot: root })).rejects.toThrow(/redirected.*insecure/);
    expect(await fs.readdir(root)).toEqual([]);
  });

  it('times out a stalled download and cleans its temporary directory', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'yingxiang-update-test-'));
    tempRoots.push(root);
    const stalledBody = new ReadableStream<Uint8Array>({
      start(controller) { controller.enqueue(new Uint8Array([1, 2, 3])); },
    });
    const fetcher = vi.fn().mockResolvedValue(new Response(stalledBody, { status: 200 }));

    await expect(downloadVerifiedInstaller({
      version: '1.8.0',
      downloadUrl: 'https://updates.example.com/releases/yingxiang.exe',
      sha256: '0'.repeat(64),
    }, { fetcher: fetcher as unknown as typeof fetch, temporaryRoot: root, timeoutMs: 25 })).rejects.toThrow(/timed out|abort/i);
    expect(await fs.readdir(root)).toEqual([]);
  });

  it('reports download and SHA-256 verification progress events', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'yingxiang-update-test-'));
    tempRoots.push(root);
    const bytes = Buffer.from('installer-progress-payload');
    const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
    const fetcher = vi.fn().mockResolvedValue(
      new Response(bytes, { status: 200, headers: { 'content-length': String(bytes.length) } }),
    );
    const events: Array<{ phase: string; bytesWritten: number; totalBytes: number; percent: number | null }> = [];

    const result = await downloadVerifiedInstaller(
      { version: '1.8.3', downloadUrl: 'https://updates.example.com/releases/Yingxiang-1.8.3-x64-Setup.exe', sha256 },
      { fetcher: fetcher as unknown as typeof fetch, temporaryRoot: root, onProgress: (event) => events.push(event) },
    );

    expect(result.bytesWritten).toBe(bytes.length);
    expect(events.some((event) => event.phase === 'downloading')).toBe(true);
    expect(events[events.length - 1]).toEqual({
      phase: 'verifying',
      bytesWritten: bytes.length,
      totalBytes: bytes.length,
      percent: 100,
    });
  });
});
