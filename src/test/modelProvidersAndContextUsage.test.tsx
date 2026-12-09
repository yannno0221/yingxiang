import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, cleanup } from '@testing-library/react';
import { useSettingsStore } from '../store/settingsStore';
import { enabledModelChoices, resolveAgentConfig, resolveModelRoute } from '../services/modelProviders';
import type { AppSettings, ModelProvider } from '../types';
import { UsageCalculator } from '../services/usageCalculator';
import { AIService } from '../services/api';
import { latestContextWindowUsage } from '../services/contextUsage';
import { ContextUsageRing } from '../components/sidecar/ContextUsageRing';
import { ModelManagement } from '../components/settings/ModelManagement';

const agentProvider: ModelProvider = {
  id: 'provider-agent', category: 'agent', name: 'coco', baseUrl: 'https://api.example.test/v1', apiKey: 'secret',
  protocol: 'openai-compatible', enabled: true,
  models: [{ id: 'vision-large', contextWindow: 128_000 }], enabledModelIds: ['vision-large'],
};

const appSettings = (modelProviders: ModelProvider[]): AppSettings => ({
  modelProviders, agentModelProviderId: agentProvider.id, agentModel: 'vision-large', agentExecutionMode: 'direct-api',
  wallpaperUrl: '', wallpaperPreset: 'dot-grid', backgroundBlur: 0, overlayOpacity: 0,
  defaultModel: 'gpt-image-2', defaultRatio: '1:1', defaultQuality: 'high', defaultFormat: 'auto', defaultResolution: '1K', autoSaveInterval: 500,
  imageApiKey: '', imageBaseUrl: '', imageModel: '', agentApiKey: '', agentBaseUrl: '', agentProtocol: 'openai-compatible',
  textModel: '', textModelApiKey: '', textModelBaseUrl: '', textModelProtocol: 'openai-compatible',
  openaiApiKey: '', openaiBaseUrl: '', claudeApiKey: '', claudeBaseUrl: '', deepseekApiKey: '', deepseekBaseUrl: '',
  customBaseUrl: '', customApiKey: '', sidecarShortcut: 'Control+j', saveDirectory: '',
} as AppSettings);

describe('Model provider routing and Agent context usage', () => {
  beforeEach(() => useSettingsStore.getState().resetSettings());
  afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it('filters enabled models per category and routes a duplicate model ID by provider identity', () => {
    const alternate = { ...agentProvider, id: 'provider-alt', name: 'alt', apiKey: 'other-secret' };
    const settings = appSettings([agentProvider, alternate]);
    const choices = enabledModelChoices(settings.modelProviders, 'agent');
    expect(choices.map((choice) => choice.label)).toEqual(['vision-large(coco)', 'vision-large(alt)']);
    expect(resolveModelRoute(settings, 'agent', 'vision-large', 'provider-alt')).toMatchObject({
      apiKey: 'other-secret', baseUrl: 'https://api.example.test/v1', model: 'vision-large', providerId: 'provider-alt',
    });
    expect(resolveAgentConfig(settings).contextWindow).toBe(128_000);
    expect(enabledModelChoices(settings.modelProviders, 'text')).toEqual([]);
  });

  it('keeps actual input usage and the selected provider context window on API replies', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      text: async () => JSON.stringify({ choices: [{ message: { content: 'ready' } }], usage: { prompt_tokens: 250, completion_tokens: 20, total_tokens: 270 } }),
    }));
    const response = await AIService.chatWithAgent([{ role: 'user', content: 'Review this image prompt' }], {
      apiKey: 'test-key', baseUrl: 'https://api.example.test/v1', model: 'vision-large', contextWindow: 1000,
    });
    expect(response.usage).toMatchObject({ contextTokens: 250, contextWindow: 1000, totalTokens: 270 });
  });

  it('does not count estimated prompt tokens as provider-reported context usage', () => {
    const estimated = UsageCalculator.createUsage({ model: 'vision-large', promptText: 'some prompt' });
    expect(estimated.promptTokens).toBeGreaterThan(0);
    expect(estimated.contextTokens).toBeUndefined();
    expect(latestContextWindowUsage([{ id: '1', role: 'assistant', content: 'ok', timestamp: 1, usage: estimated }])).toBeNull();
  });

  it('computes the ring from the latest actual request and model context limit', () => {
    const messages = [
      { id: '1', role: 'assistant' as const, content: 'first', timestamp: 1, usage: { billingType: 'tokens-usd' as const, contextTokens: 5_000, contextWindow: 100_000 } },
      { id: '2', role: 'assistant' as const, content: 'second', timestamp: 2, usage: { billingType: 'tokens-usd' as const, contextTokens: 25_000, contextWindow: 100_000 } },
    ];
    expect(latestContextWindowUsage(messages)).toEqual({ usedTokens: 25_000, windowTokens: 100_000, percent: 25 });
    render(<ContextUsageRing messages={messages} />);
    expect(screen.getByRole('img', { name: '上下文使用率 25%' })).toHaveAttribute('title', expect.stringContaining('25,000 / 100,000'));
    expect(screen.getByTestId('context-usage-ring').textContent).toContain('25%');
  });

  it('shows an unknown ring instead of inventing a context percentage', () => {
    render(<ContextUsageRing messages={[]} />);
    expect(screen.getByRole('img', { name: '上下文用量未知' })).toBeInTheDocument();
    expect(screen.getByTestId('context-usage-ring').textContent).toContain('—');
  });

  it('lets a user add and enable a provider model from the management panel', async () => {
    render(<ModelManagement imageRuntime={<div />} agentRuntime={<div />} />);
    fireEvent.click(screen.getByRole('button', { name: '添加供应商' }));
    fireEvent.change(screen.getByLabelText('供应商名称'), { target: { value: 'coco' } });
    fireEvent.change(screen.getByLabelText('API 地址'), { target: { value: 'https://api.example.test/v1' } });
    fireEvent.change(screen.getByLabelText('API Key'), { target: { value: 'secret' } });
    fireEvent.change(screen.getByLabelText('手动添加模型 ID'), { target: { value: 'image-model' } });
    fireEvent.click(screen.getByRole('button', { name: /^添加$/ }));
    fireEvent.click(screen.getByRole('button', { name: '保存并启用' }));
    expect(useSettingsStore.getState().modelProviders).toEqual(expect.arrayContaining([
      expect.objectContaining({ category: 'image', name: 'coco', enabled: true, enabledModelIds: ['image-model'] }),
    ]));
    const providerSwitch = screen.getByRole('switch', { name: '启用供应商 coco' });
    const switchThumb = providerSwitch.querySelector('span > span');
    expect(switchThumb?.className).toContain('translate-x-4');
    expect(switchThumb?.className).not.toContain('absolute');
    fireEvent.click(providerSwitch);
    expect(useSettingsStore.getState().modelProviders?.[0].enabled).toBe(false);
    expect(providerSwitch.querySelector('span > span')?.className).toContain('translate-x-0');
    fireEvent.click(screen.getByRole('switch', { name: '启用供应商 coco' }));
    expect(useSettingsStore.getState().modelProviders?.[0].enabled).toBe(true);
  });

  it('extracts reported context-window metadata from the provider model catalog', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true, text: async () => JSON.stringify({ data: [{ id: 'vision-large', context_length: 128_000 }] }),
    }));
    const result = await AIService.fetchAvailableModels({ apiKey: 'test-key', baseUrl: 'https://api.example.test/v1' });
    expect(result.contextWindows).toEqual({ 'vision-large': 128_000 });
  });
});
