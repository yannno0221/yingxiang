import { useCanvasStore } from '../store/canvasStore';
import { useProjectStore } from '../store/projectStore';
import { useSettingsStore } from '../store/settingsStore';
import { useAgentStore } from '../store/agentStore';
import { db } from '../db';
import { AIService } from './api';
import { ImageCacheService } from './imageCache';
import { NativeBackendBridge } from './nativeBackendBridge';
import { DesktopAdapter } from './desktopAdapter';
import { PromptMatrixService } from './promptMatrix';
import { enabledModelChoices } from './modelProviders';
import type {
  AgentProtocol,
  AspectRatio,
  CanvasEdgeType,
  CanvasSketchStroke,
  FrameLayoutMode,
  FrameThemeColor,
  ModelCategory,
  ModelProvider,
  MotionCameraType,
  Quality,
  ImageResolution,
  StickyNoteColor,
  WorkflowMacro,
} from '../types';

function summarizeImageRef(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value) return undefined;
  if (value.startsWith('data:image/')) {
    return `[inline-data-uri ${Math.round(value.length / 1024)}KB]`;
  }
  return value;
}

function summarizeNode(node: any, includePrompts = true, includeParams = true) {
  const data = node.data || {};
  const params = data.params || {};
  const base: Record<string, unknown> = {
    id: node.id,
    type: node.type || 'imageNode',
    title: data.title || '',
    position: node.position,
    width: data.width,
    height: data.height,
    status: data.status || 'idle',
    frameId: data.frameId || undefined,
    parentId: data.parentId || undefined,
    isFavorite: Boolean(data.isFavorite) || undefined,
    isWinner: Boolean(data.isWinner) || undefined,
  };

  if (node.type === 'stickyNote') {
    base.color = data.color;
    if (includePrompts) base.content = data.content || '';
  } else if (node.type === 'textNode') {
    if (includePrompts) {
      base.prompt = data.prompt || '';
      base.extractedPrompt = data.extractedPrompt || '';
      base.extractedPromptZh = data.extractedPromptZh || '';
      base.analysis = data.analysis || '';
    }
    base.hasRun = Boolean(data.hasRun);
  } else if (node.type === 'sketchNode') {
    base.backgroundColor = data.backgroundColor;
    base.strokesCount = Array.isArray(data.strokes) ? data.strokes.length : 0;
  } else if (node.type === 'compareNode') {
    base.nodeAId = data.nodeAId;
    base.nodeBId = data.nodeBId;
    base.mode = data.mode;
  } else if (node.type === 'groupFrame') {
    base.color = data.color;
    base.isCollapsed = Boolean(data.isCollapsed);
    base.layoutMode = data.layoutMode;
    base.description = data.description;
    base.childNodeIds = Array.isArray(data.childNodeIds) ? data.childNodeIds : [];
  } else {
    base.aspectRatio = params.aspectRatio || 'auto';
    base.model = params.model || '';
    base.localPath = data.localPath || undefined;
    base.resultImage = summarizeImageRef(data.resultImageUrl);
    base.hasResult = Boolean(data.resultImageUrl);
    base.mediaType = data.mediaType || 'image';
    if (data.resultVideoUrl) base.resultVideoUrl = data.resultVideoUrl;
    if (Array.isArray(data.variations) && data.variations.length > 0) {
      base.variationsCount = data.variations.length;
      base.activeVariationIndex = data.activeVariationIndex ?? data.variations.length - 1;
    }
    if (Array.isArray(data.batchImages) && data.batchImages.length > 0) {
      base.batchImagesCount = data.batchImages.length;
      base.activeBatchIndex = data.activeBatchIndex ?? 0;
      base.isBatchExpanded = Boolean(data.isBatchExpanded);
    }
    if (includePrompts) {
      base.prompt = params.prompt || '';
      if (params.negativePrompt) base.negativePrompt = params.negativePrompt;
    }
    if (includeParams) {
      base.params = {
        ...params,
        sourceImageUrl: summarizeImageRef(params.sourceImageUrl),
        maskDataUrl: summarizeImageRef(params.maskDataUrl),
        referenceImages: Array.isArray(params.referenceImages)
          ? params.referenceImages.map((ref: any) => ({
              ...ref,
              imageUrl: summarizeImageRef(ref.imageUrl),
            }))
          : undefined,
      };
    }
    if (data.error) {
      base.error = data.error;
    }
  }
  return base;
}

function ensureActiveCanvas() {
  const projectState = useProjectStore.getState();
  if (!projectState.activeProjectId) {
    throw new Error(
      '当前位于工程大厅，尚未打开任何画布。你可以先调用 app_projects(action="create"|"open") 或 canvas_open_project 打开工程。'
    );
  }
  return { projectState, canvasState: useCanvasStore.getState() };
}

function resolveTargetNodeIds(args: Record<string, any>, fallbackToSelection = true): string[] {
  const canvas = useCanvasStore.getState();
  if (Array.isArray(args.nodeIds) && args.nodeIds.length > 0) {
    return args.nodeIds.map((id: unknown) => String(id).trim()).filter(Boolean);
  }
  if (typeof args.nodeId === 'string' && args.nodeId.trim()) {
    return [args.nodeId.trim()];
  }
  if (fallbackToSelection) {
    if (canvas.selectedNodeIds.length > 0) return canvas.selectedNodeIds;
    if (canvas.selectedNodeId) return [canvas.selectedNodeId];
  }
  return [];
}

async function handleProjectTools(toolName: string, args: Record<string, any>) {
  const projectStore = useProjectStore.getState();
  if (projectStore.projects.length === 0) {
    await projectStore.loadProjects();
  }

  if (toolName === 'canvas_list_projects') {
    const latest = useProjectStore.getState();
    return {
      activeProjectId: latest.activeProjectId,
      openProjectIds: latest.openProjectIds,
      projects: latest.projects.map((p) => ({
        id: p.id,
        name: p.name,
        description: p.description,
        nodeCount: p.nodeCount,
        updatedAt: p.updatedAt,
        isActive: p.id === latest.activeProjectId,
      })),
    };
  }

  if (toolName === 'canvas_open_project') {
    const projectId = String(args.projectId || '').trim();
    if (!projectId) throw new Error('缺少必需参数 projectId');
    const target = useProjectStore.getState().projects.find((p) => p.id === projectId);
    if (!target) throw new Error(`未找到 ID 为 "${projectId}" 的画布工程`);
    await useProjectStore.getState().openProject(projectId);
    const canvas = useCanvasStore.getState();
    return {
      success: true,
      projectId: target.id,
      name: target.name,
      nodesCount: canvas.nodes.length,
      edgesCount: canvas.edges.length,
    };
  }

  // app_projects
  const action = String(args.action || '');
  const latestStore = useProjectStore.getState();
  const targetId = String(args.projectId || latestStore.activeProjectId || '').trim();

  switch (action) {
    case 'list': {
      return {
        activeProjectId: latestStore.activeProjectId,
        openProjectIds: latestStore.openProjectIds,
        projects: latestStore.projects,
      };
    }
    case 'create': {
      const name = String(args.name || '').trim() || `AI 工程 ${latestStore.projects.length + 1}`;
      const newId = await latestStore.createProject(name, typeof args.description === 'string' ? args.description : undefined);
      await useProjectStore.getState().openProject(newId);
      const canvas = useCanvasStore.getState();
      return { success: true, projectId: newId, name, nodesCount: canvas.nodes.length };
    }
    case 'open': {
      if (!targetId) throw new Error('缺少必需参数 projectId');
      await latestStore.openProject(targetId);
      const canvas = useCanvasStore.getState();
      return { success: true, projectId: targetId, nodesCount: canvas.nodes.length, edgesCount: canvas.edges.length };
    }
    case 'close_tab': {
      if (!targetId) throw new Error('缺少必需参数 projectId');
      await latestStore.closeProjectTab(targetId);
      return { success: true, closedProjectId: targetId, activeProjectId: useProjectStore.getState().activeProjectId };
    }
    case 'close_to_dashboard': {
      await useCanvasStore.getState().flushAutoSave();
      latestStore.closeProject();
      return { success: true, activeProjectId: null };
    }
    case 'rename': {
      if (!targetId) throw new Error('缺少必需参数 projectId');
      const newName = String(args.name || '').trim();
      if (!newName) throw new Error('缺少必需参数 name');
      await latestStore.renameProject(targetId, newName, typeof args.description === 'string' ? args.description : undefined);
      return { success: true, projectId: targetId, name: newName };
    }
    case 'clone': {
      if (!targetId) throw new Error('缺少必需参数 projectId');
      const clonedId = await latestStore.cloneProject(targetId);
      return { success: Boolean(clonedId), sourceProjectId: targetId, clonedProjectId: clonedId };
    }
    case 'delete': {
      if (!targetId) throw new Error('缺少必需参数 projectId');
      await latestStore.deleteProject(targetId);
      return { success: true, deletedProjectId: targetId };
    }
    case 'update_meta': {
      if (!targetId) throw new Error('缺少必需参数 projectId');
      const patch: Record<string, any> = {};
      if (typeof args.name === 'string') patch.name = args.name;
      if (typeof args.description === 'string') patch.description = args.description;
      await latestStore.updateProjectMeta(targetId, patch);
      return { success: true, projectId: targetId };
    }
    case 'export_json': {
      ensureActiveCanvas();
      const jsonStr = await useCanvasStore.getState().exportProjectAsJson();
      return { success: true, json: jsonStr };
    }
    case 'import_json': {
      const jsonData = String(args.jsonData || '');
      if (!jsonData.trim()) throw new Error('缺少必需参数 jsonData');
      ensureActiveCanvas();
      return await useCanvasStore.getState().importProjectFromJson(jsonData);
    }
    default:
      throw new Error(`不支持的工程操作: ${action}`);
  }
}

