import React, { useEffect, useCallback, useState, useRef, useLayoutEffect } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Controls,
  ControlButton,
  MiniMap,
  useReactFlow,
  NodeTypes,
  Connection,
  SelectionMode,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { ImageIcon, FileText, StickyNote, Paintbrush, SlidersHorizontal, Plus, Minus, Maximize2, LayoutGrid } from 'lucide-react';
import { isGlobalShortcutBlocked, matchesShortcut, shortcutFromEvent, shortcutReleased, type ShortcutAction } from '../../services/shortcuts';

import { ImageNode } from './ImageNode';
import { TextNode } from './TextNode';
import { GroupFrameNode } from './GroupFrameNode';
import { StickyNoteNode } from './StickyNoteNode';
import { SketchNode } from './SketchNode';
import { CompareNode } from './CompareNode';
import { ContextToolbar } from './ContextToolbar';
import { BatchActionBar } from './BatchActionBar';
import { CanvasHeader } from './CanvasHeader';
import { CanvasContextMenu, ContextMenuProps } from './CanvasContextMenu';
import { SmartGuideOverlay } from './SmartGuideOverlay';
import { SmartGuidesEngine } from '../../services/smartGuides';
import { useCanvasStore } from '../../store/canvasStore';
import { db } from '../../db';
import { ImageCacheService } from '../../services/imageCache';
import { NativeBackendBridge } from '../../services/nativeBackendBridge';
import { BATCH_IMAGE_DRAG_TYPE, HISTORY_GALLERY_DRAG_TYPE, parseBatchImageDragPayload, parseHistoryGalleryDragPayload } from '../../services/historyGallery';
import { useProjectStore } from '../../store/projectStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useCanvasWorkspaceStore } from '../../store/canvasWorkspaceStore';
import { useToast } from '../common/Toast';
import { DesktopAdapter } from '../../services/desktopAdapter';
import { WebImageAssetService } from '../../services/webImageAssets';
import { sanitizeNodesForPersistence } from '../../store/generationRegistry';

const nodeTypes: NodeTypes = {
  imageNode: ImageNode as any,
  textNode: TextNode as any,
  groupFrameNode: GroupFrameNode as any,
  stickyNoteNode: StickyNoteNode as any,
  sketchNode: SketchNode as any,
  compareNode: CompareNode as any,
};

