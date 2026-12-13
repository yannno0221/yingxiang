import { MCPServerConfig, MCPToolInfo } from '../types';
import { db } from '../db';
import { NativeBackendBridge } from './nativeBackendBridge';

export interface MCPToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, any>;
}

export interface ResolvedMcpTool {
  functionName: string;
  serverId: string;
  serverName: string;
  toolName: string;
  description: string;
  inputSchema: Record<string, any>;
}

export const PRESET_MCP_SERVERS: Omit<MCPServerConfig, 'id'>[] = [];

const LEGACY_FAKE_PRESET_ENDPOINTS = new Set([
  'D:\\workbuddy\\resources\\mcp-server.exe',
  'http://localhost:3001/mcp/sse',
  'bin/image-pipe-mcp.exe',
]);

function normalizeFunctionSegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '') || 'tool';
}

export function buildMcpFunctionName(serverId: string, toolName: string, usedNames: Set<string>): string {
  const srvSlug = normalizeFunctionSegment(serverId).slice(0, 16);
  const toolSlug = normalizeFunctionSegment(toolName).slice(0, 36);
  let candidate = `mcp__${srvSlug}__${toolSlug}`.slice(0, 64);
  let counter = 2;
  while (usedNames.has(candidate)) {
    const suffix = `_${counter++}`;
    candidate = `mcp__${srvSlug}__${toolSlug}`.slice(0, 64 - suffix.length) + suffix;
  }
  usedNames.add(candidate);
  return candidate;
}

export class MCPHostManager {
  /**
   * Load persisted MCP servers, pruning unconfigured legacy mock presets if present.
   */
  static async listServers(): Promise<MCPServerConfig[]> {
    const existing = await db.mcpServers.toArray();
    const legacyIds = existing
      .filter((item) => LEGACY_FAKE_PRESET_ENDPOINTS.has(item.endpoint))
      .map((item) => item.id);
    if (legacyIds.length > 0) {
      await db.mcpServers.bulkDelete(legacyIds);
      return existing.filter((item) => !legacyIds.includes(item.id));
    }
    return existing;
  }

  /**
   * Backwards-compatible alias for loading configured MCP servers.
   */
  static async initPresets(): Promise<MCPServerConfig[]> {
    return this.listServers();
  }

  /**
   * Test and establish a real MCP connection through the local native gateway.
   */
  static async testConnection(
    server: MCPServerConfig
  ): Promise<{ success: boolean; message: string; toolsCount?: number; tools?: MCPToolInfo[] }> {
    try {
      const result = server.type === 'stdio'
        ? await NativeBackendBridge.connectMcpStdio({
            id: server.id,
            name: server.name,
            endpoint: server.endpoint,
            args: server.args,
            env: server.env,
          })
        : await NativeBackendBridge.connectMcp({
            id: server.id,
            name: server.name,
            type: server.type,
            endpoint: server.endpoint,
            args: server.args,
            env: server.env,
            headers: server.headers,
          });
      if (!result.success) {
        return { success: false, message: result.message, tools: [] };
      }
      return {
        success: true,
        message: result.message,
        toolsCount: result.tools.length,
        tools: result.tools,
      };
    } catch (error) {
      return {
        success: false,
        message: 'MCP connection failed: ' + (error instanceof Error ? error.message : String(error)),
        tools: [],
      };
    }
  }

  /**
   * Disconnect a running MCP server and update stored status.
   */
  static async disconnectServer(server: MCPServerConfig): Promise<{ success: boolean; message: string }> {
    const res = await NativeBackendBridge.disconnectMcp(server.id);
    await db.mcpServers.put({
      ...server,
      status: 'disconnected',
      lastError: undefined,
    });
    return res;
  }