async function handleCanvasStateAndViewportTools(toolName: string, args: Record<string, any>) {
  if (toolName === 'canvas_get_state') {
    const projectState = useProjectStore.getState();
    if (projectState.projects.length === 0) {
      await projectState.loadProjects();
    }
    const latestProjectState = useProjectStore.getState();
    if (!latestProjectState.activeProjectId) {
      return {
        inDashboard: true,
        activeProjectId: null,
        message: '当前处于工程大厅（尚未打开画布）。可调用 app_projects(action="create"|"open") 新建或打开以下工程之一。',
        projects: latestProjectState.projects.map((p) => ({
          id: p.id,
          name: p.name,
          nodeCount: p.nodeCount,
          updatedAt: p.updatedAt,
        })),
      };
    }

    const canvasState = useCanvasStore.getState();
    const includePrompts = args.includePrompts !== false;
    const includeParams = args.includeParams !== false;
    return {
      inDashboard: false,
      project: {
        id: latestProjectState.activeProjectId,
        name: latestProjectState.activeProject?.name || '',
        openProjectIds: latestProjectState.openProjectIds,
      },
      viewport: canvasState.viewport,
      selectedNodeId: canvasState.selectedNodeId,
      selectedNodeIds: canvasState.selectedNodeIds,
      canUndo: canvasState.canUndo,
      canRedo: canvasState.canRedo,
      nodesCount: canvasState.nodes.length,
      edgesCount: canvasState.edges.length,
      nodes: canvasState.nodes.map((node) => summarizeNode(node, includePrompts, includeParams)),
      edges: canvasState.edges.map((edge) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        type: edge.type,
        animated: Boolean(edge.animated),
      })),
    };
  }

  if (toolName === 'canvas_get_image_asset') {
    const { canvasState } = ensureActiveCanvas();
    const nodeId = String(args.nodeId || '').trim();
    if (!nodeId) throw new Error('缺少必需参数 nodeId');
    const node = canvasState.nodes.find((n) => n.id === nodeId);
    if (!node) throw new Error(`未找到节点 "${nodeId}"`);

    let rawUrl: string | undefined;
    if (typeof args.variationIndex === 'number') {
      rawUrl = node.data?.variations?.[args.variationIndex]?.imageUrl;
    } else if (typeof args.batchIndex === 'number') {
      rawUrl = node.data?.batchImages?.[args.batchIndex]?.imageUrl;
    } else {
      rawUrl = node.data?.resultImageUrl || node.data?.sketchDataUrl || node.data?.originalImageUrl;
    }
    if (!rawUrl) {
      return { success: false, nodeId, message: '该节点当前没有可用的图像数据' };
    }

    const includeDataUrl = args.includeDataUrl !== false;
    let resolvedDataUrl: string | undefined;
    if (includeDataUrl) {
      resolvedDataUrl = (await ImageCacheService.getCachedDataUrl(rawUrl)) || (rawUrl.startsWith('data:') ? rawUrl : undefined);
    }

    return {
      success: true,
      nodeId,
      title: node.data?.title || '',
      localPath: node.data?.localPath || undefined,
      sourceRef: summarizeImageRef(rawUrl),
      width: node.data?.width,
      height: node.data?.height,
      ...(resolvedDataUrl ? { dataUrl: resolvedDataUrl } : {}),
    };
  }

  // canvas_control_viewport_and_history
  const { canvasState } = ensureActiveCanvas();
  const action = String(args.action || '');
  switch (action) {
    case 'set_viewport': {
      const current = canvasState.viewport;
      const nextVp = {
        x: typeof args.x === 'number' ? args.x : current.x,
        y: typeof args.y === 'number' ? args.y : current.y,
        zoom: typeof args.zoom === 'number' ? Math.max(0.1, Math.min(5, args.zoom)) : current.zoom,
      };
      canvasState.setViewport(nextVp);
      return { success: true, viewport: useCanvasStore.getState().viewport };
    }
    case 'select_nodes': {
      const ids = Array.isArray(args.nodeIds) ? args.nodeIds.map((id: unknown) => String(id).trim()).filter(Boolean) : [];
      canvasState.setSelectedNodeIds(ids);
      return { success: true, selectedNodeIds: useCanvasStore.getState().selectedNodeIds };
    }
    case 'clear_selection': {
      canvasState.clearSelection();
      return { success: true, selectedNodeIds: [] };
    }
    case 'undo': {
      canvasState.undo();
      return { success: true, nodesCount: useCanvasStore.getState().nodes.length };
    }
    case 'redo': {
      canvasState.redo();
      return { success: true, nodesCount: useCanvasStore.getState().nodes.length };
    }
    case 'set_edge_style': {
      if (typeof args.edgeType === 'string') {
        canvasState.setEdgeType(args.edgeType as CanvasEdgeType);
      }
      if (typeof args.edgeAnimated === 'boolean') {
        canvasState.setEdgeAnimated(args.edgeAnimated);
      }
      return { success: true };
    }
    case 'align_selected': {
      const dir = args.alignDirection === 'vertical' ? 'vertical' : 'horizontal';
      if (Array.isArray(args.nodeIds) && args.nodeIds.length >= 2) {
        canvasState.setSelectedNodeIds(args.nodeIds.map((id: unknown) => String(id)));
      }
      useCanvasStore.getState().alignSelectedNodes(dir);
      return { success: true, direction: dir };
    }
    case 'flush_save': {
      await canvasState.flushAutoSave();
      return { success: true };
    }
    default:
      throw new Error(`不支持的视口/历史操作: ${action}`);
  }
}

