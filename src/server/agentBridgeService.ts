import { execFile, spawn } from 'child_process';
import http from 'http';
import https from 'https';
import { MessageUsage } from '../types';
import { UsageCalculator } from '../services/usageCalculator';
import { createAbortError, extractAnthropicContentParts, extractOpenAiMessageParts, extractThinkingFromText, mergeThinkingText } from '../services/agentThinking';

export interface DesktopAgentCallParams {
  agentType: 'codebuddy-cli' | 'workbuddy' | 'claude-cli' | 'codex-cli' | 'custom-local';
  bridgeType: 'http-proxy' | 'cli-pipe' | 'acp-stdio';
  endpoint?: string;
  cliCommand?: string;
  messages: { role: string; content: string; imageUrl?: string }[];
  model?: string;
  systemPrompt?: string;
  authMethodId?: string;
  mcpServers?: Array<{ name: string; command: string; args: string[]; env?: Array<{ name: string; value: string }> }>;
}

export interface DesktopAgentProgress {
  thinking?: string;
  content?: string;
  isThinking?: boolean;
}

export interface DesktopAgentCallOptions {
  signal?: AbortSignal;
  onProgress?: (progress: DesktopAgentProgress) => void;
}

export interface DesktopAgentCallResult {
  success: boolean;
  content: string;
  thinking?: string;
  stopped?: boolean;
  agentName: string;
  suggestedPrompts: string[];
  usage?: MessageUsage;
  error?: string;
}

function isCodeBuddyAgentType(agentType: string): boolean {
  return agentType === 'codebuddy-cli';
}

function isCodeBuddyExecutable(executable: string): boolean {
  const normalized = executable.replace(/\\/g, '/').toLowerCase();
  const basename = normalized.slice(normalized.lastIndexOf('/') + 1);
  return basename === 'codebuddy' || basename === 'codebuddy.exe';
}

export interface CodeBuddyStreamResult {
  content: string;
  thinking?: string;
  rawUsage?: { input_tokens?: number; output_tokens?: number; total_tokens?: number; credits?: number };
  model?: string;
  error?: string;
}

export function parseCodeBuddyStreamJson(output: string): CodeBuddyStreamResult {
  let finalResult: any;
  let latestTurnUsage: any;
  const assistantParts: string[] = [];
  const thinkingParts: string[] = [];
  let streamError: string | undefined;
  const seenMessages = new Set<string>();
  for (const line of output.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let event: any;
    try { event = JSON.parse(line); } catch { continue; }
    if (event.type === 'result') finalResult = event;
    if (event.type === 'error') streamError = String(event.error?.message || event.message || event.error || 'CodeBuddy request failed');
    if (event.type === 'thinking' && (event.thinking || event.text)) {
      thinkingParts.push(String(event.thinking || event.text));
    }
    const turnUsage = event?._meta?.['codebuddy.ai/turnUsage'];
    if (turnUsage?.kind === 'snapshot' || turnUsage?.total) latestTurnUsage = turnUsage;
    if (event.type === 'assistant' && event.message) {
      const id = String(event.message.id || event.uuid || '');
      if (!id || !seenMessages.has(id)) {
        if (id) seenMessages.add(id);
        const extracted = extractAnthropicContentParts(event.message.content);
        if (extracted.thinking) thinkingParts.push(extracted.thinking);
        if (extracted.content) assistantParts.push(extracted.content);
      }
    }
  }
  const rawFinalContent = typeof finalResult?.result === 'string' ? finalResult.result : assistantParts.join('');
  const extractedFinal = extractThinkingFromText(rawFinalContent);
  const thinking = mergeThinkingText(thinkingParts.join('\n\n'), extractedFinal.thinking);
  const content = extractedFinal.content;
  const usage = finalResult?.usage || {};
  const turn = finalResult?._meta?.['codebuddy.ai/turnUsage'] || latestTurnUsage;
  const total = turn?.total || {};
  const inputTokens = usage.input_tokens;
  const outputTokens = usage.output_tokens;
  const totalTokens = Number.isFinite(inputTokens) && Number.isFinite(outputTokens) ? inputTokens + outputTokens : undefined;
  const credits = total.creditStatus === 'confirmed' && Number.isFinite(total.credits) ? total.credits : undefined;
  return {
    content,
    ...(thinking ? { thinking } : {}),
    rawUsage: { input_tokens: inputTokens, output_tokens: outputTokens, total_tokens: totalTokens, credits },
    model: Array.isArray(turn?.stages) ? [...turn.stages].reverse().find((stage: any) => stage?.model)?.model : undefined,
    error: finalResult?.is_error || finalResult?.subtype === 'error' ? String(finalResult.result || finalResult.error || 'CodeBuddy request failed') : streamError,
  };
}


export function buildCodeBuddyCliArgs(configuredArgs: string[], systemPrompt?: string): string[] {
  const retained: string[] = [];
  for (let index = 0; index < configuredArgs.length; index++) {
    const arg = configuredArgs[index];
    if (['--input-format', '--output-format', '--tools', '--permission-mode'].includes(arg)) { index++; continue; }
    if (/^--(?:input-format|output-format|tools|permission-mode)=/.test(arg) || ['-p', '--print', '--acp', '-y', '--dangerously-skip-permissions'].includes(arg)) continue;
    retained.push(arg);
  }
  const args = [...retained, '--print', '--input-format', 'stream-json', '--output-format', 'stream-json', '--tools', '', '--permission-mode', 'default'];
  if (systemPrompt?.trim()) args.push('--append-system-prompt', systemPrompt.trim());
  return args;
}

