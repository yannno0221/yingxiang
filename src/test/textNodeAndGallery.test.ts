import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AIService } from '../services/api';
import { useSettingsStore } from '../store/settingsStore';
import { useCanvasStore } from '../store/canvasStore';

describe('Text Node, Vision Reversal, GPT-Image 2.6 Formats & History Gallery', () => {
  describe('model metadata based format support', () => {
    it('does not invent preview GIF/SVG support from a private alias', () => {
      const res = AIService.getSupportedFormatsForModel('gpt-image-2.6');
      expect(res.formats).toEqual([]);
    });

    it('shows GIF and SVG when the selected model reports those capabilities', () => {
      const res = AIService.getSupportedFormatsForModel('vendor/image-preview', { formats: ['png', 'webp', 'gif', 'svg'], source: 'provider' });
      expect(res.formats).toEqual(['png', 'webp', 'gif', 'svg']);
    });

    it('resolves a prompt format when the provider has declared that capability', () => {
      const res = AIService.resolveEffectiveParameters({
        prompt: 'a running cyberpunk robotic dog, 动图',
        model: 'vendor/image-preview',
        modelCapabilities: { formats: ['png', 'gif'], source: 'provider' },
        outputFormat: 'png',
      });
      expect(res.effectiveFormat).toBe('gif');
      expect(res.promptOverrides.format).toBe('gif');
    });
  });

  describe('Vision Prompt Reversal (AIService.reversePromptFromImage)', () => {
    it('generates simulated vision reversal prompt when api key is not set', async () => {
      const res = await AIService.reversePromptFromImage(
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        {
          protocol: 'openai-compatible',
          model: 'gpt-4o',
        }
      );

      expect(res).toBeDefined();
      expect(res.prompt).toBeTruthy();
      expect(res.prompt.length).toBeGreaterThan(20);
      expect(res.promptZh).toBeTruthy();
      expect(res.suggestedPrompts).toBeDefined();
      expect(res.analysis).toBeTruthy();
    });

    it('extracts two faithful language fields from the reverse-prompt response schema', () => {
      expect(AIService.extractBilingualPrompts(JSON.stringify({ prompt_en: 'Rainy glass city, warm windows', prompt_zh: '雨夜玻璃都市，窗内透出暖光', analysis_zh: '城市夜景' }))).toEqual({ english: 'Rainy glass city, warm windows', chinese: '雨夜玻璃都市，窗内透出暖光', analysis: '城市夜景' });
    });

    it('parses structured JSON prompt when response is received from remote API', async () => {
      const originalFetch = globalThis.fetch;
      const mockContent = JSON.stringify({ prompt_en: 'A futuristic cybernetic cityscape at dusk with neon reflections', prompt_zh: '黄昏时分的未来赛博都市，高耸楼宇与霓虹倒影', analysis_zh: '画面展示了赛博朋克都市的高耸楼宇与霓虹倒影。' });

      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        text: async () => JSON.stringify({
          choices: [
            {
              message: {
                content: mockContent,
              },
            },
          ],
        }),
        json: async () => ({
          choices: [
            {
              message: {
                content: mockContent,
              },
            },
          ],
        }),
      });

      try {
        const res = await AIService.reversePromptFromImage(
          'https://example.com/test.png',
          {
            protocol: 'openai-compatible',
            apiKey: 'test-key',
            model: 'gpt-4o',
          }
        );

        expect(res.prompt).toBe('A futuristic cybernetic cityscape at dusk with neon reflections');
        expect(res.promptZh).toBe('黄昏时分的未来赛博都市，高耸楼宇与霓虹倒影');
        expect(res.analysis).toContain('赛博朋克都市');
        expect(res.suggestedPrompts).toHaveLength(1);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });

  describe('SettingsStore Text Model Configurations & CC Switch Integration', () => {
    beforeEach(() => {
      useSettingsStore.setState({
        textModelProtocol: 'openai-compatible',
        textModelApiKey: '',
        textModelBaseUrl: 'https://api.openai.com/v1',
        textModel: 'gpt-4o',
        availableTextModels: [],
      });
    });

    it('updates text model settings correctly', async () => {
      const store = useSettingsStore.getState();
      await store.updateSettings({
        textModelProtocol: 'anthropic-claude',
        textModel: 'claude-3-5-sonnet-20241022',
        textModelApiKey: 'sk-ant-test',
      });

      const updated = useSettingsStore.getState();
      expect(updated.textModelProtocol).toBe('anthropic-claude');
      expect(updated.textModel).toBe('claude-3-5-sonnet-20241022');
      expect(updated.textModelApiKey).toBe('sk-ant-test');
    });

    it('testTextApiConnection runs successfully with valid apiKey and mocked endpoint', async () => {
      const originalFetch = globalThis.fetch;
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ data: [] }),
        json: async () => ({ data: [] }),
      });

      try {
        const store = useSettingsStore.getState();
        await store.updateSettings({ textModelApiKey: 'mock-valid-key' });
        const res = await store.testTextApiConnection();
        expect(res.ok).toBe(true);
        expect(res.latencyMs).toBeGreaterThanOrEqual(0);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it('fetchTextModels populates availableTextModels in CC Switch mode', async () => {
      const originalFetch = globalThis.fetch;
      const mockPayload = {
        data: [
          { id: 'gpt-4o' },
          { id: 'gpt-4o-mini' },
          { id: 'qwen-vl-max' },
        ],
      };

      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => JSON.stringify(mockPayload),
        json: async () => mockPayload,
      });

      try {
        const store = useSettingsStore.getState();
        await store.updateSettings({ textModelApiKey: 'mock-key' });
        const res = await store.fetchTextModels();
        expect(res.ok).toBe(true);
        expect(res.models).toContain('gpt-4o');
        expect(res.models).toContain('qwen-vl-max');
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });

  describe('CanvasStore TextNode Creation & Dual Lineage Connect', () => {
    beforeEach(() => {
      useCanvasStore.setState({
        nodes: [],
        edges: [],
        selectedNodeId: null,
        selectedNodeIds: [],
      });
    });

    it('adds a textNode with correct initial structure and position', () => {
      const store = useCanvasStore.getState();
      const id = store.addTextNode({
        x: 100,
        y: 200,
        title: '测试反推节点',
        inputImageUrl: 'https://example.com/source.png',
      });

      const node = useCanvasStore.getState().nodes.find((n) => n.id === id);
      expect(node).toBeDefined();
      expect(node?.type).toBe('textNode');
      expect(node?.position).toEqual({ x: 100, y: 200 });
      expect(node?.data.title).toBe('测试反推节点');
      expect(node?.data.inputImageUrl).toBe('https://example.com/source.png');
      expect(node?.data.prompt).toBe('');
      expect(node?.data.hasRun).toBe(false);
      expect(node?.data.status).toBe('idle');
    });

    it('connects imageNode to textNode, injects inputImageUrl and the default reverse instruction', () => {
      const store = useCanvasStore.getState();
      const imgNodeId = store.addNode({
        x: 0,
        y: 0,
        title: '母体图片节点',
        resultImageUrl: 'https://example.com/result.png',
      });
      const textNodeId = store.addTextNode({
        x: 500,
        y: 0,
        title: '反推节点',
      });

      // Connect imageNode -> textNode
      store.onConnect({
        source: imgNodeId,
        target: textNodeId,
        sourceHandle: null,
        targetHandle: null,
      });

      const updatedTextNode = useCanvasStore.getState().nodes.find((n) => n.id === textNodeId);
      expect(updatedTextNode?.data.inputImageUrl).toBe('https://example.com/result.png');
      expect(updatedTextNode?.data.parentId).toBe(imgNodeId);
      expect(updatedTextNode?.data.prompt).toBe('根据此图反推出提示词');
      expect(updatedTextNode?.data.hasRun).toBe(false);

      const edge = useCanvasStore.getState().edges.find(
        (e) => e.source === imgNodeId && e.target === textNodeId
      );
      expect(edge).toBeDefined();
      expect(edge?.label).toBeUndefined();
      expect(edge?.style?.stroke).toBe('var(--color-edge)');
    });

    it('derives a textNode from an imageNode with default reverse instruction and single clean edge', () => {
      const store = useCanvasStore.getState();
      const imgNodeId = store.addNode({
        x: 0,
        y: 0,
        resultImageUrl: 'https://example.com/source-img.png',
      });
      const textNodeId = store.addTextNode({
        x: 500,
        y: 0,
        parentId: imgNodeId,
      });

      const textNode = useCanvasStore.getState().nodes.find((n) => n.id === textNodeId);
      expect(textNode?.data.title).toBe('文本节点 1');
      expect(textNode?.data.inputImageUrl).toBe('https://example.com/source-img.png');
      expect(textNode?.data.prompt).toBe('根据此图反推出提示词');
      expect(useCanvasStore.getState().edges.filter((e) => e.source === imgNodeId && e.target === textNodeId)).toHaveLength(1);
    });

    it('evolves an imageNode from a textNode safely without throwing', () => {
      const store = useCanvasStore.getState();
      const textNodeId = store.addTextNode({
        x: 0,
        y: 0,
        extractedPrompt: 'cinematic misty pine forest at sunrise',
      });

      const childId = store.evolveFromNode(textNodeId);
      expect(childId).toBeTruthy();
      const childNode = useCanvasStore.getState().nodes.find((n) => n.id === childId);
      expect(childNode?.data.title).toBe('图片节点 1');
      expect(childNode?.data.params.prompt).toBe('cinematic misty pine forest at sunrise');
    });

    it('connects textNode to imageNode and injects extractedPrompt', () => {
      const store = useCanvasStore.getState();
      const textNodeId = store.addTextNode({
        x: 0,
        y: 0,
        title: '反推节点',
        extractedPrompt: 'A breathtaking cyberpunk neon cityscape in rain, cinematic lighting, 8k resolution',
      });
      const downstreamImgId = store.addNode({
        x: 600,
        y: 0,
        title: '下游生图节点',
      });

      // Connect textNode -> downstreamImgId
      store.onConnect({
        source: textNodeId,
        target: downstreamImgId,
        sourceHandle: null,
        targetHandle: null,
      });

      const updatedImgNode = useCanvasStore.getState().nodes.find((n) => n.id === downstreamImgId);
      expect(updatedImgNode?.data.params?.prompt).toBe(
        'A breathtaking cyberpunk neon cityscape in rain, cinematic lighting, 8k resolution'
      );

      const edge = useCanvasStore.getState().edges.find(
        (e) => e.source === textNodeId && e.target === downstreamImgId
      );
      expect(edge).toBeDefined();
      expect(edge?.label).toBeUndefined();
      expect(edge?.style?.stroke).toBe('var(--color-edge-active)');
    });
  });
});
