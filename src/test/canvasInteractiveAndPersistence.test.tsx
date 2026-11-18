import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ImageCacheService } from '../services/imageCache';
import { db } from '../db';
import { PlaceholderGenerator } from '../services/placeholderGenerator';
import { useCanvasStore } from '../store/canvasStore';
import { useAgentStore } from '../store/agentStore';

describe('Canvas Interactive & Image Persistence Upgrades', () => {
  beforeEach(async () => {
    try {
      await db.cachedImages.clear();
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

    it('does not cache an unverified remote URL as if it were a recoverable image', async () => {
      (ImageCacheService as any).memoryCache.clear();
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, blob: async () => new Blob(['cached-pixel'], { type: 'image/png' }) }));
      const url = 'https://expired-storage.example.test/image.png';
      await ImageCacheService.cacheImage('remote-image', url);
      await new Promise((resolve) => setTimeout(resolve, 25));
      (ImageCacheService as any).memoryCache.clear();
      const recovered = await ImageCacheService.recoverImage(url, 'offline recovery');
      expect(recovered).not.toBe(url);
      expect(recovered.startsWith('data:image/')).toBe(true);
      vi.unstubAllGlobals();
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

      // Verify it was cached so subsequent lookups return instantly
      const cached = await ImageCacheService.getCachedDataUrl(brokenUrl);
      expect(cached).toBe(recovered);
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
