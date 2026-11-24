import { describe, expect, it, vi } from 'vitest';
import { AIService } from '../services/api';
import { useSettingsStore } from '../store/settingsStore';
import { useCanvasStore } from '../store/canvasStore';

describe('generation requests honour detected resolution and provider capabilities', () => {
  const response = () => ({ ok: true, status: 200, json: async () => ({ data: [{ url: 'https://cdn.test/generated.avif' }] }) });

  it('uses the configured default resolution for newly created canvas nodes', () => {
    useSettingsStore.setState({ defaultResolution: '2K', defaultFormat: 'auto' });
    useCanvasStore.setState({ nodes: [], edges: [], selectedNodeId: null, selectedNodeIds: [] });
    const id = useCanvasStore.getState().addNode({ x: 0, y: 0, prompt: 'model defaults' });
    const node = useCanvasStore.getState().nodes.find((item) => item.id === id);
    expect(node?.data.params.resolution).toBe('2K');
    expect(node?.data.params.outputFormat).toBe('auto');
  });

  it('detects 4K as resolution tier rather than treating it only as a style adjective', () => {
    expect(AIService.detectPromptResolution('一张4K电影海报')).toBe('4K');
    expect(AIService.detectPromptQuality('一张4K电影海报')).toBeNull();
    expect(AIService.resolveEffectiveParameters({ prompt: 'a 4K film poster', resolution: '1K' }).effectiveResolution).toBe('4K');
  });

  it('keeps the resolution inside the selected model declared capability range', () => {
    expect(AIService.resolveEffectiveParameters({ prompt: '4K image', model: 'gpt-image-1.5', resolution: '4K' }).effectiveResolution).toBe('1K');
    expect(AIService.resolveEffectiveParameters({ prompt: '4K image', model: 'custom-image-endpoint', resolution: '4K' }).effectiveResolution).toBe('4K');
    expect(AIService.resolveEffectiveParameters({ prompt: '4K image', model: 'gpt-image-2.6-sunburst', resolution: '4K' }).effectiveResolution).toBe('4K');
    expect(AIService.resolveEffectiveParameters({ prompt: 'standard quality', model: 'vendor/model', quality: 'standard', modelCapabilities: { qualities: ['medium', 'high'], source: 'provider' } }).effectiveQuality).toBe('medium');
  });

  it('sends a real 4K dimension to a gateway without adding 4K instructions to the prompt', async () => {
    let body: Record<string, unknown> | undefined;
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      body = JSON.parse(String(init?.body));
      return response() as any;
    });
    vi.stubGlobal('fetch', fetchMock);
    try {
      const result = await AIService.generateImage({
        prompt: 'A quiet snowy pine forest', model: 'vendor/image-preview', aspectRatio: '16:9', quality: 'high',
        outputFormat: 'auto', resolution: '4K',
      }, { apiKey: 'test-key', baseUrl: 'https://images.vendor.test/v1' });
      expect(body?.size).toBe('3840x2160');
      expect(body?.prompt).toBe('A quiet snowy pine forest');
      expect(result.effectiveResolution).toBe('4K');
      expect(result.format).toBe('avif');
    } finally { vi.unstubAllGlobals(); }
  });

  it('keeps legacy DALL-E size values and capability limits', async () => {
    let body: Record<string, unknown> | undefined;
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => { body = JSON.parse(String(init?.body)); return response() as any; });
    vi.stubGlobal('fetch', fetchMock);
    try {
      const result = await AIService.generateImage({ prompt: 'cinematic landscape', model: 'dall-e-3', aspectRatio: '16:9', quality: 'high', outputFormat: 'auto', resolution: '4K' }, { apiKey: 'test-key', baseUrl: 'https://api.openai.com/v1' });
      expect(body?.size).toBe('1792x1024');
      expect(result.effectiveResolution).toBe('1K');
    } finally { vi.unstubAllGlobals(); }
  });

  it('maps provider output formats and nonstandard resolution values from model metadata', async () => {
    let body: Record<string, unknown> | undefined;
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      body = JSON.parse(String(init?.body));
      return response() as any;
    });
    vi.stubGlobal('fetch', fetchMock);
    try {
      await AIService.generateImage({
        prompt: 'A studio portrait, gif format', model: 'vendor/image-preview', aspectRatio: '1:1', quality: 'medium',
        outputFormat: 'auto', resolution: '4K',
      }, {
        apiKey: 'test-key', baseUrl: 'https://images.vendor.test/v1',
        modelCapabilities: {
          formats: ['png', 'avif'], resolutions: ['1K', '4K'], qualities: ['medium'],
          resolutionParameter: 'image_size', resolutionValues: { '4K': '4k' },
          parameters: ['image_size', 'quality', 'output_format'], source: 'provider',
        },
      });
      expect(body?.output_format).toBe('png');
      expect(body?.image_size).toBe('4k');
      expect(body?.quality).toBe('medium');
    } finally { vi.unstubAllGlobals(); }
  });

  it('detects provider output MIME types for model-specific raster formats', () => {
    expect(AIService.normalizeImagePayload('https://cdn.test/file', 'png', 'image/avif')).toEqual({ imageUrl: 'https://cdn.test/file', format: 'avif' });
    expect(AIService.normalizeImagePayload('data:image/avif;base64,AA==', 'png').format).toBe('avif');
  });

  it('lets explicitly supplied provider-specific generation parameters pass through unchanged', async () => {
    let body: Record<string, unknown> | undefined;
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      body = JSON.parse(String(init?.body));
      return response() as any;
    });
    vi.stubGlobal('fetch', fetchMock);
    try {
      await AIService.generateImage({
        prompt: 'A painted desert', model: 'vendor/image-preview', aspectRatio: '1:1', quality: 'high',
        outputFormat: 'auto', resolution: '2K', providerOptions: { seed: 8675309, style: 'natural', custom_payload: { mode: 'full' } },
      }, { apiKey: 'test-key', baseUrl: 'https://images.vendor.test/v1' });
      expect(body?.seed).toBe(8675309);
      expect(body?.style).toBe('natural');
      expect(body?.custom_payload).toEqual({ mode: 'full' });
    } finally { vi.unstubAllGlobals(); }
  });
});
