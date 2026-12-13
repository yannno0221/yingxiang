import { useCanvasStore } from '../store/canvasStore';
import { useProjectStore } from '../store/projectStore';
import { NativeBackendBridge } from './nativeBackendBridge';
import type { AspectRatio, StickyNoteColor } from '../types';

function summarizeImageRef(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value) return undefined;
  if (value.startsWith('data:image/')) {
    return `[inline-data-uri ${Math.round(value.length / 1024)}KB]`;
  }
  return value;
}

function summarizeNode(node: any, includePrompts = true) {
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
  };

  if (node.type === 'stickyNote') {
    base.color = data.color;
    if (includePrompts) base.content = data.content || '';
  } else if (node.type === 'textNode') {
    if (includePrompts) {
      base.prompt = data.prompt || '';
      base.extractedPrompt = data.extractedPrompt || '';
      base.extractedPromptZh = data.extractedPromptZh || '';
    }
  } else if (node.type === 'groupFrame') {
    base.color = data.color;
    base.isCollapsed = Boolean(data.isCollapsed);
    base.childNodeIds = Array.isArray(data.childNodeIds) ? data.childNodeIds : [];
  } else {
    base.aspectRatio = params.aspectRatio || 'auto';
    base.model = params.model || '';
    base.localPath = data.localPath || undefined;
    base.resultImage = summarizeImageRef(data.resultImageUrl);
    base.hasResult = Boolean(data.resultImageUrl);
    if (includePrompts) {
      base.prompt = params.prompt || '';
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
    throw new Error('当前位于工程大厅，尚未打开任何画布。请先调用 canvas_list_projects 和 canvas_open_project 打开一个画布工程。');
  }
  return { projectState, canvasState: useCanvasStore.getState() };
}