async function handleNodeCreationAndUpdateTools(toolName: string, args: Record<string, any>) {
  const { canvasState } = ensureActiveCanvas();

  if (toolName === 'canvas_create_image_node') {
    const prompt = String(args.prompt || '').trim();
    if (!prompt) throw new Error('缺少必需参数 prompt');
    const parentNodeId =
      typeof args.parentNodeId === 'string' && args.parentNodeId.trim() ? args.parentNodeId.trim() : undefined;
    const targetPos = typeof args.x === 'number' && typeof args.y === 'number' ? { x: args.x, y: args.y } : undefined;

    let nodeId: string | null = null;
    if (parentNodeId) {
      if (!canvasState.nodes.some((n) => n.id === parentNodeId)) {
        throw new Error(`未找到上游节点 "${parentNodeId}"`);
      }
      nodeId = canvasState.evolveFromNode(parentNodeId, prompt, targetPos);
      if (nodeId && args.title) {
        useCanvasStore.getState().updateNodeData(nodeId, { title: String(args.title) });
      }
    } else {
      nodeId = canvasState.addNode({
        prompt,
        title: typeof args.title === 'string' && args.title.trim() ? args.title.trim() : undefined,
        aspectRatio: typeof args.aspectRatio === 'string' ? (args.aspectRatio as AspectRatio) : undefined,
        x: targetPos?.x,
        y: targetPos?.y,
      });
    }

    if (!nodeId) throw new Error('创建生图节点失败');

    const extraParams: Record<string, any> = {};
    for (const key of [
      'negativePrompt',
      'aspectRatio',
      'quality',
      'outputFormat',
      'resolution',
      'model',
      'modelProviderId',
      'engineMode',
      'comfyuiSteps',
      'comfyuiCfg',
      'comfyuiSampler',
      'seed',
      'batchSize',
      'denoisingStrength',
    ]) {
      if (args[key] !== undefined) extraParams[key] = args[key];
    }
    if (Object.keys(extraParams).length > 0) {
      useCanvasStore.getState().updateNodeParams(nodeId, extraParams);
    }

    if (args.autoGenerate === true) {
      const genPromise = useCanvasStore.getState().triggerGeneration(nodeId);
      if (args.waitForCompletion === true) {
        await genPromise;
      } else {
        void genPromise;
      }
    }

    const created = useCanvasStore.getState().nodes.find((n) => n.id === nodeId);
    return {
      success: true,
      nodeId,
      autoGenerateTriggered: args.autoGenerate === true,
      node: created ? summarizeNode(created, true, true) : { id: nodeId },
    };
  }

  if (toolName === 'canvas_create_text_node') {
    const parentNodeId =
      typeof args.parentNodeId === 'string' && args.parentNodeId.trim() ? args.parentNodeId.trim() : undefined;
    const parentNode = parentNodeId ? canvasState.nodes.find((n) => n.id === parentNodeId) : undefined;
    if (parentNodeId && !parentNode) throw new Error(`未找到上游节点 "${parentNodeId}"`);

    const inputImageUrl = parentNode?.data?.resultImageUrl || parentNode?.data?.sketchDataUrl || undefined;
    const nodeId = canvasState.addTextNode({
      x: typeof args.x === 'number' ? args.x : undefined,
      y: typeof args.y === 'number' ? args.y : undefined,
      title: typeof args.title === 'string' ? args.title : undefined,
      prompt: typeof args.prompt === 'string' ? args.prompt : undefined,
      extractedPrompt: typeof args.content === 'string' ? args.content : undefined,
      parentId: parentNodeId,
      inputImageUrl,
    });

    if (args.autoGenerate === true) {
      const p = useCanvasStore.getState().triggerTextGeneration(nodeId);
      if (args.waitForCompletion === true) await p;
      else void p;
    }

    const created = useCanvasStore.getState().nodes.find((n) => n.id === nodeId);
    return { success: true, nodeId, node: created ? summarizeNode(created, true, true) : { id: nodeId } };
  }

  if (toolName === 'canvas_create_sticky_note') {
    const content = String(args.content || '').trim();
    if (!content) throw new Error('缺少必需参数 content');
    const noteId = canvasState.addStickyNote({
      x: typeof args.x === 'number' ? args.x : undefined,
      y: typeof args.y === 'number' ? args.y : undefined,
      title: typeof args.title === 'string' && args.title.trim() ? args.title.trim() : 'Agent 批注',
      content,
      color: (typeof args.color === 'string' ? args.color : 'amber') as StickyNoteColor,
    });
    const created = useCanvasStore.getState().nodes.find((n) => n.id === noteId);
    return { success: true, nodeId: noteId, node: created ? summarizeNode(created, true, true) : { id: noteId } };
  }

  if (toolName === 'canvas_create_sketch_node') {
    const nodeId = canvasState.addSketchNode({
      x: typeof args.x === 'number' ? args.x : undefined,
      y: typeof args.y === 'number' ? args.y : undefined,
      title: typeof args.title === 'string' ? args.title : undefined,
      width: typeof args.width === 'number' ? args.width : undefined,
      height: typeof args.height === 'number' ? args.height : undefined,
      backgroundColor: args.backgroundColor === 'light' ? 'light' : 'dark',
    });
    if (Array.isArray(args.strokes) && args.strokes.length > 0) {
      useCanvasStore.getState().updateNodeData(nodeId, { strokes: args.strokes as CanvasSketchStroke[] });
    }
    const created = useCanvasStore.getState().nodes.find((n) => n.id === nodeId);
    return { success: true, nodeId, node: created ? summarizeNode(created, true, true) : { id: nodeId } };
  }

  if (toolName === 'canvas_create_compare_node') {
    const nodeAId = String(args.nodeAId || '').trim();
    const nodeBId = String(args.nodeBId || '').trim();
    if (!nodeAId || !nodeBId) throw new Error('缺少必需参数 nodeAId 或 nodeBId');
    const compareId = canvasState.createCompareNode(nodeAId, nodeBId);
    if (!compareId) throw new Error('创建对比节点失败，请确认两个节点均包含生成结果图');
    const created = useCanvasStore.getState().nodes.find((n) => n.id === compareId);
    return { success: true, nodeId: compareId, node: created ? summarizeNode(created, true, true) : { id: compareId } };
  }

  if (toolName === 'canvas_update_node') {
    const nodeId = String(args.nodeId || '').trim();
    if (!nodeId) throw new Error('缺少必需参数 nodeId');
    const target = canvasState.nodes.find((n) => n.id === nodeId);
    if (!target) throw new Error(`未找到节点 "${nodeId}"`);

    if (typeof args.x === 'number' || typeof args.y === 'number') {
      useCanvasStore.setState((s) => ({
        nodes: s.nodes.map((n) =>
          n.id === nodeId
            ? {
                ...n,
                position: {
                  x: typeof args.x === 'number' ? args.x : n.position.x,
                  y: typeof args.y === 'number' ? args.y : n.position.y,
                },
              }
            : n
        ),
      }));
      useCanvasStore.getState().triggerAutoSave();
    }

    const dataPatch: Record<string, any> =
      args.dataPatch && typeof args.dataPatch === 'object' ? { ...args.dataPatch } : {};
    if (typeof args.title === 'string') dataPatch.title = args.title;
    if (typeof args.width === 'number') dataPatch.width = args.width;
    if (typeof args.height === 'number') dataPatch.height = args.height;

    if (target.type === 'stickyNote') {
      if (typeof args.content === 'string') dataPatch.content = args.content;
    } else if (target.type === 'textNode') {
      if (typeof args.prompt === 'string') dataPatch.prompt = args.prompt;
      if (typeof args.content === 'string') {
        dataPatch.extractedPrompt = args.content;
        dataPatch.hasRun = true;
      }
    } else {
      const paramPatch: Record<string, any> =
        args.params && typeof args.params === 'object' ? { ...args.params } : {};
      if (typeof args.prompt === 'string') paramPatch.prompt = args.prompt;
      if (typeof args.aspectRatio === 'string') paramPatch.aspectRatio = args.aspectRatio as AspectRatio;
      if (Object.keys(paramPatch).length > 0) {
        useCanvasStore.getState().updateNodeParams(nodeId, paramPatch);
      }
    }

    if (Object.keys(dataPatch).length > 0) {
      useCanvasStore.getState().updateNodeData(nodeId, dataPatch);
    }

    if (args.reorderReference && typeof args.reorderReference === 'object') {
      const { fromIndex, toIndex } = args.reorderReference;
      if (typeof fromIndex === 'number' && typeof toIndex === 'number') {
        useCanvasStore.getState().reorderReferenceImages(nodeId, fromIndex, toIndex);
      }
    }
    if (typeof args.removeReferenceId === 'string' && args.removeReferenceId.trim()) {
      useCanvasStore.getState().removeReferenceImage(nodeId, args.removeReferenceId.trim());
    }

    const updated = useCanvasStore.getState().nodes.find((n) => n.id === nodeId);
    return { success: true, node: updated ? summarizeNode(updated, true, true) : { id: nodeId } };
  }

  if (toolName === 'canvas_duplicate_nodes') {
    const ids = resolveTargetNodeIds(args, false);
    if (!ids.length) throw new Error('缺少必需参数 nodeIds');
    const createdIds: string[] = [];
    for (const id of ids) {
      const dupId = useCanvasStore.getState().duplicateNode(id);
      if (dupId) createdIds.push(dupId);
    }
    return { success: true, duplicatedIds: createdIds };
  }

  if (toolName === 'canvas_delete_nodes') {
    const nodeIds = resolveTargetNodeIds(args, false);
    if (!nodeIds.length) throw new Error('缺少要删除的 nodeIds 列表');
    const existing = new Set(canvasState.nodes.map((n) => n.id));
    const deletedIds: string[] = [];
    for (const id of nodeIds) {
      if (existing.has(id)) {
        useCanvasStore.getState().deleteNode(id);
        deletedIds.push(id);
      }
    }
    return {
      success: true,
      deletedIds,
      remainingNodesCount: useCanvasStore.getState().nodes.length,
    };
  }

  throw new Error(`未处理的节点工具: ${toolName}`);
}