function parseCliCommand(rawCommand: string): string[] {
  if (/[&|<>^%!;\r\n]/.test(rawCommand)) throw new Error('ACP command contains unsupported shell operators');
  const tokens: string[] = [];
  let token = '';
  let quote: string | null = null;
  for (const character of rawCommand.trim()) {
    if (quote) { if (character === quote) quote = null; else token += character; continue; }
    if (character === '"' || character === "'") { quote = character; continue; }
    if (/\s/.test(character)) { if (token) { tokens.push(token); token = ''; } continue; }
    token += character;
  }
  if (quote) throw new Error('ACP command has an unmatched quote');
  if (token) tokens.push(token);
  if (!tokens.length) throw new Error('ACP command is empty');
  return tokens;
}

export function isTrustedCodeBuddyAuthUrl(rawUrl: unknown): boolean {
  let url: URL;
  try { url = new URL(String(rawUrl)); } catch { return false; }
  return url.protocol === 'https:' && url.hostname.toLowerCase() === 'copilot.tencent.com';
}

interface ACPAuthMethod {
  id: string;
  type?: string;
  name?: string;
}

function selectAuthMethod(authMethods: unknown[], requestedId: string | undefined, agentType: string): ACPAuthMethod | undefined {
  const usableMethods = authMethods.filter((method): method is ACPAuthMethod => {
    if (!method || typeof method !== 'object') return false;
    const candidate = method as Partial<ACPAuthMethod>;
    return candidate.type !== 'terminal' && typeof candidate.id === 'string';
  });

  // CodeBuddy's domestic consumer sign-in is the WeChat method. Do not choose
  // iOA (staff-only) or external (the international Google/GitHub portal),
  // even if a stale caller passes one of those method IDs.
  if (agentType === 'codebuddy-cli') {
    return usableMethods.find((method) => method.id === 'internal');
  }

  const requested = requestedId ? usableMethods.find((method) => method.id === requestedId) : undefined;
  return requested || usableMethods[0];
}

function openCodeBuddyAuthUrl(rawUrl: unknown, onError: (error: Error) => void) {
  let url: URL;
  try { url = new URL(String(rawUrl)); } catch { onError(new Error('CodeBuddy returned an invalid login URL')); return; }
  if (!isTrustedCodeBuddyAuthUrl(rawUrl)) {
    onError(new Error('CodeBuddy login URL host is not in the trusted sign-in allowlist: ' + url.hostname));
    return;
  }
  if (process.platform === 'win32') {
    execFile('rundll32.exe', ['url.dll,FileProtocolHandler', url.toString()], { windowsHide: true }, (error) => { if (error) onError(error); });
  } else if (process.platform === 'darwin') {
    execFile('open', [url.toString()], (error) => { if (error) onError(error); });
  } else {
    execFile('xdg-open', [url.toString()], (error) => { if (error) onError(error); });
  }
}

export class DesktopAgentBridgeService {
  /**
   * Primary entry point for routing chat request to local desktop agent
   */
  static async callAgent(params: DesktopAgentCallParams, options?: DesktopAgentCallOptions): Promise<DesktopAgentCallResult> {
    if (options?.signal?.aborted) {
      return { success: false, stopped: true, content: '', agentName: this.getAgentDisplayName(params.agentType), suggestedPrompts: [] };
    }
    const bridgeType = params.bridgeType || 'acp-stdio';
    const legacyCodeBuddyCommand = params.agentType === 'workbuddy' && isCodeBuddyExecutable((params.cliCommand || '').trim().split(/\s+/)[0] || '');
    if (params.agentType === 'codebuddy-cli' || (legacyCodeBuddyCommand && bridgeType !== 'http-proxy')) {
      const cliCommand = (params.cliCommand || 'codebuddy').replace(/\s+--acp\b/i, '').trim() || 'codebuddy';
      const nextParams = { ...params, bridgeType: 'cli-pipe' as const, cliCommand };
      return options ? this.callCli(nextParams, options) : this.callCli(nextParams);
    }

    if (bridgeType === 'acp-stdio') {
      return options ? this.callAcpStdio(params, options) : this.callAcpStdio(params);
    } else if (bridgeType === 'cli-pipe') {
      return options ? this.callCli(params, options) : this.callCli(params);
    } else {
      return options ? this.callHttpProxy(params, options) : this.callHttpProxy(params);
    }
  }

