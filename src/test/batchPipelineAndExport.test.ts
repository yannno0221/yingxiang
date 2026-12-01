import { describe, it, expect, beforeEach, vi } from 'vitest';
import JSZip from 'jszip';
import { useCanvasStore } from '../store/canvasStore';
import { AssetExporter, AssetManifest } from '../services/assetExporter';
import { ImageProcessor } from '../services/imageProcessor';

// Mock DB updates
vi.mock('../db', () => ({
  db: {
    projects: {
      update: vi.fn().mockResolvedValue(1),
    },
    workflowMacros: {
      put: vi.fn().mockResolvedValue('id'),
      toArray: vi.fn().mockResolvedValue([]),
    },
    chatSessions: {
      toArray: vi.fn().mockResolvedValue([]),
    },
    settings: {
      toArray: vi.fn().mockResolvedValue([]),
      put: vi.fn().mockResolvedValue('key'),
    },
  },
}));

// Mock ImageProcessor upscale & removeBackground to return instant base64
vi.spyOn(ImageProcessor, 'upscaleImage').mockImplementation(async (url: string, scale: 2 | 4 = 2) => {
  return {
    dataUrl: `data:image/png;base64,upscaled_${scale}x_${url.slice(0, 10)}`,
    width: 1024 * scale,
    height: 1024 * scale,
  };
});

vi.spyOn(ImageProcessor, 'removeBackground').mockImplementation(async (url: string) => {
  return `data:image/png;base64,cutout_transparent_${url.slice(0, 10)}`;
});

// Mock URL createObjectURL for testing environment
if (typeof window !== 'undefined') {
  if (!window.URL.createObjectURL) {
    window.URL.createObjectURL = vi.fn(() => 'blob:mock-zip-url');
  }
  if (!window.URL.revokeObjectURL) {
    window.URL.revokeObjectURL = vi.fn();
  }
}

