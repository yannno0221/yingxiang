import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UsageCalculator } from '../services/usageCalculator';
import { DesktopAgentBridgeService } from '../server/agentBridgeService';
import { AIService } from '../services/api';
import { NativeBackendBridge } from '../services/nativeBackendBridge';

describe('Real Usage Calculation & Consumption Badges (Points vs Token/USD)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('UsageCalculator Unit Calculations', () => {
    it('calculates USD cost correctly for Claude 3.5 Sonnet', () => {
      // 1,000 input ($0.003) + 500 output ($0.0075) = $0.0105
      const cost = UsageCalculator.calculateCostUsd('claude-3-5-sonnet-20241022', 1000, 500);
      expect(cost).toBe(0.0105);
    });

    it('calculates USD cost correctly for GPT-4o & Codex', () => {
      // 10,000 input ($0.025) + 2,000 output ($0.02) = $0.045
      const cost = UsageCalculator.calculateCostUsd('gpt-4o', 10000, 2000);
      expect(cost).toBe(0.045);

      const codexCost = UsageCalculator.calculateCostUsd('codex', 10000, 2000);
      expect(codexCost).toBe(0.045);
    });

    it('calculates USD cost correctly for DeepSeek V3', () => {
      // 1,000,000 input ($0.14) + 1,000,000 output ($0.28) = $0.42
      const cost = UsageCalculator.calculateCostUsd('deepseek-chat', 1_000_000, 1_000_000);
      expect(cost).toBe(0.42);
    });

    it('calculates Tencent WorkBuddy points consumption correctly', () => {
      // Standard message <= 3000 tokens consumes 1 point
      expect(UsageCalculator.calculatePoints(500)).toBe(1);
      expect(UsageCalculator.calculatePoints(2800)).toBe(1);

      // Long context > 3000 tokens scales up proportionally
      expect(UsageCalculator.calculatePoints(5000)).toBe(3);
    });

    it('does not invent WorkBuddy point or USD billing for CodeBuddy CLI', () => {
      const usage = UsageCalculator.createUsage({ agentType: 'codebuddy-cli', model: 'codebuddy', promptText: 'hello', responseText: 'world' });
      expect(usage.billingType).toBe('provider-managed');
      expect(usage.pointsCost).toBeUndefined();
      expect(usage.costUsd).toBeUndefined();
      expect(usage.totalTokens).toBeUndefined();
      expect(usage.agentType).toBe('codebuddy-cli');
    });

    it('creates points usage metadata for WorkBuddy agent', () => {
      const usage = UsageCalculator.createUsage({
        agentType: 'workbuddy',
        model: 'workbuddy-chat',
        rawUsage: { prompt_tokens: 300, completion_tokens: 150, total_tokens: 450 },
      });

      expect(usage.billingType).toBe('points');
      expect(usage.pointsCost).toBe(1);
      expect(usage.totalTokens).toBe(450);
      expect(usage.costUsd).toBeUndefined();
    });

    it('creates tokens and USD cost usage metadata for Claude and Codex', () => {
      const claudeUsage = UsageCalculator.createUsage({
        agentType: 'claude-cli',
        model: 'claude-3-5-sonnet',
        rawUsage: { prompt_tokens: 2000, completion_tokens: 500, total_tokens: 2500 },
      });

      expect(claudeUsage.billingType).toBe('tokens-usd');
      expect(claudeUsage.costUsd).toBeGreaterThan(0);
      expect(claudeUsage.pointsCost).toBeUndefined();
      expect(claudeUsage.totalTokens).toBe(2500);

      const codexUsage = UsageCalculator.createUsage({
        agentType: 'codex-cli',
        model: 'codex',
        promptTokens: 1000,
        completionTokens: 200,
      });

      expect(codexUsage.billingType).toBe('tokens-usd');
      expect(codexUsage.totalTokens).toBe(1200);
      expect(codexUsage.costUsd).toBeGreaterThan(0);
    });

    it('formats USD costs accurately', () => {
      expect(UsageCalculator.formatCost(0.0035)).toBe('$0.0035');
      expect(UsageCalculator.formatCost(0.00004)).toBe('<$0.0001');
      expect(UsageCalculator.formatCost(0)).toBe('$0.0000');
    });
  });

  describe('DesktopAgentBridgeService & AIService Usage Integration', () => {
    it('returns points usage for WorkBuddy in callAgent', async () => {
      vi.spyOn(DesktopAgentBridgeService as any, 'postJson').mockResolvedValueOnce({
        choices: [{ message: { content: '这是 WorkBuddy 的分析回复' } }],
        usage: { prompt_tokens: 600, completion_tokens: 200, total_tokens: 800 },
      });

      const res = await DesktopAgentBridgeService.callAgent({
        agentType: 'workbuddy',
        bridgeType: 'http-proxy',
        endpoint: 'http://127.0.0.1:11434',
        messages: [{ role: 'user', content: '测试算力点消耗' }],
      });

      expect(res.success).toBe(true);
      expect(res.usage).toBeDefined();
      expect(res.usage?.billingType).toBe('points');
      expect(res.usage?.pointsCost).toBe(1);
      expect(res.usage?.totalTokens).toBe(800);
    });

    it('returns tokens and USD cost for Codex in callAgent', async () => {
      vi.spyOn(DesktopAgentBridgeService as any, 'postJson').mockResolvedValueOnce({
        choices: [{ message: { content: '这是 Codex 的分析回复' } }],
        usage: { prompt_tokens: 1200, completion_tokens: 300, total_tokens: 1500 },
      });

      const res = await DesktopAgentBridgeService.callAgent({
        agentType: 'codex-cli',
        bridgeType: 'http-proxy',
        endpoint: 'http://127.0.0.1:11434',
        messages: [{ role: 'user', content: '测试 Codex 消耗' }],
      });

      expect(res.success).toBe(true);
      expect(res.usage).toBeDefined();
      expect(res.usage?.billingType).toBe('tokens-usd');
      expect(res.usage?.totalTokens).toBe(1500);
      expect(res.usage?.costUsd).toBeGreaterThan(0);
    });

    it('propagates usage to AIService.chatWithAgent response', async () => {
      vi.spyOn(NativeBackendBridge, 'callDesktopAgent').mockResolvedValueOnce({
        success: true,
        content: '智能体回复',
        agentName: '腾讯 WorkBuddy (桌面客户端)',
        suggestedPrompts: [],
        usage: {
          billingType: 'points',
          pointsCost: 2,
          totalTokens: 4200,
          model: 'WorkBuddy',
          agentType: 'workbuddy',
        },
      });

      const res = await AIService.chatWithAgent(
        [{ role: 'user', content: '长篇分析' }],
        {
          executionMode: 'desktop-agent',
          desktopAgentType: 'workbuddy',
        }
      );

      expect(res.usage).toBeDefined();
      expect(res.usage?.billingType).toBe('points');
      expect(res.usage?.pointsCost).toBe(2);
      expect(res.usage?.totalTokens).toBe(4200);
    });
  });
});