const CanvasInner: React.FC = () => {
  const nodes = useCanvasStore((s) => s.nodes);
  const edges = useCanvasStore((s) => s.edges);
  const selectedNodeId = useCanvasStore((s) => s.selectedNodeId);
  const selectedNodeIds = useCanvasStore((s) => s.selectedNodeIds);
  const isSpacePanning = useCanvasStore((s) => s.isSpacePanning);
  const setIsSpacePanning = useCanvasStore((s) => s.setIsSpacePanning);
  const onNodesChange = useCanvasStore((s) => s.onNodesChange);
  const onEdgesChange = useCanvasStore((s) => s.onEdgesChange);
  const onConnect = useCanvasStore((s) => s.onConnect);
  const evolveFromNode = useCanvasStore((s) => s.evolveFromNode);
  const setViewport = useCanvasStore((s) => s.setViewport);
  const addNode = useCanvasStore((s) => s.addNode);
  const addTextNode = useCanvasStore((s) => s.addTextNode);
  const addStickyNote = useCanvasStore((s) => s.addStickyNote);
  const addSketchNode = useCanvasStore((s) => s.addSketchNode);
  const deleteNode = useCanvasStore((s) => s.deleteNode);
  const deleteSelectedNodes = useCanvasStore((s) => s.deleteSelectedNodes);
  const clearSelection = useCanvasStore((s) => s.clearSelection);
  const copyNode = useCanvasStore((s) => s.copyNode);
  const pasteNode = useCanvasStore((s) => s.pasteNode);
  const duplicateNode = useCanvasStore((s) => s.duplicateNode);
  const undo = useCanvasStore((s) => s.undo);
  const redo = useCanvasStore((s) => s.redo);
  const initCanvas = useCanvasStore((s) => s.initCanvas);

  const activeProject = useProjectStore((s) => s.activeProject);
  const flow = useReactFlow();
  const { toast } = useToast();

  const [contextMenu, setContextMenu] = useState<Omit<ContextMenuProps, 'onClose'> | null>(null);
  const [spawnMenu, setSpawnMenu] = useState<{ clientX: number; clientY: number; flowX: number; flowY: number; sourceId?: string } | null>(null);
  const spawnMenuRef = useRef<HTMLDivElement>(null);
  const hoveredConnectNodeRef = useRef<HTMLElement | null>(null);
  const lastHoveredConnectTargetRef = useRef<string | null>(null);
  const cleanupConnectDragRef = useRef<(() => void) | null>(null);
  const connectFlowRafRef = useRef<number | null>(null);
  const connectFlowAngleRef = useRef<number>(0);
  const isSettingsOpen = useSettingsStore((state) => state.isSettingsOpen);

  const clearConnectHover = useCallback(() => {
    if (connectFlowRafRef.current !== null) {
      cancelAnimationFrame(connectFlowRafRef.current);
      connectFlowRafRef.current = null;
    }
    const hovered = hoveredConnectNodeRef.current;
    if (hovered) {
      hovered.removeAttribute('data-connect-hover');
      hovered.style.removeProperty('--connect-tilt-x');
      hovered.style.removeProperty('--connect-tilt-y');
      hovered.style.removeProperty('--connect-angle');
      hoveredConnectNodeRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cleanupConnectDragRef.current?.();
      clearConnectHover();
    };
  }, [clearConnectHover]);

  useEffect(() => {
    if (isSettingsOpen) {
      setSpawnMenu(null);
      setContextMenu(null);
      setIsSpacePanning(false);
    }
  }, [isSettingsOpen, setIsSpacePanning]);

  useLayoutEffect(() => {
    const menu = spawnMenuRef.current;
    if (!spawnMenu || !menu) return;
    const edge = 8;
    menu.style.left = Math.max(edge, Math.min(spawnMenu.clientX, window.innerWidth - menu.offsetWidth - edge)) + 'px';
    menu.style.top = Math.max(edge, Math.min(spawnMenu.clientY, window.innerHeight - menu.offsetHeight - edge)) + 'px';
    menu.querySelector('button')?.focus({ preventScroll: true });

    const close = () => setSpawnMenu(null);
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !menu.contains(event.target)) close();
    };
    const closeWithEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      close();
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeWithEscape);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeWithEscape);
      window.removeEventListener('resize', close);
    };
  }, [spawnMenu]);

  const canvasEdgeType = useSettingsStore((s) => s.canvasEdgeType || 'smoothstep');

  // 连线发光逻辑重构：常态下一直保持不发光的正常状态；在用户选择一个节点之后，与节点连接的所有连线都发光！
  const renderedEdges = React.useMemo(() => {
    const activeSelectedSet = new Set<string>();
    if (selectedNodeId) activeSelectedSet.add(selectedNodeId);
    if (selectedNodeIds && selectedNodeIds.length > 0) {
      selectedNodeIds.forEach((id) => activeSelectedSet.add(id));
    }

    return edges.map((e) => {
      // 连线只保留一根干净的线：历史工程里写入的 label / 徽章样式一律不再渲染。
      const { label: _label, labelStyle: _labelStyle, labelBgStyle: _labelBgStyle, labelBgPadding: _labelBgPadding, ...plainEdge } = e as typeof e & {
        labelStyle?: unknown; labelBgStyle?: unknown; labelBgPadding?: unknown;
      };
      const isConnectedToSelected =
        activeSelectedSet.size > 0 &&
        (activeSelectedSet.has(e.source) || activeSelectedSet.has(e.target));

      if (isConnectedToSelected) {
        return {
          ...plainEdge,
          animated: true,
          className: 'react-flow__edge edge-selected-active animated',
          style: {
            ...e.style,
            stroke: 'var(--color-edge-active)',
            strokeWidth: 3,
            filter: 'drop-shadow(0 0 6px var(--color-edge-glow-strong)) drop-shadow(0 0 12px var(--color-edge-glow))',
            opacity: 1,
          },
        };
      }

      // 常态：始终不发光的静止连线，但必须清晰可读。
      // 这里直接用主题令牌（而不是写死的 rgba），深浅两套主题都成立：
      // 之前的 0.25 白色 + opacity 0.65 叠加后只剩约 0.16 不透明度，几乎看不见。
      return {
        ...plainEdge,
        animated: false,
        className: 'react-flow__edge edge-dormant-normal',
        style: {
          ...e.style,
          stroke: 'var(--color-edge)',
          strokeWidth: 2,
          filter: 'none',
          opacity: 1,
        },
      };
    });
  }, [edges, selectedNodeId, selectedNodeIds]);

  // Smart Guides Snapping Handler
  const handleNodeDragStart = useCallback(() => {
    useCanvasStore.getState().setIsNodeDragging(true);
    setContextMenu(null);
    setSpawnMenu(null);
  }, []);

  const handleNodeDrag = useCallback((_: any, node: any) => {
    useCanvasStore.getState().setIsNodeDragging(true);
    const { smartGuidesEnabled = true, snapThreshold = 8 } = useSettingsStore.getState();
    if (!smartGuidesEnabled) {
      useCanvasStore.getState().setActiveGuideLines([]);
      return;
    }

    const allNodes = useCanvasStore.getState().nodes;
    const result = SmartGuidesEngine.calculateSnap(
      {
        id: node.id,
        position: node.position,
        width: node.data?.width || node.measured?.width || node.width || 420,
        height: node.data?.height || node.measured?.height || node.height || 480,
      },
      allNodes,
      { snapThreshold, enabled: smartGuidesEnabled }
    );

    useCanvasStore.getState().setActiveGuideLines(result.guideLines);

    if (
      result.guideLines.length > 0 &&
      (result.snappedPosition.x !== node.position.x || result.snappedPosition.y !== node.position.y)
    ) {
      node.position.x = result.snappedPosition.x;
      node.position.y = result.snappedPosition.y;
    }
  }, []);

  const handleNodeDragStop = useCallback(() => {
    useCanvasStore.getState().setIsNodeDragging(false);
    useCanvasStore.getState().setActiveGuideLines([]);
    useCanvasStore.getState().triggerAutoSave();
  }, []);

  // Track the connection gesture until it lands on a handle or the pane.
  const connectingNodeRef = useRef<{
    nodeId: string | null;
    handleId: string | null;
    handleType: string | null;
  } | null>(null);
  const didConnectToHandleRef = useRef(false);

  // Initialize canvas from active project data
  useEffect(() => {
    if (!activeProject) return;
    let cancelled = false;
    let cancelWarmUp = () => {};
    const projectId = activeProject.id;
    void ImageCacheService.restoreProjectNodes(activeProject.nodes || []).then((nodes) => {
      if (cancelled) return;
      const latestActive = useProjectStore.getState().activeProject;
      const effectiveNodes = latestActive?.id === projectId && latestActive.updatedAt > activeProject.updatedAt
        ? (latestActive.nodes || nodes)
        : nodes;
      const effectiveEdges = latestActive?.id === projectId ? (latestActive.edges || []) : (activeProject.edges || []);
      const effectiveViewport = latestActive?.id === projectId ? latestActive.viewport : activeProject.viewport;
      initCanvas(effectiveNodes, effectiveEdges, effectiveViewport, projectId);
      const pendingSelection = useCanvasWorkspaceStore.getState().consumePendingSelection(projectId);
      if (pendingSelection) {
        const nodeIdSet = new Set(effectiveNodes.map((node) => node.id));
        const validSelectedIds = pendingSelection.selectedNodeIds.filter((id) => nodeIdSet.has(id));
        const validSelectedId =
          pendingSelection.selectedNodeId && nodeIdSet.has(pendingSelection.selectedNodeId)
            ? pendingSelection.selectedNodeId
            : (validSelectedIds[0] || null);
        if (validSelectedId || validSelectedIds.length > 0) {
          useCanvasStore.setState({ selectedNodeId: validSelectedId, selectedNodeIds: validSelectedIds });
        }
      }
      if (effectiveNodes.some((node) => ImageCacheService.hasInlineImageData(node.data)) || activeProject.thumbnailUrl?.startsWith('data:image/')) {
        useCanvasStore.setState({ isSaving: false, saveStatusText: '图片仍未安全存储，已暂停工程同步' });
      }
      if (effectiveViewport) flow.setViewport(effectiveViewport);
      // Only legacy HTTP image assets need an offline-cache warm-up. Local
      // output URLs are already durable and should not trigger a full-project
      // database rewrite each time a canvas is opened.
      const isRemoteImage = (value: unknown) => typeof value === 'string' && /^https?:\/\//i.test(value);
      const warmUpNodes = effectiveNodes.filter((node) => {
        const data = node.data || {};
        return [
          data.resultImageUrl,
          data.originalImageUrl,
          data.annotationMaskDataUrl,
          data.annotationSourceImageUrl,
          data.annotationPreviewUrl,
          data.params?.sourceImageUrl,
          ...(data.params?.referenceImages || []).map((reference: any) => reference.imageUrl),
          ...(data.variations || []).map((variation: any) => variation.imageUrl),
        ].some(isRemoteImage);
      });
      const warmUp = () => {
        if (cancelled || warmUpNodes.length === 0) return;
        void Promise.all(warmUpNodes.map((node) => ImageCacheService.persistNodeImages(node)))
          .then(async (durableNodes) => {
            if (cancelled || useProjectStore.getState().activeProjectId !== projectId) return;
            const durableById = new Map(durableNodes.map((node) => [node.id, node]));
            const mergedNodes = effectiveNodes.map((node) => durableById.get(node.id) || node);
            const persistedNodes = sanitizeNodesForPersistence(mergedNodes, projectId);
            await db.projects.update(projectId, { nodes: persistedNodes, nodeCount: persistedNodes.length });
            if (db.projectCards) await db.projectCards.update(projectId, { nodeCount: persistedNodes.length });
            const currentProject = useProjectStore.getState().activeProject;
            if (currentProject?.id === projectId) {
              void NativeBackendBridge.syncToSqlite({
                project: {
                  id: currentProject.id,
                  title: currentProject.name,
                  description: currentProject.description,
                  viewport: currentProject.viewport,
                  createdAt: currentProject.createdAt,
                  updatedAt: Date.now(),
                },
                nodes: persistedNodes,
                edges: useCanvasStore.getState().edges,
              });
            }
            await ImageCacheService.pruneOutputBackedCaches(persistedNodes);
            useCanvasStore.setState((state) => ({
              nodes: state.nodes.map((node) => durableById.get(node.id) || node),
            }));
            useProjectStore.setState((state) => ({
              activeProject: state.activeProject?.id === projectId ? { ...state.activeProject, nodes: mergedNodes } : state.activeProject,
              projects: state.projects.map((project) => project.id === projectId ? { ...project, nodeCount: mergedNodes.length } : project),
            }));
          })
          .catch((error) => console.warn('Canvas image persistence warm-up failed:', error));
      };
      const idleWindowApi = typeof window !== 'undefined'
        ? window as Window & { requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void }
        : null;
      const requestIdleCallback = idleWindowApi && typeof (idleWindowApi as any).requestIdleCallback === 'function'
        ? (idleWindowApi as any).requestIdleCallback as (callback: () => void, options?: { timeout: number }) => number
        : null;
      const cancelIdleCallback = idleWindowApi && typeof (idleWindowApi as any).cancelIdleCallback === 'function'
        ? (idleWindowApi as any).cancelIdleCallback as (id: number) => void
        : null;
      const idleWindow = requestIdleCallback
        ? requestIdleCallback(warmUp, { timeout: 3000 })
        : window.setTimeout(warmUp, 1200);
      cancelWarmUp = () => {
        if (requestIdleCallback && cancelIdleCallback) cancelIdleCallback(idleWindow as number);
        else if (typeof idleWindow === 'number') window.clearTimeout(idleWindow);
      };
    }).catch((error) => {
      console.warn('Canvas image restoration failed:', error);
      if (!cancelled) initCanvas(activeProject.nodes || [], activeProject.edges || [], activeProject.viewport, projectId);
    });
    return () => {
      cancelled = true;
      cancelWarmUp();
    };
  }, [activeProject?.id]);

  const openSpawnMenu = useCallback((clientX: number, clientY: number, sourceId?: string) => {
    if (useSettingsStore.getState().isSettingsOpen || useCanvasStore.getState().activeAnnotationNodeId) return;
    const position = flow.screenToFlowPosition({ x: clientX, y: clientY });
    setContextMenu(null);
    setSpawnMenu((current) => current?.clientX === clientX && current.clientY === clientY && current.sourceId === sourceId
      ? current
      : { clientX, clientY, flowX: position.x, flowY: position.y, sourceId });
  }, [flow]);

  const handlePaneClick = useCallback((event: React.MouseEvent) => {
    clearSelection();
    setContextMenu(null);
    if (event.detail === 2) openSpawnMenu(event.clientX, event.clientY);
    else setSpawnMenu(null);
  }, [clearSelection, openSpawnMenu]);

  const handleContainerDoubleClick = useCallback((event: React.MouseEvent) => {
    if (!(event.target instanceof Element) || !event.target.matches('.react-flow__pane')) return;
    clearSelection();
    openSpawnMenu(event.clientX, event.clientY);
  }, [clearSelection, openSpawnMenu]);

  // Connection Start: record which node & handle initiated the drag, and highlight hovered target nodes
  const findConnectTargetNode = useCallback((clientX: number, clientY: number, sourceNodeId: string): { nodeEl: HTMLElement; targetId: string } | null => {
    const candidates = document.elementsFromPoint
      ? document.elementsFromPoint(clientX, clientY)
      : [];
    let nodeEl =
      candidates
        .map((el) => (el instanceof HTMLElement ? el.closest('.react-flow__node') : null))
        .find((el): el is HTMLElement => el instanceof HTMLElement) || null;

    if (!nodeEl) {
      const allNodes = document.querySelectorAll('.react-flow__node[data-id]');
      for (const candidate of Array.from(allNodes)) {
        if (!(candidate instanceof HTMLElement)) continue;
        const rect = candidate.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) continue;
        const pad = 18;
        if (
          clientX >= rect.left - pad &&
          clientX <= rect.right + pad &&
          clientY >= rect.top - pad &&
          clientY <= rect.bottom + pad
        ) {
          nodeEl = candidate;
          break;
        }
      }
    }

    const targetId = nodeEl?.getAttribute('data-id');
    const targetType = targetId
      ? useCanvasStore.getState().nodes.find((node) => node.id === targetId)?.type
      : undefined;
    if (!nodeEl || !targetId || targetId === sourceNodeId || targetType === 'stickyNoteNode' || targetType === 'groupFrameNode') {
      return null;
    }
    return { nodeEl, targetId };
  }, []);

  const handleConnectStart = useCallback((_: any, params: any) => {
    cleanupConnectDragRef.current?.();
    clearConnectHover();
    lastHoveredConnectTargetRef.current = null;
    connectingNodeRef.current = params;
    didConnectToHandleRef.current = false;

    const sourceNodeId = params?.nodeId;
    const sourceNodeType = sourceNodeId
      ? useCanvasStore.getState().nodes.find((node) => node.id === sourceNodeId)?.type
      : undefined;
    if (!sourceNodeId || sourceNodeType === 'stickyNoteNode' || sourceNodeType === 'groupFrameNode') return;

    const onPointerMove = (moveEvent: PointerEvent) => {
      const hit = findConnectTargetNode(moveEvent.clientX, moveEvent.clientY, sourceNodeId);
      if (!hit) {
        lastHoveredConnectTargetRef.current = null;
        clearConnectHover();
        return;
      }

      const { nodeEl, targetId } = hit;
      lastHoveredConnectTargetRef.current = targetId;
      const isNewHoverTarget = hoveredConnectNodeRef.current !== nodeEl;
      if (hoveredConnectNodeRef.current && isNewHoverTarget) {
        clearConnectHover();
      }

      const rect = nodeEl.getBoundingClientRect();
      const nx = rect.width > 0 ? Math.max(-0.5, Math.min(0.5, (moveEvent.clientX - rect.left) / rect.width - 0.5)) : 0;
      const ny = rect.height > 0 ? Math.max(-0.5, Math.min(0.5, (moveEvent.clientY - rect.top) / rect.height - 0.5)) : 0;
      const tiltX = (-ny * 6).toFixed(2);
      const tiltY = (nx * 6).toFixed(2);

      nodeEl.setAttribute('data-connect-hover', 'true');
      nodeEl.style.setProperty('--connect-tilt-x', `${tiltX}deg`);
      nodeEl.style.setProperty('--connect-tilt-y', `${tiltY}deg`);
      hoveredConnectNodeRef.current = nodeEl;

      if (isNewHoverTarget) {
        const dx = moveEvent.clientX - (rect.left + rect.width / 2);
        const dy = moveEvent.clientY - (rect.top + rect.height / 2);
        const pointerAngle = (Math.atan2(dx, -dy) * 180) / Math.PI;
        const startAngle = pointerAngle - 318;
        connectFlowAngleRef.current = startAngle;
        nodeEl.style.setProperty('--connect-angle', `${startAngle.toFixed(1)}deg`);

        const prefersReducedMotion =
          typeof window !== 'undefined' &&
          typeof window.matchMedia === 'function' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!prefersReducedMotion) {
          let previous = performance.now();
          const tick = (now: number) => {
            if (hoveredConnectNodeRef.current !== nodeEl) {
              connectFlowRafRef.current = null;
              return;
            }
            const elapsed = now - previous;
            previous = now;
            const next = connectFlowAngleRef.current + (360 * elapsed) / 2600;
            connectFlowAngleRef.current = next;
            nodeEl.style.setProperty('--connect-angle', `${next.toFixed(1)}deg`);
            connectFlowRafRef.current = requestAnimationFrame(tick);
          };
          connectFlowRafRef.current = requestAnimationFrame(tick);
        }
      }
    };

    const stopListening = () => {
      window.removeEventListener('pointermove', onPointerMove, true);
      window.removeEventListener('pointerup', stopListening, true);
      window.removeEventListener('pointercancel', stopListening, true);
      cleanupConnectDragRef.current = null;
      clearConnectHover();
    };

    window.addEventListener('pointermove', onPointerMove, true);
    window.addEventListener('pointerup', stopListening, true);
    window.addEventListener('pointercancel', stopListening, true);
    cleanupConnectDragRef.current = stopListening;
  }, [clearConnectHover, findConnectTargetNode]);

  // Connection Success: user successfully hooked up to an existing node's handle
  const handleConnect = useCallback(
    (connection: Connection) => {
      didConnectToHandleRef.current = true;
      const currentNodes = useCanvasStore.getState().nodes;
      const targetNode = currentNodes.find((node) => node.id === connection.target);
      const sourceNode = currentNodes.find((node) => node.id === connection.source);
      if (sourceNode?.type === 'stickyNoteNode' || targetNode?.type === 'stickyNoteNode') {
        return;
      }
      onConnect(connection);
    },
    [onConnect]
  );

  // Connection End: connect automatically if dropped over a highlighted card, otherwise spawn on empty pane
  const handleConnectEnd = useCallback(
    (event: any) => {
      cleanupConnectDragRef.current?.();
      clearConnectHover();
      const hoveredTargetId = lastHoveredConnectTargetRef.current;
      lastHoveredConnectTargetRef.current = null;
      const connecting = connectingNodeRef.current;
      connectingNodeRef.current = null;

      // If already connected to an existing handle or missing source node info, do nothing
      if (didConnectToHandleRef.current || !connecting?.nodeId) {
        didConnectToHandleRef.current = false;
        return;
      }

      const clientX = 'clientX' in event ? event.clientX : event.changedTouches?.[0]?.clientX;
      const clientY = 'clientY' in event ? event.clientY : event.changedTouches?.[0]?.clientY;
      const target = event.target as HTMLElement | null;
      const domNodeId = target?.closest?.('.react-flow__node[data-id]')?.getAttribute?.('data-id') || null;
      const hitTarget = hoveredTargetId
        || (clientX !== undefined && clientY !== undefined ? findConnectTargetNode(clientX, clientY, connecting.nodeId)?.targetId : null)
        || (domNodeId && domNodeId !== connecting.nodeId ? domNodeId : null);

      if (hitTarget && hitTarget !== connecting.nodeId) {
        const hitNode = useCanvasStore.getState().nodes.find((n) => n.id === hitTarget);
        if (hitNode && hitNode.type !== 'stickyNoteNode' && hitNode.type !== 'groupFrameNode') {
          if (connecting.handleType === 'target') {
            handleConnect({
              source: hitTarget,
              sourceHandle: 'source',
              target: connecting.nodeId,
              targetHandle: connecting.handleId || 'target',
            });
          } else {
            handleConnect({
              source: connecting.nodeId,
              sourceHandle: connecting.handleId || 'source',
              target: hitTarget,
              targetHandle: 'target',
            });
          }
          didConnectToHandleRef.current = false;
          return;
        }
      }

      // If dropped onto an existing handle/header/button without a valid card target, do not spawn
      if (
        target &&
        (target.closest('.react-flow__handle') ||
          target.closest('.react-flow__node') ||
          target.closest('header') ||
          target.closest('button'))
      ) {
        return;
      }

      if (clientX === undefined || clientY === undefined) {
        return;
      }

      const dropFlowPos = flow.screenToFlowPosition({ x: clientX, y: clientY });
      const sourceNode = useCanvasStore.getState().nodes.find((n) => n.id === connecting.nodeId);

      if (!sourceNode) return;

      // Check distance: avoid creating node if user just clicked or barely moved
      const defaultWidth = sourceNode.type === 'textNode' ? 320 : sourceNode.type === 'sketchNode' ? 380 : 420;
      const defaultHeight = sourceNode.type === 'textNode' ? 180 : sourceNode.type === 'sketchNode' ? 450 : 480;
      const sourceRightX = sourceNode.position.x + (sourceNode.data.width || defaultWidth);
      const sourceMidY = sourceNode.position.y + (sourceNode.data.height || defaultHeight) / 2;
      const distance = Math.hypot(dropFlowPos.x - sourceRightX, dropFlowPos.y - sourceMidY);

      if (distance < 40) {
        return;
      }

      // 不直接建节点：先让用户选择新建文本节点还是图片节点
      openSpawnMenu(clientX, clientY, sourceNode.id);
    },
    [flow, openSpawnMenu, clearConnectHover, findConnectTargetNode, handleConnect]
  );

  // Handle Context Menu on Pane
  const handlePaneContextMenu = useCallback(
    (event: any) => {
      event.preventDefault();
      const position = flow.screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });

      setContextMenu({
        x: event.clientX,
        y: event.clientY,
        canvasX: position.x,
        canvasY: position.y,
        targetNodeId: null,
      });
    },
    [flow]
  );

  // Handle Context Menu on Node (never trigger single-node toolbar or prompt composer)
  const handleNodeContextMenu = useCallback(
    (event: any, node: any) => {
      event.preventDefault();
      event.stopPropagation();
      const { selectedNodeIds, clearSelection } = useCanvasStore.getState();
      if (!(selectedNodeIds.length > 1 && selectedNodeIds.includes(node.id))) {
        clearSelection();
      }

      const position = flow.screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });

      setContextMenu({
        x: event.clientX,
        y: event.clientY,
        canvasX: position.x,
        canvasY: position.y,
        targetNodeId: node.id,
      });
    },
    [flow]
  );

  useEffect(() => {
    let heldPanKey = '';
    const stopPanning = () => {
      if (!heldPanKey) return;
      heldPanKey = '';
      setIsSpacePanning(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      const settings = useSettingsStore.getState();
      const canvas = useCanvasStore.getState();
      if (settings.isSettingsOpen || canvas.activeAnnotationNodeId || isGlobalShortcutBlocked(event) ||
          (event.target instanceof Element && event.target.closest('[data-shortcut-scope="assistant"]'))) return;

      const matches = (action: ShortcutAction) => matchesShortcut(event, settings, action);
      if (matches('pan')) {
        if (event.key === ' ' && event.target instanceof Element && event.target.closest('button, a, [role="button"]')) return;
        event.preventDefault();
        heldPanKey = shortcutFromEvent(event);
        setIsSpacePanning(true);
        return;
      }
      if (event.repeat) return;
      if (event.key === 'Escape') {
        clearSelection();
        setContextMenu(null);
        return;
      }

      const { selectedNodeIds, selectedNodeId } = canvas;
      if (matches('delete') && selectedNodeIds.length > 0) {
        event.preventDefault();
        if (selectedNodeIds.length > 1) deleteSelectedNodes();
        else if (selectedNodeId) deleteNode(selectedNodeId);
        toast('已删除选中节点', 'info');
      } else if (matches('copy') && selectedNodeId) {
        event.preventDefault();
        if (copyNode(selectedNodeId)) toast('节点数据已复制', 'info');
      } else if (matches('paste')) {
        if (pasteNode()) {
          event.preventDefault();
          toast('已粘贴节点', 'success');
        }
      } else if (matches('duplicate') && selectedNodeId) {
        event.preventDefault();
        if (duplicateNode(selectedNodeId)) toast('已生成节点副本', 'success');
      } else if (matches('resetZoom')) {
        event.preventDefault();
        void flow.zoomTo(1, { duration: 300 });
      } else if (matches('undo')) {
        event.preventDefault();
        undo();
      } else if (matches('redo')) {
        event.preventDefault();
        redo();
      } else if (matches('group')) {
        event.preventDefault();
        if (canvas.createFrameFromSelection()) toast('已将选中节点编组为画框', 'success');
      } else if (matches('ungroup')) {
        event.preventDefault();
        const frame = canvas.nodes.find((node) => node.id === selectedNodeId && node.type === 'groupFrameNode');
        if (frame) {
          canvas.ungroupFrame(frame.id);
          toast('已解散当前画框编组', 'success');
        } else {
          toast('请先选中需要解散的画框', 'info');
        }
      }
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      if (heldPanKey && shortcutReleased(event, heldPanKey)) stopPanning();
    };
    const handleWindowBlur = () => {
      stopPanning();
      useCanvasStore.getState().setIsNodeDragging(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
      stopPanning();
      useCanvasStore.getState().setIsNodeDragging(false);
    };
  }, [setIsSpacePanning, deleteNode, deleteSelectedNodes, clearSelection, copyNode, pasteNode, duplicateNode, undo, redo, flow, toast]);

  // System clipboard image paste onto canvas (Ctrl+V with an image in clipboard)
  useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      if (event.defaultPrevented || useSettingsStore.getState().isSettingsOpen) return;
      const activeEl = document.activeElement as HTMLElement | null;
      if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.isContentEditable)) {
        return;
      }

      const items = event.clipboardData?.items;
      const files = event.clipboardData?.files;
      let imageFile: File | null = null;
      if (items) {
        for (let i = 0; i < items.length; i += 1) {
          if (items[i].type.startsWith('image/')) {
            imageFile = items[i].getAsFile();
            if (imageFile) break;
          }
        }
      }
      if (!imageFile && files && files.length > 0) {
        for (let i = 0; i < files.length; i += 1) {
          if (files[i].type.startsWith('image/')) {
            imageFile = files[i];
            break;
          }
        }
      }
      if (!imageFile) return;

      event.preventDefault();
      const centerPos = flow.screenToFlowPosition({
        x: window.innerWidth / 2,
        y: window.innerHeight / 2,
      });
      const placeX = centerPos.x - 190;
      const placeY = centerPos.y - 160;
      const fileName = imageFile.name || 'clipboard-image.png';

      if (!DesktopAdapter.isDesktop) {
        void WebImageAssetService.store(imageFile)
          .then((assetRef) => {
            const createdId = addNode({
              x: placeX,
              y: placeY,
              prompt: '',
              title: '粘贴图片',
              resultImageUrl: assetRef,
              aspectRatio: 'auto',
            });
            toast('已从剪贴板粘贴图片节点', 'success');
          })
          .catch((error) => {
            console.warn('Could not store pasted Web image:', error);
            toast('剪贴板图片保存失败，请检查浏览器存储权限或图片格式', 'error');
          });
        return;
      }

      const reader = new FileReader();
      reader.onload = (ev) => {
        const imgUrl = ev.target?.result as string;
        if (!imgUrl) return;
        const createdId = addNode({
          x: placeX,
          y: placeY,
          prompt: '',
          title: fileName === 'image.png' ? '粘贴图片' : `粘贴: ${fileName.slice(0, 16)}`,
          resultImageUrl: imgUrl,
          aspectRatio: 'auto',
        });
        toast('已从剪贴板粘贴图片节点', 'success');
      };
      reader.readAsDataURL(imageFile);
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [addNode, flow, toast]);

  const comparableSelectedEdge = React.useMemo(() => {
    const selectedEdge = edges.find((edge) => edge.selected);
    if (!selectedEdge) return null;
    const sourceNode = nodes.find((node) => node.id === selectedEdge.source);
    const targetNode = nodes.find((node) => node.id === selectedEdge.target);
    if (!sourceNode || !targetNode) return null;
    const hasSrcImg = Boolean(sourceNode.data?.resultImageUrl || sourceNode.data?.sketchDataUrl || sourceNode.data?.originalImageUrl);
    const hasTgtImg = Boolean(targetNode.data?.resultImageUrl || targetNode.data?.sketchDataUrl || targetNode.data?.originalImageUrl);
    if (!hasSrcImg || !hasTgtImg) return null;
    return { edge: selectedEdge, sourceNode, targetNode };
  }, [edges, nodes]);

  // Drag & drop external images directly onto canvas
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const batchDrag = parseBatchImageDragPayload(e.dataTransfer.getData(BATCH_IMAGE_DRAG_TYPE));
    if (batchDrag) {
      const dropTargetEl = e.target as HTMLElement | null;
      if (dropTargetEl?.closest?.(`.react-flow__node[data-id="${batchDrag.sourceNodeId}"]`)) {
        return;
      }
      const position = flow.screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const createdId = useCanvasStore.getState().extractBatchImageToNode(
        batchDrag.sourceNodeId,
        batchDrag.batchIndex,
        { x: position.x - 190, y: position.y - 160 }
      );
      if (createdId) {
        toast('已从多图节点拆出独立图片节点', 'success');
      }
      return;
    }
    const historyAsset = parseHistoryGalleryDragPayload(e.dataTransfer.getData(HISTORY_GALLERY_DRAG_TYPE));
    if (historyAsset) {
      const position = flow.screenToFlowPosition({ x: e.clientX, y: e.clientY });
      addNode({
        x: position.x - 210,
        y: position.y - 150,
        prompt: historyAsset.prompt,
        title: historyAsset.title + ' (图库引入)',
        resultImageUrl: historyAsset.url,
        resultPrompt: historyAsset.prompt || undefined,
        aspectRatio: 'auto',
      });
      toast('已将历史图库图片放入画布', 'success');
      return;
    }
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      const file = files[0];
      if (file.type.startsWith('image/')) {
        const position = flow.screenToFlowPosition({
          x: e.clientX,
          y: e.clientY,
        });

          if (!DesktopAdapter.isDesktop) {
          void WebImageAssetService.store(file).then((assetRef) => {
            const createdId = addNode({
              x: position.x - 210,
              y: position.y - 150,
              prompt: 'Imported: ' + file.name.replace(/\.[^/.]+$/, ''),
              title: '导入图片: ' + file.name.slice(0, 16),
              resultImageUrl: assetRef,
              aspectRatio: 'auto',
            });
            toast('图片已存入浏览器本地图库并以轻量预览载入画布', 'success');
          }).catch((error) => {
            console.warn('Could not store dropped Web image:', error);
            toast('浏览器无法保存此图片，请检查网站存储空间或图片格式', 'error');
          });
          return;
        }

        const reader = new FileReader();
        reader.onload = (event) => {
          const imgUrl = event.target?.result as string;
          const createdId = addNode({
            x: position.x - 210,
            y: position.y - 150,
            prompt: `Imported: ${file.name.replace(/\.[^/.]+$/, '')}`,
            title: `导入图片: ${file.name.slice(0, 16)}`,
            resultImageUrl: imgUrl,
            aspectRatio: 'auto',
          });
          toast(`🖼️ 成功将本地图片 ${file.name} 实例化为画布生图节点！`, 'success');
        };
        reader.readAsDataURL(file);
      }
    }
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      onDoubleClick={handleContainerDoubleClick}
      className={`relative w-full h-full overflow-hidden select-none ${isSpacePanning ? 'canvas-space-panning' : ''}`}
    >
      <CanvasHeader />
      <ContextToolbar />
      {selectedNodeIds.length > 1 && <BatchActionBar />}
      {comparableSelectedEdge && (() => {
        const { sourceNode, targetNode } = comparableSelectedEdge;
        const midFlow = {
          x: (sourceNode.position.x + Number(sourceNode.data?.width || 380) / 2 + targetNode.position.x + Number(targetNode.data?.width || 380) / 2) / 2,
          y: (sourceNode.position.y + Number(sourceNode.data?.height || 260) / 2 + targetNode.position.y + Number(targetNode.data?.height || 260) / 2) / 2,
        };
        const screen = flow.flowToScreenPosition(midFlow);
        return (
          <button
            type="button"
            data-testid="edge-compare-trigger"
            style={{ left: `${Math.round(screen.x)}px`, top: `${Math.round(screen.y)}px`, transform: 'translate(-50%, -50%)' }}
            onClick={() => {
              const compareId = useCanvasStore.getState().createCompareNode(sourceNode.id, targetNode.id);
              if (compareId) toast('已在两节点间拉出对比节点（支持卷帘门 / 不透明度）', 'success');
            }}
            className="fixed z-40 inline-flex items-center gap-1.5 rounded-full border border-[var(--rule1)] bg-[var(--surf1)] px-3 py-1.5 text-[12px] font-semibold text-[var(--ink0)] hover:bg-[var(--surf2)]"
            title="在两条连线节点中间生成图像对比节点"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>拉出对比节点</span>
          </button>
        );
      })()}

      {spawnMenu && (
        <div
          className="fixed z-50 w-48 overflow-hidden rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper-2)] p-1.5 text-[13px] font-semibold shadow-2xl"
          ref={spawnMenuRef}
          role="group"
          aria-label="新建节点"
          data-block-shortcuts
          onMouseDown={(event) => event.stopPropagation()}
          data-testid="spawn-node-menu"
        >
          <p className="px-2.5 py-1 text-[12px] font-bold text-[var(--color-muted)]">新建节点</p>
          <button
            type="button"
            onClick={() => {
              const childId = spawnMenu.sourceId
                ? evolveFromNode(spawnMenu.sourceId, undefined, { x: spawnMenu.flowX - 20, y: spawnMenu.flowY - 120 })
                : addNode({ x: spawnMenu.flowX, y: spawnMenu.flowY, prompt: '' });
              setSpawnMenu(null);
              if (childId) toast('已创建图片节点', 'success');
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-semibold text-[var(--color-ink)] hover:bg-[var(--color-paper-3)]"
          >
            <ImageIcon className="h-4 w-4 text-[var(--color-muted)]" />
            <span>图片节点</span>
          </button>
          <button
            type="button"
            onClick={() => {
              addTextNode({
                x: spawnMenu.flowX - (spawnMenu.sourceId ? 20 : 0),
                y: spawnMenu.flowY - (spawnMenu.sourceId ? 120 : 0),
                parentId: spawnMenu.sourceId,
              });
              setSpawnMenu(null);
              toast('已创建文本节点', 'success');
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-semibold text-[var(--color-ink)] hover:bg-[var(--color-paper-3)]"
          >
            <FileText className="h-4 w-4 text-[var(--color-muted)]" />
            <span>文本节点</span>
          </button>
          {!spawnMenu.sourceId && (
            <>
              <button
                type="button"
                onClick={() => {
                  addStickyNote({ x: spawnMenu.flowX, y: spawnMenu.flowY });
                  setSpawnMenu(null);
                  toast('已创建便签节点', 'success');
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-semibold text-[var(--color-ink)] hover:bg-[var(--color-paper-3)]"
              >
                <StickyNote className="h-4 w-4 text-[var(--color-muted)]" />
                <span>便签节点</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  addSketchNode({ x: spawnMenu.flowX, y: spawnMenu.flowY });
                  setSpawnMenu(null);
                  toast('已创建草图节点', 'success');
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-semibold text-[var(--color-ink)] hover:bg-[var(--color-paper-3)]"
              >
                <Paintbrush className="h-4 w-4 text-[var(--color-muted)]" />
                <span>草图节点</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setSpawnMenu(null)}
            className="mt-0.5 flex w-full items-center justify-center rounded-lg px-2 py-1.5 text-[12px] font-semibold text-[var(--color-muted)] hover:text-[var(--color-ink)]"
          >
            取消
          </button>
        </div>
      )}
      {contextMenu && (
        <CanvasContextMenu
          {...contextMenu}
          onClose={() => setContextMenu(null)}
        />
      )}

      <ReactFlow
        nodes={nodes}
        onlyRenderVisibleElements
        edges={renderedEdges}
        defaultViewport={activeProject?.viewport || { x: 0, y: 0, zoom: 1 }}
        connectionRadius={32}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={handleConnect}
        onConnectStart={handleConnectStart}
        onConnectEnd={handleConnectEnd}
        onNodeDragStart={handleNodeDragStart}
        onNodeDrag={handleNodeDrag}
        onNodeDragStop={handleNodeDragStop}
        selectNodesOnDrag={false}
        nodeDragThreshold={4}
        nodeClickDistance={4}
        onMoveEnd={(_, vp) => setViewport(vp)}
        onPaneClick={handlePaneClick}
        onPaneContextMenu={handlePaneContextMenu}
        onNodeContextMenu={handleNodeContextMenu}
        nodeTypes={nodeTypes}
        fitViewOptions={{ padding: 0.2 }}
        minZoom={0.1}
        maxZoom={5.0}
        zoomOnDoubleClick={false}
        panOnScroll={false}
        panOnDrag={isSpacePanning ? true : [1]}
        selectionOnDrag={!isSpacePanning}
        panActivationKeyCode={null}
        deleteKeyCode={null}
        selectionMode={SelectionMode.Partial}
        selectionKeyCode={null}
        multiSelectionKeyCode={['Meta', 'Control', 'Shift']}
        defaultEdgeOptions={{
          type: canvasEdgeType,
          animated: false,
          style: { stroke: 'var(--color-edge)', strokeWidth: 2 },
        }}
        className="touch-none"
      >
        <SmartGuideOverlay />
        <div className="absolute bottom-8 left-4 z-30 flex items-center gap-2">
          <Controls
            showZoom={false}
            showFitView={false}
            showInteractive={false}
            aria-label="画布视图控制"
            className="!bg-slate-900/80 !backdrop-blur-xl !border-white/10 !rounded-2xl !overflow-hidden !shadow-2xl !p-1 [&_button]:!bg-transparent [&_button]:!border-none [&_button]:!text-slate-300 [&_button:hover]:!bg-white/10 [&_button:hover]:!text-white"
          >
            <ControlButton
              onClick={() => void flow.zoomIn({ duration: 180 })}
              title="放大画布"
              aria-label="放大画布"
            >
              <Plus className="w-3.5 h-3.5" />
            </ControlButton>
            <ControlButton
              onClick={() => void flow.zoomOut({ duration: 180 })}
              title="缩小画布"
              aria-label="缩小画布"
            >
              <Minus className="w-3.5 h-3.5" />
            </ControlButton>
            <ControlButton
              onClick={() => void flow.fitView({ padding: 0.2, duration: 220 })}
              title="适应画布"
              aria-label="适应画布"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </ControlButton>
            <ControlButton
              onClick={() => {
                useCanvasStore.getState().tidyUpLayout();
                window.setTimeout(() => void flow.fitView({ padding: 0.2, duration: 240 }), 40);
                toast('已整理画布布局', 'success');
              }}
              title="整理画布"
              aria-label="整理画布"
              data-testid="canvas-tidy-control-button"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </ControlButton>
          </Controls>

          <div className="hidden lg:block w-36 h-24 rounded-2xl overflow-hidden border border-white/10 shadow-2xl bg-slate-950/80 backdrop-blur-xl">
            <MiniMap
              nodeColor="#ffffff"
              maskColor="rgba(10, 12, 18, 0.8)"
              className="!m-0 !w-full !h-full"
            />
          </div>
        </div>
      </ReactFlow>
    </div>
  );
};

export const InfiniteCanvas: React.FC = () => {
  return (
    <ReactFlowProvider>
      <CanvasInner />
    </ReactFlowProvider>
  );
};
