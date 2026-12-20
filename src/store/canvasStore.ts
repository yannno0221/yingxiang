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
import {
  AspectRatio,
  CanvasNodeData,
  CanvasCompareNodeData,
  ImageGenerationParams,
  WorkflowMacro,
  CanvasSelectionMode,
  FrameThemeColor,
  CanvasFrameData,
  StickyNoteColor,
  CanvasStickyNoteData,
  CanvasSketchNodeData,
  BatchImageItem,
  ImageVariation,
  FrameLayoutMode,
  MotionParams,
  ReferenceImageItem,
  ReferenceConditionType,
  CanvasEdgeType,
  SmartGuideLine,
  ColorPaletteItem,
} from '../types';
import { db } from '../db';
import { useProjectStore } from './projectStore';
import { useSettingsStore } from './settingsStore';
import {
  cancelAllGenerationTasks,
  cancelGenerationTasksForProject,
  deleteGenerationTaskIfMatch,
  enqueueProjectMutation,
  getActiveGenerationCountsByProject,
  getGenerationTask,
  isCurrentGenerationTask,
  makeGenerationTaskKey,
  reconcileLoadedNodesWithTasks,
  registerCanvasCloseHandler,
  registerCanvasFlushHandler,
  registerGenerationTask,
  resolveNonGeneratingFallbackStatus,
  sanitizeNodesForPersistence,
  takeGenerationTask,
  updateGenerationTaskProgress,
} from './generationRegistry';
import { AIService } from '../services/api';
import { resolveModelRoute } from '../services/modelProviders';
import { ImageProcessor } from '../services/imageProcessor';
import { DesktopAdapter } from '../services/desktopAdapter';
import { NativeBackendBridge } from '../services/nativeBackendBridge';
import { instantiateWorkflowMacro } from '../services/macroPresets';
import { PromptMatrixService, MatrixPermutation } from '../services/promptMatrix';
import { ColorPaletteService } from '../services/colorPalette';
import { AssetExporter, ExportZipOptions } from '../services/assetExporter';
import { collectHistoryGalleryAssets, removeHistoryGalleryAssetsFromNodes } from '../services/historyGallery';
import { ImageCacheService } from '../services/imageCache';

export interface CanvasState {
  nodes: Node<any>[];
  edges: Edge[];
  viewport: Viewport;
  selectedNodeId: string | null;
  selectedNodeIds: string[];
  selectionMode: CanvasSelectionMode;
  isSpacePanning: boolean;
  setIsSpacePanning: (panning: boolean) => void;
  isNodeDragging: boolean;
  setIsNodeDragging: (dragging: boolean) => void;
  copiedNodeData: CanvasNodeData | null;
  isSaving: boolean;
  saveStatusText: string;
  canUndo: boolean;
  canRedo: boolean;
  activeGuideLines: SmartGuideLine[];
  activeAnnotationNodeId: string | null;
  annotationDrafts: Record<string, { maskDataUrl: string; previewImageUrl: string }>;
  loadedProjectId: string | null;
  activeGenerationCounts: Record<string, number>;
  setActiveGuideLines: (guides: SmartGuideLine[]) => void;
  setAnnotationDraft: (nodeId: string, draft: { maskDataUrl: string; previewImageUrl: string }) => void;
  clearAnnotationDraft: (nodeId: string) => void;
  startNodeAnnotation: (nodeId: string) => boolean;
  cancelNodeAnnotation: () => void;
  completeNodeAnnotation: (sourceNodeId: string, annotatedImageUrl: string) => string | null;
  deleteGalleryAssets: (assetUrls: string[]) => number;
  setEdgeType: (type: CanvasEdgeType) => void;
  setEdgeAnimated: (animated: boolean) => void;

  initCanvas: (nodes: Node<any>[], edges: Edge[], viewport?: Viewport, projectId?: string | null) => void;
  undo: () => void;
  redo: () => void;
  takeSnapshot: () => void;
  onNodesChange: (changes: NodeChange[]) => void;
  onEdgesChange: (changes: EdgeChange[]) => void;
  onConnect: (connection: Connection) => void;
  setSelectedNodeId: (id: string | null) => void;
  setSelectedNodeIds: (ids: string[]) => void;
  clearSelection: () => void;
  setSelectionMode: (mode: CanvasSelectionMode) => void;
  setViewport: (vp: Viewport) => void;

  addNode: (options?: {
    x?: number;
    y?: number;
    prompt?: string;
    parentId?: string;
    sourceImageUrl?: string;
    title?: string;
    resultImageUrl?: string;
    resultPrompt?: string;
    edgeLabel?: string;
    mediaType?: 'image' | 'video';
    resultVideoUrl?: string;
    motionParams?: MotionParams;
    referenceImages?: ReferenceImageItem[];
    aspectRatio?: AspectRatio;
  }) => string;

  addStickyNote: (params?: {
    x?: number;
    y?: number;
    title?: string;
    content?: string;
    color?: StickyNoteColor;
  }) => string;

  addTextNode: (params?: {
    x?: number;
    y?: number;
    title?: string;
    inputImageUrl?: string;
    prompt?: string;
    extractedPrompt?: string;
    extractedPromptZh?: string;
    parentId?: string;
  }) => string;

  addSketchNode: (params?: {
    x?: number;
    y?: number;
    title?: string;
    width?: number;
    height?: number;
    backgroundColor?: 'dark' | 'light';
  }) => string;

  updateNodeData: (id: string, partial: Partial<CanvasNodeData | any>, persist?: boolean) => void;
  updateNodeParams: (id: string, partial: Partial<ImageGenerationParams>) => void;

  evolveFromNode: (sourceNodeId: string, prompt?: string, targetPos?: { x: number; y: number }) => string | null;
  outpaintFromNode: (sourceNodeId: string) => string | null;
  evolveFromSketch: (sketchNodeId: string, prompt?: string) => string | null;
  createCompareNode: (nodeAId: string, nodeBId: string) => string | null;
  generateMotionVideo: (sourceNodeId: string, params: MotionParams) => string | null;
  copyNode: (id: string) => boolean;
  pasteNode: (targetPos?: { x: number; y: number }) => string | null;
  duplicateNode: (id: string) => string | null;
  tidyUpLayout: () => void;

  alignSelectedNodes: (direction: 'horizontal' | 'vertical') => void;
  deleteSelectedNodes: () => void;
  batchGenerate: () => Promise<void>;
  batchDownload: () => Promise<{ count: number }>;
  batchUpscale: (scale?: 2 | 4) => Promise<string[]>;
  batchCutout: () => Promise<string[]>;
  batchStyleTransfer: (stylePrompt: string, styleName?: string) => Promise<string[]>;
  batchExportZip: (options?: ExportZipOptions) => Promise<{ filename: string; totalAssets: number } | null>;
  exportProjectAsJson: () => Promise<string>;
  importProjectFromJson: (jsonStr: string) => Promise<{ success: boolean; message: string }>;
  applyWorkflowMacro: (macro: WorkflowMacro, origin?: { x: number; y: number }) => void;
  saveSelectedAsMacro: (name: string, description: string, tags?: string[]) => Promise<WorkflowMacro | null>;

  // Frame & Grouping operations
  createFrameFromSelection: (title?: string, color?: FrameThemeColor) => string | null;
  ungroupFrame: (frameId: string) => void;
  deleteFrame: (frameId: string, deleteChildren?: boolean) => void;
  toggleFrameCollapse: (frameId: string) => void;
  updateFrameData: (frameId: string, partial: Partial<CanvasFrameData>, persist?: boolean) => void;
  autoLayoutFrame: (frameId: string, mode: FrameLayoutMode) => void;
  generateFrameNodes: (frameId: string) => Promise<void>;
  downloadFrameImages: (frameId: string) => Promise<{ count: number }>;

  triggerGeneration: (nodeId: string) => Promise<void>;
  triggerTextGeneration: (nodeId: string) => Promise<void>;
  cancelGeneration: (nodeId: string, projectId?: string | null) => boolean;
  batchCancelGeneration: (nodeIds?: string[]) => number;
  flushAutoSave: (expectedProjectId?: string | null) => Promise<void>;
  triggerUpscale: (sourceNodeId: string, scale?: 2 | 4) => Promise<string | null>;
  triggerOutpaint: (sourceNodeId: string, direction: 'left' | 'right' | 'top' | 'bottom' | 'all', prompt?: string) => Promise<string | null>;
  performCutout: (nodeId: string) => Promise<{ success: boolean; message: string }>;
  revealInExplorer: (nodeId: string) => Promise<{ success: boolean; message: string }>;
  switchNodeVariation: (nodeId: string, index: number) => void;
  toggleBatchExpanded: (nodeId: string, expanded?: boolean) => void;
  selectBatchImage: (nodeId: string, index: number) => void;
  extractBatchImageToNode: (sourceNodeId: string, batchIndex: number, position: { x: number; y: number }) => string | null;
  toggleNodeFavorite: (nodeId: string) => void;
  setNodeWinner: (nodeId: string, isWinner: boolean) => void;
  branchFromVariation: (nodeId: string, variationIndex: number) => string | null;
  expandPromptMatrix: (
    sourceNodeId: string,
    options?: {
      permutations?: MatrixPermutation[];
      columns?: number;
      autoGroupIntoFrame?: boolean;
      autoGenerate?: boolean;
      frameTheme?: FrameThemeColor;
    }
  ) => { createdNodeIds: string[]; frameId?: string | null };
  removeReferenceImage: (targetNodeId: string, refId: string) => void;
  reorderReferenceImages: (targetNodeId: string, fromIndex: number, toIndex: number) => void;
  removeTextInputImage: (targetNodeId: string, refId: string) => void;

  createPaletteStickyNote: (
    sourceNodeId: string,
    palette: ColorPaletteItem[],
    title?: string
  ) => string;
  evolveWithPalette: (
    sourceNodeId: string,
    palette: ColorPaletteItem[],
    customPrompt?: string
  ) => string | null;

  deleteNode: (nodeId: string) => void;
  triggerAutoSave: () => void;
}

let saveDebounceTimer: any = null;
let pendingSaveProjectId: string | null = null;
let viewportSaveDebounceTimer: any = null;
let pendingViewportSave: { projectId: string; viewport: Viewport } | null = null;
let historyPast: Array<{ nodes: Node<any>[]; edges: Edge[] }> = [];
let historyFuture: Array<{ nodes: Node<any>[]; edges: Edge[] }> = [];

/**
 * 画布实体 ID 生成器。
 * 旧实现是 `Date.now() + 0..999 随机数`，批量建节点（矩阵展开、批量复制）时
 * 同一毫秒内可能撞号，导致 React Flow 节点身份冲突、排版与保存错乱。
 * 这里追加进程内单调序号 + 36 进制随机后缀，保证同一会话绝对唯一。
 */
let entitySequence = 0;
/** 文本节点从上游图片衍生时的默认指令（与手动创建的空文本节点区分） */
export const TEXT_REVERSE_DEFAULT_PROMPT = '根据此图反推出提示词';
/** 未指定名称时的默认标题：图片节点 1 / 文本节点 1 …… 自动取最小可用序号 */
const nextNodeTitle = (nodes: Array<any>, prefix: string): string => {
  const used = new Set(nodes.map((node) => String(node?.data?.title || '').trim()));
  let index = 1;
  while (used.has(prefix + ' ' + index)) index += 1;
  return prefix + ' ' + index;
};
const resolveSourceNodeImage = (sourceNode: Node<any> | undefined): string => {
  if (!sourceNode) return '';
  return String(
    sourceNode.data?.resultImageUrl ||
    sourceNode.data?.sketchDataUrl ||
    sourceNode.data?.annotationPreviewUrl ||
    sourceNode.data?.params?.sourceImageUrl ||
    ''
  );
};

const resolveLiveNodeInputs = (nodes: Node<any>[], edges: Edge[], targetNode: Node<any>) => {
  const seenSources = new Set<string>();
  const incomingEdges = edges.filter((edge) => {
    if (edge.target !== targetNode.id || !edge.source || seenSources.has(edge.source)) return false;
    seenSources.add(edge.source);
    return true;
  });
  const existingRefs: ReferenceImageItem[] = Array.isArray(targetNode.data?.params?.referenceImages)
    ? [...targetNode.data.params.referenceImages]
        .sort((left, right) => (left.order ?? 0) - (right.order ?? 0))
        .map((ref: ReferenceImageItem) => ({ ...ref }))
    : (targetNode.data?.params?.sourceImageUrl ? [{
        id: `ref_${targetNode.data.parentId || 'upstream'}`,
        sourceNodeId: targetNode.data.parentId || '',
        imageUrl: targetNode.data.params.sourceImageUrl,
        role: 'style' as ReferenceConditionType,
        weight: 1,
        order: 1,
        title: '主参考源',
      }] : []);

  let resolvedPrompt = String(targetNode.data?.params?.prompt || '');
  const imageEdges: Array<{ edge: Edge; sourceNode: Node<any>; liveUrl: string }> = [];

  for (const edge of incomingEdges) {
    const sourceNode = nodes.find((n) => n.id === edge.source);
    if (!sourceNode || sourceNode.type === 'stickyNoteNode') continue;

    if (sourceNode.type === 'textNode') {
      const upstreamPrompt = String((sourceNode.data as any)?.extractedPrompt || (sourceNode.data as any)?.prompt || '').trim();
      if (!resolvedPrompt.trim() && upstreamPrompt) {
        resolvedPrompt = upstreamPrompt;
      }
      continue;
    }

    imageEdges.push({
      edge,
      sourceNode,
      liveUrl: resolveSourceNodeImage(sourceNode),
    });
  }

  let resolvedRefs: ReferenceImageItem[];
  if (imageEdges.length > 0) {
    const edgeBySource = new Map(imageEdges.map((item) => [item.sourceNode.id, item]));
    const wiredList: ReferenceImageItem[] = [];
    const includedSources = new Set<string>();

    // Preserve user-reordered sequence & role/weight for connected upstream sources.
    for (const ref of existingRefs) {
      const sourceId = ref.sourceNodeId || String(ref.id || '').replace(/^ref_/, '');
      const match = edgeBySource.get(sourceId);
      if (!match || includedSources.has(sourceId)) continue;
      includedSources.add(sourceId);
      const imageUrl = match.liveUrl || ref.imageUrl;
      if (!imageUrl) continue;
      wiredList.push({
        ...ref,
        sourceNodeId: sourceId,
        imageUrl,
        title: match.sourceNode.data?.title || ref.title,
      });
    }

    for (const { sourceNode, liveUrl } of imageEdges) {
      if (includedSources.has(sourceNode.id) || !liveUrl) continue;
      includedSources.add(sourceNode.id);
      wiredList.push({
        id: `ref_${sourceNode.id}`,
        sourceNodeId: sourceNode.id,
        imageUrl: liveUrl,
        role: sourceNode.type === 'sketchNode' ? 'composition' : 'style',
        weight: 1,
        order: wiredList.length + 1,
        title: sourceNode.data?.title || `参考源 #${wiredList.length + 1}`,
      });
    }

    resolvedRefs = wiredList.map((ref, index) => ({ ...ref, order: index + 1 }));
  } else {
    resolvedRefs = existingRefs
      .filter((ref) => Boolean(ref.imageUrl))
      .map((ref, index) => ({ ...ref, order: index + 1 }));
  }

  return {
    prompt: resolvedPrompt,
    referenceImages: resolvedRefs,
    sourceImageUrl: targetNode.data?.annotationSourceImageUrl || resolvedRefs[0]?.imageUrl || targetNode.data?.params?.sourceImageUrl,
  };
};

const syncDownstreamConnectedNodes = (nodes: Node<any>[], edges: Edge[], sourceNodeId: string): Node<any>[] => {
  const sourceNode = nodes.find((n) => n.id === sourceNodeId);
  const liveUrl = resolveSourceNodeImage(sourceNode);
  if (!sourceNode || !liveUrl) return nodes;

  const targetIds = new Set(edges.filter((edge) => edge.source === sourceNodeId).map((edge) => edge.target));
  if (targetIds.size === 0) return nodes;

  return nodes.map((node) => {
    if (!targetIds.has(node.id) || node.data?.status === 'generating') return node;
    if (node.type === 'textNode') {
      const existingInputs: Array<{ id: string; sourceNodeId: string; imageUrl: string; title?: string }> = Array.isArray((node.data as any)?.inputImages)
        ? (node.data as any).inputImages.map((item: any) => ({ ...item }))
        : ((node.data as any)?.inputImageUrl
          ? [{
              id: `ref_${(node.data as any).parentId || 'upstream'}`,
              sourceNodeId: (node.data as any).parentId || '',
              imageUrl: (node.data as any).inputImageUrl,
              title: '上游图片',
            }]
          : []);
      const idx = existingInputs.findIndex((item) => item.sourceNodeId === sourceNodeId || item.id === `ref_${sourceNodeId}`);
      const nextTitle = String(sourceNode.data?.title || `图片 ${existingInputs.length + 1}`);
      if (idx >= 0) {
        existingInputs[idx] = { ...existingInputs[idx], imageUrl: liveUrl, title: nextTitle };
      } else {
        existingInputs.push({ id: `ref_${sourceNodeId}`, sourceNodeId, imageUrl: liveUrl, title: nextTitle });
      }
      return {
        ...node,
        data: {
          ...node.data,
          inputImages: existingInputs,
          inputImageUrl: existingInputs[0]?.imageUrl || liveUrl,
        },
      };
    }

    const resolved = resolveLiveNodeInputs(nodes, edges, node);
    return {
      ...node,
      data: {
        ...node.data,
        params: {
          ...node.data.params,
          sourceImageUrl: resolved.sourceImageUrl,
          referenceImages: resolved.referenceImages,
        },
      },
    };
  });
};

