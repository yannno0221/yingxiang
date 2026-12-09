import type { AppSettings, AgentProtocol, ModelCategory, ModelProvider, ProviderModel } from '../types';

export const MODEL_CATEGORY_LABELS: Record<ModelCategory, string> = {
  image: '生图模型',
  agent: 'Agent 模型',
  text: '反推提示词模型',
};

export interface ModelChoice {
  providerId: string;
  model: ProviderModel;
  label: string;
}

export function modelChoiceKey(providerId: string, modelId: string): string {
  return JSON.stringify([providerId, modelId]);
}

export function enabledModelChoices(providers: ModelProvider[] | undefined, category: ModelCategory): ModelChoice[] {
  return (providers || []).flatMap((provider) => {
    if (provider.category !== category || !provider.enabled) return [];
    const selected = new Set(provider.enabledModelIds);
    return provider.models.filter((model) => selected.has(model.id)).map((model) => ({
      providerId: provider.id,
      model,
      label: `${model.id}(${provider.name})`,
    }));
  });
}

export function findModelChoice(choices: ModelChoice[], model?: string, providerId?: string): ModelChoice | undefined {
  if (providerId) return choices.find((choice) => choice.providerId === providerId && choice.model.id === model);
  return choices.find((choice) => choice.model.id === model) || choices[0];
}

export function providerContextWindow(raw: unknown): number | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const model = raw as Record<string, unknown>;
  const architecture = model.architecture as Record<string, unknown> | undefined;
  const limit = [model.context_length, model.context_window, model.max_context_length, model.max_input_tokens, architecture?.context_length]
    .find((value): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0);
  return limit;
}

function readEffortStrings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => {
      if (typeof entry === 'string') return entry.trim().toLowerCase();
      if (entry && typeof entry === 'object') {
        const record = entry as Record<string, unknown>;
        const raw = record.reasoning_effort ?? record.reasoningEffort ?? record.level ?? record.effort ?? record.name ?? record.id ?? record.value;
        return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
      }
      return '';
    })
    .filter(Boolean);
}

export function providerReasoningEfforts(raw: unknown): string[] | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const model = raw as Record<string, unknown>;
  const capabilities = model.capabilities && typeof model.capabilities === 'object' ? model.capabilities as Record<string, unknown> : {};
  const parameters = model.parameters && typeof model.parameters === 'object' ? model.parameters as Record<string, unknown> : {};
  const reasoningParam = parameters.reasoning_effort && typeof parameters.reasoning_effort === 'object'
    ? parameters.reasoning_effort as Record<string, unknown>
    : parameters.reasoning && typeof parameters.reasoning === 'object'
      ? parameters.reasoning as Record<string, unknown>
      : {};
  const thinkingParam = parameters.thinking_level && typeof parameters.thinking_level === 'object'
    ? parameters.thinking_level as Record<string, unknown>
    : parameters.thinking && typeof parameters.thinking === 'object'
      ? parameters.thinking as Record<string, unknown>
      : {};

  const collected = [
    ...readEffortStrings(model.supported_reasoning_efforts),
    ...readEffortStrings(model.reasoning_efforts),
    ...readEffortStrings(model.reasoning_levels),
    ...readEffortStrings(model.thinking_levels),
    ...readEffortStrings(capabilities.supported_reasoning_efforts),
    ...readEffortStrings(capabilities.reasoning_efforts),
    ...readEffortStrings(capabilities.thinking_levels),
    ...readEffortStrings(reasoningParam.enum),
    ...readEffortStrings(thinkingParam.enum),
  ];
  const unique = Array.from(new Set(collected));
  return unique.length > 0 ? unique : undefined;
}

export function knownReasoningEfforts(modelId?: string, apiEfforts?: string[]): string[] | undefined {
  if (apiEfforts && apiEfforts.length > 0) return apiEfforts;
  const id = (modelId || '').toLowerCase();
  if (!id) return undefined;
  if (/\b(?:gpt-6|gpt-5|o1|o3|o4)\b/i.test(id) || /gpt-[56]|o[134](?:-|$)/.test(id)) {
    return ['low', 'medium', 'high', 'xhigh'];
  }
  if (/claude-(?:opus|sonnet|3-7|4|5)/i.test(id) || /gemini-(?:2\.5|3|4)/i.test(id)) {
    return ['low', 'medium', 'high'];
  }
  if (/deepseek-reasoner|r1/i.test(id)) {
    return ['low', 'medium', 'high'];
  }
  return undefined;
}

export function formatReasoningEffortLabel(effort?: string): string {
  switch ((effort || '').toLowerCase()) {
    case 'none':
    case 'off':
      return '关闭';
    case 'minimal':
      return '极简';
    case 'low':
      return '低';
    case 'medium':
      return '中';
    case 'high':
      return '高';
    case 'xhigh':
      return '超高';
    case 'max':
      return '极高';
    default:
      return effort || '';
  }
}

function legacyModelRoute(settings: AppSettings, category: ModelCategory) {
  const image = {
    apiKey: settings.imageApiKey || settings.openaiApiKey || settings.customApiKey,
    baseUrl: settings.imageBaseUrl || settings.openaiBaseUrl || settings.customBaseUrl,
    model: settings.imageModel || settings.defaultModel || 'dall-e-3',
    protocol: 'openai-compatible' as AgentProtocol,
    providerId: undefined as string | undefined,
    modelInfo: undefined as ProviderModel | undefined,
  };
  if (category === 'image') return image;
  const agent = {
    ...image,
    apiKey: settings.agentApiKey || (settings.agentProtocol === 'anthropic-claude' ? settings.claudeApiKey : '') || settings.deepseekApiKey || image.apiKey,
    baseUrl: settings.agentBaseUrl || settings.deepseekBaseUrl || image.baseUrl,
    model: settings.agentModel || 'gpt-4o',
    protocol: settings.agentProtocol || 'openai-compatible',
  };
  if (category === 'agent') return agent;
  return {
    ...agent,
    apiKey: settings.textModelApiKey || settings.agentApiKey,
    baseUrl: settings.textModelBaseUrl || settings.agentBaseUrl,
    model: settings.textModel || 'gpt-4o',
    protocol: settings.textModelProtocol || 'openai-compatible',
  };
}