export async function executeCanvasMcpTool(toolName: string, rawArgs: Record<string, any> = {}): Promise<any> {
  const args = rawArgs && typeof rawArgs === 'object' ? rawArgs : {};

  switch (toolName) {
    case 'canvas_list_projects': {
      const projectStore = useProjectStore.getState();
      if (projectStore.projects.length === 0) {
        await projectStore.loadProjects();
      }
      const latest = useProjectStore.getState();
      return {
        activeProjectId: latest.activeProjectId,
        projects: latest.projects.map((p) => ({
          id: p.id,
          name: p.name,
          nodeCount: p.nodeCount,
          updatedAt: p.updatedAt,
          isActive: p.id === latest.activeProjectId,
        })),
      };
    }

    case 'canvas_open_project': {
      const projectId = String(args.projectId || '').trim();
      if (!projectId) throw new Error('缺少必需参数 projectId');
      const projectStore = useProjectStore.getState();
      if (projectStore.projects.length === 0) {
        await projectStore.loadProjects();
      }
      const target = useProjectStore.getState().projects.find((p) => p.id === projectId);
      if (!target) {
        throw new Error(`未找到 ID 为 "${projectId}" 的画布工程`);
      }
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

    case 'canvas_get_state': {
      const { projectState, canvasState } = ensureActiveCanvas();
      const includePrompts = args.includePrompts !== false;
      return {
        project: {
          id: projectState.activeProjectId,
          name: projectState.activeProject?.name || '',
        },
        viewport: canvasState.viewport,
        nodesCount: canvasState.nodes.length,
        edgesCount: canvasState.edges.length,
        nodes: canvasState.nodes.map((node) => summarizeNode(node, includePrompts)),
        edges: canvasState.edges.map((edge) => ({
          id: edge.id,
          source: edge.source,
          target: edge.target,
        })),
      };
    }

    case 'canvas_create_image_node': {
      const { canvasState } = ensureActiveCanvas();
      const prompt = String(args.prompt || '').trim();
      if (!prompt) throw new Error('缺少必需参数 prompt');
      const parentNodeId = typeof args.parentNodeId === 'string' && args.parentNodeId.trim() ? args.parentNodeId.trim() : undefined;
      const targetPos =
        typeof args.x === 'number' && typeof args.y === 'number'
          ? { x: args.x, y: args.y }
          : undefined;

      let nodeId: string | null = null;
      if (parentNodeId) {
        const parentExists = canvasState.nodes.some((n) => n.id === parentNodeId);
        if (!parentExists) throw new Error(`未找到上游节点 "${parentNodeId}"`);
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
      if (typeof args.aspectRatio === 'string' && parentNodeId) {
        useCanvasStore.getState().updateNodeParams(nodeId, { aspectRatio: args.aspectRatio as AspectRatio });
      }

      if (args.autoGenerate === true) {
        void useCanvasStore.getState().triggerGeneration(nodeId);
      }

      const created = useCanvasStore.getState().nodes.find((n) => n.id === nodeId);
      return {
        success: true,
        nodeId,
        autoGenerateTriggered: args.autoGenerate === true,
        node: created ? summarizeNode(created, true) : { id: nodeId },
      };
    }

    case 'canvas_create_text_node': {
      const { canvasState } = ensureActiveCanvas();
      const parentNodeId = typeof args.parentNodeId === 'string' && args.parentNodeId.trim() ? args.parentNodeId.trim() : undefined;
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

      const created = useCanvasStore.getState().nodes.find((n) => n.id === nodeId);
      return {
        success: true,
        nodeId,
        node: created ? summarizeNode(created, true) : { id: nodeId },
      };
    }

    case 'canvas_create_sticky_note': {
      const { canvasState } = ensureActiveCanvas();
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
      return {
        success: true,
        nodeId: noteId,
        node: created ? summarizeNode(created, true) : { id: noteId },
      };
    }

    case 'canvas_update_node': {
      const { canvasState } = ensureActiveCanvas();
      const nodeId = String(args.nodeId || '').trim();
      if (!nodeId) throw new Error('缺少必需参数 nodeId');
      const target = canvasState.nodes.find((n) => n.id === nodeId);
      if (!target) throw new Error(`未找到节点 "${nodeId}"`);

      const dataPatch: Record<string, any> = {};
      if (typeof args.title === 'string') dataPatch.title = args.title;
      if (target.type === 'stickyNote') {
        if (typeof args.content === 'string') dataPatch.content = args.content;
      } else if (target.type === 'textNode') {
        if (typeof args.prompt === 'string') dataPatch.prompt = args.prompt;
        if (typeof args.content === 'string') {
          dataPatch.extractedPrompt = args.content;
          dataPatch.hasRun = true;
        }
      } else {
        if (typeof args.prompt === 'string' || typeof args.aspectRatio === 'string') {
          canvasState.updateNodeParams(nodeId, {
            ...(typeof args.prompt === 'string' ? { prompt: args.prompt } : {}),
            ...(typeof args.aspectRatio === 'string' ? { aspectRatio: args.aspectRatio as AspectRatio } : {}),
          });
        }
      }

      if (Object.keys(dataPatch).length > 0) {
        useCanvasStore.getState().updateNodeData(nodeId, dataPatch);
      }

      const updated = useCanvasStore.getState().nodes.find((n) => n.id === nodeId);
      return {
        success: true,
        node: updated ? summarizeNode(updated, true) : { id: nodeId },
      };
    }

    case 'canvas_connect_nodes': {
      const { canvasState } = ensureActiveCanvas();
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

      return {
        success: true,
        sourceId,
        targetId,
        edgesCount: useCanvasStore.getState().edges.length,
      };
    }

    case 'canvas_trigger_generation': {
      const { canvasState } = ensureActiveCanvas();
      const nodeId = String(args.nodeId || '').trim();
      if (!nodeId) throw new Error('缺少必需参数 nodeId');
      const target = canvasState.nodes.find((n) => n.id === nodeId);
      if (!target) throw new Error(`未找到节点 "${nodeId}"`);

      const waitForCompletion = args.waitForCompletion !== false;
      const timeoutMs = typeof args.timeoutMs === 'number' ? Math.max(5000, Math.min(240000, args.timeoutMs)) : 90000;

      const genPromise = target.type === 'textNode'
        ? canvasState.triggerTextGeneration(nodeId)
        : canvasState.triggerGeneration(nodeId);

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
        node: latest ? summarizeNode(latest, true) : { id: nodeId },
      };
    }

    case 'canvas_delete_nodes': {
      const { canvasState } = ensureActiveCanvas();
      const nodeIds = Array.isArray(args.nodeIds)
        ? args.nodeIds.map((id: unknown) => String(id).trim()).filter(Boolean)
        : [];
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

    case 'canvas_tidy_layout': {
      const { canvasState } = ensureActiveCanvas();
      canvasState.tidyUpLayout();
      return {
        success: true,
        nodesCount: useCanvasStore.getState().nodes.length,
        message: '已自动规整当前画布排版',
      };
    }

    default:
      throw new Error(`未知画布工具: ${toolName}`);
  }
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