async function handleEdgesMatrixAndFrameTools(toolName: string, args: Record<string, any>) {
  const { canvasState } = ensureActiveCanvas();

  if (toolName === 'canvas_connect_nodes') {
    const sourceId = String(args.sourceId || '').trim();
    const targetId = String(args.targetId || '').trim();
    if (!sourceId || !targetId) throw new Error('缺少 sourceId 或 targetId');
    if (sourceId === targetId) throw new Error('源节点与目标节点不能相同');
    if (!canvasState.nodes.some((n) => n.id === sourceId)) throw new Error(`未找到源节点 "${sourceId}"`);
    if (!canvasState.nodes.some((n) => n.id === targetId)) throw new Error(`未找到目标节点 "${targetId}"`);

    canvasState.onConnect({
      source: sourceId,
      target: targetId,
      sourceHandle: null,
      targetHandle: null,
    });

    return { success: true, sourceId, targetId, edgesCount: useCanvasStore.getState().edges.length };
  }

  if (toolName === 'canvas_disconnect_edges') {
    const edgeIds = new Set(
      Array.isArray(args.edgeIds) ? args.edgeIds.map((id: unknown) => String(id).trim()).filter(Boolean) : []
    );
    const sourceId = typeof args.sourceId === 'string' ? args.sourceId.trim() : '';
    const targetId = typeof args.targetId === 'string' ? args.targetId.trim() : '';

    const toRemove = canvasState.edges.filter((edge) => {
      if (edgeIds.size > 0 && edgeIds.has(edge.id)) return true;
      if (sourceId && targetId && edge.source === sourceId && edge.target === targetId) return true;
      if (sourceId && !targetId && edge.source === sourceId) return true;
      if (!sourceId && targetId && edge.target === targetId) return true;
      return false;
    });

    if (toRemove.length > 0) {
      canvasState.onEdgesChange(toRemove.map((edge) => ({ id: edge.id, type: 'remove' })));
    }
    return {
      success: true,
      removedEdgeIds: toRemove.map((e) => e.id),
      edgesCount: useCanvasStore.getState().edges.length,
    };
  }

  if (toolName === 'canvas_tidy_layout') {
    canvasState.tidyUpLayout();
    return {
      success: true,
      nodesCount: useCanvasStore.getState().nodes.length,
      message: '已自动规整当前画布排版',
    };
  }

  if (toolName === 'canvas_expand_prompt_matrix') {
    const sourceNodeId = String(args.sourceNodeId || '').trim();
    if (!sourceNodeId) throw new Error('缺少必需参数 sourceNodeId');
    const sourceNode = canvasState.nodes.find((n) => n.id === sourceNodeId);
    if (!sourceNode) throw new Error(`未找到节点 "${sourceNodeId}"`);

    const promptText = String(sourceNode.data?.params?.prompt || '');
    const parsed = PromptMatrixService.parse(promptText);
    const result = canvasState.expandPromptMatrix(sourceNodeId, {
      permutations: parsed.permutations,
      columns: typeof args.columns === 'number' ? args.columns : 2,
      autoGroupIntoFrame: args.autoGroupIntoFrame !== false,
      autoGenerate: args.autoGenerate === true,
      frameTheme: typeof args.frameTheme === 'string' ? (args.frameTheme as FrameThemeColor) : undefined,
    });
    return {
      success: result.createdNodeIds.length > 0,
      combinations: parsed.totalCombinations,
      ...result,
    };
  }

  // canvas_frame_manage
  const action = String(args.action || '');
  const frameId = String(args.frameId || '').trim();
  switch (action) {
    case 'create': {
      const nodeIds = resolveTargetNodeIds(args, true);
      if (nodeIds.length === 0) throw new Error('请传入 nodeIds 或先选中至少一个节点');
      useCanvasStore.getState().setSelectedNodeIds(nodeIds);
      const createdFrameId = useCanvasStore
        .getState()
        .createFrameFromSelection(
          typeof args.title === 'string' ? args.title : undefined,
          typeof args.color === 'string' ? (args.color as FrameThemeColor) : undefined
        );
      return { success: Boolean(createdFrameId), frameId: createdFrameId };
    }
    case 'ungroup': {
      if (!frameId) throw new Error('缺少必需参数 frameId');
      canvasState.ungroupFrame(frameId);
      return { success: true, frameId };
    }
    case 'delete': {
      if (!frameId) throw new Error('缺少必需参数 frameId');
      canvasState.deleteFrame(frameId, Boolean(args.deleteChildren));
      return { success: true, frameId };
    }
    case 'toggle_collapse': {
      if (!frameId) throw new Error('缺少必需参数 frameId');
      canvasState.toggleFrameCollapse(frameId);
      return { success: true, frameId };
    }
    case 'update': {
      if (!frameId) throw new Error('缺少必需参数 frameId');
      const patch: Record<string, any> = {};
      if (typeof args.title === 'string') patch.title = args.title;
      if (typeof args.color === 'string') patch.color = args.color as FrameThemeColor;
      if (typeof args.description === 'string') patch.description = args.description;
      canvasState.updateFrameData(frameId, patch);
      return { success: true, frameId };
    }
    case 'auto_layout': {
      if (!frameId) throw new Error('缺少必需参数 frameId');
      const mode = (args.layoutMode || 'grid') as FrameLayoutMode;
      canvasState.autoLayoutFrame(frameId, mode);
      return { success: true, frameId, layoutMode: mode };
    }
    case 'generate_all': {
      if (!frameId) throw new Error('缺少必需参数 frameId');
      await canvasState.generateFrameNodes(frameId);
      return { success: true, frameId };
    }
    case 'download_all': {
      if (!frameId) throw new Error('缺少必需参数 frameId');
      const res = await canvasState.downloadFrameImages(frameId);
      return { success: true, frameId, ...res };
    }
    default:
      throw new Error(`不支持的画框操作: ${action}`);
  }
}

