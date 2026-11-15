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
    expect(settings.agentProtocol).toBe('openai-compatible');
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

  it('should support Anthropic Claude native protocol (/messages with x-api-key)', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        content: [
          {
            type: 'text',
            text: 'Claude 3.5 Sonnet response with prompt:\n```prompt\nethereal watercolor landscape 4k\n```',
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const messages = [
      {
        role: 'user',
        content: '画一幅水彩风景',
        imageUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      },
    ];

    const res = await AIService.chatWithAgent(messages, {
      apiKey: 'sk-ant-test-key-12345',
      baseUrl: 'https://api.anthropic.com/v1',
      model: 'claude-3-5-sonnet-20241022',
      protocol: 'anthropic-claude',
    });

    expect(fetchMock).toHaveBeenCalled();
    const [calledUrl, requestInit] = fetchMock.mock.calls[0];

    // 1. Endpoint must be /messages
    expect(calledUrl).toBe('https://api.anthropic.com/v1/messages');

    // 2. Headers must contain x-api-key and anthropic-version
    expect(requestInit.headers['x-api-key']).toBe('sk-ant-test-key-12345');
    expect(requestInit.headers['anthropic-version']).toBe('2023-06-01');
    expect(requestInit.headers['Authorization']).toBeUndefined();

    // 3. Body payload format check
    const body = JSON.parse(requestInit.body);
    expect(body.model).toBe('claude-3-5-sonnet-20241022');
    expect(body.max_tokens).toBe(2048);

    const userMsg = body.messages.find((m: any) => m.role === 'user');
    expect(Array.isArray(userMsg.content)).toBe(true);

    const textPart = userMsg.content.find((p: any) => p.type === 'text');
    expect(textPart.text).toBe('画一幅水彩风景');

    const imgPart = userMsg.content.find((p: any) => p.type === 'image');
    expect(imgPart).toBeDefined();
    expect(imgPart.source.type).toBe('base64');
    expect(imgPart.source.media_type).toBe('image/png');

    // 4. Response parsing
    expect(res.content).toContain('Claude 3.5 Sonnet response');
    expect(res.reply).toContain('Claude 3.5 Sonnet response');
    expect(res.suggestedPrompts).toEqual(['ethereal watercolor landscape 4k']);

    vi.unstubAllGlobals();
  });

  it('should support custom endpoint and model with openai-compatible protocol', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: 'Custom LLM generated prompt:\n```prompt\nmist forest fantasy 8k\n```',
            },
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const messages = [{ role: 'user', content: '测试自定义聚合网关' }];

    const res = await AIService.chatWithAgent(messages, {
      apiKey: 'sk-custom-token-xyz',
      baseUrl: 'https://my-internal-gateway.ai/v1',
      model: 'my-custom-model-v2',
      protocol: 'openai-compatible',
    });

    expect(fetchMock).toHaveBeenCalled();
    const [calledUrl, requestInit] = fetchMock.mock.calls[0];

    // Endpoint must be /chat/completions
    expect(calledUrl).toBe('https://my-internal-gateway.ai/v1/chat/completions');

    // Authorization header check
    expect(requestInit.headers['Authorization']).toBe('Bearer sk-custom-token-xyz');

    // Model in payload check
    const body = JSON.parse(requestInit.body);
    expect(body.model).toBe('my-custom-model-v2');

    expect(res.suggestedPrompts).toEqual(['mist forest fantasy 8k']);

    vi.unstubAllGlobals();
  });
});