  /**
   * Forward chat request to local loopback HTTP endpoint (e.g. WorkBuddy local proxy or local daemon)
   */
  static async callHttpProxy(params: DesktopAgentCallParams, options?: DesktopAgentCallOptions): Promise<DesktopAgentCallResult> {
    if (params.agentType === 'codebuddy-cli') {
      return { success: false, content: '', agentName: this.getAgentDisplayName(params.agentType), suggestedPrompts: [], error: 'CodeBuddy CLI 不提供 OpenAI-compatible HTTP 聊天端点；请选择 CodeBuddy CLI 管道。' };
    }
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
      const response = await this.postJson(targetUrl, payload, 30000, options?.signal);
      const messageObj = response.choices?.[0]?.message;
      const extracted = messageObj
        ? extractOpenAiMessageParts(messageObj)
        : extractThinkingFromText(String(response.reply || response.response || ''));
      const content = extracted.content;
      const thinking = extracted.thinking;
      if (!content && !thinking && response.error) {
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
        ...(thinking ? { thinking } : {}),
        agentName: this.getAgentDisplayName(params.agentType),
        suggestedPrompts,
        usage,
      };
    } catch (err: any) {
      const agentTitle = this.getAgentDisplayName(params.agentType);
      if (options?.signal?.aborted || err?.name === 'AbortError') {
        return { success: false, stopped: true, content: '', agentName: agentTitle, suggestedPrompts: [] };
      }
      return {
        success: false,
        content: '',
        agentName: agentTitle,
        suggestedPrompts: [],
        error: /HTTP 404/i.test(err.message || '') && params.agentType === 'workbuddy' && /^https?:\/\/(?:127\.0\.0\.1|localhost):18488(?:\/|$)/i.test(endpoint)
          ? `本地服务在 ${endpoint} 有响应，但没有提供兼容的 OpenAI /v1/chat/completions 接口 (HTTP 404)。WorkBuddy 的 18488 端口是桌面端本地探测服务，不是聊天 API。请改用 ACP CLI，或配置真正的 OpenAI-compatible API.`
          : `无法连通本地宿主服务 (${agentTitle} @ ${endpoint}): ${err.message || '连接失败'}。请确认该宿主程序已启动并在该端口开放服务。`
      };
    }
  }

  /**
   * Execute local CLI command (e.g. claude, codex, workbuddy CLI) via child_process
   */
  static async callCli(params: DesktopAgentCallParams, options?: DesktopAgentCallOptions): Promise<DesktopAgentCallResult> {
    const rawCmd = (params.cliCommand || params.agentType).trim();
    let command: string[];
    try { command = parseCliCommand(rawCmd); } catch (error) {
      return Promise.resolve({ success: false, content: '', agentName: this.getAgentDisplayName(params.agentType), suggestedPrompts: [], error: error instanceof Error ? error.message : String(error) });
    }
    const [configuredExecutable, ...configuredArgs] = command;
    const isCodeBuddyCli = params.agentType === 'codebuddy-cli' || (params.agentType === 'workbuddy' && isCodeBuddyExecutable(configuredExecutable));
    const isCodexExecutable = params.agentType === 'codex-cli' && /(^|[\\/])codex(?:\.exe)?$/i.test(configuredExecutable);
    const useCodexExec = isCodexExecutable || (params.agentType === 'codex-cli' && configuredArgs[0] === 'exec');
    const executable = configuredExecutable;
    const commandArgs = useCodexExec && configuredArgs[0] !== 'exec' ? [...configuredArgs, 'exec'] : configuredArgs;
    const lastUserMsg = params.messages[params.messages.length - 1]?.content || '';
    const fullCodeBuddyPrompt = [
      ...params.messages.slice(-12).map((message) => message.role + ': ' + message.content + (message.imageUrl && !message.imageUrl.startsWith('data:image/') ? '\n[Reference image URL is not embedded by the CLI bridge.]' : '')),
    ].join('\n\n');
    const codeBuddyPrompt = fullCodeBuddyPrompt.length > 24_000
      ? '[Earlier context truncated to fit the Windows CLI command limit.]\n' + fullCodeBuddyPrompt.slice(-24_000)
      : fullCodeBuddyPrompt;
    const codeBuddyImageParts = params.messages.flatMap((message) => {
      const match = message.imageUrl?.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s);
      if (!match || match[2].length > 32 * 1024 * 1024) return [];
      return [{ type: 'image', source: { type: 'base64', media_type: match[1], data: match[2] } }];
    });
    const codeBuddyInput = JSON.stringify({
      type: 'user',
      message: { role: 'user', content: [{ type: 'text', text: codeBuddyPrompt }, ...codeBuddyImageParts] },
    }) + '\n';
    const agentTitle = isCodeBuddyCli ? this.getAgentDisplayName('codebuddy-cli') : this.getAgentDisplayName(params.agentType);
    const usageAgentType = isCodeBuddyCli ? 'codebuddy-cli' : params.agentType;

    return new Promise((resolve) => {
      let output = '';
      let errorOutput = '';
      let settled = false;
      let abortedBySignal = false;

      try {
        const cliArgs = isCodeBuddyCli
          ? buildCodeBuddyCliArgs(configuredArgs, params.systemPrompt)
          : useCodexExec ? commandArgs : [...commandArgs, '-p'];
        const child = spawn(executable, cliArgs, {
          shell: process.platform === 'win32' && !isCodeBuddyCli && !/^(?:[a-zA-Z]:[\\/]|\\\\)/.test(executable) && !/\.exe$/i.test(executable),
          stdio: ['pipe', 'pipe', 'pipe'],
          windowsHide: true,
          timeout: isCodeBuddyCli ? 120000 : 15000,
        });

        const cleanupAbort = () => {
          options?.signal?.removeEventListener('abort', onAbort);
        };
        const finishCli = (result: DesktopAgentCallResult) => {
          if (settled) return;
          settled = true;
          cleanupAbort();
          resolve(result);
        };
        const onAbort = () => {
          abortedBySignal = true;
          if (!child.killed) child.kill();
          const parsedPartial = isCodeBuddyCli && output.trim() ? parseCodeBuddyStreamJson(output) : null;
          const partialText = parsedPartial?.content || (!isCodeBuddyCli ? extractThinkingFromText(output).content : '');
          const partialThinking = parsedPartial?.thinking || (!isCodeBuddyCli ? extractThinkingFromText(output).thinking : '');
          finishCli({
            success: false,
            stopped: true,
            content: partialText,
            ...(partialThinking ? { thinking: partialThinking } : {}),
            agentName: agentTitle,
            suggestedPrompts: this.extractPrompts(partialText),
          });
        };
        if (options?.signal?.aborted) {
          onAbort();
          return;
        }
        options?.signal?.addEventListener('abort', onAbort, { once: true });

        child.stdin.end(isCodeBuddyCli ? codeBuddyInput : lastUserMsg);

        child.stdout.on('data', (d: Buffer) => {
          output += d.toString('utf8');
          if (options?.onProgress && !abortedBySignal) {
            if (isCodeBuddyCli) {
              const partial = parseCodeBuddyStreamJson(output);
              if (partial.thinking || partial.content) {
                options.onProgress({
                  thinking: partial.thinking,
                  content: partial.content,
                  isThinking: Boolean(partial.thinking && !partial.content),
                });
              }
            } else {
              const partial = extractThinkingFromText(output);
              if (partial.thinking || partial.content) {
                options.onProgress({
                  thinking: partial.thinking,
                  content: partial.content,
                  isThinking: partial.hasOpenThinkTag,
                });
              }
            }
          }
          if (output.length > 2 * 1024 * 1024) child.kill();
        });

        child.stderr.on('data', (d: Buffer) => {
          errorOutput = (errorOutput + d.toString('utf8')).slice(-8000);
        });

        child.on('close', (code: number) => {
          if (abortedBySignal) return;
          if (code === 0 && output.trim()) {
            const parsedCodeBuddy = isCodeBuddyCli ? parseCodeBuddyStreamJson(output) : null;
            if (parsedCodeBuddy?.error) {
              const authFailure = /authentication required|please use \/login|not logged in/i.test(parsedCodeBuddy.error + errorOutput);
              finishCli({ success: false, content: '', agentName: agentTitle, suggestedPrompts: [], error: authFailure
                ? 'CodeBuddy CLI 当前未认证。请在同一 Windows 用户终端运行 codebuddy，执行 /login 并选择“中国站登录”，完成后再回画布重试。'
                : parsedCodeBuddy.error });
              return;
            }
            const rawText = parsedCodeBuddy?.content || output.trim();
            const extracted = isCodeBuddyCli ? { thinking: parsedCodeBuddy?.thinking || '', content: rawText } : extractThinkingFromText(rawText);
            const responseText = extracted.content;
            const thinkingText = extracted.thinking;
            const usage = UsageCalculator.createUsage({
              agentType: usageAgentType,
              model: parsedCodeBuddy?.model || rawCmd,
              rawUsage: parsedCodeBuddy?.rawUsage,
              promptText: isCodeBuddyCli ? codeBuddyPrompt : lastUserMsg,
              responseText,
            });
            finishCli({
              success: true,
              content: responseText,
              ...(thinkingText ? { thinking: thinkingText } : {}),
              agentName: agentTitle,
              suggestedPrompts: this.extractPrompts(responseText),
              usage,
            });
          } else {
            const detail = errorOutput.trim();
            const needsLogin = isCodeBuddyCli && /authentication required|please use \/login|not logged in/i.test(detail);
            finishCli({
              success: false,
              content: '',
              agentName: agentTitle,
              suggestedPrompts: [],
              error: needsLogin
                ? 'CodeBuddy CLI 当前未认证（CLI 返回 Authentication required）。请在同一 Windows 用户终端运行 codebuddy，执行 /login 并选择“中国站登录”，完成后再回画布重试。登录前这条路径无法调用模型。'
                : `本地 CLI 命令 (${rawCmd}) 执行未成功 (退出码: ${code})${detail ? ': ' + detail : ''}`,
            });
          }
        });

        child.on('error', (err: any) => {
          finishCli({
            success: false,
            content: '',
            agentName: agentTitle,
            suggestedPrompts: [],
            error: `本地 CLI 命令 (${rawCmd}) 启动失败: ${err.message}。请确认已在电脑中安装该 CLI 并加入系统 PATH 环境变量。`,
          });
        });
      } catch (err: any) {
        if (!settled) {
          settled = true;
          resolve({
            success: false,
            content: '',
            agentName: agentTitle,
            suggestedPrompts: [],
            error: `启动 CLI 失败: ${err.message}`,
          });
        }
      }
    });
  }

  /**
   * Execute local Agent via Agent Client Protocol (ACP) standard JSON-RPC 2.0 over stdio
   */
  static async callAcpStdio(params: DesktopAgentCallParams, options?: DesktopAgentCallOptions): Promise<DesktopAgentCallResult> {
    const defaultCmd = params.agentType === 'workbuddy' ? 'workbuddy' : params.agentType === 'codex-cli' ? 'codex-acp' : 'acp-claude-code';
    const rawCmd = (params.cliCommand || defaultCmd).trim();
    let command: string[];
    try { command = parseCliCommand(rawCmd); } catch (error) {
      return { success: false, content: '', agentName: this.getAgentDisplayName(params.agentType), suggestedPrompts: [], error: error instanceof Error ? error.message : String(error) };
    }
    const [executable, ...args] = command;
    if (params.agentType === 'codebuddy-cli' || params.agentType === 'workbuddy' || isCodeBuddyExecutable(executable)) {
      return { success: false, content: '', agentName: this.getAgentDisplayName(params.agentType), suggestedPrompts: [], error: params.agentType === 'workbuddy' ? 'WorkBuddy 当前未提供可用的 ACP 聊天连接；127.0.0.1:18488 是健康探测地址。CodeBuddy CLI 请切换到本机 CLI 管道。' : 'CodeBuddy CLI 的 ACP 认证路径在当前版本无法完成；请使用本机 CodeBuddy CLI 管道，不会打开 ACP 登录窗口。' };
    }
    const agentTitle = this.getAgentDisplayName(params.agentType);
    const promptText = [
      ...(params.systemPrompt ? ['System context:\n' + params.systemPrompt] : []),
      ...params.messages.map((message) => (message.role === 'assistant' ? 'Assistant: ' : message.role + ': ') + message.content + (message.imageUrl ? '\n[Reference image: ' + message.imageUrl + ']' : '')),
    ].join('\n\n').slice(0, 1_000_000);

    return new Promise((resolve) => {
      let responseContent = '';
      let thoughtContent = '';
      let activeSessionId: string | null = null;
      let buffer = '';
      let nextId = 1;
      let settled = false;
      let stderr = '';
      const pending = new Map<number, { method: string; resolve: (result: any) => void; reject: (error: Error) => void; timer: NodeJS.Timeout }>();
      let child: ReturnType<typeof spawn> | undefined;
      let globalTimer: NodeJS.Timeout | undefined;
      const finish = (result: DesktopAgentCallResult) => {
        if (settled) return;
        settled = true;
        options?.signal?.removeEventListener('abort', onAbort);
        clearTimeout(globalTimer);
        for (const request of pending.values()) { clearTimeout(request.timer); request.reject(new Error('ACP process closed')); }
        pending.clear();
        if (child && !child.killed) child.kill();
        resolve(result);
      };
      const onAbort = () => {
        if (activeSessionId && child?.stdin && !child.stdin.destroyed) {
          try {
            child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'session/cancel', params: { sessionId: activeSessionId } }) + '\n');
          } catch {}
        }
        const extracted = extractThinkingFromText(responseContent);
        const thinking = mergeThinkingText(thoughtContent, extracted.thinking);
        finish({
          success: false,
          stopped: true,
          content: extracted.content,
          ...(thinking ? { thinking } : {}),
          agentName: agentTitle + ' (ACP)',
          suggestedPrompts: this.extractPrompts(extracted.content),
        });
      };
      if (options?.signal?.aborted) {
        onAbort();
        return;
      }
      options?.signal?.addEventListener('abort', onAbort, { once: true });
      const fail = (error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        const authRequired = /authentication required|auth_required|not authenticated/i.test(message);
        finish({
          success: false, content: '', agentName: agentTitle, suggestedPrompts: [],
          error: authRequired
            ? params.agentType === 'workbuddy'
              ? 'CodeBuddy ACP authentication is required. Complete the browser sign-in opened by the ACP bridge. If no browser opened, run `codebuddy` interactively in this Windows user account, sign in, exit, then retry.'
              : agentTitle + ' ACP authentication is required. Complete the sign-in flow, then retry.'
            : 'ACP communication failed (' + rawCmd + '): ' + message + (stderr ? '\n' + stderr.slice(-2000) : ''),
        });
      };

      try {
        child = spawn(executable, args.length ? args : ['--acp'], {
          shell: process.platform === 'win32' && !/^(?:[a-zA-Z]:[\\/]|\\\\)/.test(executable) && !/\.exe$/i.test(executable),
          stdio: ['pipe', 'pipe', 'pipe'],
          windowsHide: true,
        });
      } catch (error) { fail(error); return; }

      if (!child || !child.stdin || !child.stdout || !child.stderr) { fail(new Error('ACP process streams are unavailable')); return; }
      const childStdin = child.stdin;
      const childStdout = child.stdout;
      const childStderr = child.stderr;
      globalTimer = setTimeout(() => fail(new Error('ACP agent timed out after 240 seconds')), 240_000);
      childStdout.on('data', (chunk: Buffer) => {
        buffer += chunk.toString('utf8');
        if (buffer.length > 2 * 1024 * 1024) { fail(new Error('ACP message buffer exceeded 2 MiB')); return; }
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const line of lines) {
          if (!line.trim()) continue;
          let message: any;
          try { message = JSON.parse(line); } catch { fail(new Error('ACP stdout contained invalid JSON-RPC')); return; }
          if (message.method === '_codebuddy.ai/authUrl') {
            const authEntry = [...pending.entries()].find(([, request]) => request.method === 'authenticate');
            if (authEntry) openCodeBuddyAuthUrl(message.params?.authUrl, (error) => authEntry[1].reject(error));
            continue;
          }
          if (message.method === 'session/update') {
            const update = message.params?.update;
            if (update?.sessionUpdate === 'agent_thought_chunk' && update.content?.type === 'text') {
              thoughtContent += update.content.text || '';
              options?.onProgress?.({
                thinking: thoughtContent,
                content: extractThinkingFromText(responseContent).content,
                isThinking: true,
              });
            } else if (update?.sessionUpdate === 'agent_message_chunk' && update.content?.type === 'text') {
              responseContent += update.content.text || '';
              const extracted = extractThinkingFromText(responseContent);
              const mergedThinking = mergeThinkingText(thoughtContent, extracted.thinking);
              options?.onProgress?.({
                thinking: mergedThinking,
                content: extracted.content,
                isThinking: extracted.hasOpenThinkTag,
              });
            }
            continue;
          }
          const request = pending.get(message.id);
          if (!request) continue;
          clearTimeout(request.timer);
          pending.delete(message.id);
          if (message.error) request.reject(new Error(message.error.message || 'ACP request failed'));
          else request.resolve(message.result);
        }
      });
      childStderr.on('data', (chunk: Buffer) => { stderr = (stderr + chunk.toString('utf8')).slice(-8000); });
      child.on('error', fail);
      childStdin.on('error', fail);
      child.on('close', (code: number | null) => {
        if (!settled) fail(new Error('ACP process exited before completing the prompt (code ' + code + ')'));
      });

      const sendRpc = (method: string, requestParams: unknown, timeoutMs: number) => {
        const id = nextId++;
        return new Promise<any>((requestResolve, requestReject) => {
          const effectiveTimeout = method === 'authenticate' ? 120_000 : timeoutMs;
          const timer = setTimeout(() => { pending.delete(id); requestReject(new Error('Timed out waiting for ' + method)); }, effectiveTimeout);
          pending.set(id, { method, resolve: requestResolve, reject: requestReject, timer });
          childStdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params: requestParams }) + '\n', (error) => { if (error) requestReject(error); });
        });
      };

      (async () => {
        try {
          const initialized = await sendRpc('initialize', {
            protocolVersion: 1,
            clientInfo: { name: 'AI-Infinite-Canvas-Workbench', version: '1.3.0' },
            clientCapabilities: {},
          }, 15_000);
          if (initialized?.protocolVersion !== 1) throw new Error('Agent did not negotiate ACP protocol version 1');
          const authMethods = Array.isArray(initialized.authMethods) ? initialized.authMethods : [];
          if (authMethods.length > 0) {
            const preferred = selectAuthMethod(authMethods, params.authMethodId, params.agentType);
            if (!preferred && params.agentType === 'workbuddy') {
              throw new Error('CodeBuddy does not advertise its domestic WeChat login method. To avoid the staff-only iOA or international login, no alternate method was selected. Update the CLI or choose the China-site account in CodeBuddy first.');
            }
            if (!preferred) throw new Error('Agent requires interactive terminal authentication. Run the configured CLI interactively to sign in, then retry.');
            await sendRpc('authenticate', { methodId: preferred.id }, 120_000);
          }
          const session = await sendRpc('session/new', {
            cwd: process.cwd(),
            mcpServers: Array.isArray(params.mcpServers) ? params.mcpServers : [],
          }, 15_000);
          if (!session?.sessionId) throw new Error('Agent did not return a sessionId');
          activeSessionId = String(session.sessionId);
          const result = await sendRpc('session/prompt', {
            sessionId: session.sessionId,
            prompt: [{ type: 'text', text: promptText }],
          }, 110_000);
          const rawContent = responseContent.trim() || result?.content?.filter?.((part: any) => part.type === 'text').map((part: any) => part.text).join('') || '';
          const extracted = extractThinkingFromText(rawContent);
          const thinking = mergeThinkingText(thoughtContent, result?.thinking, extracted.thinking);
          const content = extracted.content;
          if (!content && !thinking) throw new Error('ACP agent completed without a text response (stop reason: ' + (result?.stopReason || 'unknown') + ')');
          const usage = UsageCalculator.createUsage({
            agentType: params.agentType,
            model: rawCmd,
            rawUsage: result?.usage,
            promptText,
            responseText: content,
          });
          finish({ success: true, content, ...(thinking ? { thinking } : {}), agentName: agentTitle + ' (ACP)', suggestedPrompts: this.extractPrompts(content), usage });
        } catch (error) { fail(error); }
      })();
    });
  }

  private static async probeAcpConnectivity(rawCommand: string, agentType: string, startedAt: number): Promise<{ ok: boolean; message: string; latencyMs: number }> {
    let command: string[];
    try { command = parseCliCommand(rawCommand); } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : String(error), latencyMs: Date.now() - startedAt };
    }
    const [executable, ...args] = command;
    return new Promise((resolve) => {
      let child: ReturnType<typeof spawn> | undefined;
      let buffer = '';
      let nextId = 1;
      let settled = false;
      const pending = new Map<number, { method: string; resolve: (result: any) => void; reject: (error: Error) => void; timer: NodeJS.Timeout }>();
      const finish = (result: { ok: boolean; message: string; latencyMs: number }) => {
        if (settled) return;
        settled = true;
        clearTimeout(globalTimer);
        for (const item of pending.values()) { clearTimeout(item.timer); item.reject(new Error('ACP probe ended')); }
        pending.clear();
        if (child && !child.killed) child.kill();
        resolve({ ...result, latencyMs: Date.now() - startedAt });
      };
      const fail = (error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        const authRequired = /authentication required|auth_required|not authenticated/i.test(message);
        finish({
          ok: false,
          message: authRequired
            ? agentType === 'workbuddy'
              ? 'CodeBuddy ACP 已完成握手，但认证尚未完成。请完成自动打开的浏览器登录；如果未打开浏览器，请在当前 Windows 用户终端运行 codebuddy 并登录。'
              : this.getAgentDisplayName(agentType) + ' 需要登录认证；请完成登录后重试。'
            : 'ACP 握手/会话检查失败: ' + message,
          latencyMs: Date.now() - startedAt,
        });
      };
      let globalTimer: NodeJS.Timeout | undefined;
      try {
        child = spawn(executable, args.length ? args : ['--acp'], {
          shell: process.platform === 'win32' && !/^(?:[a-zA-Z]:[\\/]|\\\\)/.test(executable) && !/\.exe$/i.test(executable),
          windowsHide: true,
          stdio: ['pipe', 'pipe', 'pipe'],
        });
      } catch (error) { fail(error); return; }
      if (!child?.stdin || !child.stdout || !child.stderr) { fail(new Error('ACP process streams unavailable')); return; }
      const stdin = child.stdin;
      const stdout = child.stdout;
      const stderr = child.stderr;
      let stderrText = '';
      globalTimer = setTimeout(() => fail(new Error('ACP probe timed out after 130 seconds')), 130_000);
      stdout.on('data', (chunk: Buffer) => {
        buffer += chunk.toString('utf8');
        if (buffer.length > 1024 * 1024) { fail(new Error('ACP response exceeded 1 MiB')); return; }
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const line of lines) {
          if (!line.trim()) continue;
          let message: any;
          try { message = JSON.parse(line); } catch { fail(new Error('ACP agent returned invalid JSON-RPC')); return; }
          if (message.method === '_codebuddy.ai/authUrl') {
            const authEntry = [...pending.entries()].find(([, request]) => request.method === 'authenticate');
            if (authEntry) openCodeBuddyAuthUrl(message.params?.authUrl, (error) => authEntry[1].reject(error));
            continue;
          }
          const item = pending.get(message.id);
          if (!item) continue;
          clearTimeout(item.timer);
          pending.delete(message.id);
          if (message.error) item.reject(new Error(message.error.message || 'ACP request failed'));
          else item.resolve(message.result);
        }
      });
      stderr.on('data', (chunk: Buffer) => { stderrText = (stderrText + chunk.toString('utf8')).slice(-2000); });
      child.on('error', fail);
      stdin.on('error', fail);
      child.on('close', (code) => { if (!settled) fail(new Error('ACP process exited before session check (code ' + code + ')' + (stderrText ? ': ' + stderrText : ''))); });
      const send = (method: string, params: unknown) => new Promise<any>((requestResolve, requestReject) => {
        const id = nextId++;
        const effectiveTimeout = method === 'authenticate' ? 120_000 : 7000;
        const timer = setTimeout(() => { pending.delete(id); requestReject(new Error('Timed out waiting for ' + method)); }, effectiveTimeout);
        pending.set(id, { method, resolve: requestResolve, reject: requestReject, timer });
        stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n', (error) => { if (error) requestReject(error); });
      });
      void (async () => {
        try {
          const initialized = await send('initialize', { protocolVersion: 1, clientInfo: { name: 'AI-Infinite-Canvas-Workbench', version: '1.3.0' }, clientCapabilities: {} });
          if (initialized?.protocolVersion !== 1) throw new Error('ACP protocol version negotiation failed');
          const authMethods = Array.isArray(initialized.authMethods) ? initialized.authMethods : [];
          if (authMethods.length) {
            const method = selectAuthMethod(authMethods, undefined, agentType);
            if (!method && agentType === 'workbuddy') {
              throw new Error('CodeBuddy does not advertise its domestic WeChat login method. To avoid the staff-only iOA or international login, no alternate method was selected. Update the CLI or choose the China-site account in CodeBuddy first.');
            }
            if (!method) throw new Error('Agent advertises terminal-only authentication; sign in through the CLI terminal first');
            await send('authenticate', { methodId: method.id });
          }
          await send('session/new', { cwd: process.cwd(), mcpServers: [] });
          finish({ ok: true, message: 'ACP 握手与新会话检查均通过；本地 Agent 当前可接受会话。', latencyMs: Date.now() - startedAt });
        } catch (error) { fail(error); }
      })();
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

    const legacyCodeBuddyCommand = params.agentType === 'workbuddy' && isCodeBuddyExecutable((params.cliCommand || '').trim().split(/\s+/)[0] || '');
    if ((isCodeBuddyAgentType(params.agentType) || legacyCodeBuddyCommand) && params.bridgeType !== 'cli-pipe' && params.bridgeType !== 'http-proxy') {
      const cliCommand = (params.cliCommand || 'codebuddy').replace(/\s+--acp\b/i, '').trim() || 'codebuddy';
      return this.testConnectivity({ ...params, bridgeType: 'cli-pipe', cliCommand });
    }

    if (params.bridgeType === 'acp-stdio') {
      const defaultAcpCommand = params.agentType === 'codex-cli' ? 'codex-acp' : 'acp-claude-code';
      return this.probeAcpConnectivity(params.cliCommand || defaultAcpCommand, params.agentType, start);
    }

    if (params.bridgeType === 'cli-pipe') {
      const defaultCmd = (isCodeBuddyAgentType(params.agentType) || params.agentType === 'workbuddy') ? 'codebuddy' : params.agentType === 'codex-cli' ? 'codex' : params.agentType === 'claude-cli' ? 'claude' : 'custom-local';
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
                message: isCodeBuddyAgentType(params.agentType) || params.agentType === 'workbuddy'
                  ? `CodeBuddy CLI 可执行 (${latency}ms)，但 --version 不验证登录状态。若对话提示未认证，请在同一 Windows 用户终端运行 codebuddy，执行 /login 并选择“中国站登录”。`
                  : `本地 CLI (${agentTitle}) 可执行 --version；此项仅确认命令存在，不代表账号已登录或对话服务可用 (耗时 ${latency}ms)`,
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

    // HTTP proxy mode is only supported when the endpoint actually implements OpenAI-compatible models/chat routes.
    if (params.agentType === 'codebuddy-cli') {
      return { ok: false, message: 'CodeBuddy CLI 不提供 OpenAI-compatible HTTP 接口；请选择 CodeBuddy CLI 管道。', latencyMs: Date.now() - start };
    }
    const defaultEndpoint = params.agentType === 'workbuddy' ? 'http://127.0.0.1:18488' : 'http://127.0.0.1:11434';
    const endpoint = (params.endpoint || defaultEndpoint).replace(/\/+$/, '');
    try {
      const models = await this.getJson(endpoint + '/v1/models', 2500);
      if (!Array.isArray(models?.data) && !Array.isArray(models?.models)) {
        return { ok: false, message: 'HTTP endpoint responded, but /v1/models did not return an OpenAI-compatible model list.', latencyMs: Date.now() - start };
      }
      return { ok: true, message: 'OpenAI-compatible /v1/models endpoint is responding; chat requests can be attempted.', latencyMs: Date.now() - start };
    } catch (error: any) {
      if (params.agentType === 'workbuddy') {
        try {
          const probe = await this.getJson(endpoint + '/workbuddy/probe', 1500);
          if (probe?.app === 'workbuddy-desktop') {
            return { ok: false, message: 'WorkBuddy Desktop is running, but port 18488 is its health-probe endpoint only; it does not expose /v1/chat/completions. Select ACP and sign in to CodeBuddy CLI, or configure a real OpenAI-compatible API endpoint.', latencyMs: Date.now() - start };
          }
        } catch {}
      }
      return { ok: false, message: 'Endpoint is not a verified OpenAI-compatible chat service (' + (error instanceof Error ? error.message : String(error)) + '). Verify the base URL and that it serves /v1/models and /v1/chat/completions.', latencyMs: Date.now() - start };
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
      case 'codebuddy-cli':
        return '腾讯 CodeBuddy CLI（中国站账号）';
      case 'workbuddy':
        return 'WorkBuddy Desktop (HTTP only)';
      case 'claude-cli':
        return 'Claude Desktop / CLI';
      case 'codex-cli':
        return 'Codex CLI';
      default:
        return '本地宿主 Agent 代理';
    }
  }

  private static postJson(url: string, data: any, timeoutMs: number = 5000, signal?: AbortSignal): Promise<any> {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(createAbortError());
        return;
      }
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
            signal?.removeEventListener('abort', onAbort);
            const raw = Buffer.concat(chunks).toString('utf8');
            if ((res.statusCode || 500) < 200 || (res.statusCode || 500) >= 300) {
              let detail = raw;
              try { const parsed = JSON.parse(raw); detail = parsed?.error?.message || parsed?.message || raw; } catch {}
              reject(new Error('HTTP ' + res.statusCode + ': ' + detail.slice(0, 500)));
              return;
            }
            try { resolve(JSON.parse(raw)); } catch { resolve({ reply: raw }); }
          });
        }
      );

      const onAbort = () => {
        req.destroy(createAbortError());
        reject(createAbortError());
      };
      signal?.addEventListener('abort', onAbort, { once: true });

      req.on('error', (err) => {
        signal?.removeEventListener('abort', onAbort);
        reject(err);
      });
      req.on('timeout', () => {
        signal?.removeEventListener('abort', onAbort);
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
            if ((res.statusCode || 500) < 200 || (res.statusCode || 500) >= 300) {
              reject(new Error('HTTP ' + res.statusCode + ': ' + raw.slice(0, 500)));
              return;
            }
            try { resolve(JSON.parse(raw)); } catch { resolve({ raw }); }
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