async function handleImagePipelineTools(toolName: string, args: Record<string, any>) {
  const { canvasState } = ensureActiveCanvas();

  if (toolName === 'canvas_trigger_generation') {
    const nodeId = String(args.nodeId || '').trim();
    if (!nodeId) throw new Error('缺少必需参数 nodeId');
    const target = canvasState.nodes.find((n) => n.id === nodeId);
    if (!target) throw new Error(`未找到节点 "${nodeId}"`);

    const waitForCompletion = args.waitForCompletion !== false;
    const timeoutMs =
      typeof args.timeoutMs === 'number' ? Math.max(5000, Math.min(240000, args.timeoutMs)) : 90000;

    const genPromise =
      target.type === 'textNode' ? canvasState.triggerTextGeneration(nodeId) : canvasState.triggerGeneration(nodeId);

    if (!waitForCompletion) {
      void genPromise;
      return { success: true, nodeId, status: 'generating', message: '已在后台开始生成' };
    }

    let timedOut = false;
    await Promise.race([
      genPromise,
      new Promise<void>((resolve) =>
        setTimeout(() => {
          timedOut = true;
          resolve();
        }, timeoutMs)
      ),
    ]);

    const latest = useCanvasStore.getState().nodes.find((n) => n.id === nodeId);
    return {
      success: latest?.data?.status !== 'error',
      timedOut,
      node: latest ? summarizeNode(latest, true, true) : { id: nodeId },
    };
  }

  // canvas_image_pipeline
  const action = String(args.action || '');
  const nodeId = String(args.nodeId || '').trim();
  const applySelectionIfProvided = () => {
    const ids = resolveTargetNodeIds(args, false);
    if (ids.length > 0) useCanvasStore.getState().setSelectedNodeIds(ids);
  };

  switch (action) {
    case 'batch_generate': {
      applySelectionIfProvided();
      await useCanvasStore.getState().batchGenerate();
      return { success: true };
    }
    case 'cancel_generation': {
      if (!nodeId) throw new Error('缺少必需参数 nodeId');
      return { success: useCanvasStore.getState().cancelGeneration(nodeId), nodeId };
    }
    case 'batch_cancel': {
      const ids = resolveTargetNodeIds(args, true);
      const count = useCanvasStore.getState().batchCancelGeneration(ids.length ? ids : undefined);
      return { success: true, canceledCount: count };
    }
    case 'upscale': {
      if (!nodeId) throw new Error('缺少必需参数 nodeId');
      const scale = args.scale === 4 ? 4 : 2;
      const newId = await useCanvasStore.getState().triggerUpscale(nodeId, scale);
      return { success: Boolean(newId), nodeId: newId };
    }
    case 'outpaint': {
      if (!nodeId) throw new Error('缺少必需参数 nodeId');
      const dir = (args.direction || 'right') as 'left' | 'right' | 'top' | 'bottom' | 'all';
      const newId = await useCanvasStore.getState().triggerOutpaint(nodeId, dir, typeof args.prompt === 'string' ? args.prompt : '');
      return { success: Boolean(newId), nodeId: newId };
    }
    case 'cutout': {
      if (!nodeId) throw new Error('缺少必需参数 nodeId');
      return await useCanvasStore.getState().performCutout(nodeId);
    }
    case 'batch_upscale': {
      applySelectionIfProvided();
      const created = await useCanvasStore.getState().batchUpscale(args.scale === 4 ? 4 : 2);
      return { success: true, createdNodeIds: created };
    }
    case 'batch_cutout': {
      applySelectionIfProvided();
      const processed = await useCanvasStore.getState().batchCutout();
      return { success: true, nodeIds: processed };
    }
    case 'batch_style_transfer': {
      const stylePrompt = String(args.prompt || '').trim();
      if (!stylePrompt) throw new Error('缺少必需参数 prompt');
      applySelectionIfProvided();
      const created = await useCanvasStore.getState().batchStyleTransfer(stylePrompt, typeof args.styleName === 'string' ? args.styleName : undefined);
      return { success: true, createdNodeIds: created };
    }
    case 'evolve_from_sketch': {
      if (!nodeId) throw new Error('缺少必需参数 nodeId');
      const newId = useCanvasStore.getState().evolveFromSketch(nodeId, typeof args.prompt === 'string' ? args.prompt : '');
      return { success: Boolean(newId), nodeId: newId };
    }
    case 'generate_motion_video': {
      if (!nodeId) throw new Error('缺少必需参数 nodeId');
      const newId = useCanvasStore.getState().generateMotionVideo(nodeId, {
        cameraType: (args.cameraType || 'orbit') as MotionCameraType,
        strength: typeof args.strength === 'number' ? args.strength : 5,
        duration: typeof args.duration === 'number' ? args.duration : 3,
        prompt: typeof args.prompt === 'string' ? args.prompt : undefined,
      });
      return { success: Boolean(newId), nodeId: newId };
    }
    case 'set_favorite': {
      if (!nodeId) throw new Error('缺少必需参数 nodeId');
      const node = useCanvasStore.getState().nodes.find((n) => n.id === nodeId);
      if (!node) throw new Error(`未找到节点 "${nodeId}"`);
      if (typeof args.value === 'boolean') {
        if (Boolean(node.data?.isFavorite) !== args.value) {
          useCanvasStore.getState().toggleNodeFavorite(nodeId);
        }
      } else {
        useCanvasStore.getState().toggleNodeFavorite(nodeId);
      }
      return { success: true, nodeId };
    }
    case 'set_winner': {
      if (!nodeId) throw new Error('缺少必需参数 nodeId');
      useCanvasStore.getState().setNodeWinner(nodeId, args.value !== false);
      return { success: true, nodeId };
    }
    case 'switch_variation': {
      if (!nodeId || typeof args.index !== 'number') throw new Error('缺少 nodeId 或 index');
      useCanvasStore.getState().switchNodeVariation(nodeId, args.index);
      return { success: true, nodeId, activeVariationIndex: args.index };
    }
    case 'branch_variation': {
      if (!nodeId || typeof args.index !== 'number') throw new Error('缺少 nodeId 或 index');
      const branchedId = useCanvasStore.getState().branchFromVariation(nodeId, args.index);
      return { success: Boolean(branchedId), branchedNodeId: branchedId };
    }
    case 'toggle_batch_expanded': {
      if (!nodeId) throw new Error('缺少必需参数 nodeId');
      useCanvasStore.getState().toggleBatchExpanded(nodeId, typeof args.value === 'boolean' ? args.value : undefined);
      return { success: true, nodeId };
    }
    case 'select_batch_image': {
      if (!nodeId || typeof args.index !== 'number') throw new Error('缺少 nodeId 或 index');
      useCanvasStore.getState().selectBatchImage(nodeId, args.index);
      return { success: true, nodeId, selectedIndex: args.index };
    }
    case 'extract_batch_image': {
      if (!nodeId || typeof args.index !== 'number') throw new Error('缺少 nodeId 或 index');
      const pos = { x: typeof args.x === 'number' ? args.x : 400, y: typeof args.y === 'number' ? args.y : 200 };
      const extractedId = useCanvasStore.getState().extractBatchImageToNode(nodeId, args.index, pos);
      return { success: Boolean(extractedId), nodeId: extractedId };
    }
    default:
      throw new Error(`不支持的图像流水线操作: ${action}`);
  }
}

