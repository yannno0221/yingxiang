import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AIService } from '../services/api';
import { useSettingsStore } from '../store/settingsStore';
import { useCanvasStore } from '../store/canvasStore';

describe('Text Node, Vision Reversal, GPT-Image 2.6 Formats & History Gallery', () => {
  describe('GPT-Image 2.6 & GIF/SVG Format Support', () => {
    it('detects gpt-image-2.6 as supporting PNG, WEBP, JPEG, SVG, and GIF', () => {
      const res = AIService.getSupportedFormatsForModel('gpt-image-2.6');
      expect(res.formats).toContain('gif');
      expect(res.formats).toContain('svg');
      expect(res.formats).toContain('png');
      expect(res.formats).toContain('webp');
      expect(res.formats).toContain('jpeg');
      expect(res.formats).toEqual(['png', 'webp', 'jpeg', 'svg', 'gif']);
    });

    it('detects generic gpt-image models as supporting both gif and svg', () => {
      const res = AIService.getSupportedFormatsForModel('gpt-image-pro-ultra');
      expect(res.formats).toContain('gif');
      expect(res.formats).toContain('svg');
    });

    it('detects gif and svg format keywords in user prompt text', () => {
      expect(AIService.detectPromptFormat('生成一个像素风格的动画gif小狗跑步动图')).toBe('gif');
      expect(AIService.detectPromptFormat('生成一个现代科技公司的矢量svg徽标')).toBe('svg');
      expect(AIService.detectPromptFormat('高清透明底png人物立绘')).toBe('png');
      expect(AIService.detectPromptFormat('webp格式高效风景壁纸')).toBe('webp');
      expect(AIService.detectPromptFormat('高质量jpg真实棚拍照片')).toBe('jpeg');
    });

    it('resolves effective parameters correctly for gpt-image-2.6 with gif format', () => {
      const res = AIService.resolveEffectiveParameters({
        prompt: 'a running cyberpunk robotic dog, 动图',
        model: 'gpt-image-2.6',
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
      expect(res.suggestedPrompts).toBeDefined();
      expect(res.analysis).toBeTruthy();
    });

    it('parses structured JSON prompt when response is received from remote API', async () => {
      const originalFetch = globalThis.fetch;
      const mockContent = '```prompt\nA futuristic cybernetic cityscape at dusk with neon reflections\n```\n画面展示了赛博朋克都市的高耸楼宇与霓虹倒影。';
      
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

        expect(res.prompt).toContain('A futuristic cybernetic cityscape at dusk with neon reflections');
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
      expect(node?.data.status).toBe('idle');
    });

    it('connects imageNode to textNode and injects inputImageUrl with 👁️ label', () => {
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

      const edge = useCanvasStore.getState().edges.find(
        (e) => e.source === imgNodeId && e.target === textNodeId
      );
      expect(edge).toBeDefined();
      expect(edge?.label).toBe('👁️ 视觉反推源');
    });

    it('connects textNode to imageNode and injects extractedPrompt with 📝 label', () => {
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
      expect(edge?.label).toBe('📝 提示词注入');
    });
  });
});
