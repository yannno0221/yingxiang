import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { selectWindowsDirectory } from '../server/folderPicker';

const mockPowerShell = (options: { code: number; output?: string; error?: string }) => {
  const child = new EventEmitter() as any;
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  child.kill = vi.fn();
  const spawnMock = vi.fn(() => child);
  const result = selectWindowsDirectory('D:\\Start Here', 'win32', spawnMock as any);
  if (options.output) child.stdout.write(options.output);
  if (options.error) child.stderr.write(options.error);
  child.emit('close', options.code);
  return { child, result, spawnMock };
};

describe('Windows output folder picker', () => {
  afterEach(() => vi.restoreAllMocks());

  it('returns the selected folder and launches a hidden STA PowerShell host', async () => {
    const selectedPath = 'D:\\Pictures\\AI Art';
    const encodedPath = Buffer.from(selectedPath, 'utf8').toString('base64');
    const { child, result, spawnMock } = mockPowerShell({ code: 0, output: encodedPath });
    await expect(result).resolves.toBe(selectedPath);
    expect(spawnMock).toHaveBeenCalledWith(
      'powershell.exe',
      expect.arrayContaining(['-STA', '-EncodedCommand', expect.any(String)]),
      expect.objectContaining({
        windowsHide: true,
        env: expect.objectContaining({ AI_CANVAS_INITIAL_OUTPUT_DIR: 'D:\\Start Here' }),
      }),
    );
    expect(child.kill).not.toHaveBeenCalled();
  });

  it('does not attempt to open a Windows dialog on other platforms', async () => {
    const spawnMock = vi.fn();
    await expect(selectWindowsDirectory('', 'linux', spawnMock as any)).rejects.toThrow('仅支持 Windows 桌面端');
    expect(spawnMock).not.toHaveBeenCalled();
  });

  it('treats closing the dialog as cancellation', async () => {
    const { result } = mockPowerShell({ code: 0 });
    await expect(result).resolves.toBeNull();
  });

  it('rejects picker process errors', async () => {
    const { child, result } = mockPowerShell({ code: 1, error: 'picker failed' });
    await expect(result).rejects.toThrow('picker failed');
    expect(child.kill).not.toHaveBeenCalled();
  });
});