async function handleMacrosAndAssetsTools(args: Record<string, any>) {
  const action = String(args.action || '');
  switch (action) {
    case 'list_macros': {
      const macros = await db.workflowMacros.toArray();
      return { macros };
    }
    case 'apply_macro': {
      ensureActiveCanvas();
      const macroId = String(args.macroId || '').trim();
      const macro = await db.workflowMacros.get(macroId);
      if (!macro) throw new Error(`未找到工作流宏 "${macroId}"`);
      const origin = typeof args.x === 'number' && typeof args.y === 'number' ? { x: args.x, y: args.y } : undefined;
      useCanvasStore.getState().applyWorkflowMacro(macro as WorkflowMacro, origin);
      return { success: true, macroId };
    }
    case 'save_macro': {
      ensureActiveCanvas();
      const name = String(args.name || '').trim();
      if (!name) throw new Error('缺少必需参数 name');
      if (Array.isArray(args.nodeIds) && args.nodeIds.length > 0) {
        useCanvasStore.getState().setSelectedNodeIds(args.nodeIds.map((id: unknown) => String(id)));
      }
      const saved = await useCanvasStore
        .getState()
        .saveSelectedAsMacro(
          name,
          typeof args.description === 'string' ? args.description : '',
          Array.isArray(args.tags) ? args.tags.map((t: unknown) => String(t)) : undefined
        );
      return { success: Boolean(saved), macro: saved };
    }
    case 'delete_macro': {
      const macroId = String(args.macroId || '').trim();
      if (!macroId) throw new Error('缺少必需参数 macroId');
      await db.workflowMacros.delete(macroId);
      return { success: true, macroId };
    }
    case 'batch_download': {
      ensureActiveCanvas();
      if (Array.isArray(args.nodeIds) && args.nodeIds.length > 0) {
        useCanvasStore.getState().setSelectedNodeIds(args.nodeIds.map((id: unknown) => String(id)));
      }
      const res = await useCanvasStore.getState().batchDownload();
      return { success: true, ...res };
    }
    case 'list_history_images': {
      const limit = typeof args.limit === 'number' ? args.limit : 100;
      const images = await NativeBackendBridge.getHistoryImages(limit);
      return { success: true, count: images.length, images };
    }
    case 'delete_history_images': {
      const relativePaths = Array.isArray(args.relativePaths) ? args.relativePaths.map((p: unknown) => String(p)) : [];
      return await NativeBackendBridge.deleteHistoryImages(relativePaths);
    }
    case 'reveal_in_explorer': {
      ensureActiveCanvas();
      const nodeId = String(args.nodeId || '').trim();
      if (!nodeId) throw new Error('缺少必需参数 nodeId');
      return await useCanvasStore.getState().revealInExplorer(nodeId);
    }
    case 'open_output_folder': {
      const saveDir = useSettingsStore.getState().saveDirectory;
      return await DesktopAdapter.openOutputFolder(saveDir);
    }
    default:
      throw new Error(`不支持的宏/资产操作: ${action}`);
  }
}

