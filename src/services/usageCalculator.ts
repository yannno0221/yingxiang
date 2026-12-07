import { MessageUsage } from '../types';

export interface ModelPricing {
  inputPerM: number;
  outputPerM: number;
}

export class UsageCalculator {
  /**
   * Official real-world pricing table (USD per 1,000,000 tokens)
   */
  private static readonly MODEL_RATES: Record<string, ModelPricing> = {
    // Anthropic Claude
    'claude-3-5-sonnet': { inputPerM: 3.0, outputPerM: 15.0 },
    'claude-3-opus': { inputPerM: 15.0, outputPerM: 75.0 },
    'claude-3-haiku': { inputPerM: 0.25, outputPerM: 1.25 },
    'claude-3-5-haiku': { inputPerM: 0.8, outputPerM: 4.0 },

    // OpenAI & Codex
    'gpt-4o': { inputPerM: 2.5, outputPerM: 10.0 },
    'gpt-4o-mini': { inputPerM: 0.15, outputPerM: 0.6 },
    'o1': { inputPerM: 15.0, outputPerM: 60.0 },
    'o1-mini': { inputPerM: 1.1, outputPerM: 4.4 },
    'o3-mini': { inputPerM: 1.1, outputPerM: 4.4 },
    'gpt-4-turbo': { inputPerM: 10.0, outputPerM: 30.0 },
    'gpt-4': { inputPerM: 30.0, outputPerM: 60.0 },
    'gpt-3.5-turbo': { inputPerM: 0.5, outputPerM: 1.5 },
    'codex': { inputPerM: 2.5, outputPerM: 10.0 },

    // DeepSeek (Official pricing)
    'deepseek-chat': { inputPerM: 0.14, outputPerM: 0.28 },
    'deepseek-reasoner': { inputPerM: 0.55, outputPerM: 2.19 },
    'deepseek-v3': { inputPerM: 0.14, outputPerM: 0.28 },
    'deepseek-r1': { inputPerM: 0.55, outputPerM: 2.19 },

    // SiliconFlow / Qwen
    'qwen-plus': { inputPerM: 0.55, outputPerM: 1.65 },
    'qwen-max': { inputPerM: 2.76, outputPerM: 8.28 },
    'qwen-turbo': { inputPerM: 0.04, outputPerM: 0.08 },
    'qwen2.5': { inputPerM: 0.55, outputPerM: 1.65 },
  };

  /**
   * Calculate exact USD cost based on token counts and model pricing
   */
  static calculateCostUsd(model: string, promptTokens: number, completionTokens: number): number {
    const norm = (model || '').toLowerCase().trim();
    const matchedKey = Object.keys(this.MODEL_RATES).find((k) => norm.includes(k));
    const rate = matchedKey ? this.MODEL_RATES[matchedKey] : { inputPerM: 2.0, outputPerM: 6.0 };

    const cost = (promptTokens / 1_000_000) * rate.inputPerM + (completionTokens / 1_000_000) * rate.outputPerM;
    return Math.round(cost * 1_000_000) / 1_000_000;
  }

  /**
   * Calculate Tencent WorkBuddy / Yuanbao points consumption
   * Standard invocation = 1 point, longer reasoning context scales up
   */
  static calculatePoints(totalTokens: number = 0): number {
    if (totalTokens > 3000) {
      return Math.ceil(totalTokens / 2000);
    }
    return 1;
  }

  /**
   * Build complete MessageUsage metadata structure
   */
  static createUsage(params: {
    agentType?: string;
    model?: string;
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
    providerCredits?: number;
    rawUsage?: any;
    promptText?: string;
    responseText?: string;
    contextWindow?: number;
  }): MessageUsage {
    if (params.agentType === 'codebuddy-cli') {
      const raw = params.rawUsage || {};
      const promptTokens = raw.prompt_tokens ?? raw.input_tokens;
      const completionTokens = raw.completion_tokens ?? raw.output_tokens;
      const totalTokens = raw.total_tokens ?? (Number.isFinite(promptTokens) && Number.isFinite(completionTokens) ? promptTokens + completionTokens : undefined);
      const providerCredits = raw.credits ?? params.providerCredits;
      const contextTokens = raw.prompt_tokens ?? raw.input_tokens;
      return { promptTokens, completionTokens, totalTokens, contextTokens: Number.isSafeInteger(contextTokens) && contextTokens >= 0 ? contextTokens : undefined, contextWindow: params.contextWindow, providerCredits: Number.isFinite(providerCredits) ? providerCredits : undefined, billingType: 'provider-managed', model: params.model || 'CodeBuddy CLI', agentType: 'codebuddy-cli' };
    }
    const isWorkBuddy = params.agentType === 'workbuddy';
    const raw = params.rawUsage || {};

    const promptTokens =
      raw.prompt_tokens ??
      raw.input_tokens ??
      params.promptTokens ??
      (params.promptText ? Math.max(1, Math.ceil(params.promptText.length / 3.5)) : 100);

    const completionTokens =
      raw.completion_tokens ??
      raw.output_tokens ??
      params.completionTokens ??
      (params.responseText ? Math.max(1, Math.ceil(params.responseText.length / 3.5)) : 50);

    const totalTokens = raw.total_tokens ?? params.totalTokens ?? promptTokens + completionTokens;
    const reportedContextTokens = raw.prompt_tokens ?? raw.input_tokens;
    const contextTokens = Number.isSafeInteger(reportedContextTokens) && reportedContextTokens >= 0 ? reportedContextTokens : undefined;

    if (isWorkBuddy) {
      const pointsCost = raw.points ?? this.calculatePoints(totalTokens);
      return {
        promptTokens,
        completionTokens,
        totalTokens,
        contextTokens,
        contextWindow: params.contextWindow,
        pointsCost,
        billingType: 'points',
        model: params.model || 'WorkBuddy',
        agentType: 'workbuddy',
      };
    }

    const costUsd = this.calculateCostUsd(params.model || 'gpt-4o', promptTokens, completionTokens);
    return {
      promptTokens,
      completionTokens,
      totalTokens,
      contextTokens,
      contextWindow: params.contextWindow,
      costUsd,
      billingType: 'tokens-usd',
      model: params.model || params.agentType || 'standard',
      agentType: params.agentType || 'direct-api',
    };
  }

  static formatCost(costUsd?: number): string {
    if (costUsd === undefined) return '$0.0000';
    if (costUsd === 0) return '$0.0000';
    if (costUsd < 0.0001) return '<$0.0001';
    return `$${costUsd.toFixed(4)}`;
  }
}
