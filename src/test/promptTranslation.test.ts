import { describe, expect, it, vi } from 'vitest';
import { AIService } from '../services/api';
import { translateImagePrompt } from '../services/promptTranslation';
import type { AppSettings, ModelProvider } from '../types';

const textProvider: ModelProvider = {
  id: 'text-coco', category: 'text', name: 'coco', baseUrl: 'https://api.example.test/v1', apiKey: 'secret',
  protocol: 'openai-compatible', enabled: true, models: [{ id: 'translator' }], enabledModelIds: ['translator'],
};
const settings = { modelProviders: [textProvider] } as AppSettings;

describe('Bilingual prompt translation', () => {
  it('routes English-to-Chinese translation through the enabled prompt model and replaces the prompt only with the returned translation', async () => {
    const chat = vi.spyOn(AIService, 'chatWithAgent').mockResolvedValue({ content: '雨夜中的红色汽车', suggestedPrompts: [] });
    await expect(translateImagePrompt('A red car in a rainy night', 'zh', settings)).resolves.toBe('雨夜中的红色汽车');
    expect(chat).toHaveBeenCalledWith([{ role: 'user', content: 'A red car in a rainy night' }], expect.objectContaining({
      apiKey: 'secret', baseUrl: textProvider.baseUrl, model: 'translator', protocol: 'openai-compatible',
      systemPrompt: expect.stringContaining('English to Simplified Chinese'),
    }));
    chat.mockRestore();
  });

  it('supports reverse Chinese-to-English translation and reports unsupported source languages', async () => {
    const chat = vi.spyOn(AIService, 'chatWithAgent').mockResolvedValue({ content: 'A red car in a rainy night', suggestedPrompts: [] });
    await expect(translateImagePrompt('雨夜中的红色汽车', 'en', settings)).resolves.toBe('A red car in a rainy night');
    expect(chat).toHaveBeenCalledWith(expect.any(Array), expect.objectContaining({ systemPrompt: expect.stringContaining('Simplified Chinese to English') }));
    chat.mockResolvedValueOnce({ content: 'UNSUPPORTED_LANGUAGE', suggestedPrompts: [] });
    await expect(translateImagePrompt('une voiture rouge', 'zh', settings)).rejects.toThrow('仅支持中文和英文');
    chat.mockRestore();
  });

  it('requires an enabled text model when the model-management system is configured', async () => {
    await expect(translateImagePrompt('A red car', 'zh', { modelProviders: [] } as unknown as AppSettings)).rejects.toThrow('启用反推提示词模型');
  });
});
