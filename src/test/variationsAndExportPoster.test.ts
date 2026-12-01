import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useCanvasStore } from '../store/canvasStore';
import { AIService } from '../services/api';
import { ImageProcessor } from '../services/imageProcessor';
import { ImageCacheService } from '../services/imageCache';
import { NativeBackendBridge } from '../services/nativeBackendBridge';

describe('Node Variations History, Favorites & Canvas Poster Export', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useCanvasStore.setState({
      nodes: [],
      edges: [],
      selectedNodeId: null,
      selectedNodeIds: [],
    });
  });

  describe('Node Iterations and Variations Carousel', () => {
    it('should accumulate variations on repeated generations and allow switching', async () => {
      const nodeId = useCanvasStore.getState().addNode({
        x: 100,
        y: 100,
        prompt: 'Concept car initial version',
        title: '概念车',
      });

      // Keep this state-machine test offline; persistence has dedicated coverage elsewhere.
      vi.spyOn(ImageCacheService, 'cacheImage').mockImplementation(async (_key, url) => url);
      vi.spyOn(NativeBackendBridge, 'saveImageToDisk').mockResolvedValue(null);

      // 1st Generation
      vi.spyOn(AIService, 'generateImage').mockResolvedValueOnce({
        imageUrl: 'https://example.com/v1.png',
        effectiveRatio: '16:9',
        effectiveQuality: 'high',
        effectiveFormat: 'png',
        format: 'png',
      });

      await useCanvasStore.getState().triggerGeneration(nodeId);

      let node = useCanvasStore.getState().nodes.find((n) => n.id === nodeId);
      expect(node?.data.resultImageUrl).toBe('https://example.com/v1.png');
      expect(node?.data.resultPrompt).toBe('Concept car initial version');
      expect(node?.data.variations?.[0].prompt).toBe('Concept car initial version');
      expect(node?.data.variations?.length).toBe(1);
      expect(node?.data.activeVariationIndex).toBe(0);

      // 2nd Generation (Iteration)
      useCanvasStore.getState().updateNodeParams(nodeId, { prompt: 'Concept car initial version, electric racing coupe' });
      vi.spyOn(AIService, 'generateImage').mockResolvedValueOnce({
        imageUrl: 'https://example.com/v2.png',
        effectiveRatio: '16:9',
        effectiveQuality: 'high',
        effectiveFormat: 'png',
        format: 'png',
      });

      await useCanvasStore.getState().triggerGeneration(nodeId);

      node = useCanvasStore.getState().nodes.find((n) => n.id === nodeId);
      expect(node?.data.resultImageUrl).toBe('https://example.com/v2.png');
      expect(node?.data.resultPrompt).toBe('Concept car initial version, electric racing coupe');
      expect(node?.data.variations?.[0].prompt).toBe('Concept car initial version');
      expect(node?.data.variations?.[1].prompt).toBe('Concept car initial version, electric racing coupe');
      expect(node?.data.variations?.length).toBe(2);
      expect(node?.data.activeVariationIndex).toBe(1);

      // Switch back to Variation 1
      useCanvasStore.getState().switchNodeVariation(nodeId, 0);
      node = useCanvasStore.getState().nodes.find((n) => n.id === nodeId);
      expect(node?.data.resultImageUrl).toBe('https://example.com/v1.png');
      expect(node?.data.resultPrompt).toBe('Concept car initial version');
      expect(node?.data.activeVariationIndex).toBe(0);
    });

    it('should toggle favorite star status on image node', () => {
      const nodeId = useCanvasStore.getState().addNode({
        x: 100,
        y: 100,
        title: '艺术品',
      });

      expect(useCanvasStore.getState().nodes[0].data.isFavorite).toBeFalsy();

      useCanvasStore.getState().toggleNodeFavorite(nodeId);
      expect(useCanvasStore.getState().nodes[0].data.isFavorite).toBe(true);

      useCanvasStore.getState().toggleNodeFavorite(nodeId);
      expect(useCanvasStore.getState().nodes[0].data.isFavorite).toBe(false);
    });

    it('should branch out from a specific historical variation', () => {
      const nodeId = useCanvasStore.getState().addNode({
        x: 100,
        y: 100,
        title: '角色主干',
      });

      useCanvasStore.getState().updateNodeData(nodeId, {
        variations: [
          {
            id: 'v1',
            imageUrl: 'https://example.com/v1.png',
            prompt: 'Prompt V1',
            createdAt: 1000,
          },
          {
            id: 'v2',
            imageUrl: 'https://example.com/v2.png',
            prompt: 'Prompt V2',
            createdAt: 2000,
          },
        ],
      });

      const branchId = useCanvasStore.getState().branchFromVariation(nodeId, 0);
      expect(branchId).toBeTruthy();

      const branchNode = useCanvasStore.getState().nodes.find((n) => n.id === branchId);
      expect(branchNode).toBeDefined();
      expect(branchNode?.data.resultImageUrl).toBe('https://example.com/v1.png');
      expect(branchNode?.data.params.prompt).toBe('Prompt V1');

      // Verify edge connection to parent
      const edge = useCanvasStore.getState().edges.find((e) => e.source === nodeId && e.target === branchId);
      expect(edge).toBeDefined();
      expect(edge?.label).toBeUndefined();
      expect(branchNode?.data.title).toMatch(/^图片节点 \d+$/);
    });
  });

  describe('Canvas Poster Exporter', () => {
    it('should export canvas nodes and edges to high-res poster data', async () => {
      const mockCtx: any = {
        scale: vi.fn(),
        fillRect: vi.fn(),
        beginPath: vi.fn(),
        arc: vi.fn(),
        fill: vi.fn(),
        stroke: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        quadraticCurveTo: vi.fn(),
        bezierCurveTo: vi.fn(),
        closePath: vi.fn(),
        save: vi.fn(),
        restore: vi.fn(),
        fillText: vi.fn(),
        measureText: vi.fn().mockReturnValue({ width: 50 }),
        setLineDash: vi.fn(),
        clip: vi.fn(),
        drawImage: vi.fn(),
      };
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mockCtx);
      vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,mockposter');

      const nodes = [
        {
          id: 'n1',
          type: 'imageNode',
          position: { x: 0, y: 0 },
          data: { title: 'Node 1', width: 420, height: 480, params: { prompt: 'Test prompt' } },
        },
        {
          id: 'n2',
          type: 'imageNode',
          position: { x: 600, y: 0 },
          data: { title: 'Node 2', width: 420, height: 480, params: { prompt: 'Child prompt' } },
        },
      ];

      const edges = [
        {
          id: 'e1-2',
          source: 'n1',
          target: 'n2',
          label: '🌿 衍生',
        },
      ];

      const result = await ImageProcessor.exportCanvasAsImage(nodes, edges, {
        scale: 1,
        backgroundMode: 'dark',
        projectName: 'TestProject',
      });

      expect(result).toBeDefined();
      expect(result.dataUrl).toContain('data:image/png');
      expect(result.width).toBeGreaterThan(1000);
      expect(result.height).toBeGreaterThan(500);
      expect(result.filename).toContain('testproject');
    });
  });
});