describe('Direction J: Batch Action Pipeline & Multi-Asset ZIP Exporter', () => {
  beforeEach(() => {
    useCanvasStore.getState().initCanvas([], [], { x: 0, y: 0, zoom: 1 });
  });

  describe('AssetExporter Unit & Format Generator', () => {
    it('should sanitize unsafe filesystem characters from asset filenames', () => {
      const unsafe = 'Character: Samurai / Cyberpunk * 2077? <Special> | "Hero" \\ test';
      const clean = AssetExporter.sanitizeFilename(unsafe);
      expect(clean).not.toContain(':');
      expect(clean).not.toContain('/');
      expect(clean).not.toContain('*');
      expect(clean).not.toContain('?');
      expect(clean).not.toContain('<');
      expect(clean).not.toContain('>');
      expect(clean).not.toContain('|');
      expect(clean).not.toContain('"');
      expect(clean).not.toContain('\\');
      expect(clean.length).toBeLessThanOrEqual(40);
    });

    it('should convert dataURL to base64 payload cleanly', async () => {
      const dataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ';
      const res = await AssetExporter.urlToBinary(dataUrl);
      expect(res.mimeType).toBe('image/png');
      expect(res.data).toBe('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ');
    });

    it('should generate standalone offline Contact Sheet index.html with dark UI and embedded JSON', () => {
      const manifest: AssetManifest = {
        version: '1.0.0',
        exportTime: '2026/11/15 16:00:00',
        timestamp: 1700000000000,
        projectName: 'Cyberpunk Tokyo Odyssey',
        totalAssets: 2,
        items: [
          {
            id: 'node-1',
            filename: '01_Hero_1.png',
            title: 'Cyberpunk Hero',
            prompt: 'cyberpunk warrior in rainy neo tokyo',
            model: 'dall-e-3',
            width: 1024,
            height: 1024,
            aspectRatio: '1:1',
            isWinner: true,
            isFavorite: true,
          },
          {
            id: 'node-2',
            filename: '02_Mech_2.png',
            title: 'Heavy Mech',
            prompt: 'giant mechanical walker, sci-fi battlefield',
            model: 'midjourney-v6',
            width: 1920,
            height: 1080,
            aspectRatio: '16:9',
            isWinner: false,
          },
        ],
        lineage: {
          edges: [{ source: 'node-1', target: 'node-2', label: '演化衍生' }],
        },
      };

      const html = AssetExporter.generateContactSheetHtml('Cyberpunk Tokyo Odyssey', manifest);
      expect(html).toContain('<!DOCTYPE html>');
      expect(html).toContain('Cyberpunk Tokyo Odyssey');
      expect(html).toContain('离线全景画册');
      expect(html).toContain('🏆 优胜方案');
      expect(html).toContain('openLightbox');
      expect(html).toContain('copyText');
      expect(html).toContain('cyberpunk warrior in rainy neo tokyo');
      expect(html).toContain('giant mechanical walker');
      expect(html).toContain('01_Hero_1.png');
    });

    it('should export nodes as a complete ZIP bundle with manifest, contact sheet, and images', async () => {
      const mockNodes: any[] = [
        {
          id: 'node-a',
          type: 'imageNode',
          position: { x: 0, y: 0 },
          data: {
            title: 'Concept Art A',
            resultImageUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
            isWinner: true,
            isFavorite: true,
            params: {
              prompt: 'A futuristic city skyline at dusk',
              model: 'flux-pro',
              width: 1024,
              height: 1024,
            },
          },
        },
        {
          id: 'node-b',
          type: 'imageNode',
          position: { x: 500, y: 0 },
          data: {
            title: 'Concept Art B',
            resultImageUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
            params: {
              prompt: 'A flying cyberpunk hovercraft',
              model: 'dall-e-3',
              width: 1280,
              height: 720,
            },
          },
        },
      ];

      const mockEdges: any[] = [
        { id: 'e1', source: 'node-a', target: 'node-b', label: '🌿 风格衍生' },
      ];

      const onProgress = vi.fn();
      const exportResult = await AssetExporter.exportNodesAsZip(mockNodes, mockEdges, {
        projectName: 'Test_Cyber_Project',
        includeContactSheet: true,
        includeManifest: true,
        includeProjectJson: true,
        onProgress,
      });

      expect(exportResult.totalAssets).toBe(2);
      expect(exportResult.filename).toContain('Test_Cyber_Project_assets_');
      expect(exportResult.blob).toBeDefined();
      expect(onProgress).toHaveBeenCalled();

      // Read and verify zip structure using JSZip
      const zip = await JSZip.loadAsync(exportResult.blob);

      // Verify files inside zip
      expect(zip.file('manifest.json')).not.toBeNull();
      expect(zip.file('index.html')).not.toBeNull();
      expect(zip.file('project.json')).not.toBeNull();
      expect(zip.file('README.txt')).not.toBeNull();

      // Verify manifest content
      const manifestStr = await zip.file('manifest.json')!.async('string');
      const manifest: AssetManifest = JSON.parse(manifestStr);
      expect(manifest.projectName).toBe('Test_Cyber_Project');
      expect(manifest.totalAssets).toBe(2);
      expect(manifest.items[0].isWinner).toBe(true);
      expect(manifest.items[0].prompt).toBe('A futuristic city skyline at dusk');
      expect(manifest.lineage.edges.length).toBe(1);

      // Verify images folder
      const imagesFolder = zip.folder('images');
      expect(imagesFolder).toBeDefined();
      const imageFiles = Object.keys(zip.files).filter((f) => f.startsWith('images/') && f.endsWith('.png'));
      expect(imageFiles.length).toBe(2);
    });
  });

  describe('Canvas Store Batch Action Pipeline', () => {
    it('should execute batch 2x/4x upscale on selected nodes and derive child nodes', async () => {
      const store = useCanvasStore.getState();
      const id1 = store.addNode({
        x: 100,
        y: 100,
        title: 'Original Artwork 1',
        resultImageUrl: 'data:image/png;base64,rawimage1',
        prompt: 'Neon cyber temple',
      });
      const id2 = store.addNode({
        x: 100,
        y: 600,
        title: 'Original Artwork 2',
        resultImageUrl: 'data:image/png;base64,rawimage2',
        prompt: 'Dragon warrior',
      });

      // Select both nodes
      store.setSelectedNodeIds([id1, id2]);

      // Trigger batch 2x upscale
      const childIds = await store.batchUpscale(2);
      expect(childIds.length).toBe(2);

      const updatedState = useCanvasStore.getState();
      expect(updatedState.nodes.length).toBe(4);

      // Check derived child nodes
      const child1 = updatedState.nodes.find((n) => n.id === childIds[0]);
      const child2 = updatedState.nodes.find((n) => n.id === childIds[1]);

      expect(child1?.data.status).toBe('success');
      expect(child1?.data.title).toMatch(/^图片节点 \d+$/);
      expect(child1?.data.resultImageUrl).toContain('upscaled_2x');
      expect(child2?.data.status).toBe('success');
      expect(child2?.data.title).toMatch(/^图片节点 \d+$/);

      // Check edge connections: clean line without text badges
      const edge1 = updatedState.edges.find((e) => e.source === id1 && e.target === childIds[0]);
      expect(edge1).toBeDefined();
      expect(edge1?.label).toBeUndefined();
      expect(edge1?.style?.stroke).toBe('var(--color-edge)');
    });

    it('should execute batch cutout (remove background) and derive transparent PNG nodes', async () => {
      const store = useCanvasStore.getState();
      const id1 = store.addNode({
        x: 200,
        y: 200,
        title: 'Character Sticker',
        resultImageUrl: 'data:image/png;base64,characterimg',
      });

      store.setSelectedNodeIds([id1]);

      const cutoutIds = await store.batchCutout();
      expect(cutoutIds.length).toBe(1);

      const updatedState = useCanvasStore.getState();
      const cutoutNode = updatedState.nodes.find((n) => n.id === cutoutIds[0]);

      expect(cutoutNode?.data.status).toBe('success');
      expect(cutoutNode?.data.title).toMatch(/^图片节点 \d+$/);
      expect(cutoutNode?.data.hasCutout).toBe(true);
      expect(cutoutNode?.data.resultImageUrl).toContain('cutout_transparent');

      // Check clean edge
      const edge = updatedState.edges.find((e) => e.source === id1 && e.target === cutoutIds[0]);
      expect(edge?.label).toBeUndefined();
    });

    it('should execute batch style transfer and derive styled child nodes with injected prompt', async () => {
      const store = useCanvasStore.getState();
      const id1 = store.addNode({
        x: 0,
        y: 0,
        title: 'Original Concept',
        prompt: 'A lonely astronaut in space',
      });

      store.setSelectedNodeIds([id1]);

      const childIds = await store.batchStyleTransfer(
        'Studio Ghibli aesthetic, watercolor anime painting',
        '吉卜力水彩'
      );
      expect(childIds.length).toBe(1);

      const updatedState = useCanvasStore.getState();
      const styledNode = updatedState.nodes.find((n) => n.id === childIds[0]);

      expect(styledNode?.data.title).toMatch(/^图片节点 \d+$/);
      expect(styledNode?.data.params.prompt).toContain('A lonely astronaut in space');
      expect(styledNode?.data.params.prompt).toContain('Studio Ghibli aesthetic');

      const edge = updatedState.edges.find((e) => e.source === id1 && e.target === childIds[0]);
      expect(edge?.label).toBeUndefined();
    });

    it('should export all valid ready nodes to ZIP via batchExportZip', async () => {
      const store = useCanvasStore.getState();
      const id1 = store.addNode({
        x: 0,
        y: 0,
        title: 'Asset A',
        resultImageUrl: 'data:image/png;base64,picA',
        prompt: 'Prompt A',
      });
      const id2 = store.addNode({
        x: 400,
        y: 0,
        title: 'Asset B',
        resultImageUrl: 'data:image/png;base64,picB',
        prompt: 'Prompt B',
      });

      store.setSelectedNodeIds([id1, id2]);

      const res = await store.batchExportZip({ projectName: 'Batch_Test_Project' });
      expect(res).not.toBeNull();
      expect(res?.totalAssets).toBe(2);
      expect(res?.filename).toContain('Batch_Test_Project_assets_');
    });
  });
});
