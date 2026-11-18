import { MCPServerConfig } from '../types';
import { db } from '../db';
import { NativeBackendBridge } from './nativeBackendBridge';

export interface MCPToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, any>;
}

export const PRESET_MCP_SERVERS: Omit<MCPServerConfig, 'id'>[] = [
  {
    name: '腾讯 WorkBuddy MCP Server',
    type: 'stdio',
    endpoint: 'D:\\workbuddy\\resources\\mcp-server.exe',
    args: ['--workspace', 'current'],
    enabled: true,
    status: 'disconnected',
    lastPing: Date.now(),
  },
  {
    name: 'Claude Desktop Agent Bridge',
    type: 'sse',
    endpoint: 'http://localhost:3001/mcp/sse',
    args: [],
    enabled: false,
    status: 'disconnected',
  },
  {
    name: 'Local Image Tools (Rust Core)',
    type: 'stdio',
    endpoint: 'bin/image-pipe-mcp.exe',
    args: ['--enable-cutout', '--enable-upscale'],
    enabled: true,
    status: 'connected',
    lastPing: Date.now(),
  },
];

export class MCPHostManager {
  /**
   * Initialize default presets if empty in DB
   */
  static async initPresets(): Promise<MCPServerConfig[]> {
    const existing = await db.mcpServers.toArray();
    if (existing.length === 0) {
      const presetsWithId: MCPServerConfig[] = PRESET_MCP_SERVERS.map((p, idx) => ({
        ...p,
        id: `mcp-${Date.now()}-${idx}`,
      }));
      await db.mcpServers.bulkAdd(presetsWithId);
      return presetsWithId;
    }
    return existing;
  }

  /**
   * Test connection to an MCP server
   */
  static async testConnection(server: MCPServerConfig): Promise<{ success: boolean; message: string; toolsCount?: number }> {
    try {
      if (server.type === 'sse') {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        try {
          const response = await fetch(server.endpoint, { method: 'GET', signal: controller.signal });
          if (!response.ok) return { success: false, message: 'MCP SSE endpoint returned HTTP ' + response.status };
          return { success: true, message: 'MCP SSE endpoint responded (HTTP ' + response.status + ')' };
        } finally { clearTimeout(timeout); controller.abort(); }
      }

      const result = await NativeBackendBridge.connectMcpStdio({
        id: server.id,
        name: server.name,
        endpoint: server.endpoint,
        args: server.args,
      });
      if (!result.success) return { success: false, message: result.message };
      return { success: true, message: result.message, toolsCount: result.tools.length };
    } catch (error) {
      return { success: false, message: 'MCP connection failed: ' + (error instanceof Error ? error.message : String(error)) };
    }
  }

  /**
   * Parse and import standard MCP JSON configuration
   */
  static parseMCPConfigJson(jsonString: string): Omit<MCPServerConfig, 'id'>[] {
    try {
      const parsed = JSON.parse(jsonString);
      const servers: Omit<MCPServerConfig, 'id'>[] = [];
      const mcpServers = parsed.mcpServers || parsed;

      for (const [key, value] of Object.entries(mcpServers)) {
        const val = value as any;
        servers.push({
          name: key,
          type: val.url ? 'sse' : 'stdio',
          endpoint: val.url || val.command || '',
          args: val.args || [],
          enabled: true,
          status: 'disconnected',
        });
      }
      return servers;
    } catch (e: any) {
      throw new Error(`MCP 配置文件解析失败: ${e.message}`);
    }
  }
}
