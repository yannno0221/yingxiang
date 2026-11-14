import { create } from 'zustand';
import {
  Node,
  Edge,
  applyNodeChanges,
  applyEdgeChanges,
  addEdge,
  Connection,
  NodeChange,
  EdgeChange,
  Viewport,
} from '@xyflow/react';
import { CanvasNodeData, ImageGenerationParams } from '../types';
import { db } from '../db';
import { useProjectStore } from './projectStore';
import { useSettingsStore } from './settingsStore';
import { AIService } from '../services/api';
import { ImageProcessor } from '../services/imageProcessor';
import { DesktopAdapter } from '../services/desktopAdapter';

export interface CanvasState {
  nodes: Node<CanvasNodeData>[];
  edges: Edge[];
  viewport: Viewport;
  selectedNodeId: string | null;
  copiedNodeData: CanvasNodeData | null;
  isSaving: boolean;
  saveStatusText: string;

  initCanvas: (nodes: Node<CanvasNodeData>[], edges: Edge[], viewport?: Viewport) => void;
  onNodesChange: (changes: NodeChange[]) => void;
  onEdgesChange: (changes: EdgeChange[]) => void;
  onConnect: (connection: Connection) => void;
  setSelectedNodeId: (id: string | null) => void;
  setViewport: (vp: Viewport) => void;

  addNode: (options?: {
    x?: number;
    y?: number;
    prompt?: string;
    parentId?: string;
    sourceImageUrl?: string;
    title?: string;
    resultImageUrl?: string;
  }) => string;

  updateNodeData: (id: string, partial: Partial<CanvasNodeData>) => void;
  updateNodeParams: (id: string, partial: Partial<ImageGenerationParams>) => void;
  
  evolveFromNode: (sourceNodeId: string, prompt?: string, targetPos?: { x: number; y: number }) => string | null;
  copyNode: (id: string) => boolean;
  pasteNode: (targetPos?: { x: number; y: number }) => string | null;
  duplicateNode: (id: string) => string | null;
  tidyUpLayout: () => void;

  triggerGeneration: (nodeId: string) => Promise<void>;
  triggerInpaint: (sourceNodeId: string, maskDataUrl: string, prompt: string, strength?: number) => Promise<string | null>;
  triggerOutpaint: (sourceNodeId: string, direction: 'left' | 'right' | 'top' | 'bottom' | 'all', prompt?: string) => Promise<string | null>;
  performCutout: (nodeId: string) => Promise<{ success: boolean; message: string }>;
  revealInExplorer: (nodeId: string) => Promise<{ success: boolean; message: string }>;
  deleteNode: (nodeId: string) => void;
  triggerAutoSave: () => void;
}

let saveDebounceTimer: any = null;

