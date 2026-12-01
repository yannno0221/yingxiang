import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import { SqliteService } from '../server/sqliteService';
import { NativeGateway } from '../server/nativeGateway';

/**
 * 真实用户数据回归：1.1.4 起把 nodes.data_json 里的整张图 Base64 迁移为
 * web-image:// 与 /outputs/ 轻量引用后，SQLite 只会把释放的页放进 freelist，
 * 物理文件不会自动缩小。这些用例锁定「空间统计 + 回收 + 数据完整」的行为。
 */
describe('SQLite space reclamation', () => {
  const testDbDir = path.resolve(__dirname, '../../test_data_reclaim');
  const testDbPath = path.join(testDbDir, 'reclaim.sqlite');

  const removeDir = () => {
    try {
      if (fs.existsSync(testDbDir)) fs.rmSync(testDbDir, { recursive: true, force: true });
    } catch {
      // Windows 上句柄未释放时忽略，下一次用例会覆盖
    }
  };

  /** 造一批体积可观的历史节点数据，模拟旧版内嵌 Data URI 的写入量 */
  const buildHeavyNodes = (count: number, payloadSize: number) =>
    Array.from({ length: count }, (_, index) => ({
      id: 'heavy-node-' + index,
      type: 'imageNode',
      position: { x: index * 40, y: 0 },
      data: {
        imageUrl: 'data:image/png;base64,' + 'A'.repeat(payloadSize),
        prompt: 'legacy base64 payload',
      },
    }));

  beforeEach(() => {
    removeDir();
    fs.mkdirSync(testDbDir, { recursive: true });
    SqliteService.close();
    SqliteService.setDatabasePath(testDbPath);
  });

  afterEach(() => {
    SqliteService.close();
    removeDir();
  });

  it('reports page-level usage and reclaims free pages left by legacy base64 migration', () => {
    const heavy = buildHeavyNodes(8, 512 * 1024);
    const firstSync = SqliteService.syncProject({
      project: { id: 'reclaim-proj', title: 'Reclaim' },
      nodes: heavy,
      edges: [],
    });
    expect(firstSync.success).toBe(true);

    const bloatBefore = SqliteService.getStats().fileSizeBytes;
    expect(bloatBefore).toBeGreaterThan(4 * 1024 * 1024);

    // 迁移后的等价形态：同样数量的节点，但只保留轻量资产引用
    const light = heavy.map((node) => ({
      ...node,
      data: { imageUrl: 'web-image://asset-' + node.id, prompt: 'legacy base64 payload' },
    }));
    expect(SqliteService.syncProject({
      project: { id: 'reclaim-proj', title: 'Reclaim' },
      nodes: light,
      edges: [],
    }).success).toBe(true);

    const fragmented = SqliteService.getSpaceUsage();
    expect(fragmented).not.toBeNull();
    expect(fragmented!.freePageCount).toBeGreaterThan(0);
    expect(fragmented!.freeBytes).toBeGreaterThan(1024 * 1024);
    expect(fragmented!.freeRatio).toBeGreaterThan(0.5);
    expect(SqliteService.getStats().reclaimableBytes).toBeGreaterThan(1024 * 1024);

    const result = SqliteService.reclaimSpace({ force: true });
    expect(result.success).toBe(true);
    expect(result.skipped).toBe(false);
    expect(result.reclaimedBytes).toBeGreaterThan(1024 * 1024);
    expect(result.afterBytes).toBeLessThan(result.beforeBytes);

    // 数据完整性：轻量引用必须原样保留
    const restored = SqliteService.getProject('reclaim-proj');
    expect(restored?.nodes).toHaveLength(light.length);
    expect(restored?.nodes[0].data.imageUrl).toBe('web-image://asset-heavy-node-0');

    const after = SqliteService.getSpaceUsage();
    expect(after!.freePageCount).toBe(0);
    expect(after!.autoVacuumMode).toBe(2);
    expect(fs.statSync(testDbPath).size).toBe(result.afterBytes);
  });

  it('skips aggressive VACUUM below the automatic threshold and loops incremental mode', () => {
    SqliteService.syncProject({
      project: { id: 'small-proj', title: 'Small' },
      nodes: [{ id: 'n1', type: 'imageNode', data: { prompt: 'tiny' } }],
      edges: [],
    });

    const auto = SqliteService.reclaimSpace({ reason: 'startup' });
    expect(auto.success).toBe(true);
    expect(auto.skipped).toBe(true);
    expect(auto.reclaimedBytes).toBe(0);
    expect(auto.message).toContain('阈值');

    const forced = SqliteService.reclaimSpace({ force: true });
    expect(forced.success).toBe(true);
    expect(forced.beforeBytes).toBeGreaterThan(0);
    expect(SqliteService.getProject('small-proj')?.nodes).toHaveLength(1);

    const second = SqliteService.reclaimSpace({ force: true });
    expect(second.success).toBe(true);
    expect(second.skipped).toBe(true);
    expect(second.message).toContain('已紧凑');
  });

  it('exposes the maintenance route through the native gateway', async () => {
    SqliteService.syncProject({
      project: { id: 'gateway-proj', title: 'Gateway' },
      nodes: buildHeavyNodes(4, 256 * 1024),
      edges: [],
    });
    SqliteService.syncProject({
      project: { id: 'gateway-proj', title: 'Gateway' },
      nodes: [{ id: 'gateway-node', type: 'imageNode', data: { imageUrl: 'web-image://gateway' } }],
      edges: [],
    });

    const request = (method: string, url: string, body = '') => {
      const req = Readable.from(body ? [body] : []) as any;
      req.method = method;
      req.url = url;
      req.headers = { host: 'localhost' };
      req.socket = { remoteAddress: '127.0.0.1' };
      return req;
    };
    const response = () => {
      const output = {
        statusCode: 0,
        body: '',
        writeHead(statusCode: number) {
          this.statusCode = statusCode;
        },
        end(body = '') {
          this.body = body;
        },
      };
      return output;
    };

    const spaceRes = response();
    await NativeGateway.handleRequest(request('GET', '/api/native/sqlite/space'), spaceRes as any);
    expect(spaceRes.statusCode).toBe(200);
    const spaceBody = JSON.parse(spaceRes.body);
    expect(spaceBody.success).toBe(true);
    expect(spaceBody.space.freeBytes).toBeGreaterThan(0);

    const maintenanceRes = response();
    await NativeGateway.handleRequest(
      request('POST', '/api/native/sqlite/maintenance', JSON.stringify({ force: true, reason: 'manual' })),
      maintenanceRes as any,
    );
    expect(maintenanceRes.statusCode).toBe(200);
    const maintenanceBody = JSON.parse(maintenanceRes.body);
    expect(maintenanceBody.success).toBe(true);
    expect(maintenanceBody.reclaimedBytes).toBeGreaterThan(0);
    expect(SqliteService.getProject('gateway-proj')?.nodes[0].data.imageUrl).toBe('web-image://gateway');
  });
});