export function resolveModelRoute(settings: AppSettings, category: ModelCategory, model?: string, providerId?: string) {
  if (!settings.modelProviders) {
    const legacy = legacyModelRoute(settings, category);
    const modelId = model || legacy.model;
    return {
      ...legacy,
      model: modelId,
      modelInfo: category === 'image' ? { id: modelId, imageCapabilities: settings.availableImageModelCapabilities?.[modelId] } : undefined,
    };
  }

  const choice = findModelChoice(enabledModelChoices(settings.modelProviders, category), model, providerId);
  const provider = settings.modelProviders.find((entry) => entry.id === choice?.providerId && entry.category === category);
  if (!choice || !provider) throw new Error(providerId
    ? '所选模型已停用或移除，请重新选择已启用的模型。'
    : `请在系统设置 → 模型管理中启用${MODEL_CATEGORY_LABELS[category]}。`);
  return {
    apiKey: provider.apiKey,
    baseUrl: provider.baseUrl,
    model: choice.model.id,
    protocol: provider.protocol,
    providerId: provider.id,
    modelInfo: choice.model,
  };
}

export function resolveAgentConfig(settings: AppSettings) {
  const local = settings.agentExecutionMode === 'desktop-agent';
  const route = local ? { model: settings.agentModel || undefined } : resolveModelRoute(settings, 'agent', settings.agentModel, settings.agentModelProviderId);
  const localModel = local ? enabledModelChoices(settings.modelProviders, 'agent').find((choice) => choice.providerId === settings.agentModelProviderId && choice.model.id === settings.agentModel) : undefined;
  const routedModelInfo = 'modelInfo' in route ? route.modelInfo : undefined;
  const routedContextWindow = routedModelInfo && 'contextWindow' in routedModelInfo ? routedModelInfo.contextWindow : undefined;
  const routedEfforts = routedModelInfo && 'reasoningEfforts' in routedModelInfo ? routedModelInfo.reasoningEfforts : undefined;
  const supportedEfforts = knownReasoningEfforts(route.model, routedEfforts || localModel?.model.reasoningEfforts);
  const selectedEffort = supportedEfforts?.length
    ? (settings.agentReasoningEffort && supportedEfforts.includes(settings.agentReasoningEffort)
      ? settings.agentReasoningEffort
      : (supportedEfforts.includes('medium') ? 'medium' : supportedEfforts[0]))
    : undefined;
  return {
    ...route,
    contextWindow: routedContextWindow || localModel?.model.contextWindow,
    reasoningEffort: selectedEffort,
    reasoningEfforts: supportedEfforts,
    executionMode: settings.agentExecutionMode || 'direct-api' as const,
    desktopAgentType: settings.desktopAgentType,
    desktopAgentBridgeType: settings.desktopAgentBridgeType,
    desktopAgentEndpoint: settings.desktopAgentEndpoint,
    desktopAgentCliCommand: settings.desktopAgentCliCommand,
  };
}

export function migrateLegacyModelProviders(settings: AppSettings, saved: Partial<AppSettings>): ModelProvider[] {
  const categories: ModelCategory[] = ['image', 'agent', 'text'];
  return categories.flatMap((category) => {
    // Only migrate saved credentials and their endpoint together.
    if (category === 'text' && !saved.textModelApiKey && !saved.textModel) return [];
    if (category === 'agent' && !saved.agentApiKey && !saved.claudeApiKey && !saved.deepseekApiKey && !saved.agentBaseUrl && !saved.agentModel) return [];
    const route = legacyModelRoute(settings, category);
    if (!route.apiKey?.trim() || !route.baseUrl?.trim()) return [];
    if (category === 'agent' && !saved.agentApiKey) {
      if (saved.claudeApiKey && route.protocol === 'anthropic-claude') route.baseUrl = saved.agentBaseUrl || saved.claudeBaseUrl || 'https://api.anthropic.com/v1';
      else if (!saved.deepseekApiKey && !saved.agentBaseUrl) route.baseUrl = legacyModelRoute(settings, 'image').baseUrl;
    }
    if (category === 'text' && !saved.textModelApiKey && !saved.textModelBaseUrl) {
      const agent = legacyModelRoute(settings, 'agent');
      route.baseUrl = agent.baseUrl;
      route.protocol = agent.protocol;
    }
    const baseUrl = route.baseUrl;
    if (!baseUrl) return [];

    const catalog = category === 'image' ? settings.availableImageModels : category === 'agent' ? settings.availableAgentModels : settings.availableTextModels;
    const models = Array.from(new Set([route.model, ...(catalog || [])])).map((id) => ({
      id,
      ...(category === 'image' ? { imageCapabilities: settings.availableImageModelCapabilities?.[id] } : {}),
    }));
    let name = '已导入的 API';
    try { name = new URL(baseUrl.includes('://') ? baseUrl : `https://${baseUrl}`).hostname; } catch { /* keep a readable name */ }

    return [{
      id: `legacy-${category}`,
      category,
      name,
      baseUrl,
      apiKey: route.apiKey.trim(),
      protocol: route.protocol,
      enabled: true,
      models,
      enabledModelIds: [route.model],
    }];
  });
}