export const useCanvasStore = create<CanvasState>((set, get) => ({
  nodes: [],
  edges: [],
  viewport: { x: 0, y: 0, zoom: 1 },
  selectedNodeId: null,
  copiedNodeData: null,
  isSaving: false,
  saveStatusText: '已与本地同步',

  initCanvas: (nodes, edges, viewport) => {
    set({
      nodes: nodes || [],
      edges: edges || [],
      viewport: viewport || { x: 0, y: 0, zoom: 1 },
      selectedNodeId: null,
    });
  },

  onNodesChange: (changes) => {
    set((state) => {
      const updatedNodes = applyNodeChanges(changes, state.nodes as any) as Node<CanvasNodeData>[];
      
      // Track selection changes
      const selectChange = changes.find((c) => c.type === 'select') as any;
      let newSelectedId = state.selectedNodeId;
      if (selectChange) {
        newSelectedId = selectChange.selected ? selectChange.id : null;
      }

      return {
        nodes: updatedNodes,
        selectedNodeId: newSelectedId,
      };
    });
    get().triggerAutoSave();
  },

  onEdgesChange: (changes) => {
    set((state) => ({
      edges: applyEdgeChanges(changes, state.edges),
    }));
    get().triggerAutoSave();
  },

  onConnect: (connection) => {
    set((state) => {
      const newEdges = addEdge(
        {
          ...connection,
          type: 'smoothstep',
          animated: true,
          style: { stroke: '#6366f1', strokeWidth: 3 },
        },
        state.edges
      );

      // If connecting, also set upstream parentId on target node data
      const updatedNodes = state.nodes.map((node) => {
        if (node.id === connection.target && connection.source) {
          const sourceNode = state.nodes.find((n) => n.id === connection.source);
          return {
            ...node,
            data: {
              ...node.data,
              parentId: connection.source,
              params: {
                ...node.data.params,
                sourceImageUrl: sourceNode?.data?.resultImageUrl || node.data.params.sourceImageUrl,
              },
            },
          };
        }
        return node;
      });

      return {
        edges: newEdges,
        nodes: updatedNodes,
      };
    });
    get().triggerAutoSave();
  },

  setSelectedNodeId: (id) => set({ selectedNodeId: id }),

  setViewport: (vp) => {
    set({ viewport: vp });
    get().triggerAutoSave();
  },

  addNode: (options = {}) => {
    const {
      x = 300,
      y = 200,
      prompt = '',
      parentId,
      sourceImageUrl,
      title = '生图框 (Frame)',
      resultImageUrl,
    } = options;

    const id = `node-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const settings = useSettingsStore.getState();

    const newNode: Node<CanvasNodeData> = {
      id,
      type: 'imageNode',
      position: { x, y },
      data: {
        title,
        status: resultImageUrl ? 'success' : 'idle',
        resultImageUrl,
        createdAt: Date.now(),
        width: 420,
        height: 480,
        parentId,
        params: {
          prompt,
          aspectRatio: settings.defaultRatio || '1:1',
          quality: settings.defaultQuality || 'high',
          outputFormat: settings.defaultFormat || 'png',
          model: settings.defaultModel || 'dall-e-3',
          sourceImageUrl,
          denoisingStrength: 0.7,
        },
      },
    };

    set((state) => {
      const nextNodes = [...state.nodes, newNode];
      let nextEdges = state.edges;

      if (parentId) {
        nextEdges = [
          ...nextEdges,
          {
            id: `edge-${parentId}-${id}`,
            source: parentId,
            target: id,
            type: 'smoothstep',
            animated: true,
            style: { stroke: '#6366f1', strokeWidth: 3 },
          },
        ];
      }

      return {
        nodes: nextNodes,
        edges: nextEdges,
        selectedNodeId: id,
      };
    });

    get().triggerAutoSave();
    return id;
  },

  updateNodeData: (id, partial) => {
    set((state) => ({
      nodes: state.nodes.map((n) =>
        n.id === id ? { ...n, data: { ...n.data, ...partial } } : n
      ),
    }));
    get().triggerAutoSave();
  },

  updateNodeParams: (id, partial) => {
    set((state) => ({
      nodes: state.nodes.map((n) =>
        n.id === id
          ? {
              ...n,
              data: {
                ...n.data,
                params: { ...n.data.params, ...partial },
              },
            }
          : n
      ),
    }));
    get().triggerAutoSave();
  },

  evolveFromNode: (sourceNodeId, prompt = '', targetPos) => {
    const state = get();
    const sourceNode = state.nodes.find((n) => n.id === sourceNodeId);
    if (!sourceNode) return null;

    const newX = targetPos ? targetPos.x : (sourceNode.position.x + (sourceNode.data.width || 420) + 120);
    const newY = targetPos ? targetPos.y : sourceNode.position.y;

    const childPrompt = prompt || (sourceNode.data.params.prompt ? `基于原图演化: ${sourceNode.data.params.prompt}` : '');
    const sourceImage = sourceNode.data.resultImageUrl || (sourceNode.data.params.sourceImageUrl as string) || undefined;

    const childId = get().addNode({
      x: newX,
      y: newY,
      prompt: childPrompt,
      parentId: sourceNodeId,
      sourceImageUrl: sourceImage,
      title: `衍生节点 (${sourceNode.data.title.replace(' (Root)', '').replace(' (Child)', '').slice(0, 16)})`,
    });

    return childId;
  },

  copyNode: (id: string) => {
    const node = get().nodes.find((n) => n.id === id);
    if (!node) return false;
    set({ copiedNodeData: { ...node.data } });
    return true;
  },

  pasteNode: (targetPos) => {
    const copied = get().copiedNodeData;
    if (!copied) return null;

    let x = targetPos?.x;
    let y = targetPos?.y;

    if (x === undefined || y === undefined) {
      const sel = get().nodes.find((n) => n.id === get().selectedNodeId);
      if (sel) {
        x = sel.position.x + 40;
        y = sel.position.y + 40;
      } else {
        const vp = get().viewport;
        x = (-vp.x + 300) / (vp.zoom || 1);
        y = (-vp.y + 200) / (vp.zoom || 1);
      }
    }

    const newId = `node-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const pastedNode: Node<CanvasNodeData> = {
      id: newId,
      type: 'imageNode',
      position: { x, y },
      data: {
        ...copied,
        title: `${copied.title} (副本)`,
        createdAt: Date.now(),
        parentId: undefined, // Disconnect lineage on detached paste
      },
    };

    set((state) => ({
      nodes: [...state.nodes, pastedNode],
      selectedNodeId: newId,
    }));
    get().triggerAutoSave();
    return newId;
  },

  duplicateNode: (id: string) => {
    const node = get().nodes.find((n) => n.id === id);
    if (!node) return null;

    const newId = `node-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const dupNode: Node<CanvasNodeData> = {
      id: newId,
      type: 'imageNode',
      position: { x: node.position.x + 40, y: node.position.y + 40 },
      data: {
        ...node.data,
        title: `${node.data.title} (副本)`,
        createdAt: Date.now(),
      },
    };

    set((state) => ({
      nodes: [...state.nodes, dupNode],
      selectedNodeId: newId,
    }));
    get().triggerAutoSave();
    return newId;
  },

  tidyUpLayout: () => {
    const state = get();
    if (state.nodes.length <= 1) return;

    // Identify roots and build parent-child map
    const nodeMap = new Map(state.nodes.map((n) => [n.id, n]));
    const childrenMap = new Map<string, string[]>();
    const roots: string[] = [];

    state.nodes.forEach((n) => {
      const pId = n.data.parentId;
      if (pId && nodeMap.has(pId)) {
        if (!childrenMap.has(pId)) childrenMap.set(pId, []);
        childrenMap.get(pId)!.push(n.id);
      } else {
        roots.push(n.id);
      }
    });

    const newPositions = new Map<string, { x: number; y: number }>();
    let currentY = 100;
    const HORIZONTAL_GAP = 540;
    const VERTICAL_GAP = 520;

    const layoutSubtree = (nodeId: string, depth: number): number => {
      const children = childrenMap.get(nodeId) || [];
      const nodeX = 100 + depth * HORIZONTAL_GAP;

      if (children.length === 0) {
        newPositions.set(nodeId, { x: nodeX, y: currentY });
        const startY = currentY;
        currentY += VERTICAL_GAP;
        return startY;
      }

      const childYPositions: number[] = [];
      children.forEach((cId) => {
        childYPositions.push(layoutSubtree(cId, depth + 1));
      });

      const avgY = (childYPositions[0] + childYPositions[childYPositions.length - 1]) / 2;
      newPositions.set(nodeId, { x: nodeX, y: avgY });
      return avgY;
    };

    roots.forEach((rootId) => {
      layoutSubtree(rootId, 0);
      currentY += 80;
    });

    const updatedNodes = state.nodes.map((node) => {
      const pos = newPositions.get(node.id);
      return pos ? { ...node, position: pos } : node;
    });

    set({ nodes: updatedNodes });
    get().triggerAutoSave();
  },

  triggerGeneration: async (nodeId) => {
    const node = get().nodes.find((n) => n.id === nodeId);
    if (!node) return;

    const settings = useSettingsStore.getState();

    get().updateNodeData(nodeId, {
      status: 'generating',
      progress: 10,
      error: undefined,
    });

    try {
      const result = await AIService.generateImage(
        node.data.params,
        {
          apiKey: settings.openaiApiKey || settings.customApiKey,
          baseUrl: settings.openaiBaseUrl || settings.customBaseUrl,
        },
        (progress, statusText) => {
          get().updateNodeData(nodeId, { progress });
        }
      );

      get().updateNodeData(nodeId, {
        status: 'success',
        progress: 100,
        resultImageUrl: result.imageUrl,
        completedAt: Date.now(),
      });

      // Update project thumbnail if not set
      const activeProject = useProjectStore.getState().activeProject;
      if (activeProject && (!activeProject.thumbnailUrl || activeProject.thumbnailUrl.length < 5)) {
        useProjectStore.getState().updateProjectMeta(activeProject.id, {
          thumbnailUrl: result.imageUrl,
        });
      }
    } catch (err: any) {
      get().updateNodeData(nodeId, {
        status: 'error',
        error: err?.message || '图像生成失败，请检查网络或配置',
      });
    }

    get().triggerAutoSave();
  },

  triggerInpaint: async (sourceNodeId: string, maskDataUrl: string, prompt: string, strength = 0.75) => {
    const state = get();
    const sourceNode = state.nodes.find((n) => n.id === sourceNodeId);
    if (!sourceNode || !sourceNode.data.resultImageUrl) return null;

    const newX = sourceNode.position.x + (sourceNode.data.width || 420) + 120;
    const newY = sourceNode.position.y;

    const childId = get().addNode({
      x: newX,
      y: newY,
      prompt,
      parentId: sourceNodeId,
      sourceImageUrl: sourceNode.data.resultImageUrl,
      title: `局部重绘 (${sourceNode.data.title.replace(' (Root)', '').replace(' (Child)', '').slice(0, 8)})`,
    });

    // Automatically trigger generation for child
    get().triggerGeneration(childId);
    return childId;
  },

  triggerOutpaint: async (sourceNodeId: string, direction = 'right', prompt = '') => {
    const state = get();
    const sourceNode = state.nodes.find((n) => n.id === sourceNodeId);
    if (!sourceNode || !sourceNode.data.resultImageUrl) return null;

    const outpaintResult = await ImageProcessor.createOutpaintCanvas(sourceNode.data.resultImageUrl, direction);
    const newX = sourceNode.position.x + (sourceNode.data.width || 420) + 120;
    const newY = sourceNode.position.y;

    const dirLabel = direction === 'right' ? '右侧' : direction === 'left' ? '左侧' : direction === 'bottom' ? '下方' : direction === 'top' ? '上方' : '全向';
    const childId = get().addNode({
      x: newX,
      y: newY,
      prompt: prompt || `Outpainting expansion of: ${sourceNode.data.params.prompt}, extending canvas seamlessly`,
      parentId: sourceNodeId,
      sourceImageUrl: outpaintResult.dataUrl,
      title: `画幅外扩 (${dirLabel})`,
    });

    get().triggerGeneration(childId);
    return childId;
  },

  performCutout: async (nodeId) => {
    const node = get().nodes.find((n) => n.id === nodeId);
    if (!node || !node.data.resultImageUrl) {
      return { success: false, message: '节点没有可供抠图的图像' };
    }

    try {
      // Backup original
      const original = node.data.originalImageUrl || node.data.resultImageUrl;
      const cutoutDataUrl = await ImageProcessor.removeBackground(node.data.resultImageUrl);

      get().updateNodeData(nodeId, {
        originalImageUrl: original,
        resultImageUrl: cutoutDataUrl,
        hasCutout: true,
      });

      return { success: true, message: '✨ 已成功去除纯色背景并保留透明通道！' };
    } catch (e: any) {
      return { success: false, message: `抠图失败: ${e.message || e}` };
    }
  },

  revealInExplorer: async (nodeId) => {
    const node = get().nodes.find((n) => n.id === nodeId);
    if (!node) return { success: false, message: '找不到节点' };

    const settings = useSettingsStore.getState();
    const virtualPath = `${settings.saveDirectory}\\gen_${node.id}.png`;
    return await DesktopAdapter.revealInExplorer(virtualPath);
  },

  deleteNode: (nodeId) => {
    set((state) => ({
      nodes: state.nodes.filter((n) => n.id !== nodeId),
      edges: state.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
      selectedNodeId: state.selectedNodeId === nodeId ? null : state.selectedNodeId,
    }));
    get().triggerAutoSave();
  },

  triggerAutoSave: () => {
    if (saveDebounceTimer) clearTimeout(saveDebounceTimer);

    set({ isSaving: true, saveStatusText: '正在同步...' });

    saveDebounceTimer = setTimeout(async () => {
      const activeProject = useProjectStore.getState().activeProject;
      if (!activeProject) return;

      const state = get();
      try {
        await db.projects.update(activeProject.id, {
          nodes: state.nodes,
          edges: state.edges,
          viewport: state.viewport,
          nodeCount: state.nodes.length,
          updatedAt: Date.now(),
        });
        set({ isSaving: false, saveStatusText: '已自愈保存至本地' });
      } catch (e) {
        console.error('Auto save error:', e);
        set({ isSaving: false, saveStatusText: '本地保存异常' });
      }
    }, 400);
  },
}));
