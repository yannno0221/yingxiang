import { spawn, ChildProcess } from 'child_process';

export interface McpProcessConfig {
  id: string;
  name: string;
  type: 'stdio' | 'sse';
  endpoint: string; // executable path or command or sse url
  args?: string[];
  env?: Record<string, string>;
}

export interface McpTool {
  name: string;
  description?: string;
  inputSchema?: any;
}

interface PendingRpc {
  resolve: (value: any) => void;
  reject: (reason?: any) => void;
  timer: NodeJS.Timeout;
}

export function validateMcpProcessConfig(config: McpProcessConfig): void {
  if (!config || typeof config.id !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(config.id)) throw new Error('MCP server id is invalid');
  if (config.type !== 'stdio') throw new Error('Only stdio MCP processes are supported by this bridge');
  if (typeof config.endpoint !== 'string' || !config.endpoint.trim()) throw new Error('MCP executable is required');
  const args = config.args || [];
  if (!Array.isArray(args) || args.some((arg) => typeof arg !== 'string' || arg.length > 4096)) throw new Error('MCP arguments are invalid');
  if (/[\r\n\0]/.test(config.endpoint) || args.some((arg) => /[\r\n\0]/.test(arg))) throw new Error('MCP executable or arguments contain control characters');
  const needsWindowsShell = process.platform === 'win32' && !/\.(?:exe|com)$/i.test(config.endpoint);
  if (needsWindowsShell && /[&|<>^%!;()]/.test([config.endpoint, ...args].join(' '))) throw new Error('MCP shell command contains unsupported operators');
}

export class McpProcessManager {
  private static processes: Map<string, { process: ChildProcess; buffer: string; rpcId: number; pending: Map<number, PendingRpc>; tools: McpTool[] }> = new Map();

  /**
   * Connect to / Spawn a real MCP stdio process
   */
  static async connectStdio(config: McpProcessConfig): Promise<{ success: boolean; message: string; tools: McpTool[] }> {
    try { validateMcpProcessConfig(config); } catch (error) { return { success: false, message: error instanceof Error ? error.message : String(error), tools: [] }; }

    // If already running, return cached tools
    if (this.processes.has(config.id)) {
      const existing = this.processes.get(config.id)!;
      return { success: true, message: `已连接运行中的 MCP 服务: ${config.name}`, tools: existing.tools };
    }

    try {
      const command = config.endpoint;
      const args = config.args || [];

      // Spawn process
      const child = spawn(command, args, {
        stdio: ['pipe', 'pipe', 'pipe'],
        shell: process.platform === 'win32' && !/\.(?:exe|com)$/i.test(command),
        windowsHide: true,
        env: { ...process.env, ...config.env },
      });

      const entry = {
        process: child,
        buffer: '',
        rpcId: 1,
        pending: new Map<number, PendingRpc>(),
        tools: [] as McpTool[],
      };

      this.processes.set(config.id, entry);

      // Handle stdout line by line JSON-RPC
      child.stdout.on('data', (chunk: Buffer) => {
        entry.buffer += chunk.toString('utf8');
        if (entry.buffer.length > 4 * 1024 * 1024) {
          console.error(`[MCP ${config.name}] Output buffer exceeded 4 MiB; terminating process`);
          this.kill(config.id);
          return;
        }
        const lines = entry.buffer.split('\n');
        entry.buffer = lines.pop() || ''; // Keep partial line

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          try {
            const msg = JSON.parse(trimmed);
            if (msg.id !== undefined && entry.pending.has(msg.id)) {
              const p = entry.pending.get(msg.id)!;
              clearTimeout(p.timer);
              entry.pending.delete(msg.id);
              if (msg.error) {
                p.reject(new Error(msg.error.message || 'MCP RPC Error'));
              } else {
                p.resolve(msg.result);
              }
            }
          } catch {
            // non-json output, log or ignore
          }
        }
      });

      child.stderr.on('data', (errChunk: Buffer) => {
        console.warn(`[MCP ${config.name} STDERR]`, errChunk.toString('utf8'));
      });

      const rejectPending = (error: Error) => {
        for (const pending of entry.pending.values()) { clearTimeout(pending.timer); pending.reject(error); }
        entry.pending.clear();
      };
      child.on('exit', (code) => {
        console.info(`[MCP ${config.name}] Exited with code ${code}`);
        rejectPending(new Error(`MCP process exited with code ${code}`));
        this.processes.delete(config.id);
      });
      child.on('error', (error) => rejectPending(error));

      // 1. Send initialize
      await this.sendRpc(config.id, 'initialize', {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        clientInfo: { name: 'AI-Infinite-Canvas', version: '1.0.0' },
      });

      // 2. Send initialized notification (no id expected)
      if (child.stdin && !child.stdin.destroyed) {
        child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
      }

      // 3. Query tools/list
      const listRes = await this.sendRpc(config.id, 'tools/list', {});
      const tools = (listRes?.tools as McpTool[]) || [];
      entry.tools = tools;

      return {
        success: true,
        message: `MCP 子进程启动成功 (${config.name})，共注册 ${tools.length} 个本地工具`,
        tools,
      };
    } catch (err: any) {
      this.kill(config.id);
      return {
        success: false,
        message: `启动 MCP 进程失败 [${config.endpoint}]: ${err.message}`,
        tools: [],
      };
    }
  }

  /**
   * Send JSON-RPC call to a running process
   */
  static async sendRpc(configId: string, method: string, params: any, timeoutMs = 5000): Promise<any> {
    const entry = this.processes.get(configId);
    if (!entry) throw new Error(`MCP 服务 [${configId}] 未在运行中`);

    const id = entry.rpcId++;
    const payload = JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n';

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        entry.pending.delete(id);
        reject(new Error(`MCP RPC 超时 (${method})`));
      }, timeoutMs);

      entry.pending.set(id, { resolve, reject, timer });
      if (entry.process.stdin) {
        entry.process.stdin.write(payload);
      } else {
        clearTimeout(timer);
        reject(new Error('MCP 进程标准输入流不可用'));
      }
    });
  }

  /**
   * Call a specific tool on an MCP server
   */
  static async callTool(configId: string, toolName: string, args: Record<string, any>): Promise<any> {
    return this.sendRpc(configId, 'tools/call', {
      name: toolName,
      arguments: args,
    }, 15000);
  }

  /**
   * Terminate a running MCP process
   */
  static kill(configId: string) {
    const entry = this.processes.get(configId);
    if (entry) {
      try {
        entry.process.kill();
      } catch {
        // ignore
      }
      this.processes.delete(configId);
    }
  }

  /**
   * List all running MCP servers and their tools
   */
  static getRunningStatus(): Array<{ id: string; pid?: number; toolsCount: number; tools: string[] }> {
    const list: Array<{ id: string; pid?: number; toolsCount: number; tools: string[] }> = [];
    for (const [id, entry] of this.processes.entries()) {
      list.push({
        id,
        pid: entry.process.pid,
        toolsCount: entry.tools.length,
        tools: entry.tools.map((t) => t.name),
      });
    }
    return list;
  }
}
