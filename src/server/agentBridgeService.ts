import { spawn } from 'child_process';
import http from 'http';
import https from 'https';
import { MessageUsage } from '../types';
import { UsageCalculator } from '../services/usageCalculator';

export interface DesktopAgentCallParams {
  agentType: 'workbuddy' | 'claude-cli' | 'codex-cli' | 'custom-local';
  bridgeType: 'http-proxy' | 'cli-pipe' | 'acp-stdio';
  endpoint?: string;
  cliCommand?: string;
  messages: { role: string; content: string; imageUrl?: string }[];
  model?: string;
  systemPrompt?: string;
}

export interface DesktopAgentCallResult {
  success: boolean;
  content: string;
  agentName: string;
  suggestedPrompts: string[];
  usage?: MessageUsage;
  error?: string;
}

export class DesktopAgentBridgeService {
  /**
   * Primary entry point for routing chat request to local desktop agent
   */
  static async callAgent(params: DesktopAgentCallParams): Promise<DesktopAgentCallResult> {
    const bridgeType = params.bridgeType || 'acp-stdio';

    if (bridgeType === 'acp-stdio') {
      return this.callAcpStdio(params);
    } else if (bridgeType === 'cli-pipe') {
      return this.callCli(params);
    } else {
      return this.callHttpProxy(params);
    }
  }

  /**
   * Forward chat request to local loopback HTTP endpoint (e.g. WorkBuddy local proxy or local daemon)
   */
  static async callHttpProxy(params: DesktopAgentCallParams): Promise<DesktopAgentCallResult> {
    const defaultEndpoint = params.agentType === 'workbuddy' ? 'http://127.0.0.1:18488' : 'http://127.0.0.1:11434';
    const endpoint = (params.endpoint || defaultEndpoint).trim();
    const targetUrl = endpoint.endsWith('/chat/completions')
      ? endpoint
      : `${endpoint.replace(/\/+$/, '')}/v1/chat/completions`;

    const payload = {
      model: params.model || (params.agentType === 'workbuddy' ? 'workbuddy-chat' : 'local-model'),
      messages: [
        ...(params.systemPrompt ? [{ role: 'system', content: params.systemPrompt }] : []),
        ...params.messages.map((m) => ({
          role: m.role,
          content: m.content,
        })),
      ],
      stream: false,
    };

    try {
      const response = await this.postJson(targetUrl, payload, 30000);
      const content = response.choices?.[0]?.message?.content || response.reply || response.response || '';
      if (!content && response.error) {
        throw new Error(response.error.message || JSON.stringify(response.error));
      }
      const suggestedPrompts = this.extractPrompts(content);
      const usage = UsageCalculator.createUsage({
        agentType: params.agentType,
        model: params.model,
        rawUsage: response.usage || response.consumption,
        promptText: params.messages.map((m) => m.content).join('\n'),
        responseText: content,
      });

      return {
        success: true,
        content,
        agentName: this.getAgentDisplayName(params.agentType),
        suggestedPrompts,
        usage,
      };
    } catch (err: any) {
      const agentTitle = this.getAgentDisplayName(params.agentType);
      return {
        success: false,
        content: '',
        agentName: agentTitle,
        suggestedPrompts: [],
        error: `无法连通本地宿主服务 (${agentTitle} @ ${endpoint}): ${err.message || '连接失败'}。请确认该宿主程序已启动并在该端口开放服务。`,
      };
    }
  }

