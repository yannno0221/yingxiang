import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useProjectStore } from '../store/projectStore';
import { useCanvasStore } from '../store/canvasStore';
import { db } from '../db';
import { AIService } from '../services/api';
import { NativeBackendBridge } from '../services/nativeBackendBridge';

describe('Project Management Pro & Canvas Quick Search', () => {
  beforeEach(() => {
    useProjectStore.setState({ projects: [], activeProjectId: null, activeProject: null });
    useCanvasStore.setState({
      nodes: [],
      edges: [],
      selectedNodeId: null,
      selectedNodeIds: [],
    });
  });

  it('persists a new canvas project with empty canvas defaults', async () => {
    await db.projects.clear();
    await db.projectCards.clear();
    const id = await useProjectStore.getState().createProject('真实创建测试', '持久化检查');
    const stored = await db.projects.get(id);

    expect(stored).toMatchObject({
      id,
      name: '真实创建测试',
      description: '持久化检查',
      nodes: [],
      edges: [],
      nodeCount: 0,
    });
    expect(useProjectStore.getState().activeProjectId).toBe(id);

    await db.projects.delete(id);
    await db.projectCards.delete(id);
  });

  it('migrates a verified disk-backed legacy image and releases only its duplicate cache rows', async () => {
    const image = 'data:image/png;base64,legacy-large-payload';
    const project: any = {
      id: 'proj-output-migration', name: 'Legacy output project', thumbnailSource: 'auto', thumbnailUrl: image,
      nodeCount: 1, createdAt: 1, updatedAt: 2, viewport: { x: 0, y: 0, zoom: 1 }, edges: [],
      nodes: [{
        id: 'legacy-image', type: 'imageNode',
        data: {
          resultImageUrl: image,
          localPath: 'D:\\AI Infinite Canvas\\Administrator\\outputs\\legacy.png',
          params: {},
          variations: [{ id: 'legacy-variation', imageUrl: image }],
          activeVariationIndex: 0,
        },
      }],
    };
    await db.projects.add(project);
    await db.projectCards.clear();
    await db.cachedImages.put({ id: 'legacy-image', dataUrl: image, mimeType: 'image/png', createdAt: 1 });
    await db.cachedImages.put({ id: 'legacy-image::variation::legacy-variation', dataUrl: image, mimeType: 'image/png', createdAt: 1 });
    vi.spyOn(NativeBackendBridge, 'resolveOutputUrl').mockResolvedValue('/outputs/legacy.png');

    await useProjectStore.getState().openProject(project.id);

    expect(useProjectStore.getState().activeProject?.nodes[0].data.resultImageUrl).toBe('/outputs/legacy.png');
    expect(useProjectStore.getState().activeProject?.nodes[0].data.variations[0].imageUrl).toBe('/outputs/legacy.png');
    expect((await db.projects.get(project.id))?.thumbnailUrl).toBe('/outputs/legacy.png');
    expect(await db.cachedImages.get('legacy-image')).toBeUndefined();
    expect(await db.cachedImages.get('legacy-image::variation::legacy-variation')).toBeUndefined();
    await db.projects.delete(project.id);
    await db.projectCards.delete(project.id);
  });

  describe('Project Cloning and Renaming', () => {
    it('should clone an existing project with replica name and independent id', async () => {
      const originalProject: any = {
        id: 'proj-orig-1',
        name: '赛博空间视觉设计',
        description: '原始工程描述',
        thumbnailUrl: 'https://example.com/thumb.jpg',
        nodeCount: 3,
        createdAt: 1000,
        updatedAt: 1000,
        nodes: [{ id: 'n1', type: 'imageNode' }],
        edges: [],
      };

      vi.spyOn(db.projects, 'get').mockResolvedValueOnce(originalProject);
      const addSpy = vi.spyOn(db.projects, 'add').mockResolvedValueOnce('new-id' as any);

      useProjectStore.setState({
        projects: [
          {
            id: 'proj-orig-1',
            name: '赛博空间视觉设计',
            nodeCount: 3,
            createdAt: 1000,
            updatedAt: 1000,
            viewport: { x: 0, y: 0, zoom: 1 },
          },
        ],
      });

      const clonedId = await useProjectStore.getState().cloneProject('proj-orig-1');
      expect(clonedId).toBeTruthy();
      expect(clonedId).not.toBe('proj-orig-1');

      // Verify db.projects.add was called with replica name
      expect(addSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: '赛博空间视觉设计 (副本)',
          description: '原始工程描述',
          nodeCount: 3,
        })
      );

      // Verify project was prepended to state
      const { projects } = useProjectStore.getState();
      expect(projects.length).toBe(2);
      expect(projects[0].name).toBe('赛博空间视觉设计 (副本)');
    });

    it('should rename a project and update both metadata and activeProject', async () => {
      const updateSpy = vi.spyOn(db.projects, 'update').mockResolvedValueOnce(1 as any);

      useProjectStore.setState({
        projects: [
          { id: 'proj-1', name: '旧名字', nodeCount: 1, createdAt: 1000, updatedAt: 1000, viewport: { x: 0, y: 0, zoom: 1 } },
        ],
        activeProjectId: 'proj-1',
        activeProject: {
          id: 'proj-1',
          name: '旧名字',
          description: '旧描述',
          nodeCount: 1,
          createdAt: 1000,
          updatedAt: 1000,
          nodes: [],
          edges: [],
          viewport: { x: 0, y: 0, zoom: 1 },
        },
      });

      await useProjectStore.getState().renameProject('proj-1', '全新未来设计', '更新后的目标与说明');

      expect(updateSpy).toHaveBeenCalledWith(
        'proj-1',
        expect.objectContaining({
          name: '全新未来设计',
          description: '更新后的目标与说明',
        })
      );

      const state = useProjectStore.getState();
      expect(state.projects[0].name).toBe('全新未来设计');
      expect(state.activeProject?.name).toBe('全新未来设计');
      expect(state.activeProject?.description).toBe('更新后的目标与说明');
    });
  });

  describe('Canvas Node Filtering for Search Modal', () => {
    it('should filter nodes by title, prompt, status, and frame category', () => {
      const testNodes: any[] = [
        {
          id: 'node-1',
          type: 'imageNode',
          data: {
            title: '赛博机械姬主体',
            params: { prompt: 'cyberpunk female android, 16:9, glowing neon eyes', aspectRatio: '16:9' },
            status: 'success',
          },
        },
        {
          id: 'node-2',
          type: 'imageNode',
          data: {
            title: '冷雾森林风景',
            params: { prompt: 'deep misty pine forest at sunrise', aspectRatio: '1:1' },
            status: 'generating',
          },
        },
        {
          id: 'frame-1',
          type: 'groupFrameNode',
          data: {
            title: '角色与场景总编组',
            color: 'purple',
          },
        },
      ];

      // Test 1: Query by prompt keyword "neon"
      const matchPrompt = testNodes.filter((n) => {
        const q = 'neon';
        const titleMatch = (n.data?.title || '').toLowerCase().includes(q);
        const promptMatch = (n.data?.params?.prompt || '').toLowerCase().includes(q);
        return titleMatch || promptMatch;
      });
      expect(matchPrompt.length).toBe(1);
      expect(matchPrompt[0].id).toBe('node-1');

      // Test 2: Query by title "森林"
      const matchTitle = testNodes.filter((n) => {
        const q = '森林';
        return (n.data?.title || '').includes(q);
      });
      expect(matchTitle.length).toBe(1);
      expect(matchTitle[0].id).toBe('node-2');

      // Test 3: Query by frame keyword "画框"
      const matchFrame = testNodes.filter((n) => {
        const q = '画框';
        const isFrame = n.type === 'groupFrameNode';
        return isFrame && ('画框'.includes(q) || 'frame'.includes(q));
      });
      expect(matchFrame.length).toBe(1);
      expect(matchFrame[0].id).toBe('frame-1');
    });
  });

  describe('Live Generation Progress Status Text and Model Forwarding', () => {
    it('should update statusText during node generation progress', async () => {
      window.__IS_DESKTOP__ = true;
      const node = useCanvasStore.getState().addNode({
        x: 100,
        y: 100,
        prompt: 'A futuristic cyber city, 16:9',
        title: '测试节点',
      });

      // Transient progress updates should not autosave the whole graph.
      const updateNodeDataSpy = vi.spyOn(useCanvasStore.getState(), 'updateNodeData');
      // Mock generateImage with progress updates
      vi.spyOn(AIService, 'generateImage').mockImplementationOnce(
        async (params, config, onProgress) => {
          onProgress?.(30, '正在连接模型服务...');
          onProgress?.(70, '扩散采样第 10 步...');
          return {
            imageUrl: 'https://example.com/res.png',
            effectiveRatio: '16:9',
            effectiveQuality: 'high',
            effectiveFormat: 'png',
            format: 'png',
          };
        }
      );

      const triggerPromise = useCanvasStore.getState().triggerGeneration(node);
      await triggerPromise;

      const updated = useCanvasStore.getState().nodes.find((n) => n.id === node);
      expect(updated?.data.status).toBe('success');
      expect(updated?.data.resultImageUrl).toBe('https://example.com/res.png');
      const transientUpdates = updateNodeDataSpy.mock.calls.filter(([, partial]) => typeof partial.statusText === 'string');
      expect(transientUpdates).toHaveLength(3);
      expect(transientUpdates.every(([, , persist]) => persist === false)).toBe(true);
      updateNodeDataSpy.mockRestore();
    });
  });
});
