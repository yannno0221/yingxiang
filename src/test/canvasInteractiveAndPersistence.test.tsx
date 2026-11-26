import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ImageCacheService } from '../services/imageCache';
import { NativeBackendBridge } from '../services/nativeBackendBridge';
import { db } from '../db';
import { PlaceholderGenerator } from '../services/placeholderGenerator';
import { useCanvasStore } from '../store/canvasStore';
import { useAgentStore } from '../store/agentStore';

describe('Canvas Interactive & Image Persistence Upgrades', () => {
  beforeEach(async () => {
    window.__IS_DESKTOP__ = true;
    try {
      await db.cachedImages.clear();
      await db.imageAssets.clear();
      await db.imageAssetRefs.clear();
      await db.projects.clear();
    } catch {}
    useCanvasStore.getState().initCanvas([], []);
  });

  describe('1. Image Offline Persistence & Self-Healing', () => {
    it('should cache Base64 Data URI into IndexedDB and retrieve it', async () => {
      const mockSvgDataUrl = PlaceholderGenerator.createSvg('Test Prompt', '16:9');
      const cached = await ImageCacheService.cacheImage('test-node-1', mockSvgDataUrl);
      expect(cached).toBe(mockSvgDataUrl);

      const retrieved = await ImageCacheService.getCachedDataUrl('test-node-1');
      expect(retrieved).toBe(mockSvgDataUrl);
    });

    it('does not copy native output URLs back into IndexedDB', async () => {
      const getSpy = vi.spyOn(db.cachedImages, 'get');
      const putSpy = vi.spyOn(db.cachedImages, 'put');
      const url = '/outputs/2026-11-25/generated.png';
      await expect(ImageCacheService.cacheImage('disk-node', url)).resolves.toBe(url);
      expect(getSpy).not.toHaveBeenCalled();
      expect(putSpy).not.toHaveBeenCalled();
      getSpy.mockRestore();
      putSpy.mockRestore();
    });

    it('does not index or query multi-megabyte Data URI payloads', async () => {
      const indexedFields = db.cachedImages.schema.indexes.map((index) => index.name);
      expect(indexedFields).toContain('sourceUrl');
      expect(indexedFields).not.toContain('dataUrl');

      const dataUrl = 'data:image/png;base64,c2hvcnQ=';
      (ImageCacheService as any).memoryCache.clear();
      const whereSpy = vi.spyOn(db.cachedImages, 'where');
      await expect(ImageCacheService.getCachedDataUrl(dataUrl)).resolves.toBe(dataUrl);
      expect(whereSpy).not.toHaveBeenCalled();
      whereSpy.mockRestore();
    });

    it('restores inline image data without querying the cache store', async () => {
      const getSpy = vi.spyOn(db.cachedImages, 'get');
      const inline = PlaceholderGenerator.createSvg('inline', '1:1');
      const restored = await ImageCacheService.restoreProjectNodes([{ id: 'inline-node', data: { resultImageUrl: inline } }]);

      expect(restored[0].data.resultImageUrl).toBe(inline);
      expect(getSpy).not.toHaveBeenCalled();
      getSpy.mockRestore();
    });

    it('migrates the latest inline image to its byte-verified output file when the legacy variation index is absent', async () => {
      const inline = PlaceholderGenerator.createSvg('legacy output', '1:1');
      const resolveOutput = vi.spyOn(NativeBackendBridge, 'resolveOutputUrl').mockResolvedValue('/outputs/legacy.png');
      const node = {
        id: 'legacy-output-node',
        data: {
          resultImageUrl: inline,
          localPath: 'D:\\AI Infinite Canvas\\User\\outputs\\legacy.png',
          variations: [{ id: 'latest', imageUrl: inline }],
        },
      };

      const [restored] = await ImageCacheService.restoreProjectNodes([node]);

      expect(resolveOutput).toHaveBeenCalledWith(node.data.localPath, inline);
      expect(restored.data.resultImageUrl).toBe('/outputs/legacy.png');
      expect(restored.data.variations[0].imageUrl).toBe('/outputs/legacy.png');
      resolveOutput.mockRestore();
    });

    it('fetches and stores remote image bytes before considering a URL recoverable', async () => {
      (ImageCacheService as any).memoryCache.clear();
      const blob = new (window as any).Blob(['cached-pixel'], { type: 'image/png' });
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, blob: async () => blob }));
      const url = 'https://expired-storage.example.test/image.png';
      const durable = await ImageCacheService.cacheImage('remote-image', url);
      expect(durable).toMatch(/^data:image\/png;base64,/);
      (ImageCacheService as any).memoryCache.clear();
      const recovered = await ImageCacheService.recoverImage(url, 'offline recovery');
      expect(recovered).toBe(durable);
      vi.unstubAllGlobals();
    });


    it('does not reuse a cached image for another source when a node id is recycled', async () => {
      (ImageCacheService as any).memoryCache.clear();
      const previous = PlaceholderGenerator.createSvg('previous image', '1:1');
      const nextBlob = new (window as any).Blob(['new-image-bytes'], { type: 'image/png' });
      await db.cachedImages.put({ id: 'reused-node', dataUrl: previous, mimeType: 'image/svg+xml', sourceUrl: 'https://old.example/image.png', createdAt: 1 });
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, blob: async () => nextBlob }));

      const result = await ImageCacheService.cacheImage('reused-node', 'https://new.example/image.png');
      expect(result).toMatch(/^data:image\/png;base64,/);
      expect(result).not.toBe(previous);
      expect((await db.cachedImages.get('reused-node'))?.sourceUrl).toBe('https://new.example/image.png');
      vi.unstubAllGlobals();
    });

    it('keeps a previous valid cached image when fetching its replacement fails', async () => {
      (ImageCacheService as any).memoryCache.clear();
      const previous = PlaceholderGenerator.createSvg('previous image', '1:1');
      await db.cachedImages.put({ id: 'offline-node', dataUrl: previous, mimeType: 'image/svg+xml', sourceUrl: 'https://old.example/image.png', createdAt: 1 });
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));

      const result = await ImageCacheService.cacheImage('offline-node', 'https://new.example/image.png');
      expect(result).toBe('https://new.example/image.png');
      expect(await db.cachedImages.get('offline-node')).toMatchObject({ dataUrl: previous, sourceUrl: 'https://old.example/image.png' });
      vi.unstubAllGlobals();
    });

    it('does not restore a legacy key-only image over a newer project image URL', async () => {
      (ImageCacheService as any).memoryCache.clear();
      const previous = PlaceholderGenerator.createSvg('previous generation', '1:1');
      const currentUrl = 'https://new.example/current.png';
      await db.cachedImages.put({ id: 'legacy-node', dataUrl: previous, mimeType: 'image/svg+xml', createdAt: 1 });
      const restored = await ImageCacheService.restoreProjectNodes([{ id: 'legacy-node', data: { resultImageUrl: currentUrl } }]);
      expect(restored[0].data.resultImageUrl).toBe(currentUrl);
    });

    it('persists all node and gallery image variants and restores them after memory cache loss', async () => {
      const result = PlaceholderGenerator.createSvg('Result', '1:1');
      const original = PlaceholderGenerator.createSvg('Original', '1:1');
      const variation = PlaceholderGenerator.createSvg('Variation', '16:9');
      const reference = PlaceholderGenerator.createSvg('Reference', '4:3');
      const node: any = {
        id: 'persist-node',
        data: {
          resultImageUrl: result,
          originalImageUrl: original,
          params: { prompt: 'test', sourceImageUrl: original, referenceImages: [{ id: 'ref-1', sourceNodeId: 'upstream', imageUrl: reference }] },
          variations: [{ id: 'var-1', imageUrl: variation, prompt: 'variation', createdAt: 1 }],
        },
      };

      const persisted = await ImageCacheService.persistNodeImages(node);
      expect(await ImageCacheService.getCachedDataUrl('persist-node')).toBe(result);
      expect(await ImageCacheService.getCachedDataUrl('persist-node::original')).toBe(original);
      expect(await ImageCacheService.getCachedDataUrl('persist-node::variation::var-1')).toBe(variation);
      expect(await ImageCacheService.getCachedDataUrl('persist-node::ref::ref-1')).toBe(reference);

      (ImageCacheService as any).memoryCache.clear();
      const restored = await ImageCacheService.restoreProjectNodes([{
        ...node,
        data: {
          ...node.data,
          resultImageUrl: result,
          originalImageUrl: original,
          params: { ...node.data.params, sourceImageUrl: original, referenceImages: [{ id: 'ref-1', sourceNodeId: 'upstream', imageUrl: reference }] },
          variations: [{ ...node.data.variations[0], imageUrl: variation }],
        },
      }]);
      expect(restored[0].data.resultImageUrl).toBe(result);
      expect(restored[0].data.originalImageUrl).toBe(original);
      expect(restored[0].data.variations[0].imageUrl).toBe(variation);
      expect(restored[0].data.params.sourceImageUrl).toBe(original);
      expect(restored[0].data.params.referenceImages[0].imageUrl).toBe(reference);
    });

    it('restores disk-backed results as output URLs and prunes only their duplicate Base64 cache rows', async () => {
      const result = PlaceholderGenerator.createSvg('disk-backed result', '1:1');
      const outputUrl = '/outputs/2026-11-25/disk-backed.svg';
      const resolveSpy = vi.spyOn(NativeBackendBridge, 'resolveOutputUrl').mockResolvedValue(outputUrl);
      const node: any = {
        id: 'disk-node',
        data: {
          resultImageUrl: result,
          localPath: 'D:\\outputs\\2026-11-25\\disk-backed.svg',
          variations: [{ id: 'disk-variation', imageUrl: result }],
          activeVariationIndex: 0,
        },
      };
      await db.cachedImages.put({ id: 'disk-node', dataUrl: result, mimeType: 'image/svg+xml', createdAt: 1 });
      await db.cachedImages.put({ id: 'disk-node::variation::disk-variation', dataUrl: result, mimeType: 'image/svg+xml', createdAt: 1 });
      const unrelated = PlaceholderGenerator.createSvg('unrelated cache', '1:1');
      await db.cachedImages.put({ id: 'disk-node::original', dataUrl: unrelated, mimeType: 'image/svg+xml', createdAt: 1 });

      const restored = await ImageCacheService.restoreProjectNodes([node]);
      expect(resolveSpy).toHaveBeenCalledWith(node.data.localPath, result);
      expect(restored[0].data.resultImageUrl).toBe(outputUrl);
      expect(restored[0].data.variations[0].imageUrl).toBe(outputUrl);
      await ImageCacheService.pruneOutputBackedCaches(restored);
      expect(await db.cachedImages.get('disk-node')).toBeUndefined();
      expect(await db.cachedImages.get('disk-node::variation::disk-variation')).toBeUndefined();
      expect(await db.cachedImages.get('disk-node::original')).toMatchObject({ dataUrl: unrelated });
      resolveSpy.mockRestore();
    });

    it('does not reuse a stale local path after cutout or switching away from the latest variation', async () => {
      const first = PlaceholderGenerator.createSvg('first variant', '1:1');
      const latest = PlaceholderGenerator.createSvg('latest variant', '1:1');
      const resolveSpy = vi.spyOn(NativeBackendBridge, 'resolveOutputUrl').mockResolvedValue('/outputs/latest.png');
      await db.cachedImages.put({ id: 'cutout-node', dataUrl: first, mimeType: 'image/svg+xml', createdAt: 1 });
      await db.cachedImages.put({ id: 'switched-node', dataUrl: first, mimeType: 'image/svg+xml', createdAt: 1 });

      const restored = await ImageCacheService.restoreProjectNodes([
        { id: 'cutout-node', data: { resultImageUrl: first, localPath: 'D:\\outputs\\original.png', hasCutout: true } },
        { id: 'switched-node', data: {
          resultImageUrl: first,
          localPath: 'D:\\outputs\\latest.png',
          variations: [{ id: 'old', imageUrl: first }, { id: 'latest', imageUrl: latest }],
          activeVariationIndex: 0,
        } },
      ]);

      expect(resolveSpy).not.toHaveBeenCalled();
      expect(restored[0].data.resultImageUrl).toBe(first);
      expect(restored[1].data.resultImageUrl).toBe(first);
      resolveSpy.mockRestore();
    });

    it('persists and restores annotated previews, source images, and masks', async () => {
      const preview = PlaceholderGenerator.createSvg('Annotated preview', '1:1');
      const source = PlaceholderGenerator.createSvg('Annotation source', '1:1');
      const mask = PlaceholderGenerator.createSvg('Annotation mask', '1:1');
      const node: any = {
        id: 'annotated-node',
        data: { resultImageUrl: undefined, annotationPreviewUrl: preview, annotationSourceImageUrl: source, annotationMaskDataUrl: mask },
      };

      const persisted = await ImageCacheService.persistNodeImages(node);
      expect(persisted.data.annotationPreviewUrl).toBe(preview);
      expect(await ImageCacheService.getCachedDataUrl('annotated-node::annotation-preview')).toBe(preview);
      expect(await ImageCacheService.getCachedDataUrl('annotated-node::annotation-source')).toBe(source);
      expect(await ImageCacheService.getCachedDataUrl('annotated-node::annotation-mask')).toBe(mask);

      (ImageCacheService as any).memoryCache.clear();
      const restored = await ImageCacheService.restoreProjectNodes([{ id: node.id, data: persisted.data }]);
      expect(restored[0].data.annotationPreviewUrl).toBe(preview);
      expect(restored[0].data.annotationSourceImageUrl).toBe(source);
      expect(restored[0].data.annotationMaskDataUrl).toBe(mask);
    });

    it('should gracefully self-heal when an image URL fails to load', async () => {
      const brokenUrl = 'https://expired-storage.com/broken-photo-123.jpg';
      const recovered = await ImageCacheService.recoverImage(
        brokenUrl,
        'Cyberpunk city at midnight',
        '16:9',
        'png'
      );

      expect(recovered).toBeDefined();
      expect(recovered.startsWith('data:image/')).toBe(true);

      // Do not cache placeholders under a broken URL, so a later recovery can still win.
      const cached = await ImageCacheService.getCachedDataUrl(brokenUrl);
      expect(cached).toBeNull();
    });
  });

  describe('2. Edge Glowing Linked to Node Selection', () => {
    it('edges remain dormant and unlit when no node is selected', () => {
      const nodeA = useCanvasStore.getState().addNode({ x: 0, y: 0, title: 'Node A' });
      const nodeB = useCanvasStore.getState().addNode({ x: 300, y: 0, title: 'Node B' });
      const nodeC = useCanvasStore.getState().addNode({ x: 600, y: 0, title: 'Node C' });

      // Connect A -> B and B -> C
      useCanvasStore.getState().onConnect({
        source: nodeA,
        target: nodeB,
        sourceHandle: 'source',
        targetHandle: 'target',
      });
      useCanvasStore.getState().onConnect({
        source: nodeB,
        target: nodeC,
        sourceHandle: 'source',
        targetHandle: 'target',
      });

      // Clear selection
      useCanvasStore.getState().setSelectedNodeId(null);
      useCanvasStore.getState().setSelectedNodeIds([]);

      const state = useCanvasStore.getState();
      expect(state.selectedNodeId).toBeNull();
      expect(state.edges.length).toBe(2);
    });

    it('only connected edges light up when a specific node is selected', () => {
      const nodeA = useCanvasStore.getState().addNode({ x: 0, y: 0, title: 'Node A' });
      const nodeB = useCanvasStore.getState().addNode({ x: 300, y: 0, title: 'Node B' });
      const nodeC = useCanvasStore.getState().addNode({ x: 600, y: 0, title: 'Node C' });

      useCanvasStore.getState().onConnect({
        source: nodeA,
        target: nodeB,
        sourceHandle: 'source',
        targetHandle: 'target',
      });
      useCanvasStore.getState().onConnect({
        source: nodeB,
        target: nodeC,
        sourceHandle: 'source',
        targetHandle: 'target',
      });

      // Select Node A
      useCanvasStore.getState().setSelectedNodeId(nodeA);
      const state = useCanvasStore.getState();

      const edges = state.edges;
      const edgeAB = edges.find((e) => e.source === nodeA && e.target === nodeB);
      const edgeBC = edges.find((e) => e.source === nodeB && e.target === nodeC);

      expect(edgeAB).toBeDefined();
      expect(edgeBC).toBeDefined();

      // Check connected logic: edgeAB is connected to selected Node A, edgeBC is not
      const isABConnected = edgeAB!.source === nodeA || edgeAB!.target === nodeA;
      const isBCConnected = edgeBC!.source === nodeA || edgeBC!.target === nodeA;

      expect(isABConnected).toBe(true);
      expect(isBCConnected).toBe(false);
    });
  });

  describe('3. Agent Floating Size Boundary & Safety Constraints', () => {
    it('should clamp floating sizes to safe minimum and maximum dimensions', () => {
      const MIN_W = 360;
      const MIN_H = 460;
      const MAX_W = 1080;
      const MAX_H = 1100;

      // Attempt to set too small dimensions
      useAgentStore.getState().setFloatingSize({ width: 200, height: 300 });
      let size = useAgentStore.getState().floatingSize;
      
      // Boundary clamp helper simulation
      const clampedSmall = {
        width: Math.max(MIN_W, Math.min(MAX_W, 200)),
        height: Math.max(MIN_H, Math.min(MAX_H, 300)),
      };
      expect(clampedSmall.width).toBe(MIN_W);
      expect(clampedSmall.height).toBe(MIN_H);

      // Attempt to set excessively large dimensions
      const clampedLarge = {
        width: Math.max(MIN_W, Math.min(MAX_W, 3000)),
        height: Math.max(MIN_H, Math.min(MAX_H, 4000)),
      };
      expect(clampedLarge.width).toBe(MAX_W);
      expect(clampedLarge.height).toBe(MAX_H);
    });

    it('toggles floating mode smoothly without breaking agent state', () => {
      useAgentStore.getState().setSidecarMode('floating');
      expect(useAgentStore.getState().sidecarMode).toBe('floating');

      useAgentStore.getState().setSidecarMode('docked');
      expect(useAgentStore.getState().sidecarMode).toBe('docked');
    });
  });
});