  /**
   * Execute local CLI command (e.g. claude, codex, workbuddy CLI) via child_process
   */
  static async callCli(params: DesktopAgentCallParams): Promise<DesktopAgentCallResult> {
    const cmd = (params.cliCommand || params.agentType).trim();
    const lastUserMsg = params.messages[params.messages.length - 1]?.content || '';
    const agentTitle = this.getAgentDisplayName(params.agentType);

    return new Promise((resolve) => {
      let output = '';
      let errorOutput = '';

      try {
        const child = spawn(cmd, ['-p', lastUserMsg], {
          shell: process.platform === 'win32',
          stdio: ['pipe', 'pipe', 'pipe'],
          timeout: 15000,
        });

        child.stdout.on('data', (d: Buffer) => {
          output += d.toString('utf8');
        });

        child.stderr.on('data', (d: Buffer) => {
          errorOutput += d.toString('utf8');
        });

        child.on('close', (code: number) => {
          if (code === 0 && output.trim()) {
            const suggestedPrompts = this.extractPrompts(output);
            const usage = UsageCalculator.createUsage({
              agentType: params.agentType,
              model: params.cliCommand || params.agentType,
              promptText: lastUserMsg,
              responseText: output.trim(),
            });
            resolve({
              success: true,
              content: output.trim(),
              agentName: agentTitle,
              suggestedPrompts,
              usage,
            });
          } else {
            resolve({
              success: false,
              content: '',
              agentName: agentTitle,
              suggestedPrompts: [],
              error: `本地 CLI 命令 (${cmd}) 执行未成功 (退出码: ${code})${errorOutput ? ': ' + errorOutput.trim() : ''}`,
            });
          }
        });

        child.on('error', (err: any) => {
          resolve({
            success: false,
            content: '',
            agentName: agentTitle,
            suggestedPrompts: [],
            error: `本地 CLI 命令 (${cmd}) 启动失败: ${err.message}。请确认已在电脑中安装该 CLI 并加入系统 PATH 环境变量。`,
          });
        });
      } catch (err: any) {
        resolve({
          success: false,
          content: '',
          agentName: agentTitle,
          suggestedPrompts: [],
          error: `启动 CLI 失败: ${err.message}`,
        });
      }
    });
  }

