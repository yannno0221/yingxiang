import { describe, expect, it, vi } from 'vitest';
import {
  checkForUpdates,
  compareSemver,
  createDefaultUpdateFetcher,
  DEFAULT_UPDATE_MANIFEST_URL,
  getEffectiveUpdateManifestUrl,
} from '../services/updateChecker';
import { useUpdateStore } from '../store/updateStore';
import { useSettingsStore } from '../store/settingsStore';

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

  it('falls back cleanly to the official GitHub Releases manifest URL', () => {
    expect(DEFAULT_UPDATE_MANIFEST_URL).toBe(
      'https://github.com/yannno0221/yingxiang/releases/latest/download/latest.json',
    );
    expect(getEffectiveUpdateManifestUrl('', '')).toBe(DEFAULT_UPDATE_MANIFEST_URL);
    expect(getEffectiveUpdateManifestUrl('', 'https://env.example.com/latest.json')).toBe('https://env.example.com/latest.json');
    expect(getEffectiveUpdateManifestUrl('https://custom.example.com/latest.json', 'https://env.example.com/latest.json')).toBe(
      'https://custom.example.com/latest.json',
    );
  });

  it('uses Electron desktopNetFetch when present to bypass renderer CORS', async () => {
    const payload = JSON.stringify({
      version: '9.9.9',
      downloadUrl: './Yingxiang-9.9.9-x64-Setup.exe',
      sha256: 'b'.repeat(64),
    });
    const desktopNetFetch = vi.fn().mockResolvedValue({
      status: 200,
      statusText: 'OK',
      headers: [['content-type', 'application/json']],
      body: new TextEncoder().encode(payload),
    });
    const prevDesktopNetFetch = (window as any).desktopNetFetch;
    (window as any).desktopNetFetch = desktopNetFetch;
    try {
      const fetcher = createDefaultUpdateFetcher();
      const result = await checkForUpdates('1.8.2', DEFAULT_UPDATE_MANIFEST_URL, fetcher);
      expect(desktopNetFetch).toHaveBeenCalledWith(
        expect.objectContaining({ url: DEFAULT_UPDATE_MANIFEST_URL, method: 'GET' }),
      );
      expect(result).toMatchObject({
        status: 'available',
        latestVersion: '9.9.9',
        manifest: {
          downloadUrl: 'https://github.com/yannno0221/yingxiang/releases/latest/download/Yingxiang-9.9.9-x64-Setup.exe',
        },
      });
    } finally {
      if (prevDesktopNetFetch === undefined) delete (window as any).desktopNetFetch;
      else (window as any).desktopNetFetch = prevDesktopNetFetch;
    }
  });

  it('suppresses noisy error state during silent startup update checks', async () => {
    const prevDesktopNetFetch = (window as any).desktopNetFetch;
    (window as any).desktopNetFetch = vi.fn().mockRejectedValue(new Error('Network offline'));
    useSettingsStore.setState({ updateManifestUrl: '' });
    useUpdateStore.setState({ errorMessage: '', checkResult: null, isChecking: false });
    try {
      const silentResult = await useUpdateStore.getState().checkUpdates({ silent: true });
      expect(silentResult).toBeNull();
      expect(useUpdateStore.getState().errorMessage).toBe('');

      const manualResult = await useUpdateStore.getState().checkUpdates({ silent: false });
      expect(manualResult).toBeNull();
      expect(useUpdateStore.getState().errorMessage).toContain('Network offline');
    } finally {
      if (prevDesktopNetFetch === undefined) delete (window as any).desktopNetFetch;
      else (window as any).desktopNetFetch = prevDesktopNetFetch;
    }
  });
});
