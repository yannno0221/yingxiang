import { describe, it, expect, vi } from 'vitest';
import { MCPHostManager } from '../services/mcpHost';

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

  it('should simulate handshake test connection for stdio server', async () => {
    const res = await MCPHostManager.testConnection({
      id: 'test-1',
      name: 'Local Test Stdio',
      type: 'stdio',
      endpoint: 'test.exe',
      enabled: true,
      status: 'disconnected',
    });

    expect(res.success).toBe(true);
    expect(res.toolsCount).toBeGreaterThan(0);
  });
});
