import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import path from 'node:path';
import { buildCodeBuddyCliArgs, DesktopAgentBridgeService, parseCodeBuddyStreamJson } from '../server/agentBridgeService';
import { AIService } from '../services/api';
import { NativeBackendBridge } from '../services/nativeBackendBridge';
import { useSettingsStore } from '../store/settingsStore';

describe('Desktop Host Agent Bridge & Pure Intelligence Dual-Engine', () => {
  beforeEach(() => {
    useSettingsStore.getState().resetSettings();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('DesktopAgentBridgeService Truthful Execution', () => {
    it('rejects shell operators in CLI bridge commands before spawning', async () => {
      const result = await DesktopAgentBridgeService.callAgent({
        agentType: 'custom-local',
        bridgeType: 'cli-pipe',
        cliCommand: 'node & whoami',
        messages: [{ role: 'user', content: 'test' }],
      });
      expect(result.success).toBe(false);
      expect(result.error).toContain('unsupported shell operators');
    });

    it('routes the explicit CodeBuddy CLI provider to the installed CLI instead of WorkBuddy or ACP HTTP', async () => {
      const spy = vi.spyOn(DesktopAgentBridgeService, 'callCli').mockResolvedValueOnce({
        success: true, content: 'CodeBuddy fixture', agentName: '腾讯 CodeBuddy CLI', suggestedPrompts: [],
      });
      const result = await DesktopAgentBridgeService.callAgent({
        agentType: 'codebuddy-cli', bridgeType: 'acp-stdio', cliCommand: 'codebuddy --acp',
        messages: [{ role: 'user', content: 'hello' }],
      });
      expect(spy).toHaveBeenCalledWith(expect.objectContaining({ agentType: 'codebuddy-cli', bridgeType: 'cli-pipe', cliCommand: 'codebuddy' }));
      expect(result.content).toBe('CodeBuddy fixture');
    });


    it('normalizes CodeBuddy headless arguments, preserves model selection, and keeps the CLI permission-safe', () => {
      const args = buildCodeBuddyCliArgs(['--model', 'hy3', '--input-format', 'text', '--output-format=json', '--tools', 'default', '--permission-mode', 'bypassPermissions', '--dangerously-skip-permissions', '-y', '--acp'], 'extra system rules');
      expect(args).toContain('--model');
      expect(args[args.indexOf('--model') + 1]).toBe('hy3');
      expect(args.filter((arg) => arg === '--input-format')).toHaveLength(1);
      expect(args[args.indexOf('--input-format') + 1]).toBe('stream-json');
      expect(args[args.indexOf('--output-format') + 1]).toBe('stream-json');
      expect(args[args.indexOf('--tools') + 1]).toBe('');
      expect(args).toContain('--append-system-prompt');
      expect(args).not.toContain('--acp');
      expect(args).not.toContain('-y');
      expect(args.some((arg) => arg.includes('dangerously-skip-permissions'))).toBe(false);
      expect(args[args.indexOf('--permission-mode') + 1]).toBe('default');
    });

    it('accepts CodeBuddy credits only when the stream explicitly confirms them', () => {
      const confirmed = parseCodeBuddyStreamJson(JSON.stringify({ type: 'result', result: 'ok', usage: { input_tokens: 3, output_tokens: 2 }, _meta: { 'codebuddy.ai/turnUsage': { total: { credits: 1.25, creditStatus: 'confirmed' }, stages: [{ model: 'hy3' }] } } }));
      const unconfirmed = parseCodeBuddyStreamJson(JSON.stringify({ type: 'result', result: 'ok', _meta: { 'codebuddy.ai/turnUsage': { total: { credits: 8 } } } }));
      expect(confirmed.rawUsage?.credits).toBe(1.25);
      expect(confirmed.model).toBe('hy3');
      expect(unconfirmed.rawUsage?.credits).toBeUndefined();
    });

    it('uses CodeBuddy stream-json CLI mode and reports actual provider credits without bypassing tools permissions', async () => {
      const fixture = path.resolve(__dirname, 'fixtures/codebuddyStreamFixture.mjs');
      const cliCommand = JSON.stringify(process.execPath) + ' ' + JSON.stringify(fixture) + ' --model hy3 --input-format text --output-format json --tools default';
      const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
      const result = await DesktopAgentBridgeService.callCli({
        agentType: 'codebuddy-cli', bridgeType: 'cli-pipe', cliCommand,
        systemPrompt: 'system context',
        messages: [{ role: 'user', content: 'inspect image', imageUrl: png }],
      });

      expect(result.success).toBe(true);
      expect(result.content).toBe('CodeBuddy fixture response with image');
      expect(result.usage?.billingType).toBe('provider-managed');
      expect(result.usage?.providerCredits).toBe(2.5);
      expect(result.usage?.model).toBe('fixture-model');
    });


    it('refuses to start CodeBuddy through ACP and leaves the browser sign-in path unused', async () => {
      const result = await DesktopAgentBridgeService.callAcpStdio({
        agentType: 'codebuddy-cli', bridgeType: 'acp-stdio', cliCommand: 'codebuddy --acp', messages: [{ role: 'user', content: 'test' }],
      });
      expect(result.success).toBe(false);
      expect(result.error).toContain('CodeBuddy CLI 管道');
    });

    it('does not treat WorkBuddy health-probe HTTP as CodeBuddy chat HTTP', async () => {
      const result = await DesktopAgentBridgeService.testConnectivity({ agentType: 'codebuddy-cli', bridgeType: 'http-proxy', endpoint: 'http://127.0.0.1:18488' });
      expect(result.ok).toBe(false);
      expect(result.message).toContain('CodeBuddy CLI 不提供 OpenAI-compatible HTTP');
    });

    it('reports WorkBuddy 18488 as probe-only, not an OpenAI chat endpoint', async () => {
      vi.spyOn(DesktopAgentBridgeService as any, 'getJson')
        .mockRejectedValueOnce(new Error('HTTP 404: Not Found'))
        .mockResolvedValueOnce({ ok: true, app: 'workbuddy-desktop' });
      const result = await DesktopAgentBridgeService.testConnectivity({
        agentType: 'workbuddy', bridgeType: 'http-proxy', endpoint: 'http://127.0.0.1:18488',
      });
      expect(result.ok).toBe(false);
      expect(result.message).toContain('health-probe endpoint only');
    });

    it('reports an HTTP 404 chat route as incompatible instead of a connection outage', async () => {
      vi.spyOn(DesktopAgentBridgeService as any, 'postJson').mockRejectedValueOnce(new Error('HTTP 404: Not Found'));
      const result = await DesktopAgentBridgeService.callAgent({
        agentType: 'workbuddy', bridgeType: 'http-proxy', endpoint: 'http://127.0.0.1:18488',
        messages: [{ role: 'user', content: 'hello' }],
      });
      expect(result.success).toBe(false);
      expect(result.error).toContain('没有提供兼容的 OpenAI');
    });

    it('returns error when local host port is unreachable (no fake mock)', async () => {
      const res = await DesktopAgentBridgeService.callAgent({
        agentType: 'workbuddy',
        bridgeType: 'http-proxy',
        endpoint: 'http://127.0.0.1:59999', // Non-existent port
        messages: [{ role: 'user', content: '测试宿主离线状态' }],
      });

      expect(res.success).toBe(false);
      expect(res.error).toContain('无法连通本地宿主服务');
      expect(res.content).toBe('');
      expect(res.suggestedPrompts).toEqual([]);
    });

    it('returns structured pure intelligence response when local agent responds', async () => {
      vi.spyOn(DesktopAgentBridgeService as any, 'postJson').mockResolvedValueOnce({
        choices: [
          {
            message: {
              content: '这是一个纯粹的智能体回答，针对你的问题做出了客观深刻的推理。',
            },
          },
        ],
      });

      const res = await DesktopAgentBridgeService.callAgent({
        agentType: 'workbuddy',
        bridgeType: 'http-proxy',
        endpoint: 'http://127.0.0.1:11434',
        messages: [{ role: 'user', content: '1+1等于几？' }],
      });

      expect(res.success).toBe(true);
      expect(res.agentName).toContain('WorkBuddy');
      expect(res.content).toBe('这是一个纯粹的智能体回答，针对你的问题做出了客观深刻的推理。');
      expect(res.suggestedPrompts).toEqual([]); // No prompt forced!
    });

    it('extracts prompt blocks only when agent provides prompt code block', async () => {
      vi.spyOn(DesktopAgentBridgeService as any, 'postJson').mockResolvedValueOnce({
        choices: [
          {
            message: {
              content: '这是画面视觉构想：\n\n```prompt\nCyberpunk rainy street in Neo-Tokyo, octane render 8k\n```',
            },
          },
        ],
      });

      const res = await DesktopAgentBridgeService.callAgent({
        agentType: 'workbuddy',
        bridgeType: 'http-proxy',
        endpoint: 'http://127.0.0.1:11434',
        messages: [{ role: 'user', content: '构思赛博雨夜街道' }],
      });

      expect(res.success).toBe(true);
      expect(res.suggestedPrompts).toEqual([
        'Cyberpunk rainy street in Neo-Tokyo, octane render 8k',
      ]);
    });

    it('tests connectivity for desktop agent endpoints truthfully', async () => {
      // Offline port test
      const offlineTest = await DesktopAgentBridgeService.testConnectivity({
        agentType: 'workbuddy',
        bridgeType: 'http-proxy',
        endpoint: 'http://127.0.0.1:59999',
      });

      expect(offlineTest.ok).toBe(false);
      expect(offlineTest.message).toContain('ECONNREFUSED');

      // Online port test with mocked getJson
      vi.spyOn(DesktopAgentBridgeService as any, 'getJson').mockResolvedValueOnce({ data: [{ id: 'test-model' }] });
      const onlineTest = await DesktopAgentBridgeService.testConnectivity({
        agentType: 'workbuddy',
        bridgeType: 'http-proxy',
        endpoint: 'http://127.0.0.1:11434',
      });

      expect(onlineTest.ok).toBe(true);
      expect(onlineTest.message).toContain('OpenAI-compatible /v1/models');
      expect(typeof onlineTest.latencyMs).toBe('number');
    });
  });

  describe('AIService & AgentStore Dual-Engine Routing & Error Transparency', () => {
    it('throws truthful error when desktop agent is offline without fake fallbacks', async () => {
      await expect(
        AIService.chatWithAgent(
          [{ role: 'user', content: '测试未启动服务' }],
          {
            executionMode: 'desktop-agent',
            desktopAgentType: 'workbuddy',
            desktopAgentBridgeType: 'http-proxy',
            desktopAgentEndpoint: 'http://127.0.0.1:59999',
          }
        )
      ).rejects.toThrow();
    });

    it('routes chatWithAgent to desktop agent and receives pure intelligence response', async () => {
      vi.spyOn(NativeBackendBridge, 'callDesktopAgent').mockResolvedValueOnce({
        success: true,
        content: '你好，我是纯粹智能体。已分析你的问题。',
        agentName: '腾讯 WorkBuddy (桌面客户端)',
        suggestedPrompts: [],
      });

      const res = await AIService.chatWithAgent(
        [{ role: 'user', content: '你好' }],
        {
          executionMode: 'desktop-agent',
          desktopAgentType: 'workbuddy',
          desktopAgentBridgeType: 'http-proxy',
        }
      );

      expect(res.content).toBe('你好，我是纯粹智能体。已分析你的问题。');
      expect(res.suggestedPrompts).toEqual([]);
    });

    it('allows settingsStore to toggle between direct-api and desktop-agent modes', async () => {
      const settings = useSettingsStore.getState();
      expect(settings.agentExecutionMode).toBe('direct-api');

      await settings.updateSettings({
        agentExecutionMode: 'desktop-agent',
        desktopAgentType: 'workbuddy',
        desktopAgentBridgeType: 'http-proxy',
      });

      const updated = useSettingsStore.getState();
      expect(updated.agentExecutionMode).toBe('desktop-agent');
      expect(updated.desktopAgentType).toBe('workbuddy');
    });
  });
});
