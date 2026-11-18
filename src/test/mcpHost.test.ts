import { describe, it, expect, vi } from 'vitest';
import { MCPHostManager } from '../services/mcpHost';
import { McpProcessManager } from '../server/mcpService';
import { NativeBackendBridge } from '../services/nativeBackendBridge';

describe('MCP Host Manager', () => {
  it('should parse standard mcp.json format with mcpServers key', () => {
    const jsonStr = JSON.stringify({
      mcpServers: {
        'workbuddy-cli': {
          command: 'D:\\workbuddy\\bin\\mcp.exe',
          args: ['--port', '9000', '--verbose'],
        },
        'claude-desktop-sse': {
          url: 'http://localhost:3001/mcp/sse',
        },
      },
    });

    const parsed = MCPHostManager.parseMCPConfigJson(jsonStr);
    expect(parsed.length).toBe(2);

    const stdioServer = parsed.find((s) => s.name === 'workbuddy-cli');
    expect(stdioServer).toBeDefined();
    expect(stdioServer?.type).toBe('stdio');
    expect(stdioServer?.endpoint).toBe('D:\\workbuddy\\bin\\mcp.exe');
    expect(stdioServer?.args).toEqual(['--port', '9000', '--verbose']);

    const sseServer = parsed.find((s) => s.name === 'claude-desktop-sse');
    expect(sseServer).toBeDefined();
    expect(sseServer?.type).toBe('sse');
    expect(sseServer?.endpoint).toBe('http://localhost:3001/mcp/sse');
  });

  it('should throw clear error on invalid JSON string', () => {
    expect(() => MCPHostManager.parseMCPConfigJson('{ invalid json }')).toThrow(
      /MCP 配置文件解析失败/
    );
  });

  it('rejects shell metacharacters before spawning an MCP process', async () => {
    const result = await McpProcessManager.connectStdio({
      id: 'unsafe',
      name: 'Unsafe',
      type: 'stdio',
      endpoint: 'node & whoami',
      args: [],
    });
    expect(result.success).toBe(false);
    expect(result.message).toContain('unsupported operators');
  });

  it('reports a successful stdio connection only when the local backend actually connects', async () => {
    vi.spyOn(NativeBackendBridge, 'connectMcpStdio').mockResolvedValueOnce({ success: true, message: 'connected', tools: [{ name: 'tool-a' } as any] });
    const res = await MCPHostManager.testConnection({ id: 'test-1', name: 'Local Test Stdio', type: 'stdio', endpoint: 'test.exe', enabled: true, status: 'disconnected' });
    expect(res.success).toBe(true);
    expect(res.toolsCount).toBe(1);

    vi.spyOn(NativeBackendBridge, 'connectMcpStdio').mockResolvedValueOnce({ success: false, message: 'offline', tools: [] });
    const offline = await MCPHostManager.testConnection({ id: 'test-2', name: 'Offline Stdio', type: 'stdio', endpoint: 'missing.exe', enabled: true, status: 'disconnected' });
    expect(offline.success).toBe(false);
    expect(offline.message).toBe('offline');
  });
});