  /**
   * Ensure enabled MCP servers are connected and return flattened tool descriptors
   * ready to attach to Agent Chat completions.
   */
  static async syncAndCollectEnabledTools(): Promise<{
    tools: ResolvedMcpTool[];
    warnings: string[];
  }> {
    const servers = await this.listServers();
    const enabledServers = servers.filter((srv) => srv.enabled);
    if (enabledServers.length === 0) {
      return { tools: [], warnings: [] };
    }

    const warnings: string[] = [];
    const usedNames = new Set<string>();
    const resolvedTools: ResolvedMcpTool[] = [];

    const runningStatus = await NativeBackendBridge.getMcpStatus();
    const runningMap = new Map(runningStatus.map((item) => [item.id, item]));

    for (const server of enabledServers) {
      let serverTools: MCPToolInfo[] = [];
      const running = runningMap.get(server.id);

      if (running && Array.isArray(running.toolDefinitions) && running.toolDefinitions.length > 0) {
        serverTools = running.toolDefinitions;
      } else {
        const connected = await this.testConnection(server);
        if (connected.success) {
          serverTools = connected.tools || [];
          await db.mcpServers.put({
            ...server,
            status: 'connected',
            lastPing: Date.now(),
            lastError: undefined,
            tools: serverTools,
          });
        } else {
          warnings.push(`MCP「${server.name}」连接失败：${connected.message}`);
          await db.mcpServers.put({
            ...server,
            status: 'error',
            lastPing: Date.now(),
            lastError: connected.message,
          });
          continue;
        }
      }

      for (const tool of serverTools) {
        if (!tool?.name) continue;
        resolvedTools.push({
          functionName: buildMcpFunctionName(server.id, tool.name, usedNames),
          serverId: server.id,
          serverName: server.name,
          toolName: tool.name,
          description: tool.description || `[${server.name}] ${tool.name}`,
          inputSchema: tool.inputSchema && typeof tool.inputSchema === 'object'
            ? tool.inputSchema
            : { type: 'object', properties: {} },
        });
      }
    }

    return { tools: resolvedTools, warnings };
  }

  /**
   * Parse and import standard MCP JSON configuration (supports stdio, sse, and streamable http)
   */
  static parseMCPConfigJson(jsonString: string): Omit<MCPServerConfig, 'id'>[] {
    try {
      const parsed = JSON.parse(jsonString);
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('JSON 根节点必须为对象');
      }
      const servers: Omit<MCPServerConfig, 'id'>[] = [];
      const mcpServers = (parsed as any).mcpServers || parsed;
      if (!mcpServers || typeof mcpServers !== 'object' || Array.isArray(mcpServers)) {
        throw new Error('缺少有效的 mcpServers 对象');
      }

      for (const [key, value] of Object.entries(mcpServers)) {
        const val = value as any;
        if (!val || typeof val !== 'object') continue;
        const rawType = String(val.type || val.transport || '').toLowerCase();
        const url = typeof val.url === 'string' ? val.url.trim() : '';
        const command = typeof val.command === 'string' ? val.command.trim() : '';
        let type: 'stdio' | 'sse' | 'http' = 'stdio';
        if (url) {
          if (rawType === 'sse' || /\/sse(?:[/?#]|$)/i.test(url)) {
            type = 'sse';
          } else if (rawType === 'http' || rawType === 'streamable-http' || rawType === 'streamablehttp') {
            type = 'http';
          } else {
            type = 'http';
          }
        }
        const endpoint = url || command;
        if (!endpoint) continue;

        const env: Record<string, string> | undefined =
          val.env && typeof val.env === 'object' && !Array.isArray(val.env)
            ? Object.fromEntries(
                Object.entries(val.env)
                  .filter(([k]) => typeof k === 'string' && k.trim())
                  .map(([k, v]) => [k.trim(), String(v ?? '')])
              )
            : undefined;

        const headers: Record<string, string> | undefined =
          val.headers && typeof val.headers === 'object' && !Array.isArray(val.headers)
            ? Object.fromEntries(
                Object.entries(val.headers)
                  .filter(([k]) => typeof k === 'string' && k.trim())
                  .map(([k, v]) => [k.trim(), String(v ?? '')])
              )
            : undefined;

        servers.push({
          name: key,
          type,
          endpoint,
          args: Array.isArray(val.args) ? val.args.map((a: unknown) => String(a)) : [],
          ...(env && Object.keys(env).length > 0 ? { env } : {}),
          ...(headers && Object.keys(headers).length > 0 ? { headers } : {}),
          enabled: val.disabled === true ? false : true,
          status: 'disconnected',
        });
      }
      if (servers.length === 0) {
        throw new Error('未识别到有效的 MCP 服务条目（需包含 command 或 url）');
      }
      return servers;
    } catch (e: any) {
      throw new Error(`MCP 配置文件解析失败: ${e.message}`);
    }
  }
}
