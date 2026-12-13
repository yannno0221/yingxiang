import { describe, expect, it, vi } from 'vitest';
import { checkForUpdates, compareSemver } from '../services/updateChecker';

describe('Update feed checker', () => {
  it('compares stable and prerelease versions', () => {
    expect(compareSemver('1.10.0', '1.9.9')).toBeGreaterThan(0);
    expect(compareSemver('1.0.0', '1.0.0-rc.1')).toBeGreaterThan(0);
    expect(compareSemver('1.0.0-rc.2', '1.0.0-rc.10')).toBeLessThan(0);
    expect(() => compareSemver('latest', '1.0.0')).toThrow();
  });

  it('reports unconfigured rather than claiming the app is up to date', async () => {
    await expect(checkForUpdates('1.0.1', '')).resolves.toMatchObject({ status: 'unconfigured' });
  });

  it('detects a newer release and resolves relative HTTPS downloads', async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ version: '1.1.0', downloadUrl: './AI-Infinite-Canvas-Setup.exe', sha256: 'a'.repeat(64), releaseNotes: 'Fixes and refinements' }) });
    const result = await checkForUpdates('1.0.1', 'https://updates.example.com/stable/latest.json', fetcher as unknown as typeof fetch);
    expect(result).toMatchObject({ status: 'available', latestVersion: '1.1.0', manifest: { downloadUrl: 'https://updates.example.com/stable/AI-Infinite-Canvas-Setup.exe', sha256: 'a'.repeat(64) } });
    expect(fetcher).toHaveBeenCalledWith('https://updates.example.com/stable/latest.json', expect.objectContaining({ cache: 'no-store' }));
  });

  it('rejects insecure manifest and download URLs', async () => {
    await expect(checkForUpdates('1.0.1', 'http://updates.example.com/latest.json')).rejects.toThrow(/HTTPS/);
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ version: '1.1.0', downloadUrl: 'http://updates.example.com/setup.exe', sha256: 'a'.repeat(64) }) });
    await expect(checkForUpdates('1.0.1', 'https://updates.example.com/latest.json', fetcher as unknown as typeof fetch)).rejects.toThrow(/HTTPS/);
  });

  it('rejects update manifests without a well-formed SHA-256 checksum', async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ version: '1.1.0', downloadUrl: './setup.exe' }) });
    await expect(checkForUpdates('1.0.1', 'https://updates.example.com/latest.json', fetcher as unknown as typeof fetch)).rejects.toThrow(/SHA-256/);
  });
});
