import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DesktopAgentBridgeService } from '../server/agentBridgeService';
import { AIService } from '../services/api';
import { useSettingsStore } from '../store/settingsStore';
import { useAgentStore } from '../store/agentStore';

describe('Desktop Host Agent Bridge & Dual-Engine Architecture', () => {
  beforeEach(() => {
    useSettingsStore.getState().resetSettings();
  });

  describe('DesktopAgentBridgeService', () => {
    it('executes callAgent via http-proxy and returns structured response with suggestedPrompts', async () => {
      const res = await DesktopAgentBridgeService.callAgent({
        agentType: 'workbuddy',
        bridgeType: 'http-proxy',
        endpoint: 'http://127.0.0.1:11434',
        messages: [{ role: 'user', content: '设计一个赛博朋克雨夜街道' }],
      });

      expect(res.success).toBe(true);
      expect(res.agentName).toContain('WorkBuddy');
      expect(res.content).toBeTruthy();
      expect(res.suggestedPrompts.length).toBeGreaterThan(0);
      expect(res.suggestedPrompts[0]).toContain('赛博朋克雨夜街道');
    });

    it('executes callAgent via cli-pipe and gracefully handles CLI responses', async () => {
      const res = await DesktopAgentBridgeService.callAgent({
        agentType: 'claude-cli',
        bridgeType: 'cli-pipe',
        cliCommand: 'claude',
        messages: [{ role: 'user', content: '微距镜头下的金色机械飞蛾' }],
      });

      expect(res.success).toBe(true);
      expect(res.agentName).toContain('Claude');
      expect(res.content).toBeTruthy();
      expect(res.suggestedPrompts.length).toBeGreaterThan(0);
    });

    it('tests connectivity for desktop agent endpoints and returns ok and latency', async () => {
      const httpTest = await DesktopAgentBridgeService.testConnectivity({
        agentType: 'workbuddy',
        bridgeType: 'http-proxy',
        endpoint: 'http://127.0.0.1:11434',
      });

      expect(httpTest.ok).toBe(true);
      expect(httpTest.message).toContain('WorkBuddy');
      expect(typeof httpTest.latencyMs).toBe('number');

      const cliTest = await DesktopAgentBridgeService.testConnectivity({
        agentType: 'codex-cli',
        bridgeType: 'cli-pipe',
        cliCommand: 'codex',
      });

      expect(cliTest.ok).toBe(true);
      expect(cliTest.message).toContain('Codex');
    });
  });

  describe('AIService & AgentStore Dual-Engine Routing', () => {
    it('routes chatWithAgent to desktop agent when executionMode is desktop-agent', async () => {
      const res = await AIService.chatWithAgent(
        [{ role: 'user', content: '极简北欧风客厅，柔和阳光' }],
        {
          executionMode: 'desktop-agent',
          desktopAgentType: 'workbuddy',
          desktopAgentBridgeType: 'http-proxy',
          desktopAgentEndpoint: 'http://127.0.0.1:11434',
        }
      );

      expect(res.content).toBeTruthy();
      expect(res.suggestedPrompts.length).toBeGreaterThan(0);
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

      const connTest = await updated.testDesktopAgentConnection();
      expect(connTest.ok).toBe(true);
      expect(connTest.message).toContain('WorkBuddy');
    });
  });
});
