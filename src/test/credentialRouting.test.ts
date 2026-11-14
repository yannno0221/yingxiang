import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useSettingsStore } from '../store/settingsStore';
import { AIService } from '../services/api';

describe('Credential Routing & Model Architecture', () => {
  beforeEach(() => {
    useSettingsStore.getState().resetSettings();
  });

  it('should initialize with separated image generation and agent credentials', () => {
    const settings = useSettingsStore.getState();

    // Image generation engine credentials
    expect(settings.imageApiKey).toBe('');
    expect(settings.imageBaseUrl).toBe('https://api.openai.com/v1');
    expect(settings.imageModel).toBe('gpt-image-2');

    // Sidecar agent credentials
    expect(settings.agentProvider).toBe('openai');
    expect(settings.agentApiKey).toBe('');
    expect(settings.agentBaseUrl).toBe('https://api.openai.com/v1');
    expect(settings.agentModel).toBe('gpt-4o');
  });

  it('should format messages safely for DeepSeek text model without crashing on image_url', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: 'DeepSeek response with prompt:\n```prompt\ncyberpunk city 8k\n```',
            },
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const messages = [
      {
        role: 'user',
        content: '请根据参考图帮我优化提示词',
        imageUrl: 'data:image/png;base64,sample...',
      },
    ];

    const res = await AIService.chatWithAgent(messages, {
      apiKey: 'sk-deepseek-test-key',
      baseUrl: 'https://api.deepseek.com',
      model: 'deepseek-chat',
    });

    expect(fetchMock).toHaveBeenCalled();
    const requestBody = JSON.parse(fetchMock.mock.calls[0][1].body);

    // DeepSeek payload must not contain image_url block
    const userMsg = requestBody.messages.find((m: any) => m.role === 'user');
    expect(typeof userMsg.content).toBe('string');
    expect(userMsg.content).toContain('请根据参考图帮我优化提示词');
    expect(userMsg.content).toContain('画布中附带有参考图');

    expect(res.suggestedPrompts).toEqual(['cyberpunk city 8k']);

    vi.unstubAllGlobals();
  });

  it('should format messages with image_url for OpenAI multimodal models', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: 'GPT-4o Vision response:\n```prompt\nneon futuristic street 8k\n```',
            },
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const messages = [
      {
        role: 'user',
        content: '看下这张图',
        imageUrl: 'https://example.com/art.png',
      },
    ];

    const res = await AIService.chatWithAgent(messages, {
      apiKey: 'sk-openai-key',
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o',
    });

    expect(fetchMock).toHaveBeenCalled();
    const requestBody = JSON.parse(fetchMock.mock.calls[0][1].body);

    // Multimodal payload should contain image_url
    const userMsg = requestBody.messages.find((m: any) => m.role === 'user');
    expect(Array.isArray(userMsg.content)).toBe(true);
    expect(userMsg.content[1].type).toBe('image_url');
    expect(userMsg.content[1].image_url.url).toBe('https://example.com/art.png');

    expect(res.suggestedPrompts).toEqual(['neon futuristic street 8k']);

    vi.unstubAllGlobals();
  });
});