const pruneRemovedNodeReferences = (nodes: Node<any>[], removedNodeIds: Set<string>): Node<any>[] => {
  if (removedNodeIds.size === 0) return nodes;
  return nodes.map((node) => {
    if (node.type === 'textNode') {
      const currentInputs = Array.isArray((node.data as any)?.inputImages) ? (node.data as any).inputImages : [];
      const nextInputs = currentInputs.filter((item: any) => !removedNodeIds.has(item.sourceNodeId) && !removedNodeIds.has(String(item.id || '').replace(/^ref_/, '')));
      const parentRemoved = removedNodeIds.has(String((node.data as any)?.parentId || ''));
      if (!parentRemoved && nextInputs.length === currentInputs.length) return node;
      return {
        ...node,
        data: {
          ...node.data,
          parentId: parentRemoved ? nextInputs[0]?.sourceNodeId : (node.data as any).parentId,
          inputImages: nextInputs,
          inputImageUrl: nextInputs[0]?.imageUrl || (parentRemoved ? undefined : (node.data as any).inputImageUrl),
        },
      };
    }

    const currentRefs = Array.isArray(node.data?.params?.referenceImages)
      ? (node.data.params.referenceImages as ReferenceImageItem[])
      : [];
    const nextRefs = currentRefs.filter(
      (ref) => !removedNodeIds.has(ref.sourceNodeId) && !removedNodeIds.has(String(ref.id || '').replace(/^ref_/, ''))
    );
    const parentRemoved = removedNodeIds.has(String(node.data?.parentId || ''));
    if (!parentRemoved && nextRefs.length === currentRefs.length) return node;
    const normalizedRefs = nextRefs.map((ref, index) => ({ ...ref, order: index + 1 }));
    return {
      ...node,
      data: {
        ...node.data,
        parentId: parentRemoved ? normalizedRefs[0]?.sourceNodeId : node.data?.parentId,
        params: {
          ...node.data.params,
          sourceImageUrl: normalizedRefs[0]?.imageUrl || (parentRemoved ? undefined : node.data.params?.sourceImageUrl),
          referenceImages: normalizedRefs,
        },
      },
    };
  });
};

