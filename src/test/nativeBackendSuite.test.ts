import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import { NativeGateway } from '../server/nativeGateway';
import { FileService } from '../server/fileService';
import { SqliteService } from '../server/sqliteService';
import { McpProcessManager } from '../server/mcpService';
import { CollabService } from '../server/collabService';
import { DesktopAdapter } from '../services/desktopAdapter';

const { execFileMock } = vi.hoisted(() => ({ execFileMock: vi.fn() }));
vi.mock('child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('child_process')>();
  return { ...actual, execFile: execFileMock };
});


describe('Native Backend Suite & Full-Stack Engine', () => {
  const testOutputDir = path.resolve(__dirname, '../../test_outputs');
  const testDbDir = path.resolve(__dirname, '../../test_data');
  const testDbPath = path.join(testDbDir, 'test_workspace.sqlite');

  beforeEach(() => {
    execFileMock.mockReset();
    execFileMock.mockImplementation((_file: string, _args: unknown, optionsOrCallback: unknown, callback?: (error: Error | null) => void) => {
      const done = typeof optionsOrCallback === 'function' ? optionsOrCallback as (error: Error | null) => void : callback;
      done?.(null);
      return {} as any;
    });
    FileService.setOutputDir(testOutputDir);
    SqliteService.setDatabasePath(testDbPath);
  });

  afterEach(() => {
    // Safely close SQLite connection before removing files on Windows
    SqliteService.close();
    try {
      if (fs.existsSync(testOutputDir)) {
        fs.rmSync(testOutputDir, { recursive: true, force: true });
      }
      if (fs.existsSync(testDbDir)) {
        fs.rmSync(testDbDir, { recursive: true, force: true });
      }
    } catch {
      // ignore
    }
    FileService.setOutputDir(path.resolve(__dirname, '../../outputs'));
  });

  describe('FileService & Local Physical Disk Storage', () => {
    it('saves base64 image data directly to local physical disk', async () => {
      // 1x1 transparent png base64
      const samplePng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

      const res = await FileService.saveImage({
        dataUrlOrBase64: samplePng,
        nodeId: 'node-test-123',
        format: 'png',
      });

      expect(res.success).toBe(true);
      expect(fs.existsSync(res.absolutePath)).toBe(true);
      expect(res.fileSize).toBeGreaterThan(0);
      expect(res.filename).toContain('node-test-123');
    });

    it('rejects path traversal filenames instead of writing outside the output folder', async () => {
      const samplePng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
      await expect(FileService.saveImage({ dataUrlOrBase64: samplePng, filename: '../../escaped.png' })).rejects.toThrow('simple file name');
      expect(FileService.listGeneratedImages()).toHaveLength(0);
    });

    it('reports remote image download failures instead of saving a fake transparent pixel', async () => {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new Error('offline')));
      await expect(FileService.saveImage({ dataUrlOrBase64: 'https://images.example.test/result.png' })).rejects.toThrow('Unable to download image');
      expect(FileService.listGeneratedImages()).toHaveLength(0);
      vi.unstubAllGlobals();
    });

    it('lists generated physical images from output directory', async () => {
      const samplePng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

      await FileService.saveImage({
        dataUrlOrBase64: samplePng,
        nodeId: 'node-list-1',
        format: 'png',
      });
      await FileService.saveImage({
        dataUrlOrBase64: samplePng,
        nodeId: 'node-list-2',
        format: 'png',
      });

      const list = FileService.listGeneratedImages();
      expect(list.length).toBeGreaterThanOrEqual(2);
      expect(list.some((item) => item.filename.includes('node-list-1'))).toBe(true);
      expect(list.some((item) => item.filename.includes('node-list-2'))).toBe(true);
    });

    it('saves multiple concurrent images with identical node prefixes without filename collisions', async () => {
      const samplePng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
      const results = await Promise.all(
        Array.from({ length: 6 }, () =>
          FileService.saveImage({
            dataUrlOrBase64: samplePng,
            nodeId: 'node-1765380180123-abc',
            format: 'png',
          })
        )
      );
      expect(results).toHaveLength(6);
      expect(new Set(results.map((r) => r.filename)).size).toBe(6);
    });

    it('lists nested output images with URLs and safely deletes only requested image files', () => {
      const nestedDir = path.join(testOutputDir, 'nested');
      fs.mkdirSync(nestedDir, { recursive: true });
      fs.writeFileSync(path.join(nestedDir, 'render final.png'), 'image-bytes');
      const outsideFile = path.join(testDbDir, 'keep.png');
      fs.mkdirSync(testDbDir, { recursive: true });
      fs.writeFileSync(outsideFile, 'must-remain');

      const listed = FileService.listGeneratedImages();
      expect(listed[0]).toMatchObject({
        filename: 'render final.png',
        relativePath: 'nested/render final.png',
        url: '/outputs/nested/render%20final.png',
      });

      const result = FileService.deleteGeneratedImages(['nested/render final.png', '../test_data/keep.png', 'nested/../render.png', 'nested/render.txt']);
      expect(result.deletedRelativePaths).toEqual(['nested/render final.png']);
      expect(result.failedRelativePaths).toEqual(['../test_data/keep.png', 'nested/../render.png', 'nested/render.txt']);
      expect(fs.existsSync(path.join(nestedDir, 'render final.png'))).toBe(false);
      expect(fs.existsSync(outsideFile)).toBe(true);
    });

    it('serves history image metadata and deletes selected output files through the local gateway', async () => {
      const imagePath = path.join(FileService.getOutputDir(), 'gateway-image.png');
      fs.writeFileSync(imagePath, 'image-content');
      const request = (method: string, url: string, body = '') => {
        const req = Readable.from(body ? [body] : []) as any;
        req.method = method;
        req.url = url;
        req.headers = { host: 'localhost' };
        req.socket = { remoteAddress: '127.0.0.1' };
        return req;
      };
      const response = () => {
        const output = { statusCode: 0, body: '', writeHead(statusCode: number) { this.statusCode = statusCode; }, end(body = '') { this.body = body; } };
        return output;
      };

      const listResponse = response();
      await NativeGateway.handleRequest(request('GET', '/api/native/fs/history-images?limit=10'), listResponse as any);
      expect(listResponse.statusCode).toBe(200);
      expect(JSON.parse(listResponse.body).images).toEqual(expect.arrayContaining([
        expect.objectContaining({ relativePath: 'gateway-image.png', url: '/outputs/gateway-image.png' }),
      ]));

      const deleteResponse = response();
      await NativeGateway.handleRequest(request('DELETE', '/api/native/fs/history-images', JSON.stringify({ relativePaths: ['gateway-image.png'] })), deleteResponse as any);
      expect(deleteResponse.statusCode).toBe(200);
      expect(JSON.parse(deleteResponse.body)).toMatchObject({ success: true, deletedRelativePaths: ['gateway-image.png'] });
      expect(fs.existsSync(imagePath)).toBe(false);
    });

    it('does not follow output-folder junctions when scanning or deleting images', () => {
      const nestedDir = path.join(testOutputDir, 'nested-link');
      const outsideFile = path.join(testDbDir, 'outside.png');
      fs.mkdirSync(testDbDir, { recursive: true });
      fs.writeFileSync(outsideFile, 'keep');
      try {
        fs.symlinkSync(testDbDir, nestedDir, 'junction');
      } catch {
        return; // Junction creation is restricted on some Windows configurations.
      }

      expect(FileService.listGeneratedImages().some((image) => image.relativePath.startsWith('nested-link/'))).toBe(false);
      const result = FileService.deleteGeneratedImages(['nested-link/outside.png']);
      expect(result.deletedRelativePaths).toEqual([]);
      expect(result.failedRelativePaths).toEqual(['nested-link/outside.png']);
      expect(fs.existsSync(outsideFile)).toBe(true);
    });

    it('handles revealInExplorer gracefully without crashing', async () => {
      const res = await FileService.revealInExplorer(FileService.getOutputDir());
      expect(res.success).toBe(true);
      expect(res.message).toContain('资源管理器');
    });
  });

  describe('SqliteService & Single-File Database Persistence', () => {
    it('initializes database and syncs complete project topology', () => {
      const testProject = {
        id: 'proj-unit-test-1',
        title: 'Native SQLite Test Project',
        description: 'Testing native database engine',
        viewport: { x: 100, y: 200, zoom: 1.5 },
      };

      const testNodes = [
        {
          id: 'node-sql-1',
          type: 'imageNode',
          position: { x: 50, y: 150 },
          width: 320,
          height: 480,
          data: { title: '母节点', params: { prompt: 'A futuristic city' } },
        },
        {
          id: 'node-sql-2',
          type: 'imageNode',
          position: { x: 450, y: 150 },
          width: 320,
          height: 480,
          data: { title: '子节点', params: { prompt: 'A futuristic city at night' } },
        },
      ];

      const testEdges = [
        {
          id: 'edge-sql-1',
          source: 'node-sql-1',
          target: 'node-sql-2',
          type: 'smoothstep',
          animated: true,
          data: { label: '演化衍生' },
        },
      ];

      const syncRes = SqliteService.syncProject({
        project: testProject,
        nodes: testNodes,
        edges: testEdges,
      });

      expect(syncRes.success).toBe(true);

      // Verify read-back from SQLite
      const retrieved = SqliteService.getProject('proj-unit-test-1');
      expect(retrieved).not.toBeNull();
      expect(retrieved?.project.title).toBe('Native SQLite Test Project');
      expect(retrieved?.nodes.length).toBe(2);
      expect(retrieved?.nodes[0].data.title).toBe('母节点');
      expect(retrieved?.edges.length).toBe(1);
      expect(retrieved?.edges[0].source).toBe('node-sql-1');
      expect(retrieved?.edges[0].target).toBe('node-sql-2');
    });

    it('rolls back a failed snapshot sync and keeps the prior complete project', () => {
      SqliteService.syncProject({ project: { id: 'rollback-test', title: 'before' }, nodes: [{ id: 'kept', type: 'imageNode', position: { x: 1, y: 2 }, data: {} }], edges: [] });
      const failed = SqliteService.syncProject({ project: { id: 'rollback-test', title: 'after' }, nodes: [], edges: [{ id: 'duplicate', source: 'kept', target: 'other' }, { id: 'duplicate', source: 'other', target: 'kept' }] } as any);
      expect(failed.success).toBe(false);
      const restored = SqliteService.getProject('rollback-test');
      expect(restored?.project.title).toBe('before');
      expect(restored?.nodes.map((node) => node.id)).toEqual(['kept']);
    });

    it('deletes a project snapshot without touching other projects', () => {
      SqliteService.syncProject({ project: { id: 'delete-me', title: 'Delete me' }, nodes: [{ id: 'delete-node', type: 'imageNode', data: {} }], edges: [] });
      SqliteService.syncProject({ project: { id: 'keep-me', title: 'Keep me' }, nodes: [{ id: 'keep-node', type: 'imageNode', data: {} }], edges: [] });

      const deleted = SqliteService.deleteProject('delete-me');

      expect(deleted.success).toBe(true);
      expect(SqliteService.getProject('delete-me')).toBeNull();
      expect(SqliteService.getProject('keep-me')?.project.title).toBe('Keep me');
      expect(SqliteService.deleteProject('../outside').success).toBe(false);
    });
    it('creates physical backup snapshots and reports stats accurately', () => {
      SqliteService.syncProject({
        project: { id: 'p1', title: 'Backup Test' },
        nodes: [{ id: 'n1', type: 'imageNode', data: {} }],
        edges: [],
      });

      const stats = SqliteService.getStats();
      expect(stats.projectsCount).toBeGreaterThanOrEqual(1);
      expect(stats.nodesCount).toBeGreaterThanOrEqual(1);
      expect(stats.fileSizeBytes).toBeGreaterThan(0);

      const backup = SqliteService.createBackup();
      expect(backup.success).toBe(true);
      expect(fs.existsSync(backup.backupPath)).toBe(true);
      expect(backup.size).toBeGreaterThan(0);
    });
  });

  describe('CollabService Multi-Client Coordination', () => {
    it('manages rooms and members accurately', () => {
      expect(CollabService.getActiveRoomsCount()).toBe(0);
      expect(CollabService.getRoomMembers('test-room')).toEqual([]);
    });
  });

  describe('DesktopAdapter Dual-Mode Platform Bridge', () => {
    it('detects desktop app mode and web platform correctly', () => {
      // In Node test environment, window.__TAURI__ is undefined
      expect(DesktopAdapter.isTauri).toBe(false);

      // Test Desktop revealInExplorer fallback in browser environment
      return DesktopAdapter.revealInExplorer('D:\\image agent\\outputs\\test.png').then((res) => {
        expect(res.success).toBe(true);
      });
    });
  });
});