  /**
   * Execute local Agent via Agent Client Protocol (ACP) standard JSON-RPC 2.0 over stdio
   */
  static async callAcpStdio(params: DesktopAgentCallParams): Promise<DesktopAgentCallResult> {
    const defaultCmd = params.agentType === 'workbuddy' ? 'codebuddy --acp' : params.agentType === 'codex-cli' ? 'codex-acp' : 'claude --acp';
    const rawCmd = (params.cliCommand || defaultCmd).trim();
    const [executable, ...args] = rawCmd.split(/\s+/);
    const lastUserMsg = params.messages[params.messages.length - 1]?.content || '';
    const agentTitle = this.getAgentDisplayName(params.agentType);

    return new Promise((resolve) => {
      let responseContent = '';
      let errorOutput = '';

      try {
        const child = spawn(executable, args.length > 0 ? args : ['--acp'], {
          shell: process.platform === 'win32',
          stdio: ['pipe', 'pipe', 'pipe'],
          timeout: 45000,
        });

        // 1. 发送 ACP initialize 握手
        const initReq = {
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: {
            protocolVersion: '2024-11-05',
            clientInfo: { name: 'AI-Infinite-Canvas-Workbench', version: '1.3.0' },
            capabilities: { prompts: true, streaming: true, canvasOperations: true, tools: true },
          },
        };
        child.stdin.write(JSON.stringify(initReq) + '\n');

        // 2. 发送 session/prompt 报文
        const promptReq = {
          jsonrpc: '2.0',
          id: 2,
          method: 'session/prompt',
          params: {
            sessionId: `canvas-session-${Date.now()}`,
            prompt: lastUserMsg,
          },
        };
        child.stdin.write(JSON.stringify(promptReq) + '\n');

        let buffer = '';
        child.stdout.on('data', (d: Buffer) => {
          buffer += d.toString('utf8');
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            try {
              const msg = JSON.parse(trimmed);
              if (msg.result?.content) {
                responseContent += msg.result.content;
              } else if (msg.params?.chunkType === 'content' && msg.params.text) {
                responseContent += msg.params.text;
              } else if (msg.result?.text) {
                responseContent += msg.result.text;
              }
            } catch {
              responseContent += trimmed + '\n';
            }
          }
        });

        child.stderr.on('data', (d: Buffer) => {
          errorOutput += d.toString('utf8');
        });

        child.on('close', (code: number) => {
          const finalContent = responseContent.trim() || buffer.trim();
          if (finalContent) {
            const suggestedPrompts = this.extractPrompts(finalContent);
            const usage = UsageCalculator.createUsage({
              agentType: params.agentType,
              model: rawCmd,
              promptText: lastUserMsg,
              responseText: finalContent,
            });

            resolve({
              success: true,
              content: finalContent,
              agentName: `${agentTitle} (ACP)`,
              suggestedPrompts,
              usage,
            });
          } else {
            resolve({
              success: false,
              content: '',
              agentName: agentTitle,
              suggestedPrompts: [],
              error: `本地 ACP Agent (${rawCmd}) 未能正常完成通信 (退出码: ${code})${errorOutput ? ': ' + errorOutput.trim() : ''}`,
            });
          }
        });

        child.on('error', (err: any) => {
          const isNotFound = err.code === 'ENOENT' || err.message?.includes('ENOENT');
          const helpMsg = isNotFound
            ? params.agentType === 'workbuddy'
              ? `未在系统 PATH 中找到可执行命令 (${executable})。提示：腾讯 WorkBuddy 用户可在命令行运行 'npm i -g @tencent-ai/codebuddy-code' 安装官方 CodeBuddy CLI（与 WorkBuddy 共用同一套账号、额度与模型），或在【系统设置】中切换为【本地端口代理 (http://127.0.0.1:18488)】。`
              : `未在系统 PATH 中找到本地 CLI 命令 (${executable})。请确认已在电脑中安装该客户端并加入环境变量。`
            : err.message;

          resolve({
            success: false,
            content: '',
            agentName: agentTitle,
            suggestedPrompts: [],
            error: `本地 ACP Agent (${rawCmd}) 启动失败: ${helpMsg}`,
          });
        });
      } catch (err: any) {
        resolve({
          success: false,
          content: '',
          agentName: agentTitle,
          suggestedPrompts: [],
          error: `启动 ACP Agent 异常: ${err.message}`,
        });
      }
    });
  }

  /**
   * Health / Connectivity probe for local desktop agent
   */
  static async testConnectivity(params: {
    agentType: string;
    bridgeType: 'http-proxy' | 'cli-pipe' | 'acp-stdio';
    endpoint?: string;
    cliCommand?: string;
  }): Promise<{ ok: boolean; message: string; latencyMs: number }> {
    const start = Date.now();
    const agentTitle = this.getAgentDisplayName(params.agentType as any);

    if (params.bridgeType === 'acp-stdio' || params.bridgeType === 'cli-pipe') {
      const defaultCmd = params.bridgeType === 'acp-stdio'
        ? (params.agentType === 'workbuddy' ? 'codebuddy' : params.agentType === 'codex-cli' ? 'codex' : 'claude')
        : params.agentType;
      const cmd = (params.cliCommand || defaultCmd).split(/\s+/)[0];
      return new Promise((resolve) => {
        try {
          const child = spawn(cmd, ['--version'], {
            shell: process.platform === 'win32',
            timeout: 3000,
          });

          child.on('close', (code) => {
            const latency = Date.now() - start;
            if (code === 0) {
              resolve({
                ok: true,
                message: `本地 ${params.bridgeType === 'acp-stdio' ? 'ACP' : 'CLI'} Agent (${agentTitle}) 进程已就绪 (耗时 ${latency}ms)`,
                latencyMs: latency,
              });
            } else {
              resolve({
                ok: false,
                message: `本地 CLI 命令 (${cmd}) 执行异常，退出码: ${code}`,
                latencyMs: latency,
              });
            }
          });

          child.on('error', (err: any) => {
            const isNotFound = err.code === 'ENOENT' || err.message?.includes('ENOENT');
            const tip = isNotFound && params.agentType === 'workbuddy'
              ? `未找到命令 ${cmd}。可运行 'npm i -g @tencent-ai/codebuddy-code' 安装官方独立 CLI（与 WorkBuddy 共用账号/额度）`
              : err.message;
            resolve({
              ok: false,
              message: `本地 CLI 命令 (${cmd}) 启动失败: ${tip}`,
              latencyMs: Date.now() - start,
            });
          });
        } catch (err: any) {
          resolve({
            ok: false,
            message: `本地 CLI 命令 (${cmd}) 无法执行: ${err.message}`,
            latencyMs: Date.now() - start,
          });
        }
      });
    }

    // HTTP proxy test
    const defaultEndpoint = params.agentType === 'workbuddy' ? 'http://127.0.0.1:18488' : 'http://127.0.0.1:11434';
    const endpoint = (params.endpoint || defaultEndpoint).replace(/\/+$/, '');
    try {
      try {
        await this.getJson(`${endpoint}/v1/models`, 2500);
      } catch {
        // Fallback probe to root path / in case the host only exposes custom or ACP endpoints
        await this.getJson(`${endpoint}/`, 2000);
      }
      return {
        ok: true,
        message: `成功连通本地宿主 Agent 服务 (${agentTitle})，端口响应正常 (耗时 ${Date.now() - start}ms)`,
        latencyMs: Date.now() - start,
      };
    } catch (err: any) {
      return {
        ok: false,
        message: `无法连接到本地宿主 Agent (${agentTitle})，地址: ${endpoint} (${err.message || '连接失败'})。请确认宿主服务已启动并开放该端口。`,
        latencyMs: Date.now() - start,
      };
    }
  }

  private static extractPrompts(text: string): string[] {
    const prompts: string[] = [];
    const regex = /```(?:prompt)?\s*([\s\S]*?)```/gi;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(text)) !== null) {
      const p = match[1]?.trim();
      if (p && !prompts.includes(p)) {
        prompts.push(p);
      }
    }
    return prompts;
  }

  private static getAgentDisplayName(type: string): string {
    switch (type) {
      case 'workbuddy':
        return '腾讯 WorkBuddy (桌面客户端)';
      case 'claude-cli':
        return 'Claude Desktop / CLI';
      case 'codex-cli':
        return 'Codex CLI';
      default:
        return '本地宿主 Agent 代理';
    }
  }

  private static postJson(url: string, data: any, timeoutMs: number = 5000): Promise<any> {
    return new Promise((resolve, reject) => {
      const u = new URL(url);
      const isHttps = u.protocol === 'https:';
      const client = isHttps ? https : http;
      const body = JSON.stringify(data);

      const req = client.request(
        {
          hostname: u.hostname,
          port: u.port || (isHttps ? 443 : 80),
          path: `${u.pathname}${u.search}`,
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(body),
          },
          timeout: timeoutMs,
        },
        (res) => {
          let chunks: Buffer[] = [];
          res.on('data', (d) => chunks.push(Buffer.from(d)));
          res.on('end', () => {
            const raw = Buffer.concat(chunks).toString('utf8');
            try {
              resolve(JSON.parse(raw));
            } catch {
              resolve({ reply: raw });
            }
          });
        }
      );

      req.on('error', reject);
      req.on('timeout', () => {
        req.destroy();
        reject(new Error('Request timed out'));
      });

      req.write(body);
      req.end();
    });
  }

  private static getJson(url: string, timeoutMs: number = 3000): Promise<any> {
    return new Promise((resolve, reject) => {
      const u = new URL(url);
      const isHttps = u.protocol === 'https:';
      const client = isHttps ? https : http;

      const req = client.get(
        {
          hostname: u.hostname,
          port: u.port || (isHttps ? 443 : 80),
          path: `${u.pathname}${u.search}`,
          timeout: timeoutMs,
        },
        (res) => {
          let chunks: Buffer[] = [];
          res.on('data', (d) => chunks.push(Buffer.from(d)));
          res.on('end', () => {
            const raw = Buffer.concat(chunks).toString('utf8');
            try {
              resolve(JSON.parse(raw));
            } catch {
              resolve({ raw });
            }
          });
        }
      );

      req.on('error', reject);
      req.on('timeout', () => {
        req.destroy();
        reject(new Error('Request timed out'));
      });
    });
  }
}