const createEntityId = (prefix: string): string => {
  entitySequence = (entitySequence + 1) % 0xffffff;
  const random = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${entitySequence.toString(36)}-${random}`;
};

const sameIds = (left: string[], right: string[]) =>
  left.length === right.length && left.every((id, index) => id === right[index]);

const sameGuideLines = (left: SmartGuideLine[], right: SmartGuideLine[]) =>
  left.length === right.length && left.every((line, index) => {
    const candidate = right[index];
    return line.id === candidate.id && line.type === candidate.type && line.position === candidate.position &&
      line.label === candidate.label && line.start === candidate.start && line.end === candidate.end;
  });

const isForegroundCanvasForProject = (
  projectId: string | null,
  nodeId?: string
): boolean => {
  const activeId = useProjectStore.getState().activeProject?.id ?? null;
  if (projectId !== activeId) return false;
  const state = useCanvasStore.getState();
  if (state.loadedProjectId !== null && state.loadedProjectId !== projectId) return false;
  if (nodeId && !state.nodes.some((n) => n.id === nodeId)) return false;
  return true;
};

const syncGenerationCountState = () => {
  useCanvasStore.setState({ activeGenerationCounts: getActiveGenerationCountsByProject() });
};

const buildCompletedImageNodePatch = (
  node: Node<any>,
  options: {
    durableImageUrl: string;
    generatedPrompt: string;
    effectiveRatio: AspectRatio;
    localPath?: string;
    batchImages?: BatchImageItem[];
    isSimulation?: boolean;
  }
) => {
  const existingVariations: ImageVariation[] = node.data?.variations ? [...node.data.variations] : [];
  if (
    node.data?.resultImageUrl &&
    !node.data?.annotationMaskDataUrl &&
    !existingVariations.some((v) => v.imageUrl === node.data.resultImageUrl)
  ) {
    existingVariations.push({
      id: createEntityId('var-prev'),
      imageUrl: node.data.resultImageUrl,
      prompt: node.data.resultPrompt || node.data.params?.prompt,
      createdAt: node.data.completedAt || node.data.createdAt,
      aspectRatio: node.data.params?.aspectRatio,
      isSimulation: Boolean(node.data.isSimulation),
    });
  }

  const batchList = options.batchImages && options.batchImages.length > 0 ? options.batchImages : null;
  if (batchList) {
    for (const item of batchList) {
      existingVariations.push({
        id: createEntityId('var'),
        imageUrl: item.imageUrl,
        prompt: item.prompt || options.generatedPrompt,
        createdAt: item.createdAt,
        aspectRatio: item.aspectRatio || options.effectiveRatio,
        isSimulation: Boolean(item.isSimulation),
      });
    }
  } else {
    existingVariations.push({
      id: createEntityId('var'),
      imageUrl: options.durableImageUrl,
      prompt: options.generatedPrompt,
      createdAt: Date.now(),
      aspectRatio: options.effectiveRatio,
      isSimulation: Boolean(options.isSimulation),
    });
  }

  const multiBatch = batchList && batchList.length > 1 ? batchList : undefined;

  return {
    status: 'success' as const,
    progress: 100,
    statusText: undefined,
    error: undefined,
    resultImageUrl: multiBatch ? multiBatch[0].imageUrl : options.durableImageUrl,
    resultPrompt: options.generatedPrompt,
    isSimulation: Boolean(options.isSimulation ?? batchList?.[0]?.isSimulation),
    completedAt: Date.now(),
    variations: existingVariations,
    activeVariationIndex: existingVariations.length - 1,
    batchImages: multiBatch,
    activeBatchIndex: multiBatch ? 0 : undefined,
    isBatchExpanded: false,
    ...(options.localPath ? { localPath: options.localPath } : {}),
  };
};

const persistProjectSnapshotToStorage = async (
  projectId: string,
  nodes: Node<any>[],
  edges: Edge[],
  viewport: Viewport
): Promise<boolean> => {
  const persistedNodes = sanitizeNodesForPersistence(nodes, projectId);
  const projectRecord =
    (useProjectStore.getState().activeProject?.id === projectId
      ? useProjectStore.getState().activeProject
      : null) || (await db.projects.get(projectId));
  if (!projectRecord) return false;

  if (
    persistedNodes.some((node) => ImageCacheService.hasInlineImageData(node.data)) ||
    projectRecord.thumbnailUrl?.startsWith('data:image/')
  ) {
    return false;
  }

  const updatedAt = Date.now();
  await db.projects.update(projectId, {
    nodes: persistedNodes,
    edges,
    viewport,
    nodeCount: persistedNodes.length,
    updatedAt,
  });
  if (db.projectCards) {
    await db.projectCards.update(projectId, {
      nodeCount: persistedNodes.length,
      updatedAt,
    });
  }
  NativeBackendBridge.syncToSqlite({
    project: {
      id: projectId,
      title: projectRecord.name,
      description: projectRecord.description,
      viewport,
      createdAt: projectRecord.createdAt,
      updatedAt,
    },
    nodes: persistedNodes,
    edges,
  }).catch(() => {});

  return true;
};

const applyBackgroundProjectNodeUpdate = async (
  projectId: string,
  nodeId: string,
  updater: (node: Node<any>, allNodes: Node<any>[], allEdges: Edge[]) => Node<any>[]
): Promise<void> => {
  await enqueueProjectMutation(projectId, async () => {
    const stored = await db.projects.get(projectId);
    if (!stored) return;
    const baseNodes = stored.nodes || [];
    const baseEdges = stored.edges || [];
    const target = baseNodes.find((n: any) => n.id === nodeId);
    if (!target) return;

    const updatedNodes = updater(target, baseNodes, baseEdges);
    const saved = await persistProjectSnapshotToStorage(
      projectId,
      updatedNodes,
      baseEdges,
      stored.viewport || { x: 0, y: 0, zoom: 1 }
    );
    if (!saved) return;

    const reconciled = reconcileLoadedNodesWithTasks(updatedNodes, projectId);
    useProjectStore.setState((state) => ({
      activeProject:
        state.activeProject?.id === projectId
          ? { ...state.activeProject, nodes: reconciled, nodeCount: reconciled.length, updatedAt: Date.now() }
          : state.activeProject,
    }));

    if (useCanvasStore.getState().loadedProjectId === projectId && useProjectStore.getState().activeProjectId === projectId) {
      useCanvasStore.setState({ nodes: reconciled });
    }
  });
};

export const useCanvasStore = create<CanvasState>((set, get) => ({
  nodes: [],
  edges: [],
  viewport: { x: 0, y: 0, zoom: 1 },
  selectedNodeId: null,
  selectedNodeIds: [],
  selectionMode: 'select',
  isSpacePanning: false,
  setIsSpacePanning: (panning) => set({ isSpacePanning: panning }),
  isNodeDragging: false,
  setIsNodeDragging: (dragging) => set((state) => (state.isNodeDragging === dragging ? state : { isNodeDragging: dragging })),
  copiedNodeData: null,
  isSaving: false,
  saveStatusText: '已与本地同步',
  canUndo: false,
  canRedo: false,
  activeGuideLines: [],
  activeAnnotationNodeId: null,
  annotationDrafts: {},
  loadedProjectId: null,
  activeGenerationCounts: {},

  setActiveGuideLines: (guides) => set((state) =>
    sameGuideLines(state.activeGuideLines, guides) ? state : { activeGuideLines: guides }
  ),
  setAnnotationDraft: (nodeId, draft) => set((state) => ({ annotationDrafts: { ...state.annotationDrafts, [nodeId]: draft } })),
  clearAnnotationDraft: (nodeId) => set((state) => { const annotationDrafts = { ...state.annotationDrafts }; delete annotationDrafts[nodeId]; return { annotationDrafts }; }),
  startNodeAnnotation: (nodeId) => {
    const node = get().nodes.find((item) => item.id === nodeId);
    if (!node?.data.resultImageUrl || node.data.status === 'generating' || node.data.mediaType === 'video') return false;
    set({ activeAnnotationNodeId: nodeId, annotationDrafts: {} });
    return true;
  },
  cancelNodeAnnotation: () => set({ activeAnnotationNodeId: null, annotationDrafts: {} }),
  completeNodeAnnotation: (sourceNodeId, annotatedImageUrl) => {
    const sourceNode = get().nodes.find((item) => item.id === sourceNodeId);
    const draft = get().annotationDrafts[sourceNodeId];
    if (!sourceNode?.data.resultImageUrl || !draft?.maskDataUrl || !annotatedImageUrl) return null;
    const childId = get().addNode({
      x: sourceNode.position.x + (sourceNode.data.width || 420) + 120,
      y: sourceNode.position.y,
      prompt: '',
      parentId: sourceNodeId,
      sourceImageUrl: sourceNode.data.resultImageUrl,
      aspectRatio: 'auto',
    });
    const sourceParams = sourceNode.data.params || {};
    get().updateNodeParams(childId, {
      ...(sourceParams.model ? { model: sourceParams.model } : {}),
      ...(sourceParams.modelProviderId ? { modelProviderId: sourceParams.modelProviderId } : {}),
      ...(sourceParams.engineMode ? { engineMode: sourceParams.engineMode } : {}),
      ...(sourceParams.quality ? { quality: sourceParams.quality } : {}),
      ...(sourceParams.resolution ? { resolution: sourceParams.resolution } : {}),
      ...(sourceParams.outputFormat ? { outputFormat: sourceParams.outputFormat } : {}),
      ...(sourceParams.comfyuiCheckpoint ? { comfyuiCheckpoint: sourceParams.comfyuiCheckpoint } : {}),
      ...(sourceParams.comfyuiSteps ? { comfyuiSteps: sourceParams.comfyuiSteps } : {}),
      ...(sourceParams.comfyuiCfg ? { comfyuiCfg: sourceParams.comfyuiCfg } : {}),
      ...(sourceParams.comfyuiSampler ? { comfyuiSampler: sourceParams.comfyuiSampler } : {}),
      ...(sourceParams.comfyuiScheduler ? { comfyuiScheduler: sourceParams.comfyuiScheduler } : {}),
    });
    get().updateNodeData(childId, {
      annotationMaskDataUrl: draft.maskDataUrl,
      annotationSourceImageUrl: sourceNode.data.resultImageUrl,
      annotationPreviewUrl: annotatedImageUrl,
      originalImageUrl: sourceNode.data.resultImageUrl,
      status: 'idle',
    });
    set({ activeAnnotationNodeId: null, annotationDrafts: {} });
    get().setSelectedNodeIds([childId]);
    return childId;
  },
  deleteGalleryAssets: (assetIds) => {
    const state = get();
    const activeProject = useProjectStore.getState().activeProject;
    const project = { id: activeProject?.id || 'current', name: activeProject?.name || '当前工程' };
    const selectedIds = new Set(assetIds);
    const selectedAssets = collectHistoryGalleryAssets(state.nodes, project).map((asset) => ({ ...asset, id: project.id + ':' + asset.id })).filter((asset) => selectedIds.has(asset.id));
    const result = removeHistoryGalleryAssetsFromNodes(state.nodes, selectedAssets);
    if (result.removedCount === 0) return 0;
    get().takeSnapshot();
    const removed = new Set(result.removedConnections.map((connection) => connection.targetNodeId + ':' + connection.sourceNodeId));
    set({ nodes: result.nodes, edges: get().edges.filter((edge) => !removed.has(edge.target + ':' + edge.source)) });
    get().triggerAutoSave();
    return result.removedCount;
  },
  setEdgeType: (type) => {
    const updatedEdges = get().edges.map((e) => ({
      ...e,
      type,
    }));
    set({ edges: updatedEdges });
    useSettingsStore.getState().updateSettings({ canvasEdgeType: type });
    get().triggerAutoSave();
  },

  setEdgeAnimated: (animated) => {
    const updatedEdges = get().edges.map((e) => ({
      ...e,
      animated,
    }));
    set({ edges: updatedEdges });
    useSettingsStore.getState().updateSettings({ canvasEdgeAnimated: animated });
    get().triggerAutoSave();
  },

  initCanvas: (nodes, edges, viewport, projectId) => {
    historyPast = [];
    historyFuture = [];
    const settings = useSettingsStore.getState();
    const activeAnimated = settings.canvasEdgeAnimated ?? true;
    const activeType = settings.canvasEdgeType || 'smoothstep';
    const normalizedEdges = (edges || []).map((e) => ({
      ...e,
      animated: activeAnimated,
      type: e.type || activeType,
    }));
    const targetProjectId = projectId !== undefined
      ? projectId
      : (useProjectStore.getState().activeProject?.id ?? null);
    // Preserve cross-canvas background generation tasks when switching tabs;
    // only reset local memory-only tasks when unit tests reset an empty unattached canvas.
    if (targetProjectId === null && (!nodes || nodes.length === 0)) {
      cancelGenerationTasksForProject(null);
      syncGenerationCountState();
    }
    const reconciledNodes = reconcileLoadedNodesWithTasks(nodes || [], targetProjectId);
    set({
      activeAnnotationNodeId: null,
      annotationDrafts: {},
      loadedProjectId: targetProjectId,
      nodes: reconciledNodes,
      edges: normalizedEdges,
      viewport: viewport || { x: 0, y: 0, zoom: 1 },
      selectedNodeId: null,
      selectedNodeIds: [],
      isNodeDragging: false,
      canUndo: false,
      canRedo: false,
    });
  },

  takeSnapshot: () => {
    const { nodes, edges } = get();
    historyPast.push({
      nodes: JSON.parse(JSON.stringify(nodes)),
      edges: JSON.parse(JSON.stringify(edges)),
    });
    if (historyPast.length > 30) {
      historyPast.shift();
    }
    historyFuture = [];
    set({ canUndo: true, canRedo: false });
  },

  undo: () => {
    if (historyPast.length === 0) return;
    const previous = historyPast.pop()!;
    const { nodes, edges } = get();

    historyFuture.push({
      nodes: JSON.parse(JSON.stringify(nodes)),
      edges: JSON.parse(JSON.stringify(edges)),
    });

    set({
      nodes: previous.nodes,
      edges: previous.edges,
      selectedNodeId: null,
      selectedNodeIds: [],
      canUndo: historyPast.length > 0,
      canRedo: true,
    });
    get().triggerAutoSave();
  },

  redo: () => {
    if (historyFuture.length === 0) return;
    const next = historyFuture.pop()!;
    const { nodes, edges } = get();

    historyPast.push({
      nodes: JSON.parse(JSON.stringify(nodes)),
      edges: JSON.parse(JSON.stringify(edges)),
    });

    set({
      nodes: next.nodes,
      edges: next.edges,
      selectedNodeId: null,
      selectedNodeIds: [],
      canUndo: true,
      canRedo: historyFuture.length > 0,
    });
    get().triggerAutoSave();
  },

  onNodesChange: (changes) => {
    const selectionMayHaveChanged = changes.some((change) =>
      change.type === 'select' || change.type === 'add' || change.type === 'remove' || change.type === 'replace'
    );
    set((state) => {
      // 1. Detect if any groupFrameNode moved and calculate delta
      const childDeltas = new Map<string, { dx: number; dy: number }>();
      changes.forEach((c) => {
        if (c.type === 'position' && c.position) {
          const oldNode = state.nodes.find((n) => n.id === c.id);
          if (oldNode && oldNode.type === 'groupFrameNode') {
            const dx = c.position.x - oldNode.position.x;
            const dy = c.position.y - oldNode.position.y;
            if (dx !== 0 || dy !== 0) {
              const childIds = (oldNode.data?.childNodeIds as string[]) || [];
              childIds.forEach((cId) => {
                childDeltas.set(cId, { dx, dy });
              });
            }
          }
        }
      });

      // 2. Apply standard React Flow node changes
      const removedNodeIds = new Set(
        changes.filter((c) => c.type === 'remove').map((c) => c.id)
      );
      let updatedNodes = applyNodeChanges(changes, state.nodes as any) as Node<CanvasNodeData>[];
      if (removedNodeIds.size > 0) {
        updatedNodes = pruneRemovedNodeReferences(updatedNodes, removedNodeIds);
      }

      // 3. Shift child nodes if their parent frame moved
      if (childDeltas.size > 0) {
        updatedNodes = updatedNodes.map((n) => {
          const delta = childDeltas.get(n.id);
          if (delta) {
            return {
              ...n,
              position: {
                x: n.position.x + delta.dx,
                y: n.position.y + delta.dy,
              },
            };
          }
          return n;
        });
      }

      // Position/dimension updates arrive at pointer frequency. Keep the
      // selected-id array stable unless React Flow reports a selection change.
      if (!selectionMayHaveChanged) return { nodes: updatedNodes };

      const selectedNodes = updatedNodes.filter((n) => n.selected);
      const selectedIds = selectedNodes.map((n) => n.id);
      const selectedIdsChanged = !sameIds(state.selectedNodeIds, selectedIds);

      return {
        nodes: updatedNodes,
        ...(selectedIdsChanged ? {
          selectedNodeIds: selectedIds,
          selectedNodeId: selectedIds.length > 0 ? selectedIds[0] : null,
        } : {}),
      };
    });
    if (changes.some((change) => change.type === 'remove' || change.type === 'add')) {
      get().triggerAutoSave();
    }
  },

  onEdgesChange: (changes) => {
    const state = get();
    const removedEdgeIds = new Set(
      changes.filter((c) => c.type === 'remove').map((c) => (c as any).id)
    );

    let updatedNodes = state.nodes;
    if (removedEdgeIds.size > 0) {
      const removedEdges = state.edges.filter((e) => removedEdgeIds.has(e.id));
      for (const edge of removedEdges) {
        updatedNodes = updatedNodes.map((node) => {
          if (node.id === edge.target && node.type === 'textNode') {
            const currentInputs = Array.isArray((node.data as any)?.inputImages)
              ? ((node.data as any).inputImages as Array<{ id: string; sourceNodeId: string; imageUrl: string; title?: string }>)
              : ((node.data as any)?.inputImageUrl
                ? [{ id: `ref_${(node.data as any).parentId || edge.source}`, sourceNodeId: (node.data as any).parentId || edge.source, imageUrl: (node.data as any).inputImageUrl, title: '上游图片' }]
                : []);
            const nextInputs = currentInputs.filter((item) => item.sourceNodeId !== edge.source && item.id !== `ref_${edge.source}`);
            return {
              ...node,
              data: {
                ...node.data,
                parentId: nextInputs[0]?.sourceNodeId || undefined,
                inputImageUrl: nextInputs[0]?.imageUrl || undefined,
                inputImages: nextInputs,
              },
            };
          }
          if (node.id === edge.target && node.data?.params?.referenceImages) {
            const nextRefs = (node.data.params.referenceImages as ReferenceImageItem[]).filter(
              (r) => r.sourceNodeId !== edge.source && r.id !== `ref_${edge.source}`
            );
            return {
              ...node,
              data: {
                ...node.data,
                parentId: nextRefs[0]?.sourceNodeId || undefined,
                params: {
                  ...node.data.params,
                  sourceImageUrl: nextRefs[0]?.imageUrl || undefined,
                  referenceImages: nextRefs.map((ref, index) => ({ ...ref, order: index + 1 })),
                },
              },
            };
          }
          return node;
        });
      }
    }

    set({
      edges: applyEdgeChanges(changes, state.edges),
      nodes: updatedNodes,
    });
    if (changes.some((change) => change.type === 'remove' || change.type === 'add' || change.type === 'replace')) {
      get().triggerAutoSave();
    }
  },

  onConnect: (connection) => {
    set((state) => {
      const sourceNode = state.nodes.find((n) => n.id === connection.source);
      const targetNode = state.nodes.find((n) => n.id === connection.target);
      if (sourceNode?.type === 'stickyNoteNode' || targetNode?.type === 'stickyNoteNode') {
        return state;
      }

      const isSketch = sourceNode?.type === 'sketchNode';
      const refImgUrl =
        sourceNode?.data?.resultImageUrl ||
        (sourceNode?.data?.sketchDataUrl as string) ||
        (sourceNode?.data?.params?.sourceImageUrl as string) ||
        '';

      const existingRefs: ReferenceImageItem[] = targetNode?.data?.params?.referenceImages
        ? targetNode.data.params.referenceImages.map((ref: ReferenceImageItem) => ({ ...ref }))
        : (targetNode?.data?.params?.sourceImageUrl ? [{
            id: `ref_${targetNode.data.parentId || 'upstream'}`,
            sourceNodeId: targetNode.data.parentId || '',
            imageUrl: targetNode.data.params.sourceImageUrl,
            role: 'style' as ReferenceConditionType,
            weight: 1,
            order: 1,
            title: '主参考源',
          }] : []);

      const existingIndex = existingRefs.findIndex((reference) => reference.sourceNodeId === connection.source);
      let newRole: ReferenceConditionType = 'style';
      if (isSketch) newRole = 'composition';

      if (existingIndex >= 0) {
        if (refImgUrl) {
          existingRefs[existingIndex] = {
            ...existingRefs[existingIndex],
            imageUrl: refImgUrl,
            title: sourceNode?.data?.title || existingRefs[existingIndex].title,
          };
        }
      } else if (refImgUrl) {
        existingRefs.push({
          id: `ref_${connection.source}`,
          sourceNodeId: connection.source || '',
          imageUrl: refImgUrl,
          role: newRole,
          weight: 1,
          order: existingRefs.length + 1,
          title: sourceNode?.data?.title || `参考源 #${existingRefs.length + 1}`,
        });
      }

      const settings = useSettingsStore.getState();
      const newEdges = addEdge(
        {
          ...connection,
          type: settings.canvasEdgeType || 'smoothstep',
          animated: settings.canvasEdgeAnimated ?? true,
          style: { stroke: sourceNode?.type === 'textNode' ? 'var(--color-edge-active)' : 'var(--color-edge)', strokeWidth: 2 },
        },
        state.edges
      );

      const updatedNodes = state.nodes.map((node) => {
        if (node.id === connection.target && connection.source) {
          if (node.type === 'textNode' && sourceNode) {
            const srcImg =
              (sourceNode.data as any)?.resultImageUrl ||
              (sourceNode.data as any)?.sketchDataUrl ||
              (sourceNode.data as any)?.annotationPreviewUrl ||
              (sourceNode.data as any)?.params?.sourceImageUrl ||
              '';
            const existingInputs: Array<{ id: string; sourceNodeId: string; imageUrl: string; title?: string }> = Array.isArray((node.data as any)?.inputImages)
              ? [...(node.data as any).inputImages]
              : ((node.data as any)?.inputImageUrl
                ? [{
                    id: `ref_${(node.data as any).parentId || 'upstream'}`,
                    sourceNodeId: (node.data as any).parentId || '',
                    imageUrl: (node.data as any).inputImageUrl,
                    title: '上游图片',
                  }]
                : []);
            if (srcImg) {
              const existingInputIdx = existingInputs.findIndex((item) => item.sourceNodeId === connection.source);
              const nextTitle = String(sourceNode.data?.title || `图片 ${existingInputs.length + 1}`);
              if (existingInputIdx >= 0) {
                existingInputs[existingInputIdx] = { ...existingInputs[existingInputIdx], imageUrl: srcImg, title: nextTitle };
              } else {
                existingInputs.push({
                  id: `ref_${connection.source}`,
                  sourceNodeId: connection.source,
                  imageUrl: srcImg,
                  title: nextTitle,
                });
              }
            }
            return {
              ...node,
              data: {
                ...node.data,
                parentId: connection.source,
                inputImages: existingInputs,
                inputImageUrl: existingInputs[0]?.imageUrl || (node.data as any).inputImageUrl,
                prompt: (node.data as any).prompt || TEXT_REVERSE_DEFAULT_PROMPT,
              },
            };
          }
          if (sourceNode?.type === 'textNode') {
            const extracted = (sourceNode.data as any)?.extractedPrompt;
            return {
              ...node,
              data: {
                ...node.data,
                parentId: connection.source,
                params: {
                  ...node.data.params,
                  prompt: extracted || node.data.params?.prompt,
                },
              },
            };
          }
          return {
            ...node,
            data: {
              ...node.data,
              parentId: connection.source,
              params: {
                ...node.data.params,
                sourceImageUrl: existingRefs[0]?.imageUrl || refImgUrl || node.data.params.sourceImageUrl,
                referenceImages: existingRefs.map((ref, index) => ({ ...ref, order: index + 1 })),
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

  setSelectedNodeId: (id) =>
    set((state) => {
      const selectedNodeIds = id ? [id] : [];
      const nodes = state.nodes.map((node) => {
        const selected = node.id === id;
        return node.selected === selected ? node : { ...node, selected };
      });
      if (state.selectedNodeId === id && sameIds(state.selectedNodeIds, selectedNodeIds) && nodes.every((node, index) => node === state.nodes[index])) {
        return state;
      }
      return { selectedNodeId: id, selectedNodeIds, nodes };
    }),

  setSelectedNodeIds: (ids) =>
    set((state) => {
      const selectedNodeIds = [...new Set(ids)];
      const selectedSet = new Set(selectedNodeIds);
      const nodes = state.nodes.map((node) => {
        const selected = selectedSet.has(node.id);
        return node.selected === selected ? node : { ...node, selected };
      });
      if (sameIds(state.selectedNodeIds, selectedNodeIds) && nodes.every((node, index) => node === state.nodes[index])) {
        return state;
      }
      return {
        selectedNodeIds,
        selectedNodeId: selectedNodeIds.length > 0 ? selectedNodeIds[0] : null,
        nodes,
      };
    }),

  clearSelection: () =>
    set((state) => ({
      selectedNodeId: null,
      selectedNodeIds: [],
      isNodeDragging: false,
      nodes: state.nodes.map((n) => (n.selected ? { ...n, selected: false } : n)),
    })),

  setSelectionMode: (mode) => set({ selectionMode: mode }),

  setViewport: (vp) => {
    const previous = get().viewport;
    if (previous.x === vp.x && previous.y === vp.y && previous.zoom === vp.zoom) return;
    set({ viewport: vp });
    const projectId = useProjectStore.getState().activeProject?.id;
    if (!projectId) return;
    // Keep activeProject / projects metadata viewport immediately up-to-date in memory
    useProjectStore.setState((state) => ({
      activeProject:
        state.activeProject?.id === projectId
          ? { ...state.activeProject, viewport: vp }
          : state.activeProject,
      projects: state.projects.map((project) =>
        project.id === projectId ? { ...project, viewport: vp } : project,
      ),
    }));
    if (viewportSaveDebounceTimer) clearTimeout(viewportSaveDebounceTimer);
    pendingViewportSave = { projectId, viewport: vp };
    viewportSaveDebounceTimer = setTimeout(async () => {
      viewportSaveDebounceTimer = null;
      const pending = pendingViewportSave;
      pendingViewportSave = null;
      if (!pending || useProjectStore.getState().activeProject?.id !== pending.projectId) return;
      const updatedAt = Date.now();
      try {
        await db.projects.update(pending.projectId, { viewport: pending.viewport, updatedAt });
        if (db.projectCards) await db.projectCards.update(pending.projectId, { viewport: pending.viewport, updatedAt });
        if (DesktopAdapter.isDesktop) {
          void NativeBackendBridge.updateSqliteViewport(pending.projectId, pending.viewport, updatedAt);
        }
      } catch (error) {
        console.warn('Viewport save failed:', error);
      }
    }, 250);
  },

  addNode: (options = {}) => {
    get().takeSnapshot();
    const {
      x = 300,
      y = 200,
      prompt = '',
      parentId,
      sourceImageUrl,
      title,
      resultImageUrl,
      mediaType = 'image',
      resultVideoUrl,
      motionParams,
      referenceImages,
      aspectRatio,
    } = options;

    const id = createEntityId('node');
    const settings = useSettingsStore.getState();

    const initialReferenceImages: ReferenceImageItem[] = referenceImages
      ? referenceImages.map((ref, index) => ({ ...ref, order: index + 1 }))
      : (sourceImageUrl && parentId)
      ? [
          {
            id: `ref_${parentId}`,
            sourceNodeId: parentId,
            imageUrl: sourceImageUrl,
            role: 'style',
            weight: 1,
            order: 1,
            title: '源图参考',
          },
        ]
      : [];

    const newNode: Node<CanvasNodeData> = {
      id,
      type: 'imageNode',
      position: { x, y },
      data: {
        title: title || nextNodeTitle(get().nodes, '图片节点'),
        status: (resultImageUrl || resultVideoUrl) ? 'success' : 'idle',
        resultImageUrl,
        resultPrompt: options.resultPrompt || (resultImageUrl && prompt && !prompt.startsWith('Imported: ') ? prompt : undefined),
        sourceImageUrl,
        mediaType,
        resultVideoUrl,
        motionParams,
        createdAt: Date.now(),
        width: 420,
        height: 480,
        parentId,
        params: {
          prompt,
          aspectRatio: aspectRatio || (resultImageUrl && !parentId ? 'auto' : (settings.defaultRatio || '1:1')),
          quality: settings.defaultQuality || 'high',
          outputFormat: settings.defaultFormat || 'auto',
          resolution: settings.defaultResolution || '1K',
          model: settings.defaultModel || 'dall-e-3',
          sourceImageUrl,
          referenceImages: initialReferenceImages,
          denoisingStrength: 0.7,
        },
      },
    };

    const deferImageAssetSave = ImageCacheService.hasInlineImageData(newNode.data);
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
            sourceHandle: 'source',
            targetHandle: 'target',
            type: settings.canvasEdgeType || 'smoothstep',
            animated: settings.canvasEdgeAnimated ?? true,
            style: { stroke: 'var(--color-edge)', strokeWidth: 2 },
          },
        ];
      }

      return {
        nodes: nextNodes,
        edges: nextEdges,
        selectedNodeId: id,
      };
    });

    if (!deferImageAssetSave) get().triggerAutoSave();
    if (resultImageUrl || sourceImageUrl || referenceImages?.length) {
      const snapshot = get().nodes.find((node) => node.id === id);
      if (snapshot) void ImageCacheService.persistNodeImages(snapshot).then((persisted) => {
        const current = get().nodes.find((node) => node.id === id);
        if (!current || current.data.resultImageUrl !== snapshot.data.resultImageUrl) return;
        const patch: any = {};
        for (const key of ['resultImageUrl', 'sourceImageUrl', 'originalImageUrl', 'annotationPreviewUrl', 'annotationMaskDataUrl', 'annotationSourceImageUrl'] as const) {
          if ((persisted.data as any)[key] !== (snapshot.data as any)[key]) patch[key] = (persisted.data as any)[key];
        }
        const oldRefs = snapshot.data.params?.referenceImages || [];
        const durableRefs = persisted.data.params?.referenceImages || [];
        const refsChanged = oldRefs.length === durableRefs.length && durableRefs.some((ref: any, index: number) => ref.imageUrl !== oldRefs[index]?.imageUrl);
        if (persisted.data.params?.sourceImageUrl !== snapshot.data.params?.sourceImageUrl || refsChanged) patch.params = persisted.data.params;
        if (Object.keys(patch).length) get().updateNodeData(id, patch, false);
        if (deferImageAssetSave || Object.keys(patch).length) get().triggerAutoSave();
      }).catch((error) => {
        console.warn('Failed to persist newly added image node; keeping the oversized payload out of IndexedDB:', error);
        if (deferImageAssetSave && get().nodes.some((node) => node.id === id && ImageCacheService.hasInlineImageData(node.data))) {
          set({ isSaving: false, saveStatusText: '图片存储失败，画布工程暂未保存' });
        }
      });
    }
    return id;
  },

  addStickyNote: (params = {}) => {
    get().takeSnapshot();
    const id = createEntityId('note');
    let targetX = params.x;
    let targetY = params.y;

    if (targetX === undefined || targetY === undefined) {
      const vp = get().viewport;
      targetX = (-vp.x + 380 + Math.random() * 80) / (vp.zoom || 1);
      targetY = (-vp.y + 180 + Math.random() * 80) / (vp.zoom || 1);
    }

    const newNote: Node = {
      id,
      type: 'stickyNoteNode',
      position: { x: targetX, y: targetY },
      data: {
        title: params.title || '灵感便签',
        content: params.content || '',
        color: params.color || 'amber',
        width: 280,
        height: 220,
        createdAt: Date.now(),
      },
    };

    set((s) => ({
      nodes: [...s.nodes, newNote],
      selectedNodeId: id,
      selectedNodeIds: [id],
    }));

    get().triggerAutoSave();
    return id;
  },

  addTextNode: (params = {}) => {
    get().takeSnapshot();
    const id = createEntityId('text');
    const settings = useSettingsStore.getState();
    let targetX = params.x;
    let targetY = params.y;

    if (targetX === undefined || targetY === undefined) {
      const vp = get().viewport;
      targetX = (-vp.x + 360 + Math.random() * 60) / (vp.zoom || 1);
      targetY = (-vp.y + 160 + Math.random() * 60) / (vp.zoom || 1);
    }

    const existingNodes = get().nodes;
    const parentNode = params.parentId ? existingNodes.find((n) => n.id === params.parentId) : undefined;
    const resolvedInputImageUrl =
      params.inputImageUrl ||
      (parentNode?.data?.resultImageUrl as string | undefined) ||
      (parentNode?.data?.params?.sourceImageUrl as string | undefined) ||
      (parentNode?.data?.sketchDataUrl as string | undefined);
    const derivedFromImage = Boolean(
      params.parentId &&
        (resolvedInputImageUrl || parentNode?.type === 'imageNode' || parentNode?.type === 'sketchNode')
    );
    const resolvedPrompt =
      params.prompt !== undefined
        ? params.prompt
        : derivedFromImage
        ? TEXT_REVERSE_DEFAULT_PROMPT
        : '';

    const newTextNode: Node<any> = {
      id,
      type: 'textNode',
      position: { x: targetX, y: targetY },
      data: {
        title: params.title || nextNodeTitle(existingNodes, '文本节点'),
        inputImageUrl: resolvedInputImageUrl,
        prompt: resolvedPrompt,
        extractedPrompt: params.extractedPrompt || '',
        extractedPromptZh: params.extractedPromptZh || '',
        hasRun: false,
        status: 'idle',
        model: settings.textModel || 'gpt-4o',
        width: 320,
        height: 180,
        createdAt: Date.now(),
        parentId: params.parentId,
      },
    };

    set((s) => {
      let nextEdges = s.edges;
      if (params.parentId) {
        nextEdges = [
          ...nextEdges,
          {
            id: `edge-${params.parentId}-${id}`,
            source: params.parentId,
            target: id,
            sourceHandle: 'source',
            targetHandle: 'target',
            type: settings.canvasEdgeType || 'smoothstep',
            animated: settings.canvasEdgeAnimated ?? true,
            style: { stroke: 'var(--color-edge)', strokeWidth: 2 },
          },
        ];
      }
      return {
        nodes: [...s.nodes, newTextNode],
        edges: nextEdges,
        selectedNodeId: id,
        selectedNodeIds: [id],
      };
    });

    get().triggerAutoSave();
    return id;
  },

  addSketchNode: (params = {}) => {
    get().takeSnapshot();
    const id = createEntityId('sketch');
    let targetX = params.x;
    let targetY = params.y;

    if (targetX === undefined || targetY === undefined) {
      const vp = get().viewport;
      targetX = (-vp.x + 360 + Math.random() * 80) / (vp.zoom || 1);
      targetY = (-vp.y + 160 + Math.random() * 80) / (vp.zoom || 1);
    }

    const newSketch: Node<CanvasSketchNodeData> = {
      id,
      type: 'sketchNode',
      position: { x: targetX, y: targetY },
      data: {
        title: params.title || '手绘草图板',
        sketchDataUrl: '',
        strokeWidth: 4,
        strokeColor: '#ffffff',
        backgroundColor: params.backgroundColor || 'dark',
        strokes: [],
        width: params.width || 380,
        height: params.height || 450,
        createdAt: Date.now(),
      },
    };

    set((s) => ({
      nodes: [...s.nodes, newSketch],
      selectedNodeId: id,
      selectedNodeIds: [id],
    }));

    get().triggerAutoSave();
    return id;
  },

  createCompareNode: (nodeAId, nodeBId) => {
    const state = get();
    const nodeA = state.nodes.find((n) => n.id === nodeAId);
    const nodeB = state.nodes.find((n) => n.id === nodeBId);
    if (!nodeA || !nodeB) return null;

    const resolveNodePreview = (node: Node<any>): string =>
      (node.data?.resultImageUrl as string) ||
      (node.data?.originalImageUrl as string) ||
      (node.data?.sketchDataUrl as string) ||
      (node.data?.annotationPreviewUrl as string) ||
      (node.data?.params?.sourceImageUrl as string) ||
      '';

    const imageAUrl = resolveNodePreview(nodeA);
    const imageBUrl = resolveNodePreview(nodeB);
    if (!imageAUrl || !imageBUrl) return null;

    get().takeSnapshot();
    const compareId = createEntityId('compare');
    const midX = Math.round((nodeA.position.x + nodeB.position.x) / 2);
    const midY = Math.round((nodeA.position.y + nodeB.position.y) / 2);
    const settings = useSettingsStore.getState();
    const edgeType = settings.canvasEdgeType || 'smoothstep';

    const compareNode: Node<CanvasCompareNodeData> = {
      id: compareId,
      type: 'compareNode',
      position: { x: midX, y: midY },
      data: {
        title: `${nodeA.data?.title || '图 A'} ↔ ${nodeB.data?.title || '图 B'}`,
        nodeAId,
        nodeBId,
        imageAUrl,
        imageBUrl,
        labelA: String(nodeA.data?.title || '图 A'),
        labelB: String(nodeB.data?.title || '图 B'),
        mode: 'curtain',
        sliderPosition: 50,
        opacity: 50,
        swapped: false,
        width: 440,
        height: 360,
        createdAt: Date.now(),
      },
    };

    const newEdges: Edge[] = [
      {
        id: `edge-${nodeAId}-${compareId}-${Date.now()}`,
        source: nodeAId,
        target: compareId,
        type: edgeType,
        animated: false,
        style: { stroke: 'var(--color-edge)', strokeWidth: 2 },
      },
      {
        id: `edge-${nodeBId}-${compareId}-${Date.now() + 1}`,
        source: nodeBId,
        target: compareId,
        type: edgeType,
        animated: false,
        style: { stroke: 'var(--color-edge)', strokeWidth: 2 },
      },
    ];

    set((s) => ({
      nodes: [
        ...s.nodes.map((n) => ({ ...n, selected: false })),
        { ...compareNode, selected: true },
      ],
      edges: [...s.edges, ...newEdges],
      selectedNodeId: compareId,
      selectedNodeIds: [compareId],
    }));

    get().triggerAutoSave();
    return compareId;
  },

  updateNodeData: (id, partial, persist = true) => {
    const deferImageAssetSave = persist && ImageCacheService.hasInlineImageData(partial);
    const scheduledProjectId = useProjectStore.getState().activeProject?.id ?? null;
    set((state) => {
      const nextNodes = state.nodes.map((n) =>
        n.id === id ? { ...n, data: { ...n.data, ...partial } } : n
      );
      const imageUpdated =
        Object.prototype.hasOwnProperty.call(partial, 'resultImageUrl') ||
        Object.prototype.hasOwnProperty.call(partial, 'sketchDataUrl') ||
        Object.prototype.hasOwnProperty.call(partial, 'annotationPreviewUrl');
      const targetAfter = imageUpdated ? nextNodes.find((n) => n.id === id) : undefined;
      return {
        nodes:
          targetAfter && targetAfter.data?.status !== 'generating'
            ? syncDownstreamConnectedNodes(nextNodes, state.edges, id)
            : nextNodes,
      };
    });
    if (persist && !deferImageAssetSave) get().triggerAutoSave();

    const hasImageAssets = Object.prototype.hasOwnProperty.call(partial, 'resultImageUrl') ||
      Object.prototype.hasOwnProperty.call(partial, 'sourceImageUrl') ||
      Object.prototype.hasOwnProperty.call(partial, 'inputImageUrl') ||
      Object.prototype.hasOwnProperty.call(partial, 'sketchDataUrl') ||
      Object.prototype.hasOwnProperty.call(partial, 'originalImageUrl') ||
      Object.prototype.hasOwnProperty.call(partial, 'annotationPreviewUrl') ||
      Object.prototype.hasOwnProperty.call(partial, 'annotationMaskDataUrl') ||
      Object.prototype.hasOwnProperty.call(partial, 'annotationSourceImageUrl') ||
      Object.prototype.hasOwnProperty.call(partial, 'variations') ||
      Boolean((partial as any).params?.sourceImageUrl) ||
      Array.isArray((partial as any).params?.referenceImages);
    if (!hasImageAssets) return;
    const snapshot = get().nodes.find((node) => node.id === id);
    if (!snapshot) return;
    void ImageCacheService.persistNodeImages(snapshot).then((persisted) => {
      if (!isForegroundCanvasForProject(scheduledProjectId, id)) return;
      let changed = false;
      set((state) => {
        const mappedNodes = state.nodes.map((node) => {
          if (node.id !== id) return node;
          const data: any = { ...node.data };
          const sameVersion = node.data.resultImageUrl === snapshot.data.resultImageUrl;
          if (sameVersion && persisted.data.resultImageUrl !== snapshot.data.resultImageUrl) {
            data.resultImageUrl = persisted.data.resultImageUrl; changed = true;
          }
          if (node.data.originalImageUrl === snapshot.data.originalImageUrl && persisted.data.originalImageUrl !== snapshot.data.originalImageUrl) {
            data.originalImageUrl = persisted.data.originalImageUrl; changed = true;
          }
          for (const key of ['sourceImageUrl', 'inputImageUrl', 'sketchDataUrl', 'annotationPreviewUrl', 'annotationMaskDataUrl', 'annotationSourceImageUrl'] as const) {
            if (node.data[key] === snapshot.data[key] && persisted.data[key] !== snapshot.data[key]) {
              data[key] = persisted.data[key];
              changed = true;
            }
          }
          const currentVariations = node.data.variations as any[] | undefined;
          const sourceVariations = snapshot.data.variations as any[] | undefined;
          const durableVariations = persisted.data.variations as any[] | undefined;
          if (currentVariations && sourceVariations && durableVariations && currentVariations.length === sourceVariations.length &&
              currentVariations.every((item, index) => item.id === sourceVariations[index]?.id && item.imageUrl === sourceVariations[index]?.imageUrl) &&
              durableVariations.some((item, index) => item.imageUrl !== currentVariations[index]?.imageUrl)) {
            data.variations = durableVariations; changed = true;
          }
          const currentParams: any = node.data.params;
          const sourceParams: any = snapshot.data.params;
          const durableParams: any = persisted.data.params;
          if (currentParams && sourceParams && durableParams && currentParams === sourceParams) {
            const sourceChanged = currentParams.sourceImageUrl === sourceParams.sourceImageUrl && durableParams.sourceImageUrl !== sourceParams.sourceImageUrl;
            const sourceRefs = sourceParams.referenceImages as any[] | undefined;
            const currentRefs = currentParams.referenceImages as any[] | undefined;
            const durableRefs = durableParams.referenceImages as any[] | undefined;
            const refsChanged = Boolean(sourceRefs && currentRefs && durableRefs && currentRefs.length === sourceRefs.length &&
              currentRefs.every((item, index) => item.id === sourceRefs[index]?.id && item.imageUrl === sourceRefs[index]?.imageUrl) &&
              durableRefs.some((item, index) => item.imageUrl !== currentRefs[index]?.imageUrl));
            if (sourceChanged || refsChanged) { data.params = durableParams; changed = true; }
          }
          return changed ? { ...node, data } : node;
        });
        const refreshed = changed ? mappedNodes.find((n) => n.id === id) : undefined;
        return {
          nodes:
            changed && refreshed && refreshed.data?.status !== 'generating'
              ? syncDownstreamConnectedNodes(mappedNodes, state.edges, id)
              : mappedNodes,
        };
      });
      if (changed) get().triggerAutoSave();
    }).catch((error) => {
      console.warn('Failed to persist node image assets:', error);
      // Keep an oversized image only in transient UI state after a storage failure;
      // do not serialize it into project IndexedDB or SQLite as an emergency fallback.
      if (deferImageAssetSave && isForegroundCanvasForProject(scheduledProjectId, id) && get().nodes.some((node) => node.id === id && ImageCacheService.hasInlineImageData(node.data))) {
        set({ isSaving: false, saveStatusText: '图片存储失败，画布工程暂未保存' });
      }
    });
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
    if (!sourceNode || sourceNode.type === 'stickyNoteNode') return null;

    const newX = targetPos ? targetPos.x : (sourceNode.position.x + (sourceNode.data.width || 420) + 120);
    const newY = targetPos ? targetPos.y : sourceNode.position.y;

    const isTextSource = sourceNode.type === 'textNode';
    const isSketchSource = sourceNode.type === 'sketchNode';
    const rawSourcePrompt = String(sourceNode.data.params?.prompt || '').trim();
    const cleanSourcePrompt = /^Imported:/i.test(rawSourcePrompt) ? '' : rawSourcePrompt;
    const childPrompt =
      prompt ||
      (isTextSource
        ? (sourceNode.data.extractedPrompt || sourceNode.data.prompt || '')
        : isSketchSource
        ? ''
        : cleanSourcePrompt);
    const sourceImage = isTextSource
      ? undefined
      : isSketchSource
      ? ((sourceNode.data.sketchDataUrl as string) || undefined)
      : sourceNode.data.resultImageUrl || (sourceNode.data.params?.sourceImageUrl as string) || undefined;

    const childId = get().addNode({
      x: newX,
      y: newY,
      prompt: childPrompt,
      parentId: sourceNodeId,
      sourceImageUrl: sourceImage,
      referenceImages: isSketchSource && sourceImage
        ? [{
            id: `ref_${sourceNodeId}`,
            sourceNodeId,
            imageUrl: sourceImage,
            role: 'composition',
            weight: 1,
            order: 1,
            title: sourceNode.data?.title || '手绘草图',
          }]
        : undefined,
    });

    return childId;
  },

  outpaintFromNode: (sourceNodeId) => {
    const state = get();
    const sourceNode = state.nodes.find((n) => n.id === sourceNodeId);
    if (!sourceNode) return null;

    const sourceImage = sourceNode.data.resultImageUrl || (sourceNode.data.params.sourceImageUrl as string) || undefined;
    if (!sourceImage) return null;

    const newX = sourceNode.position.x + (sourceNode.data.width || 420) + 100;
    const newY = sourceNode.position.y;

    const childId = get().addNode({
      x: newX,
      y: newY,
      prompt: sourceNode.data.params.prompt ? `${sourceNode.data.params.prompt} [画幅延展扩图]` : '全画幅画面无缝外扩延伸',
      parentId: sourceNodeId,
      sourceImageUrl: sourceImage,
    });

    if (childId) {
      get().updateNodeParams(childId, {
        isOutpaint: true,
        outpaintDirection: 'all',
        outpaintPixels: 256,
        outpaintMultiplier: 1,
        referenceImages: [],
      });
      get().updateNodeData(childId, {
        isOutpaintNode: true,
      });
      get().setSelectedNodeId(childId);
    }

    return childId;
  },

  evolveFromSketch: (sketchNodeId, prompt = '') => {
    const state = get();
    const sketchNode = state.nodes.find((n) => n.id === sketchNodeId);
    if (!sketchNode) return null;

    get().takeSnapshot();
    const sketchDataUrl = (sketchNode.data.sketchDataUrl as string) || '';
    const newX = sketchNode.position.x + ((sketchNode.data.width as number) || 380) + 120;
    const newY = sketchNode.position.y;

    const childPrompt =
      prompt || 'Masterpiece, concept art based on hand-drawn sketch composition, high resolution, detailed';

    const childId = get().addNode({
      x: newX,
      y: newY,
      prompt: childPrompt,
      parentId: sketchNodeId,
      sourceImageUrl: sketchDataUrl,
    });

    return childId;
  },

  createPaletteStickyNote: (sourceNodeId: string, palette: ColorPaletteItem[], title?: string) => {
    const state = get();
    const sourceNode = state.nodes.find((n) => n.id === sourceNodeId);
    if (!sourceNode) return '';

    get().takeSnapshot();

    const id = createEntityId('palette-note');
    const targetX = sourceNode.position.x;
    const targetY = sourceNode.position.y + (sourceNode.data.height || 480) + 60;

    const noteTitle = title || `色彩基准: ${sourceNode.data.title.replace(' (Root)', '').slice(0, 14)}`;

    const colorLines = palette.map((c) => `• ${c.name}: ${c.hex} (${c.percentage}%)`).join('\n');
    const palettePrompt = ColorPaletteService.formatPalettePrompt(palette, undefined, sourceNode.data.params?.prompt);
    const noteContent = `【主导色阶萃取】\n${colorLines}\n\n【调色控制词】\n${palettePrompt}`;

    const newNote: Node<CanvasStickyNoteData> = {
      id,
      type: 'stickyNoteNode',
      position: { x: targetX, y: targetY },
      data: {
        title: noteTitle,
        content: noteContent,
        color: 'sky',
        width: 320,
        height: 280,
        createdAt: Date.now(),
        palette,
        sourceNodeId,
      },
    };

    const settings = useSettingsStore.getState();
    const newEdge = {
      id: `edge-${sourceNodeId}-${id}`,
      source: sourceNodeId,
      target: id,
      type: settings.canvasEdgeType || 'smoothstep',
      animated: settings.canvasEdgeAnimated ?? true,
      style: { stroke: 'var(--color-edge)', strokeWidth: 2 },
    };

    set((s) => ({
      nodes: [...s.nodes, newNote],
      edges: [...s.edges, newEdge],
      selectedNodeId: id,
      selectedNodeIds: [id],
    }));

    get().triggerAutoSave();
    return id;
  },

  evolveWithPalette: (sourceNodeId: string, palette: ColorPaletteItem[], customPrompt?: string) => {
    const state = get();
    const sourceNode = state.nodes.find((n) => n.id === sourceNodeId);
    if (!sourceNode) return null;

    get().takeSnapshot();

    const originalPrompt = customPrompt || sourceNode.data.params?.prompt || 'Masterpiece visual art';
    const evolvedPrompt = ColorPaletteService.formatPalettePrompt(palette, undefined, originalPrompt);

    const sourceImage =
      sourceNode.data.resultImageUrl ||
      (sourceNode.data.params?.sourceImageUrl as string) ||
      undefined;

    const newX = sourceNode.position.x + (sourceNode.data.width || 420) + 140;
    const newY = sourceNode.position.y;

    const childId = get().addNode({
      x: newX,
      y: newY,
      prompt: evolvedPrompt,
      parentId: sourceNodeId,
      sourceImageUrl: sourceImage,
    });

    return childId;
  },

  generateMotionVideo: (sourceNodeId: string, params: MotionParams) => {
    get().takeSnapshot();
    const state = get();
    const sourceNode = state.nodes.find((n) => n.id === sourceNodeId);
    if (!sourceNode) return null;

    const sourceImage =
      sourceNode.data.resultImageUrl ||
      (sourceNode.data.params?.sourceImageUrl as string) ||
      '';

    const newX = sourceNode.position.x + (sourceNode.data.width || 420) + 140;
    const newY = sourceNode.position.y;

    const cameraLabels: Record<string, string> = {
      zoom_in: '推近运镜 (Zoom In)',
      zoom_out: '拉远运镜 (Zoom Out)',
      pan_left: '向左平移 (Pan Left)',
      pan_right: '向右平移 (Pan Right)',
      crane_up: '航拍升镜 (Crane Up)',
      orbit: '360°环绕 (Orbit 360)',
      ambient: '呼吸光效 (Ambient)',
    };

    const cameraTitle = cameraLabels[params.cameraType] || '运镜动画';

    // Cinematic sample video for instant fluid preview
    const sampleVideoUrl =
      'https://assets.mixkit.co/videos/preview/mixkit-futuristic-city-with-flying-cars-and-traffic-at-night-42867-large.mp4';

    const childPrompt =
      params.prompt ||
      `Cinematic motion: ${cameraTitle}, strength: ${params.strength}, duration: ${params.duration}s. ${sourceNode.data.params?.prompt || ''}`;

    const childId = get().addNode({
      x: newX,
      y: newY,
      prompt: childPrompt,
      parentId: sourceNodeId,
      sourceImageUrl: sourceImage,
      resultImageUrl: sourceImage,
      mediaType: 'video',
      resultVideoUrl: sampleVideoUrl,
      motionParams: params,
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
    get().takeSnapshot();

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

    const newId = createEntityId('node');
    const pastedNode: Node<CanvasNodeData> = {
      id: newId,
      type: 'imageNode',
      position: { x, y },
      data: {
        ...copied,
        title: nextNodeTitle(get().nodes, '图片节点'),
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
    get().takeSnapshot();

    const newId = createEntityId('node');
    const dupNode: Node<CanvasNodeData> = {
      id: newId,
      type: 'imageNode',
      position: { x: node.position.x + 40, y: node.position.y + 40 },
      data: {
        ...node.data,
        title: nextNodeTitle(get().nodes, '图片节点'),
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
    get().takeSnapshot();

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

  alignSelectedNodes: (direction: 'horizontal' | 'vertical') => {
    const state = get();
    const selected = state.nodes.filter((n) => state.selectedNodeIds.includes(n.id));
    if (selected.length < 2) return;
    get().takeSnapshot();

    if (direction === 'horizontal') {
      // Sort left to right
      const sorted = [...selected].sort((a, b) => a.position.x - b.position.x);
      const startX = sorted[0].position.x;
      const targetY = sorted[0].position.y;
      const SPACING = 80;

      let currentX = startX;
      const newPositions = new Map<string, { x: number; y: number }>();
      sorted.forEach((node) => {
        const nodeWidth = node.data.width || 420;
        newPositions.set(node.id, { x: currentX, y: targetY });
        currentX += nodeWidth + SPACING;
      });

      set((s) => ({
        nodes: s.nodes.map((n) => {
          const pos = newPositions.get(n.id);
          return pos ? { ...n, position: pos } : n;
        }),
      }));
    } else {
      // Sort top to bottom
      const sorted = [...selected].sort((a, b) => a.position.y - b.position.y);
      const targetX = sorted[0].position.x;
      const startY = sorted[0].position.y;
      const SPACING = 60;

      let currentY = startY;
      const newPositions = new Map<string, { x: number; y: number }>();
      sorted.forEach((node) => {
        const nodeHeight = node.data.height || 480;
        newPositions.set(node.id, { x: targetX, y: currentY });
        currentY += nodeHeight + SPACING;
      });

      set((s) => ({
        nodes: s.nodes.map((n) => {
          const pos = newPositions.get(n.id);
          return pos ? { ...n, position: pos } : n;
        }),
      }));
    }
    get().triggerAutoSave();
  },

  deleteSelectedNodes: () => {
    const state = get();
    const toDelete = new Set(state.selectedNodeIds);
    if (toDelete.size === 0) return;
    toDelete.forEach((nodeId) => get().cancelGeneration(nodeId));
    get().takeSnapshot();

    set((s) => ({
      nodes: s.nodes.filter((n) => !toDelete.has(n.id)),
      edges: s.edges.filter((e) => !toDelete.has(e.source) && !toDelete.has(e.target)),
      selectedNodeId: null,
      selectedNodeIds: [],
    }));
    get().triggerAutoSave();
  },

  batchGenerate: async () => {
    const state = get();
    const idleNodes = state.nodes.filter(
      (n) => state.selectedNodeIds.includes(n.id) && (n.data.status === 'idle' || n.data.status === 'error')
    );

    await Promise.allSettled(idleNodes.map((node) => get().triggerGeneration(node.id)));
  },

  batchDownload: async () => {
    const state = get();
    const readyNodes = state.nodes.filter(
      (n) => state.selectedNodeIds.includes(n.id) && Boolean(n.data.resultImageUrl)
    );

    let count = 0;
    for (let i = 0; i < readyNodes.length; i++) {
      const node = readyNodes[i];
      const url = node.data.resultImageUrl || '';
      let ext = 'png';
      if (url.startsWith('data:image/gif') || /\.gif(\?.*)?$/i.test(url)) ext = 'gif';
      else if (url.startsWith('data:image/svg') || /\.svg(\?.*)?$/i.test(url)) ext = 'svg';
      else if (url.startsWith('data:image/webp') || /\.webp(\?.*)?$/i.test(url)) ext = 'webp';
      else if (url.startsWith('data:image/jpeg') || /\.(jpg|jpeg)(\?.*)?$/i.test(url)) ext = 'jpg';
      const filename = `batch_${node.id}_${i + 1}.${ext}`;
      ImageProcessor.download(node.data.resultImageUrl!, filename);
      count++;
    }
    return { count };
  },

  batchUpscale: async (scale: 2 | 4 = 2) => {
    const state = get();
    const readyNodes = state.nodes.filter(
      (n) => state.selectedNodeIds.includes(n.id) && Boolean(n.data.resultImageUrl)
    );
    if (readyNodes.length === 0) return [];

    get().takeSnapshot();
    const createdIds: string[] = [];

    for (let i = 0; i < readyNodes.length; i++) {
      const node = readyNodes[i];
      const newX = node.position.x + (node.data.width || 420) + 120;
      const newY = node.position.y;

      const childId = get().addNode({
        x: newX,
        y: newY,
        prompt: `[${scale}x 超清超分辨率] ${node.data.params?.prompt || ''}`,
        parentId: node.id,
        sourceImageUrl: node.data.resultImageUrl,
      });

      createdIds.push(childId);

      get().updateNodeData(childId, {
        status: 'generating',
        progress: 30,
        statusText: `正在执行 ${scale}x 超清细节增强...`,
      });

      try {
        const upscaled = await ImageProcessor.upscaleImage(node.data.resultImageUrl!, scale);
        get().updateNodeData(childId, {
          status: 'success',
          progress: 100,
          statusText: undefined,
          resultImageUrl: upscaled.dataUrl,
          originalImageUrl: node.data.resultImageUrl,
          completedAt: Date.now(),
        });
      } catch (err: any) {
        get().updateNodeData(childId, {
          status: 'error',
          error: `放大失败: ${err?.message || err}`,
        });
      }
    }

    get().triggerAutoSave();
    return createdIds;
  },

  batchCutout: async () => {
    const state = get();
    const readyNodes = state.nodes.filter(
      (n) => state.selectedNodeIds.includes(n.id) && Boolean(n.data.resultImageUrl)
    );
    if (readyNodes.length === 0) return [];

    get().takeSnapshot();
    const createdIds: string[] = [];

    for (let i = 0; i < readyNodes.length; i++) {
      const node = readyNodes[i];
      const newX = node.position.x + (node.data.width || 420) + 120;
      const newY = node.position.y;

      const childId = get().addNode({
        x: newX,
        y: newY,
        prompt: `[智能去底透明通道] ${node.data.params?.prompt || ''}`,
        parentId: node.id,
        sourceImageUrl: node.data.resultImageUrl,
      });

      createdIds.push(childId);

      get().updateNodeData(childId, {
        status: 'generating',
        progress: 30,
        statusText: '正在识别主体轮廓与边缘羽化...',
      });

      try {
        const cutoutDataUrl = await ImageProcessor.removeBackground(node.data.resultImageUrl!);
        get().updateNodeData(childId, {
          status: 'success',
          progress: 100,
          statusText: undefined,
          resultImageUrl: cutoutDataUrl,
          originalImageUrl: node.data.resultImageUrl,
          hasCutout: true,
          completedAt: Date.now(),
        });
      } catch (err: any) {
        get().updateNodeData(childId, {
          status: 'error',
          error: `抠图失败: ${err?.message || err}`,
        });
      }
    }

    get().triggerAutoSave();
    return createdIds;
  },

  batchStyleTransfer: async (stylePrompt: string, styleName?: string) => {
    const state = get();
    const targetNodes = state.nodes.filter((n) => state.selectedNodeIds.includes(n.id));
    if (targetNodes.length === 0) return [];

    get().takeSnapshot();
    const createdIds: string[] = [];

    for (let i = 0; i < targetNodes.length; i++) {
      const node = targetNodes[i];
      const newX = node.position.x + (node.data.width || 420) + 120;
      const newY = node.position.y;
      const sourceImage = node.data.resultImageUrl || (node.data.params?.sourceImageUrl as string) || undefined;

      const basePrompt = node.data.params?.prompt || '';
      const combinedPrompt = basePrompt ? `${basePrompt}, ${stylePrompt}` : stylePrompt;

      const childId = get().addNode({
        x: newX,
        y: newY,
        prompt: combinedPrompt,
        parentId: node.id,
        sourceImageUrl: sourceImage,
      });

      createdIds.push(childId);
      // Auto trigger generation for styled child
      get().triggerGeneration(childId);
    }

    get().triggerAutoSave();
    return createdIds;
  },

  batchExportZip: async (options?: ExportZipOptions) => {
    const state = get();
    const activeProject = useProjectStore.getState().activeProject;
    const projectName = options?.projectName || activeProject?.name || '无限画布项目';

    // Prefer selected nodes if any, otherwise all image-bearing nodes
    let targetNodes = state.nodes.filter(
      (n) => state.selectedNodeIds.includes(n.id) && (Boolean(n.data.resultImageUrl) || Boolean(n.data.params?.sourceImageUrl))
    );

    if (targetNodes.length === 0) {
      targetNodes = state.nodes.filter(
        (n) => Boolean(n.data.resultImageUrl) || Boolean(n.data.params?.sourceImageUrl)
      );
    }

    if (targetNodes.length === 0) {
      return null;
    }

    const { blob, filename, totalAssets } = await AssetExporter.exportNodesAsZip(
      targetNodes,
      state.edges,
      {
        projectName,
        ...options,
      }
    );

    AssetExporter.downloadZip(blob, filename);
    return { filename, totalAssets };
  },

  exportProjectAsJson: async () => {
    const activeProject = useProjectStore.getState().activeProject;
    const state = get();
    const portableNodes = await ImageCacheService.materializeNodeImages(state.nodes);
    const exportPayload = {
      version: '1.0.0',
      projectId: activeProject?.id,
      projectName: activeProject?.name || '无限画布工程',
      exportedAt: Date.now(),
      viewport: state.viewport,
      nodes: portableNodes,
      edges: state.edges,
    };
    return JSON.stringify(exportPayload, null, 2);
  },

  importProjectFromJson: async (jsonStr: string) => {
    try {
      const data = JSON.parse(jsonStr);
      if (!data.nodes || !Array.isArray(data.nodes) || !Array.isArray(data.edges)) {
        return { success: false, message: '无效的画布工程文件格式' };
      }

      const importedNodes = await ImageCacheService.restoreProjectNodes(data.nodes);
      set({
        nodes: importedNodes,
        edges: data.edges,
        viewport: data.viewport || { x: 0, y: 0, zoom: 1 },
        selectedNodeId: null,
        selectedNodeIds: [],
      });

      get().triggerAutoSave();
      return {
        success: true,
        message: `成功导入工程，恢复了 ${importedNodes.length} 个节点和 ${data.edges.length} 条连线！`,
      };
    } catch (err: any) {
      return { success: false, message: `导入解析失败: ${err?.message || err}` };
    }
  },

  applyWorkflowMacro: (macro: WorkflowMacro, origin?: { x: number; y: number }) => {
    get().takeSnapshot();
    let targetOrigin = origin;
    if (!targetOrigin) {
      const vp = get().viewport;
      targetOrigin = {
        x: (-vp.x + 350) / (vp.zoom || 1),
        y: (-vp.y + 180) / (vp.zoom || 1),
      };
    }

    const { nodes: newNodes, edges: newEdges } = instantiateWorkflowMacro(macro, targetOrigin);

    set((s) => ({
      nodes: [...s.nodes, ...newNodes],
      edges: [...s.edges, ...newEdges],
      selectedNodeIds: newNodes.map((n) => n.id),
      selectedNodeId: newNodes[0]?.id || null,
    }));

    get().triggerAutoSave();
  },

  saveSelectedAsMacro: async (name: string, description: string, tags: string[] = []) => {
    const state = get();
    const selected = state.nodes.filter((n) => state.selectedNodeIds.includes(n.id));
    if (selected.length === 0) return null;

    const selectedIds = new Set(selected.map((n) => n.id));
    const relevantEdges = state.edges.filter(
      (e) => selectedIds.has(e.source) && selectedIds.has(e.target)
    );

    // Normalize position so top-left is (0, 0)
    let minX = Infinity;
    let minY = Infinity;
    selected.forEach((n) => {
      if (n.position.x < minX) minX = n.position.x;
      if (n.position.y < minY) minY = n.position.y;
    });

    const macroNodes = selected.map((n) => ({
      id: n.id,
      type: n.type,
      position: {
        x: n.position.x - minX,
        y: n.position.y - minY,
      },
      data: {
        ...n.data,
        resultImageUrl: undefined,
        originalImageUrl: undefined,
        status: 'idle' as const,
        progress: undefined,
      },
    }));

    const macroEdges = relevantEdges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      type: e.type,
    }));

    const macro: WorkflowMacro = {
      id: `custom-macro-${Date.now()}`,
      name: name.trim() || '自定义工作流宏',
      description: description.trim() || `包含 ${selected.length} 个节点的自定义演化流程`,
      category: 'custom',
      tags,
      nodes: macroNodes,
      edges: macroEdges,
      createdAt: Date.now(),
    };

    try {
      await db.workflowMacros.put(macro);
      return macro;
    } catch (err) {
      console.error('Failed to save workflow macro:', err);
      return null;
    }
  },

  // ----------------------------------------------------
  // Frame & Grouping Implementation
  // ----------------------------------------------------
  createFrameFromSelection: (title?: string, color?: FrameThemeColor) => {
    const state = get();
    // Exclude any existing frame nodes from grouping
    const selectedNodes = state.nodes.filter(
      (n) => state.selectedNodeIds.includes(n.id) && n.type !== 'groupFrameNode'
    );

    get().takeSnapshot();

    let frameX = 200;
    let frameY = 150;
    let frameW = 560;
    let frameH = 460;
    const childIds: string[] = [];

    if (selectedNodes.length > 0) {
      const minX = Math.min(...selectedNodes.map((n) => n.position.x));
      const minY = Math.min(...selectedNodes.map((n) => n.position.y));
      const maxX = Math.max(
        ...selectedNodes.map((n) => n.position.x + ((n.data?.width as number) || 420))
      );
      const maxY = Math.max(
        ...selectedNodes.map((n) => n.position.y + ((n.data?.height as number) || 480))
      );

      frameX = minX - 40;
      frameY = minY - 60;
      frameW = Math.max(360, maxX - minX + 80);
      frameH = Math.max(260, maxY - minY + 100);
      selectedNodes.forEach((n) => childIds.push(n.id));
    } else {
      const vp = state.viewport;
      frameX = (-vp.x + 250) / (vp.zoom || 1);
      frameY = (-vp.y + 150) / (vp.zoom || 1);
    }

    const frameId = createEntityId('frame');
    const frameNode: Node<any> = {
      id: frameId,
      type: 'groupFrameNode',
      position: { x: frameX, y: frameY },
      style: { width: frameW, height: frameH, zIndex: -1 },
      selected: true,
      data: {
        title: title?.trim() || `编组画框 ${state.nodes.filter((n) => n.type === 'groupFrameNode').length + 1}`,
        color: color || 'indigo',
        width: frameW,
        height: frameH,
        isCollapsed: false,
        childNodeIds: childIds,
        createdAt: Date.now(),
      },
    };

    const childSet = new Set(childIds);
    const updatedNodes = state.nodes.map((n) => ({
      ...n,
      selected: false,
      data: childSet.has(n.id) ? { ...n.data, frameId } : n.data,
    }));

    set({
      nodes: [frameNode, ...updatedNodes],
      selectedNodeIds: [frameId],
      selectedNodeId: frameId,
    });

    get().triggerAutoSave();
    return frameId;
  },

  ungroupFrame: (frameId: string) => {
    const state = get();
    const frameNode = state.nodes.find((n) => n.id === frameId);
    if (!frameNode) return;

    get().takeSnapshot();

    const childIds = new Set((frameNode.data?.childNodeIds as string[]) || []);

    const updatedNodes = state.nodes
      .filter((n) => n.id !== frameId)
      .map((n) => {
        if (childIds.has(n.id)) {
          const newData = { ...n.data };
          delete newData.frameId;
          return { ...n, hidden: false, data: newData };
        }
        return n;
      });

    const updatedEdges = state.edges.map((e) => ({ ...e, hidden: false }));

    set({
      nodes: updatedNodes,
      edges: updatedEdges,
      selectedNodeId: null,
      selectedNodeIds: [],
    });
    get().triggerAutoSave();
  },

  deleteFrame: (frameId: string, deleteChildren = false) => {
    if (!deleteChildren) {
      get().ungroupFrame(frameId);
      return;
    }

    const state = get();
    const frameNode = state.nodes.find((n) => n.id === frameId);
    if (!frameNode) return;

    get().takeSnapshot();

    const childIds = new Set((frameNode.data?.childNodeIds as string[]) || []);
    childIds.add(frameId);

    set((s) => ({
      nodes: s.nodes.filter((n) => !childIds.has(n.id)),
      edges: s.edges.filter((e) => !childIds.has(e.source) && !childIds.has(e.target)),
      selectedNodeId: null,
      selectedNodeIds: [],
    }));
    get().triggerAutoSave();
  },

  toggleFrameCollapse: (frameId: string) => {
    const state = get();
    const frameNode = state.nodes.find((n) => n.id === frameId);
    if (!frameNode || frameNode.type !== 'groupFrameNode') return;

    get().takeSnapshot();

    const willCollapse = !frameNode.data.isCollapsed;
    const childIds = new Set((frameNode.data?.childNodeIds as string[]) || []);

    const updatedNodes = state.nodes.map((n) => {
      if (n.id === frameId) {
        return {
          ...n,
          style: {
            ...n.style,
            height: willCollapse ? 72 : (n.data.height as number) || 400,
          },
          data: {
            ...n.data,
            isCollapsed: willCollapse,
          },
        };
      }
      if (childIds.has(n.id)) {
        return {
          ...n,
          hidden: willCollapse,
        };
      }
      return n;
    });

    const updatedEdges = state.edges.map((e) => {
      if (childIds.has(e.source) || childIds.has(e.target)) {
        return {
          ...e,
          hidden: willCollapse,
        };
      }
      return e;
    });

    set({ nodes: updatedNodes, edges: updatedEdges });
    get().triggerAutoSave();
  },

  updateFrameData: (frameId: string, partial: Partial<CanvasFrameData>, persist = true) => {
    set((state) => ({
      nodes: state.nodes.map((n) =>
        n.id === frameId
          ? {
              ...n,
              style: {
                ...n.style,
                width: partial.width !== undefined ? partial.width : n.style?.width,
                height: partial.height !== undefined ? partial.height : n.style?.height,
              },
              data: {
                ...n.data,
                ...partial,
              },
            }
          : n
      ),
    }));
    if (persist) get().triggerAutoSave();
  },

  autoLayoutFrame: (frameId: string, mode: FrameLayoutMode = 'row') => {
    const state = get();
    const frameNode = state.nodes.find((n) => n.id === frameId);
    if (!frameNode) return;

    const childIds = (frameNode.data?.childNodeIds as string[]) || [];
    if (childIds.length === 0) return;

    get().takeSnapshot();

    const padding = 36;
    const headerHeight = 64;
    const gap = 24;

    const startX = frameNode.position.x + padding;
    const startY = frameNode.position.y + headerHeight + padding;

    // Filter and collect child nodes in order
    const childNodes = childIds
      .map((id) => state.nodes.find((n) => n.id === id))
      .filter(Boolean) as Node<any>[];

    const childPositionMap = new Map<string, { x: number; y: number }>();

    let totalWidth = 0;
    let totalHeight = 0;

    if (mode === 'row') {
      let curX = startX;
      let maxHeight = 0;

      childNodes.forEach((node) => {
        const w = (node.data?.width as number) || 420;
        const h = (node.data?.height as number) || 480;
        childPositionMap.set(node.id, { x: curX, y: startY });
        curX += w + gap;
        if (h > maxHeight) maxHeight = h;
      });

      totalWidth = curX - startX - gap + padding * 2;
      totalHeight = headerHeight + padding + maxHeight + padding;
    } else if (mode === 'grid') {
      const cols = 2;
      let maxColWidths = [0, 0];
      let rowHeights: number[] = [];

      childNodes.forEach((node, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const w = (node.data?.width as number) || 420;
        const h = (node.data?.height as number) || 480;

        if (w > maxColWidths[col]) maxColWidths[col] = w;
        if (!rowHeights[row] || h > rowHeights[row]) rowHeights[row] = h;
      });

      let currentY = startY;
      for (let r = 0; r < rowHeights.length; r++) {
        for (let c = 0; c < cols; c++) {
          const idx = r * cols + c;
          if (idx < childNodes.length) {
            const node = childNodes[idx];
            const posX = startX + (c === 0 ? 0 : maxColWidths[0] + gap);
            childPositionMap.set(node.id, { x: posX, y: currentY });
          }
        }
        currentY += (rowHeights[r] || 480) + gap;
      }

      totalWidth = maxColWidths[0] + (childNodes.length > 1 ? maxColWidths[1] + gap : 0) + padding * 2;
      totalHeight = (currentY - startY - gap) + headerHeight + padding * 2;
    } else if (mode === 'column') {
      let curY = startY;
      let maxWidth = 0;

      childNodes.forEach((node) => {
        const w = (node.data?.width as number) || 420;
        const h = (node.data?.height as number) || 480;
        childPositionMap.set(node.id, { x: startX, y: curY });
        curY += h + gap;
        if (w > maxWidth) maxWidth = w;
      });

      totalWidth = maxWidth + padding * 2;
      totalHeight = (curY - startY - gap) + headerHeight + padding * 2;
    }

    const finalWidth = Math.max(totalWidth, 520);
    const finalHeight = Math.max(totalHeight, 380);

    const updatedNodes = state.nodes.map((n) => {
      if (n.id === frameId) {
        return {
          ...n,
          style: {
            ...n.style,
            width: finalWidth,
            height: finalHeight,
          },
          data: {
            ...n.data,
            width: finalWidth,
            height: finalHeight,
            layoutMode: mode,
          },
        };
      }
      const newPos = childPositionMap.get(n.id);
      if (newPos) {
        return {
          ...n,
          position: newPos,
        };
      }
      return n;
    });

    set({ nodes: updatedNodes });
    get().triggerAutoSave();
  },

  generateFrameNodes: async (frameId: string) => {
    const state = get();
    const frameNode = state.nodes.find((n) => n.id === frameId);
    if (!frameNode) return;

    const childIds = new Set((frameNode.data?.childNodeIds as string[]) || []);
    const idleNodes = state.nodes.filter(
      (n) => childIds.has(n.id) && (n.data.status === 'idle' || n.data.status === 'error')
    );

    for (const node of idleNodes) {
      get().triggerGeneration(node.id);
    }
  },

  downloadFrameImages: async (frameId: string) => {
    const state = get();
    const frameNode = state.nodes.find((n) => n.id === frameId);
    if (!frameNode) return { count: 0 };

    const childIds = new Set((frameNode.data?.childNodeIds as string[]) || []);
    const readyNodes = state.nodes.filter(
      (n) => childIds.has(n.id) && Boolean(n.data.resultImageUrl)
    );

    let count = 0;
    for (let i = 0; i < readyNodes.length; i++) {
      const node = readyNodes[i];
      const url = (node.data.resultImageUrl as string) || '';
      let ext = 'png';
      if (url.startsWith('data:image/gif') || /\.gif(\?.*)?$/i.test(url)) ext = 'gif';
      else if (url.startsWith('data:image/svg') || /\.svg(\?.*)?$/i.test(url)) ext = 'svg';
      else if (url.startsWith('data:image/webp') || /\.webp(\?.*)?$/i.test(url)) ext = 'webp';
      else if (url.startsWith('data:image/jpeg') || /\.(jpg|jpeg)(\?.*)?$/i.test(url)) ext = 'jpg';
      const filename = `${frameNode.data.title || 'frame'}_${node.id}_${i + 1}.${ext}`;
      ImageProcessor.download(node.data.resultImageUrl as string, filename);
      count++;
    }
    return { count };
  },

  cancelGeneration: (nodeId, explicitProjectId) => {
    const targetProjectId = explicitProjectId !== undefined
      ? explicitProjectId
      : (get().loadedProjectId ?? useProjectStore.getState().activeProject?.id ?? null);
    const task = takeGenerationTask(targetProjectId, nodeId);
    if (task) {
      task.controller.abort();
      syncGenerationCountState();
    }
    const current = get().nodes.find((item) => item.id === nodeId);
    const inForeground =
      isForegroundCanvasForProject(targetProjectId, nodeId) ||
      (explicitProjectId === undefined && Boolean(current));

    if (inForeground && current?.data?.status === 'generating') {
      const fallbackStatus = resolveNonGeneratingFallbackStatus(current, task?.previousStatus);
      get().updateNodeData(nodeId, {
        status: fallbackStatus,
        progress: undefined,
        statusText: undefined,
        error: task?.previousError ?? (fallbackStatus === 'error' ? current.data.error : undefined),
      });
      return true;
    }

    if (task) {
      if (targetProjectId) {
        void applyBackgroundProjectNodeUpdate(targetProjectId, nodeId, (bgNode, allNodes) => {
          if (bgNode.data?.status !== 'generating') return allNodes;
          const fallbackStatus = resolveNonGeneratingFallbackStatus(bgNode, task.previousStatus);
          return allNodes.map((n) =>
            n.id === nodeId
              ? {
                  ...n,
                  data: {
                    ...n.data,
                    status: fallbackStatus,
                    progress: undefined,
                    statusText: undefined,
                    error: task.previousError ?? (fallbackStatus === 'error' ? bgNode.data.error : undefined),
                  },
                }
              : n
          );
        });
      }
      return true;
    }

    return false;
  },

  batchCancelGeneration: (nodeIds) => {
    const state = get();
    const targetIds = nodeIds?.length
      ? nodeIds
      : state.nodes.filter((n) => n.data?.status === 'generating').map((n) => n.id);
    let count = 0;
    for (const nodeId of targetIds) {
      if (get().cancelGeneration(nodeId)) count += 1;
    }
    return count;
  },

  triggerGeneration: async (nodeId) => {
    const initialState = get();
    const node = initialState.nodes.find((n) => n.id === nodeId);
    const projectId = useProjectStore.getState().activeProject?.id ?? null;
    const taskKey = makeGenerationTaskKey(projectId, nodeId);
    if (!node || getGenerationTask(projectId, nodeId)) return;

    const resolvedInputs = resolveLiveNodeInputs(initialState.nodes, initialState.edges, node);
    const controller = new AbortController();
    registerGenerationTask({
      taskKey,
      projectId,
      nodeId,
      kind: 'image',
      controller,
      previousStatus: node.data.status,
      previousError: node.data.error,
      progress: 10,
      statusText: '正在解析构图与模型参数...',
    });
    syncGenerationCountState();

    const settings = useSettingsStore.getState();
    // Keep transient generation state in memory; persist once when the task finishes.
    get().updateNodeData(nodeId, {
      status: 'generating',
      progress: 10,
      statusText: '正在解析构图与模型参数...',
      error: undefined,
      params: {
        ...node.data.params,
        prompt: resolvedInputs.prompt,
        sourceImageUrl: resolvedInputs.sourceImageUrl,
        referenceImages: resolvedInputs.referenceImages,
      },
    }, false);

    try {
      const latestNode = get().nodes.find((n) => n.id === nodeId) || node;
      const engineMode = latestNode.data.params.engineMode || settings.engineMode;
      const route = engineMode === 'local' ? undefined : resolveModelRoute(settings, 'image', latestNode.data.params.model, latestNode.data.params.modelProviderId);
      const effectiveParams = {
        ...latestNode.data.params,
        prompt: resolvedInputs.prompt,
        model: route?.model || latestNode.data.params.model || settings.imageModel || settings.defaultModel || 'dall-e-3',
        sourceImageUrl: latestNode.data.annotationSourceImageUrl || resolvedInputs.sourceImageUrl,
        referenceImages: latestNode.data.annotationMaskDataUrl ? [] : resolvedInputs.referenceImages,
        maskDataUrl: latestNode.data.annotationMaskDataUrl || latestNode.data.params.maskDataUrl,
        annotationPreviewUrl: latestNode.data.annotationMaskDataUrl ? latestNode.data.annotationPreviewUrl : undefined,
      };
      const batchCount = Math.max(1, Math.min(4, Math.round(Number(effectiveParams.batchSize) || 1)));
      const providerConfig = {
        apiKey: route?.apiKey,
        baseUrl: route?.baseUrl,
        engineMode,
        localEngineType: settings.localEngineType,
        localEndpoint: settings.localEndpoint,
        comfyuiCheckpoint: node.data.params.comfyuiCheckpoint || settings.comfyuiCheckpoint,
        comfyuiSteps: node.data.params.comfyuiSteps || settings.comfyuiSteps,
        comfyuiCfg: node.data.params.comfyuiCfg || settings.comfyuiCfg,
        comfyuiSampler: node.data.params.comfyuiSampler || settings.comfyuiSampler,
        comfyuiScheduler: node.data.params.comfyuiScheduler || settings.comfyuiScheduler,
        modelCapabilities: effectiveParams.modelCapabilitiesOverride || route?.modelInfo?.imageCapabilities,
      };
      const generatedPrompt = effectiveParams.prompt || node.data.params.prompt;
      const commitGenerationOutcome = async (outcome: {
        durableImageUrl: string;
        effectiveRatio: AspectRatio;
        localPath?: string;
        batchImages?: BatchImageItem[];
        isSimulation?: boolean;
      }) => {
        const isForegroundNow = projectId === null || isForegroundCanvasForProject(projectId, nodeId);
        if (isForegroundNow) {
          const currentNode = get().nodes.find((n) => n.id === nodeId) || node;
          const patch = buildCompletedImageNodePatch(currentNode, {
            durableImageUrl: outcome.durableImageUrl,
            generatedPrompt,
            effectiveRatio: outcome.effectiveRatio,
            batchImages: outcome.batchImages,
            isSimulation: outcome.isSimulation,
          });
          get().updateNodeData(nodeId, patch);
          if (outcome.localPath) get().updateNodeData(nodeId, { localPath: outcome.localPath });
          set((state) => ({
            nodes: syncDownstreamConnectedNodes(state.nodes, state.edges, nodeId),
          }));

          const activeProject = useProjectStore.getState().activeProject;
          if (activeProject) {
            void useProjectStore.getState().updateAutomaticProjectThumbnail(activeProject.id, outcome.durableImageUrl);
          }
        } else if (projectId) {
          await applyBackgroundProjectNodeUpdate(projectId, nodeId, (bgNode, allNodes, allEdges) => {
            const patch = buildCompletedImageNodePatch(bgNode, {
              durableImageUrl: outcome.durableImageUrl,
              generatedPrompt,
              effectiveRatio: outcome.effectiveRatio,
              localPath: outcome.localPath,
              batchImages: outcome.batchImages,
              isSimulation: outcome.isSimulation,
            });
            const nextNodes = allNodes.map((n) =>
              n.id === nodeId ? { ...n, data: { ...n.data, ...patch } } : n
            );
            return syncDownstreamConnectedNodes(nextNodes, allEdges, nodeId);
          });
          void useProjectStore.getState().updateAutomaticProjectThumbnail(projectId, outcome.durableImageUrl);
        }
      };

      if (batchCount > 1) {
        const slotProgress = new Array<number>(batchCount).fill(10);
        let completedSlots = 0;

        const slotResults = await Promise.allSettled(
          Array.from({ length: batchCount }, async (_, slotIndex) => {
            const slotParams =
              effectiveParams.seed !== undefined
                ? { ...effectiveParams, seed: effectiveParams.seed + slotIndex }
                : { ...effectiveParams };
            const res = await AIService.generateImage(
              slotParams,
              providerConfig,
              (progress) => {
                if (controller.signal.aborted || !isCurrentGenerationTask(taskKey, controller)) return;
                slotProgress[slotIndex] = progress;
                const avg = Math.round(slotProgress.reduce((sum, val) => sum + val, 0) / batchCount);
                const statusText = `并发生成 ${batchCount} 张 (${completedSlots}/${batchCount} 完成, ${avg}%)...`;
                updateGenerationTaskProgress(taskKey, controller, avg, statusText);
                if (projectId === null || isForegroundCanvasForProject(projectId, nodeId)) {
                  get().updateNodeData(nodeId, { progress: avg, statusText }, false);
                }
              },
              controller.signal
            );
            if (controller.signal.aborted || !isCurrentGenerationTask(taskKey, controller)) {
              throw new DOMException('The operation was aborted', 'AbortError');
            }
            const saved = DesktopAdapter.isDesktop
              ? await NativeBackendBridge.saveImageToDisk({
                  dataUrlOrBase64: res.imageUrl,
                  projectId: projectId ?? undefined,
                  nodeId: `${nodeId}_b${slotIndex + 1}`,
                  format: (res.format as any) || 'png',
                })
              : null;
            if (controller.signal.aborted || !isCurrentGenerationTask(taskKey, controller)) {
              throw new DOMException('The operation was aborted', 'AbortError');
            }
            const durableUrl =
              saved?.url || (await ImageCacheService.cacheImage(`${nodeId}::b${slotIndex + 1}`, res.imageUrl));
            if (controller.signal.aborted || !isCurrentGenerationTask(taskKey, controller)) {
              throw new DOMException('The operation was aborted', 'AbortError');
            }
            completedSlots += 1;
            slotProgress[slotIndex] = 100;
            return {
              id: createEntityId(`batch-${slotIndex}`),
              imageUrl: durableUrl,
              prompt: generatedPrompt,
              createdAt: Date.now(),
              aspectRatio: res.effectiveRatio,
              localPath: saved?.absolutePath,
              isSimulation: res.isSimulation,
            } as BatchImageItem;
          })
        );

        if (controller.signal.aborted || !isCurrentGenerationTask(taskKey, controller)) return;

        const succeededItems: BatchImageItem[] = [];
        let firstError: unknown = null;
        for (const entry of slotResults) {
          if (entry.status === 'fulfilled') {
            succeededItems.push(entry.value);
          } else if (!firstError && entry.reason?.name !== 'AbortError') {
            firstError = entry.reason;
          }
        }
        if (succeededItems.length === 0) {
          throw firstError || new Error('多图并发生成失败');
        }

        const primaryItem = succeededItems[0];
        await commitGenerationOutcome({
          durableImageUrl: primaryItem.imageUrl,
          effectiveRatio: primaryItem.aspectRatio || node.data.params.aspectRatio,
          localPath: primaryItem.localPath,
          batchImages: succeededItems,
          isSimulation: primaryItem.isSimulation,
        });
        return;
      }

      const result = await AIService.generateImage(
        effectiveParams,
        providerConfig,
        (progress, statusText) => {
          if (controller.signal.aborted || !isCurrentGenerationTask(taskKey, controller)) return;
          updateGenerationTaskProgress(taskKey, controller, progress, statusText);
          if (projectId === null || isForegroundCanvasForProject(projectId, nodeId)) {
            get().updateNodeData(nodeId, { progress, statusText }, false);
          }
        },
        controller.signal
      );
      if (controller.signal.aborted || !isCurrentGenerationTask(taskKey, controller)) return;

      const savedImage = DesktopAdapter.isDesktop ? await NativeBackendBridge.saveImageToDisk({
        dataUrlOrBase64: result.imageUrl,
        projectId: projectId ?? undefined,
        nodeId,
        format: (result.format as any) || 'png',
      }) : null;
      if (controller.signal.aborted || !isCurrentGenerationTask(taskKey, controller)) return;
      // Prefer the local file URL. Persisting another Base64 copy in IndexedDB
      // duplicates the already durable output and inflates renderer memory.
      const durableImageUrl = savedImage?.url || await ImageCacheService.cacheImage(nodeId, result.imageUrl);
      if (controller.signal.aborted || !isCurrentGenerationTask(taskKey, controller)) return;

      await commitGenerationOutcome({
        durableImageUrl,
        effectiveRatio: result.effectiveRatio,
        localPath: savedImage?.absolutePath,
        isSimulation: result.isSimulation,
      });
    } catch (err: any) {
      if (!controller.signal.aborted && err?.name !== 'AbortError' && isCurrentGenerationTask(taskKey, controller)) {
        const errorMessage = err?.message || '图像生成失败，请检查网络或配置';
        if (projectId === null || isForegroundCanvasForProject(projectId, nodeId)) {
          get().updateNodeData(nodeId, {
            status: 'error',
            progress: undefined,
            statusText: undefined,
            error: errorMessage,
          });
        } else if (projectId) {
          await applyBackgroundProjectNodeUpdate(projectId, nodeId, (_bgNode, allNodes) =>
            allNodes.map((n) =>
              n.id === nodeId
                ? {
                    ...n,
                    data: {
                      ...n.data,
                      status: 'error',
                      progress: undefined,
                      statusText: undefined,
                      error: errorMessage,
                    },
                  }
                : n
            )
          );
        }
      }
    } finally {
      if (deleteGenerationTaskIfMatch(taskKey, controller)) {
        syncGenerationCountState();
      }
      if (projectId === null || isForegroundCanvasForProject(projectId, nodeId)) {
        get().triggerAutoSave();
      }
    }
  },

  triggerTextGeneration: async (nodeId) => {
    const initialState = get();
    const node = initialState.nodes.find((n) => n.id === nodeId);
    if (!node || node.type !== 'textNode') return;

    const projectId = useProjectStore.getState().activeProject?.id ?? null;
    const taskKey = makeGenerationTaskKey(projectId, nodeId);
    if (getGenerationTask(projectId, nodeId)) return;

    const liveData = node.data as any;
    const instruction = String(liveData.prompt || '').trim();
    const liveInputs: string[] = Array.isArray(liveData.inputImages) && liveData.inputImages.length > 0
      ? liveData.inputImages.map((item: any) => item.imageUrl).filter(Boolean)
      : (liveData.inputImageUrl ? [liveData.inputImageUrl] : []);

    if (!liveInputs.length) {
      if (!instruction) return;
      get().updateNodeData(nodeId, {
        status: 'success',
        statusText: undefined,
        error: undefined,
        extractedPrompt: instruction,
        hasRun: true,
      });
      return;
    }

    const controller = new AbortController();
    registerGenerationTask({
      taskKey,
      projectId,
      nodeId,
      kind: 'text',
      controller,
      previousStatus: node.data.status || 'idle',
      previousError: node.data.error,
      progress: 20,
      statusText: '正在根据参考图反推提示词…',
    });
    syncGenerationCountState();

    get().updateNodeData(nodeId, {
      status: 'generating',
      statusText: '正在根据参考图反推提示词…',
      error: undefined,
    }, false);

    try {
      const settings = useSettingsStore.getState();
      const route = resolveModelRoute(settings, 'text', liveData.model || settings.textModel, liveData.modelProviderId);
      const imageInputArg = liveInputs.length === 1 ? liveInputs[0] : liveInputs;
      const result = await AIService.reversePromptFromImage(imageInputArg, {
        apiKey: route.apiKey,
        baseUrl: route.baseUrl,
        model: route.model,
        protocol: route.protocol,
        instruction: instruction || TEXT_REVERSE_DEFAULT_PROMPT,
        signal: controller.signal,
      });
      if (controller.signal.aborted || !isCurrentGenerationTask(taskKey, controller)) return;

      const patch = {
        status: 'success' as const,
        statusText: undefined,
        error: undefined,
        extractedPrompt: result.prompt,
        extractedPromptZh: result.promptZh || '',
        analysis: result.analysis,
        hasRun: true,
      };
      if (projectId === null || isForegroundCanvasForProject(projectId, nodeId)) {
        get().updateNodeData(nodeId, patch);
      } else if (projectId) {
        await applyBackgroundProjectNodeUpdate(projectId, nodeId, (_bgNode, allNodes) =>
          allNodes.map((n) => (n.id === nodeId ? { ...n, data: { ...n.data, ...patch } } : n))
        );
      }
    } catch (err: any) {
      if (!controller.signal.aborted && err?.name !== 'AbortError' && isCurrentGenerationTask(taskKey, controller)) {
        const errorMessage = `反推失败: ${err?.message || err}`;
        const patch = {
          status: 'error' as const,
          statusText: undefined,
          error: errorMessage,
          hasRun: true,
        };
        if (projectId === null || isForegroundCanvasForProject(projectId, nodeId)) {
          get().updateNodeData(nodeId, patch);
        } else if (projectId) {
          await applyBackgroundProjectNodeUpdate(projectId, nodeId, (_bgNode, allNodes) =>
            allNodes.map((n) => (n.id === nodeId ? { ...n, data: { ...n.data, ...patch } } : n))
          );
        }
      }
    } finally {
      if (deleteGenerationTaskIfMatch(taskKey, controller)) {
        syncGenerationCountState();
      }
      if (projectId === null || isForegroundCanvasForProject(projectId, nodeId)) {
        get().triggerAutoSave();
      }
    }
  },

  switchNodeVariation: (nodeId: string, index: number) => {
    const node = get().nodes.find((n) => n.id === nodeId);
    if (!node || !node.data.variations || !node.data.variations[index]) return;

    const targetVar = node.data.variations[index];
    get().updateNodeData(nodeId, {
      resultImageUrl: targetVar.imageUrl,
      resultPrompt: targetVar.prompt || node.data.resultPrompt || node.data.params.prompt,
      activeVariationIndex: index,
      isSimulation: Boolean(targetVar.isSimulation),
    });
    set((state) => ({
      nodes: syncDownstreamConnectedNodes(state.nodes, state.edges, nodeId),
    }));
    get().triggerAutoSave();
  },

  toggleBatchExpanded: (nodeId: string, expanded?: boolean) => {
    const node = get().nodes.find((n) => n.id === nodeId);
    if (!node || !Array.isArray(node.data?.batchImages) || node.data.batchImages.length < 2) return;
    const nextExpanded = expanded !== undefined ? expanded : !Boolean(node.data.isBatchExpanded);
    get().updateNodeData(nodeId, { isBatchExpanded: nextExpanded });
  },

  selectBatchImage: (nodeId: string, index: number) => {
    const node = get().nodes.find((n) => n.id === nodeId);
    const batch = node?.data?.batchImages as BatchImageItem[] | undefined;
    if (!node || !batch || !batch[index]) return;
    const picked = batch[index];
    get().updateNodeData(nodeId, {
      activeBatchIndex: index,
      resultImageUrl: picked.imageUrl,
      resultPrompt: picked.prompt || node.data.resultPrompt || node.data.params?.prompt,
      localPath: picked.localPath,
      isSimulation: Boolean(picked.isSimulation),
    });
    set((state) => ({
      nodes: syncDownstreamConnectedNodes(state.nodes, state.edges, nodeId),
    }));
    get().triggerAutoSave();
  },

  extractBatchImageToNode: (sourceNodeId: string, batchIndex: number, position: { x: number; y: number }) => {
    const sourceNode = get().nodes.find((n) => n.id === sourceNodeId);
    const batch = sourceNode?.data?.batchImages as BatchImageItem[] | undefined;
    const item = batch?.[batchIndex];
    if (!sourceNode || !item) return null;

    const promptText = item.prompt || sourceNode.data.resultPrompt || sourceNode.data.params?.prompt || '';
    const newId = get().addNode({
      x: position.x,
      y: position.y,
      prompt: promptText,
      resultImageUrl: item.imageUrl,
      resultPrompt: promptText,
      aspectRatio: item.aspectRatio || sourceNode.data.params?.aspectRatio || '1:1',
    });

    get().updateNodeParams(newId, {
      model: sourceNode.data.params?.model,
      modelProviderId: sourceNode.data.params?.modelProviderId,
      modelCapabilitiesOverride: sourceNode.data.params?.modelCapabilitiesOverride,
      quality: sourceNode.data.params?.quality,
      resolution: sourceNode.data.params?.resolution,
      outputFormat: sourceNode.data.params?.outputFormat,
      batchSize: 1,
    });
    if (item.localPath) {
      get().updateNodeData(newId, { localPath: item.localPath });
    }
    if (item.isSimulation) get().updateNodeData(newId, { isSimulation: true });
    get().setSelectedNodeId(newId);
    return newId;
  },

  toggleNodeFavorite: (nodeId: string) => {
    const node = get().nodes.find((n) => n.id === nodeId);
    if (!node) return;
    const current = Boolean(node.data.isFavorite);
    get().updateNodeData(nodeId, {
      isFavorite: !current,
    });
    get().triggerAutoSave();
  },

  setNodeWinner: (nodeId: string, isWinner: boolean) => {
    const node = get().nodes.find((n) => n.id === nodeId);
    if (!node) return;
    get().updateNodeData(nodeId, {
      isWinner,
      isFavorite: isWinner ? true : node.data.isFavorite,
    });
    get().triggerAutoSave();
  },

  branchFromVariation: (nodeId: string, variationIndex: number) => {
    const node = get().nodes.find((n) => n.id === nodeId);
    if (!node || !node.data.variations || !node.data.variations[variationIndex]) return null;

    const targetVar = node.data.variations[variationIndex];
    const newX = node.position.x + (node.data.width || 420) + 120;
    const newY = node.position.y + 60;

    const childId = get().addNode({
      x: newX,
      y: newY,
      prompt: targetVar.prompt,
      parentId: nodeId,
      sourceImageUrl: targetVar.imageUrl,
      resultImageUrl: targetVar.imageUrl,
      resultPrompt: targetVar.prompt,
    });
    if (targetVar.isSimulation) get().updateNodeData(childId, { isSimulation: true });

    return childId;
  },

  expandPromptMatrix: (sourceNodeId: string, options = {}) => {
    const state = get();
    const sourceNode = state.nodes.find((n) => n.id === sourceNodeId);
    if (!sourceNode) return { createdNodeIds: [] };

    const promptText = sourceNode.data.params?.prompt || '';
    let permutations = options.permutations;
    if (!permutations || permutations.length === 0) {
      const parseRes = PromptMatrixService.parse(promptText);
      if (!parseRes.hasMatrix || parseRes.permutations.length <= 1) {
        return { createdNodeIds: [] };
      }
      permutations = parseRes.permutations;
    }

    get().takeSnapshot();
    const settings = useSettingsStore.getState();

    const nodeWidth = (sourceNode.data.width as number) || 420;
    const nodeHeight = (sourceNode.data.height as number) || 490;
    const columns = options.columns || (permutations.length <= 2 ? 1 : permutations.length <= 6 ? 2 : 3);

    const positions = PromptMatrixService.computeLayoutPositions(
      sourceNode.position,
      permutations.length,
      {
        columns,
        nodeWidth,
        nodeHeight,
        gapX: 60,
        gapY: 50,
        startXOffset: nodeWidth + 120,
      }
    );

    const createdNodeIds: string[] = [];
    const newChildNodes: Node<CanvasNodeData>[] = [];
    const newEdges: Edge[] = [];

    const sourceImage =
      sourceNode.data.resultImageUrl ||
      (sourceNode.data.params?.sourceImageUrl as string) ||
      undefined;

    permutations.forEach((perm, idx) => {
      const childId = createEntityId('node-' + idx);
      createdNodeIds.push(childId);

      const pos = positions[idx] || {
        x: sourceNode.position.x + nodeWidth + 120 + (idx % columns) * (nodeWidth + 60),
        y: sourceNode.position.y + Math.floor(idx / columns) * (nodeHeight + 50),
      };

      newChildNodes.push({
        id: childId,
        type: 'imageNode',
        position: pos,
        data: {
          title: nextNodeTitle([...state.nodes, ...newChildNodes], '图片节点'),
          status: 'idle',
          progress: 0,
          aspectRatio: sourceNode.data.aspectRatio,
          width: nodeWidth,
          height: nodeHeight,
          createdAt: Date.now() + idx,
          parentId: sourceNodeId,
          params: {
            ...sourceNode.data.params,
            prompt: perm.prompt,
            sourceImageUrl: sourceImage,
          },
          sourceImageUrl: sourceImage,
        },
      });

      newEdges.push({
        id: `edge-${sourceNodeId}-${childId}`,
        source: sourceNodeId,
        target: childId,
        type: settings.canvasEdgeType || 'smoothstep',
        animated: settings.canvasEdgeAnimated ?? true,
        style: { stroke: 'var(--color-edge)', strokeWidth: 2 },
      });
    });

    let frameId: string | null = null;
    let finalNodes = [...state.nodes, ...newChildNodes];

    if (options.autoGroupIntoFrame && newChildNodes.length > 0) {
      const minX = Math.min(...newChildNodes.map((n) => n.position.x));
      const minY = Math.min(...newChildNodes.map((n) => n.position.y));
      const maxX = Math.max(...newChildNodes.map((n) => n.position.x + nodeWidth));
      const maxY = Math.max(...newChildNodes.map((n) => n.position.y + nodeHeight));

      const frameX = minX - 40;
      const frameY = minY - 60;
      const frameW = Math.max(360, maxX - minX + 80);
      const frameH = Math.max(260, maxY - minY + 100);

      frameId = createEntityId('frame');
      const frameNode: Node<any> = {
        id: frameId,
        type: 'groupFrameNode',
        position: { x: frameX, y: frameY },
        style: { width: frameW, height: frameH, zIndex: -1 },
        selected: false,
        data: {
          title: `提示词矩阵 (${newChildNodes.length} 变体)`,
          color: options.frameTheme || 'cyan',
          width: frameW,
          height: frameH,
          isCollapsed: false,
          childNodeIds: createdNodeIds,
          createdAt: Date.now(),
        },
      };

      const childSet = new Set(createdNodeIds);
      finalNodes = [
        frameNode,
        ...finalNodes.map((n) => (childSet.has(n.id) ? { ...n, data: { ...n.data, frameId } } : n)),
      ];
    }

    set({
      nodes: finalNodes,
      edges: [...state.edges, ...newEdges],
      selectedNodeIds: createdNodeIds,
      selectedNodeId: createdNodeIds[0] || null,
    });

    get().triggerAutoSave();

    if (options.autoGenerate && createdNodeIds.length > 0) {
      createdNodeIds.forEach((nid) => {
        get().triggerGeneration(nid);
      });
    }

    return { createdNodeIds, frameId };
  },

  removeReferenceImage: (targetNodeId, refId) => {
    get().takeSnapshot();
    const node = get().nodes.find((n) => n.id === targetNodeId);
    if (!node || !node.data.params?.referenceImages) return;

    let removedSourceNodeId = '';
    const nextRefs = (node.data.params.referenceImages as ReferenceImageItem[]).filter((r) => {
      if (r.id === refId || r.sourceNodeId === refId) {
        removedSourceNodeId = r.sourceNodeId;
        return false;
      }
      return true;
    });

    const nextEdges = get().edges.filter(
      (e) => !(e.source === removedSourceNodeId && e.target === targetNodeId)
    );

    const firstRef = nextRefs[0];
    get().updateNodeData(targetNodeId, {
      parentId: firstRef?.sourceNodeId || undefined,
      params: {
        ...node.data.params,
        sourceImageUrl: firstRef?.imageUrl || undefined,
        referenceImages: nextRefs.map((ref, index) => ({ ...ref, order: index + 1 })),
      },
    });

    set({ edges: nextEdges });
    get().triggerAutoSave();
  },

  reorderReferenceImages: (targetNodeId, fromIndex, toIndex) => {
    const node = get().nodes.find((n) => n.id === targetNodeId);
    const rawRefs = node?.data?.params?.referenceImages as ReferenceImageItem[] | undefined;
    if (!node || !Array.isArray(rawRefs) || rawRefs.length < 2) return;

    const ordered = [...rawRefs]
      .map((ref, index) => ({ ref: { ...ref }, index }))
      .sort((a, b) => (a.ref.order ?? a.index + 1) - (b.ref.order ?? b.index + 1))
      .map((item) => item.ref);

    if (fromIndex < 0 || fromIndex >= ordered.length || toIndex < 0 || toIndex >= ordered.length || fromIndex === toIndex) {
      return;
    }

    get().takeSnapshot();
    const [moved] = ordered.splice(fromIndex, 1);
    ordered.splice(toIndex, 0, moved);
    const normalized = ordered.map((ref, index) => ({ ...ref, order: index + 1 }));
    const firstRef = normalized[0];

    get().updateNodeData(targetNodeId, {
      parentId: firstRef?.sourceNodeId || node.data.parentId,
      params: {
        ...node.data.params,
        sourceImageUrl: firstRef?.imageUrl || node.data.params.sourceImageUrl,
        referenceImages: normalized,
      },
    });
    get().triggerAutoSave();
  },

  removeTextInputImage: (targetNodeId, refId) => {
    get().takeSnapshot();
    const node = get().nodes.find((n) => n.id === targetNodeId);
    if (!node || node.type !== 'textNode') return;

    const currentInputs: Array<{ id: string; sourceNodeId: string; imageUrl: string; title?: string }> = Array.isArray((node.data as any)?.inputImages)
      ? [...(node.data as any).inputImages]
      : ((node.data as any)?.inputImageUrl
        ? [{ id: `ref_${(node.data as any).parentId || 'upstream'}`, sourceNodeId: (node.data as any).parentId || '', imageUrl: (node.data as any).inputImageUrl, title: '上游图片' }]
        : []);

    let removedSourceNodeId = '';
    const nextInputs = currentInputs.filter((item) => {
      if (item.id === refId || item.sourceNodeId === refId) {
        removedSourceNodeId = item.sourceNodeId;
        return false;
      }
      return true;
    });

    const nextEdges = get().edges.filter(
      (e) => !(removedSourceNodeId && e.source === removedSourceNodeId && e.target === targetNodeId)
    );

    const first = nextInputs[0];
    get().updateNodeData(targetNodeId, {
      parentId: first?.sourceNodeId || undefined,
      inputImageUrl: first?.imageUrl || undefined,
      inputImages: nextInputs,
    });

    set({ edges: nextEdges });
    get().triggerAutoSave();
  },

  triggerUpscale: async (sourceNodeId: string, scale: 2 | 4 = 2) => {
    const state = get();
    const sourceNode = state.nodes.find((n) => n.id === sourceNodeId);
    if (!sourceNode || !sourceNode.data.resultImageUrl) return null;

    const newX = sourceNode.position.x + (sourceNode.data.width || 420) + 120;
    const newY = sourceNode.position.y;

    const childId = get().addNode({
      x: newX,
      y: newY,
      prompt: `[${scale}x 超分辨率放大] ${sourceNode.data.params.prompt || '超清细节增强'}`,
      parentId: sourceNodeId,
      sourceImageUrl: sourceNode.data.resultImageUrl,
    });

    get().updateNodeData(childId, {
      status: 'generating',
      progress: 25,
      error: undefined,
    });

    try {
      get().updateNodeData(childId, { progress: 65 });
      const upscaled = await ImageProcessor.upscaleImage(sourceNode.data.resultImageUrl, scale);

      get().updateNodeData(childId, {
        status: 'success',
        progress: 100,
        resultImageUrl: upscaled.dataUrl,
        originalImageUrl: sourceNode.data.resultImageUrl,
        completedAt: Date.now(),
      });
      return childId;
    } catch (err: any) {
      console.error('Upscale failed:', err);
      get().updateNodeData(childId, {
        status: 'error',
        error: `超分辨率放大失败: ${err?.message || err}`,
      });
      return null;
    }
  },

  triggerOutpaint: async (sourceNodeId, direction = 'right', prompt = '') => {
    const childId = get().outpaintFromNode(sourceNodeId);
    if (!childId) return null;
    get().updateNodeParams(childId, {
      outpaintDirection: direction === 'top' ? 'up' : direction === 'bottom' ? 'down' : direction,
      ...(prompt.trim() ? { prompt } : {}),
    });
    void get().triggerGeneration(childId);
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

    // 1. If node already has a local physical path on disk, reveal it directly
    if (node.data.localPath) {
      return await DesktopAdapter.revealInExplorer(node.data.localPath);
    }

    // 2. If node has resultImageUrl, save to disk first then reveal
    if (node.data.resultImageUrl) {
      try {
        const saved = await NativeBackendBridge.saveImageToDisk({
          dataUrlOrBase64: node.data.resultImageUrl,
          nodeId,
        });
        if (saved?.absolutePath) {
          get().updateNodeData(nodeId, { localPath: saved.absolutePath });
          return await DesktopAdapter.revealInExplorer(saved.absolutePath);
        }
      } catch {
        // fallback
      }
    }

    const settings = useSettingsStore.getState();
    const virtualPath = `${settings.saveDirectory}\\gen_${node.id}.png`;
    return await DesktopAdapter.revealInExplorer(virtualPath);
  },

  deleteNode: (nodeId) => {
    get().cancelGeneration(nodeId);
    get().takeSnapshot();
    set((state) => ({
      nodes: pruneRemovedNodeReferences(
        state.nodes.filter((n) => n.id !== nodeId),
        new Set([nodeId])
      ),
      edges: state.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
      selectedNodeId: state.selectedNodeId === nodeId ? null : state.selectedNodeId,
    }));
    get().triggerAutoSave();
  },

  flushAutoSave: async (expectedProjectId) => {
    if (viewportSaveDebounceTimer || pendingViewportSave) {
      if (viewportSaveDebounceTimer) {
        clearTimeout(viewportSaveDebounceTimer);
        viewportSaveDebounceTimer = null;
      }
      const pendingVp = pendingViewportSave;
      pendingViewportSave = null;
      if (pendingVp && (expectedProjectId === undefined || expectedProjectId === pendingVp.projectId)) {
        const updatedAt = Date.now();
        try {
          await db.projects.update(pendingVp.projectId, { viewport: pendingVp.viewport, updatedAt });
          if (db.projectCards) {
            await db.projectCards.update(pendingVp.projectId, { viewport: pendingVp.viewport, updatedAt });
          }
          if (DesktopAdapter.isDesktop) {
            void NativeBackendBridge.updateSqliteViewport(pendingVp.projectId, pendingVp.viewport, updatedAt);
          }
        } catch (error) {
          console.warn('Viewport flush save failed:', error);
        }
      }
    }

    if (!saveDebounceTimer) return;
    clearTimeout(saveDebounceTimer);
    saveDebounceTimer = null;
    const targetProjectId = pendingSaveProjectId;
    pendingSaveProjectId = null;

    if (!targetProjectId) return;
    if (expectedProjectId !== undefined && expectedProjectId !== targetProjectId) return;

    const activeProject = useProjectStore.getState().activeProject;
    if (!activeProject || activeProject.id !== targetProjectId) return;

    const state = get();
    if (state.loadedProjectId !== null && state.loadedProjectId !== activeProject.id) return;
    if (state.nodes.some((node) => ImageCacheService.hasInlineImageData(node.data)) || activeProject.thumbnailUrl?.startsWith('data:image/')) {
      set({ isSaving: false, saveStatusText: '图片仍未安全存储，已暂停工程同步' });
      return;
    }

    try {
      const saved = await persistProjectSnapshotToStorage(
        activeProject.id,
        state.nodes,
        state.edges,
        state.viewport
      );
      if (saved) {
        set({ isSaving: false, saveStatusText: '已保存到本地' });
      }
    } catch (error) {
      console.error('Auto save error:', error);
      set({ isSaving: false, saveStatusText: '本地保存异常' });
    }
  },

  triggerAutoSave: () => {
    if (saveDebounceTimer) clearTimeout(saveDebounceTimer);

    const scheduledProjectId = useProjectStore.getState().activeProject?.id ?? null;
    pendingSaveProjectId = scheduledProjectId;
    if (!get().isSaving) set({ isSaving: true, saveStatusText: '正在同步...' });

    saveDebounceTimer = setTimeout(async () => {
      saveDebounceTimer = null;
      const targetProjectId = pendingSaveProjectId;
      pendingSaveProjectId = null;

      const activeProject = useProjectStore.getState().activeProject;
      if (!activeProject || (targetProjectId && activeProject.id !== targetProjectId)) return;

      const state = get();
      if (state.loadedProjectId !== null && state.loadedProjectId !== activeProject.id) return;
      if (state.nodes.some((node) => ImageCacheService.hasInlineImageData(node.data)) || activeProject.thumbnailUrl?.startsWith('data:image/')) {
        set({ isSaving: false, saveStatusText: '图片仍未安全存储，已暂停工程同步' });
        return;
      }
      try {
        await persistProjectSnapshotToStorage(
          activeProject.id,
          state.nodes,
          state.edges,
          state.viewport
        );
        set({ isSaving: false, saveStatusText: '已保存到本地' });
      } catch (error) {
        console.error('Auto save error:', error);
        set({ isSaving: false, saveStatusText: '本地保存异常' });
      }
    }, 650);
  },
}));

registerCanvasFlushHandler((expectedProjectId) =>
  useCanvasStore.getState().flushAutoSave(expectedProjectId)
);
registerCanvasCloseHandler(() => {
  useCanvasStore.setState({ loadedProjectId: null });
});

// Keep exported symbol references reachable for explicit lifecycle callers.
export { cancelAllGenerationTasks, cancelGenerationTasksForProject };
