import { Readable } from 'node:stream';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NativeGateway } from '../server/nativeGateway';
import { FileService } from '../server/fileService';

const { selectWindowsDirectoryMock } = vi.hoisted(() => ({ selectWindowsDirectoryMock: vi.fn() }));
vi.mock('../server/folderPicker', () => ({ selectWindowsDirectory: selectWindowsDirectoryMock }));

const makeRequest = (body: unknown) => {
  const req = Readable.from([JSON.stringify(body)]) as any;
  req.method = 'POST';
  req.url = '/api/native/dialog/select-directory';
  req.headers = { host: 'localhost' };
  req.socket = { remoteAddress: '127.0.0.1' };
  return req;
};

const makeResponse = () => ({
  statusCode: 0,
  body: '',
  writeHead(statusCode: number) { this.statusCode = statusCode; },
  end(body = '') { this.body = body; },
});

describe('native folder selection route', () => {
  afterEach(() => { vi.restoreAllMocks(); selectWindowsDirectoryMock.mockReset(); });

  it('opens the native picker at the current directory and applies the selected directory', async () => {
    const selectedPath = 'D:\\Pictures\\AI Art';
    selectWindowsDirectoryMock.mockResolvedValue(selectedPath);
    const setOutputDirSpy = vi.spyOn(FileService, 'setOutputDir').mockReturnValue(selectedPath);
    const response = makeResponse();

    await NativeGateway.handleRequest(makeRequest({ initialDirectory: 'D:\\AI Infinite Canvas\\studio\\outputs' }), response as any);

    expect(selectWindowsDirectoryMock).toHaveBeenCalledWith('D:\\AI Infinite Canvas\\studio\\outputs');
    expect(setOutputDirSpy).toHaveBeenCalledWith(selectedPath);
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toEqual({ success: true, outputDir: selectedPath });
  });

  it('returns a cancellation result without changing the output directory', async () => {
    selectWindowsDirectoryMock.mockResolvedValue(null);
    const setOutputDirSpy = vi.spyOn(FileService, 'setOutputDir');
    const response = makeResponse();

    await NativeGateway.handleRequest(makeRequest({ initialDirectory: 'D:\\Start' }), response as any);

    expect(setOutputDirSpy).not.toHaveBeenCalled();
    expect(JSON.parse(response.body)).toEqual({ success: false, canceled: true });
  });
});