async function handleSettingsModelsAndAssistantTools(toolName: string, args: Record<string, any>) {
  if (toolName === 'app_settings') {
    const settingsStore = useSettingsStore.getState();
    const action = String(args.action || '');
    switch (action) {
      case 'get': {
        const includeSecrets = args.includeSecrets === true;
        const snapshot: Record<string, any> = {
          themeMode: settingsStore.themeMode,
          wallpaperPreset: settingsStore.wallpaperPreset,
          wallpaperType: settingsStore.wallpaperType,
          backgroundBlur: settingsStore.backgroundBlur,
          defaultModel: settingsStore.defaultModel,
          defaultRatio: settingsStore.defaultRatio,
          defaultQuality: settingsStore.defaultQuality,
          defaultResolution: settingsStore.defaultResolution,
          engineMode: settingsStore.engineMode,
          localEngineType: settingsStore.localEngineType,
          localEndpoint: settingsStore.localEndpoint,
          comfyuiCheckpoint: settingsStore.comfyuiCheckpoint,
          comfyuiSteps: settingsStore.comfyuiSteps,
          comfyuiCfg: settingsStore.comfyuiCfg,
          comfyuiSampler: settingsStore.comfyuiSampler,
          imageBaseUrl: settingsStore.imageBaseUrl,
          imageModel: settingsStore.imageModel,
          hasImageApiKey: Boolean(settingsStore.imageApiKey),
          agentExecutionMode: settingsStore.agentExecutionMode,
          desktopAgentType: settingsStore.desktopAgentType,
          desktopAgentBridgeType: settingsStore.desktopAgentBridgeType,
          desktopAgentEndpoint: settingsStore.desktopAgentEndpoint,
          desktopAgentCliCommand: settingsStore.desktopAgentCliCommand,
          agentProtocol: settingsStore.agentProtocol,
          agentBaseUrl: settingsStore.agentBaseUrl,
          agentModel: settingsStore.agentModel,
          agentReasoningEffort: settingsStore.agentReasoningEffort,
          hasAgentApiKey: Boolean(settingsStore.agentApiKey),
          textModelProtocol: settingsStore.textModelProtocol,
          textModelBaseUrl: settingsStore.textModelBaseUrl,
          textModel: settingsStore.textModel,
          hasTextApiKey: Boolean(settingsStore.textModelApiKey),
          saveDirectory: settingsStore.saveDirectory,
          canvasEdgeType: settingsStore.canvasEdgeType,
          canvasEdgeAnimated: settingsStore.canvasEdgeAnimated,
          smartGuidesEnabled: settingsStore.smartGuidesEnabled,
          snapThreshold: settingsStore.snapThreshold,
          sidecarShortcut: settingsStore.sidecarShortcut,
        };
        if (includeSecrets) {
          snapshot.imageApiKey = settingsStore.imageApiKey;
          snapshot.agentApiKey = settingsStore.agentApiKey;
          snapshot.textModelApiKey = settingsStore.textModelApiKey;
        }
        return snapshot;
      }
      case 'update': {
        const patch = args.settings && typeof args.settings === 'object' ? args.settings : {};
        await settingsStore.updateSettings(patch);
        if (typeof patch.canvasEdgeType === 'string') {
          useCanvasStore.getState().setEdgeType(patch.canvasEdgeType as CanvasEdgeType);
        }
        if (typeof patch.canvasEdgeAnimated === 'boolean') {
          useCanvasStore.getState().setEdgeAnimated(patch.canvasEdgeAnimated);
        }
        if (typeof patch.saveDirectory === 'string' && patch.saveDirectory.trim()) {
          await NativeBackendBridge.setOutputDir(patch.saveDirectory.trim());
        }
        return { success: true, updatedKeys: Object.keys(patch) };
      }
      case 'reset': {
        settingsStore.resetSettings();
        return { success: true };
      }
      case 'test_connection': {
        const target = String(args.target || 'local');
        if (target === 'local') return await settingsStore.testLocalConnection();
        if (target === 'image') return await settingsStore.testImageApiConnection();
        if (target === 'agent') return await settingsStore.testAgentApiConnection();
        if (target === 'text') return await settingsStore.testTextApiConnection();
        if (target === 'desktop-agent') return await settingsStore.testDesktopAgentConnection();
        throw new Error(`未知连通性测试目标: ${target}`);
      }
      default:
        throw new Error(`不支持的设置操作: ${action}`);
    }
  }

  if (toolName === 'app_models') {
    const settingsStore = useSettingsStore.getState();
    const providers = settingsStore.modelProviders || [];
    const action = String(args.action || '');
    const category = typeof args.category === 'string' ? (args.category as ModelCategory) : undefined;

    switch (action) {
      case 'list': {
        const filtered = category ? providers.filter((p) => p.category === category) : providers;
        return {
          activeImageModel: settingsStore.imageModel,
          activeAgentModel: settingsStore.agentModel,
          activeAgentProviderId: settingsStore.agentModelProviderId,
          activeTextModel: settingsStore.textModel,
          providers: filtered.map((p) => ({
            ...p,
            apiKey: p.apiKey ? '***' : '',
            hasApiKey: Boolean(p.apiKey),
          })),
          enabledChoices: {
            image: enabledModelChoices(providers, 'image').map((c) => ({ providerId: c.providerId, modelId: c.model.id, label: c.label })),
            agent: enabledModelChoices(providers, 'agent').map((c) => ({ providerId: c.providerId, modelId: c.model.id, label: c.label })),
            text: enabledModelChoices(providers, 'text').map((c) => ({ providerId: c.providerId, modelId: c.model.id, label: c.label })),
          },
        };
      }
      case 'upsert_provider': {
        const p = args.provider && typeof args.provider === 'object' ? args.provider : {};
        const cat = (p.category || category || 'image') as ModelCategory;
        const id = String(args.providerId || p.id || `provider-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
        const existing = providers.find((item) => item.id === id);
        const nextProvider: ModelProvider = {
          id,
          category: cat,
          name: String(p.name ?? existing?.name ?? 'Custom Provider'),
          baseUrl: String(p.baseUrl ?? existing?.baseUrl ?? ''),
          apiKey: String(p.apiKey ?? existing?.apiKey ?? ''),
          protocol: (p.protocol || existing?.protocol || 'openai-compatible') as AgentProtocol,
          enabled: typeof p.enabled === 'boolean' ? p.enabled : existing?.enabled ?? true,
          models: Array.isArray(p.models) ? p.models : existing?.models || [],
          enabledModelIds: Array.isArray(p.enabledModelIds) ? p.enabledModelIds : existing?.enabledModelIds || [],
        };
        const nextList = existing
          ? providers.map((item) => (item.id === id ? nextProvider : item))
          : [...providers, nextProvider];
        await settingsStore.updateSettings({ modelProviders: nextList });
        return { success: true, providerId: id };
      }
      case 'remove_provider': {
        const id = String(args.providerId || '').trim();
        if (!id) throw new Error('缺少必需参数 providerId');
        await settingsStore.updateSettings({ modelProviders: providers.filter((p) => p.id !== id) });
        return { success: true, removedId: id };
      }
      case 'toggle_provider': {
        const id = String(args.providerId || '').trim();
        if (!id) throw new Error('缺少必需参数 providerId');
        const next = providers.map((p) =>
          p.id === id ? { ...p, enabled: typeof args.enabled === 'boolean' ? args.enabled : !p.enabled } : p
        );
        await settingsStore.updateSettings({ modelProviders: next });
        return { success: true, providerId: id };
      }
      case 'fetch_models': {
        const targetProvider = args.providerId ? providers.find((p) => p.id === args.providerId) : undefined;
        if (targetProvider) {
          const res = await AIService.fetchAvailableModels({
            apiKey: targetProvider.apiKey,
            baseUrl: targetProvider.baseUrl,
            protocol: targetProvider.protocol,
          });
          if (res.ok && res.models.length > 0) {
            const updatedProvider: ModelProvider = {
              ...targetProvider,
              models: res.models.map((id) => ({ id })),
              enabledModelIds: targetProvider.enabledModelIds.length ? targetProvider.enabledModelIds : res.models.slice(0, 5),
            };
            await settingsStore.updateSettings({
              modelProviders: providers.map((p) => (p.id === targetProvider.id ? updatedProvider : p)),
            });
          }
          return res;
        }
        if (category === 'agent') return await settingsStore.fetchAgentModels();
        if (category === 'text') return await settingsStore.fetchTextModels();
        return await settingsStore.fetchImageModels();
      }
      case 'set_active_model': {
        const modelId = String(args.modelId || '').trim();
        if (!modelId) throw new Error('缺少必需参数 modelId');
        const cat = category || 'image';
        if (cat === 'image') {
          await settingsStore.updateSettings({ imageModel: modelId, defaultModel: modelId });
        } else if (cat === 'agent') {
          await settingsStore.updateSettings({
            agentModel: modelId,
            ...(args.providerId ? { agentModelProviderId: String(args.providerId) } : {}),
          });
        } else {
          await settingsStore.updateSettings({ textModel: modelId });
        }
        return { success: true, category: cat, modelId };
      }
      default:
        throw new Error(`不支持的模型管理操作: ${action}`);
    }
  }

  // app_assistant_and_ui
  const action = String(args.action || '');
  const agentStore = useAgentStore.getState();
  const settingsStore = useSettingsStore.getState();

  switch (action) {
    case 'get_ui_state': {
      return {
        isSettingsOpen: settingsStore.isSettingsOpen,
        settingsTab: settingsStore.settingsTab,
        isSidecarOpen: agentStore.isSidecarOpen,
        sidecarMode: agentStore.sidecarMode,
        sidecarWidth: agentStore.sidecarWidth,
        floatingPosition: agentStore.floatingPosition,
        floatingSize: agentStore.floatingSize,
        isMcpModalOpen: agentStore.isMcpModalOpen,
        activeSessionId: agentStore.activeSessionId,
        activeProjectId: useProjectStore.getState().activeProjectId,
      };
    }
    case 'set_sidecar': {
      if (typeof args.open === 'boolean') agentStore.setSidecarOpen(args.open);
      if (args.mode === 'docked' || args.mode === 'floating') agentStore.setSidecarMode(args.mode);
      if (typeof args.width === 'number' && agentStore.sidecarMode === 'docked') {
        agentStore.setSidecarWidth(args.width);
      }
      if (typeof args.x === 'number' && typeof args.y === 'number') {
        agentStore.setFloatingPosition({ x: args.x, y: args.y });
      }
      if (typeof args.width === 'number' && typeof args.height === 'number') {
        agentStore.setFloatingSize({ width: args.width, height: args.height });
      }
      return { success: true, isSidecarOpen: useAgentStore.getState().isSidecarOpen };
    }
    case 'list_sessions': {
      if (agentStore.sessions.length === 0) await agentStore.loadSessions();
      const latest = useAgentStore.getState();
      return {
        activeSessionId: latest.activeSessionId,
        sessions: latest.sessions.map((s) => ({
          id: s.id,
          title: s.title,
          messagesCount: s.messages.length,
          updatedAt: s.updatedAt,
          messages: s.id === latest.activeSessionId ? s.messages : undefined,
        })),
      };
    }
    case 'create_session': {
      const id = await agentStore.createSession(typeof args.title === 'string' ? args.title : undefined);
      return { success: true, sessionId: id };
    }
    case 'select_session': {
      const id = String(args.sessionId || '').trim();
      if (!id) throw new Error('缺少必需参数 sessionId');
      await agentStore.selectSession(id);
      return { success: true, activeSessionId: useAgentStore.getState().activeSessionId };
    }
    case 'delete_session': {
      const id = String(args.sessionId || '').trim();
      if (!id) throw new Error('缺少必需参数 sessionId');
      await agentStore.deleteSession(id);
      return { success: true };
    }
    case 'send_message': {
      const msg = String(args.message || '').trim();
      if (!msg) throw new Error('缺少必需参数 message');
      if (agentStore.sessions.length === 0) await agentStore.loadSessions();
      await useAgentStore.getState().sendMessage(msg, typeof args.skillId === 'string' ? args.skillId : undefined);
      const latestSession = useAgentStore.getState().activeSession;
      const lastMsg = latestSession?.messages[latestSession.messages.length - 1];
      return { success: true, sessionId: latestSession?.id, reply: lastMsg };
    }
    case 'fill_prompt': {
      const prompt = String(args.prompt || '').trim();
      if (!prompt) throw new Error('缺少必需参数 prompt');
      ensureActiveCanvas();
      return { success: true, ...agentStore.fillPromptIntoCanvas(prompt) };
    }
    case 'open_settings': {
      settingsStore.setSettingsOpen(true, (args.settingsTab as any) || undefined);
      return { success: true, settingsTab: useSettingsStore.getState().settingsTab };
    }
    case 'close_settings': {
      settingsStore.setSettingsOpen(false);
      return { success: true };
    }
    case 'open_mcp_manager': {
      agentStore.openMcpModal('assistant');
      return { success: true };
    }
    case 'list_skills': {
      return { skills: settingsStore.agentSkills || [] };
    }
    case 'toggle_skill': {
      const id = String(args.skillId || '').trim();
      if (!id) throw new Error('缺少必需参数 skillId');
      const nextSkills = (settingsStore.agentSkills || []).map((s) =>
        s.id === id ? { ...s, enabled: typeof args.enabled === 'boolean' ? args.enabled : !s.enabled } : s
      );
      await settingsStore.updateSettings({ agentSkills: nextSkills });
      return { success: true, skillId: id };
    }
    case 'list_assistant_mcp': {
      const servers = await db.mcpServers.toArray();
      return { servers };
    }
    case 'toggle_assistant_mcp': {
      const id = String(args.serverId || '').trim();
      if (!id) throw new Error('缺少必需参数 serverId');
      const srv = await db.mcpServers.get(id);
      if (!srv) throw new Error(`未找到 MCP 服务 "${id}"`);
      const nextEnabled = typeof args.enabled === 'boolean' ? args.enabled : !srv.enabled;
      await db.mcpServers.put({ ...srv, enabled: nextEnabled });
      return { success: true, serverId: id, enabled: nextEnabled };
    }
    case 'show_toast': {
      const msg = String(args.message || '').trim();
      if (msg && typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('yingxiang:toast', {
            detail: { message: msg, type: args.toastType || 'info' },
          })
        );
      }
      return { success: true };
    }
    default:
      throw new Error(`不支持的助手/UI 操作: ${action}`);
  }
}

export async function executeCanvasMcpTool(toolName: string, rawArgs: Record<string, any> = {}): Promise<any> {
  const args = rawArgs && typeof rawArgs === 'object' ? rawArgs : {};

  if (toolName === 'canvas_list_projects' || toolName === 'canvas_open_project' || toolName === 'app_projects') {
    return handleProjectTools(toolName, args);
  }

  if (
    toolName === 'canvas_get_state' ||
    toolName === 'canvas_get_image_asset' ||
    toolName === 'canvas_control_viewport_and_history'
  ) {
    return handleCanvasStateAndViewportTools(toolName, args);
  }

  if (
    toolName === 'canvas_create_image_node' ||
    toolName === 'canvas_create_text_node' ||
    toolName === 'canvas_create_sticky_note' ||
    toolName === 'canvas_create_sketch_node' ||
    toolName === 'canvas_create_compare_node' ||
    toolName === 'canvas_update_node' ||
    toolName === 'canvas_duplicate_nodes' ||
    toolName === 'canvas_delete_nodes'
  ) {
    return handleNodeCreationAndUpdateTools(toolName, args);
  }

  if (
    toolName === 'canvas_connect_nodes' ||
    toolName === 'canvas_disconnect_edges' ||
    toolName === 'canvas_tidy_layout' ||
    toolName === 'canvas_expand_prompt_matrix' ||
    toolName === 'canvas_frame_manage'
  ) {
    return handleEdgesMatrixAndFrameTools(toolName, args);
  }

  if (toolName === 'canvas_trigger_generation' || toolName === 'canvas_image_pipeline') {
    return handleImagePipelineTools(toolName, args);
  }

  if (toolName === 'canvas_macros_and_assets') {
    return handleMacrosAndAssetsTools(args);
  }

  if (toolName === 'app_settings' || toolName === 'app_models' || toolName === 'app_assistant_and_ui') {
    return handleSettingsModelsAndAssistantTools(toolName, args);
  }

  throw new Error(`未知画布 MCP 工具: ${toolName}`);
}

export class CanvasMcpBridgeClient {
  private static socket: WebSocket | null = null;
  private static stopped = true;
  private static reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private static retryAttempt = 0;
  private static unsubscribeProject: (() => void) | null = null;

  static async start() {
    if (typeof window === 'undefined' || typeof WebSocket === 'undefined') return;
    if (!this.stopped) return;
    this.stopped = false;

    const health = await NativeBackendBridge.checkHealth();
    if (!health.available || this.stopped) {
      this.stopped = true;
      return;
    }

    this.connect();

    if (!this.unsubscribeProject) {
      this.unsubscribeProject = useProjectStore.subscribe((state, prev) => {
        if (state.activeProjectId !== prev.activeProjectId || state.activeProject?.name !== prev.activeProject?.name) {
          this.sendStateSync();
        }
      });
    }
  }

  static stop() {
    this.stopped = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.unsubscribeProject) {
      this.unsubscribeProject();
      this.unsubscribeProject = null;
    }
    if (this.socket) {
      try {
        this.socket.close();
      } catch {
        // ignore
      }
      this.socket = null;
    }
  }

  private static sendStateSync() {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return;
    const projectState = useProjectStore.getState();
    this.socket.send(
      JSON.stringify({
        type: 'state_sync',
        activeProjectId: projectState.activeProjectId,
        activeProjectName: projectState.activeProject?.name || null,
      })
    );
  }

  private static connect() {
    if (this.stopped) return;
    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const host = window.location.host || '127.0.0.1:5173';
      const ws = new WebSocket(`${protocol}//${host}/api/native/canvas-bridge/ws`);
      this.socket = ws;

      ws.onopen = () => {
        this.retryAttempt = 0;
        const projectState = useProjectStore.getState();
        ws.send(
          JSON.stringify({
            type: 'hello',
            activeProjectId: projectState.activeProjectId,
            activeProjectName: projectState.activeProject?.name || null,
          })
        );
      };

      ws.onmessage = async (event) => {
        try {
          const msg = JSON.parse(String(event.data || ''));
          if (msg?.type === 'tool_call' && typeof msg.requestId === 'string') {
            try {
              const result = await executeCanvasMcpTool(String(msg.toolName || ''), msg.args || {});
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'tool_result', requestId: msg.requestId, ok: true, result }));
              }
            } catch (error) {
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(
                  JSON.stringify({
                    type: 'tool_result',
                    requestId: msg.requestId,
                    ok: false,
                    error: error instanceof Error ? error.message : String(error),
                  })
                );
              }
            }
          }
        } catch {
          // ignore invalid frame
        }
      };

      ws.onclose = () => {
        this.socket = null;
        if (!this.stopped) {
          const delayMs = Math.min(15000, 1500 * Math.pow(2, this.retryAttempt++));
          this.reconnectTimer = setTimeout(() => this.connect(), delayMs);
        }
      };

      ws.onerror = () => {
        // onclose will trigger backoff reconnect
      };
    } catch {
      // ignore offline
    }
  }
}
