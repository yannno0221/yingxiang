import React, { useEffect, useCallback, useState, useRef } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Controls,
  MiniMap,
  useReactFlow,
  NodeTypes,
  Connection,
  SelectionMode,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { ImageIcon, FileText } from 'lucide-react';

import { ImageNode } from './ImageNode';
import { TextNode } from './TextNode';
import { GroupFrameNode } from './GroupFrameNode';
import { StickyNoteNode } from './StickyNoteNode';
import { SketchNode } from './SketchNode';
import { ContextToolbar } from './ContextToolbar';
import { BatchActionBar } from './BatchActionBar';
import { CanvasHeader } from './CanvasHeader';
import { CanvasContextMenu, ContextMenuProps } from './CanvasContextMenu';
import { SmartGuideOverlay } from './SmartGuideOverlay';
import { SmartGuidesEngine } from '../../services/smartGuides';
import { useCanvasStore, TEXT_REVERSE_DEFAULT_PROMPT } from '../../store/canvasStore';
import { db } from '../../db';
import { ImageCacheService } from '../../services/imageCache';
import { NativeBackendBridge } from '../../services/nativeBackendBridge';
import { HISTORY_GALLERY_DRAG_TYPE, parseHistoryGalleryDragPayload } from '../../services/historyGallery';
import { useProjectStore } from '../../store/projectStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useToast } from '../common/Toast';
import { DesktopAdapter } from '../../services/desktopAdapter';
import { WebImageAssetService } from '../../services/webImageAssets';

const nodeTypes: NodeTypes = {
  imageNode: ImageNode as any,
  textNode: TextNode as any,
  groupFrameNode: GroupFrameNode as any,
  stickyNoteNode: StickyNoteNode as any,
  sketchNode: SketchNode as any,
};

const CanvasInner: React.FC = () => {
  const nodes = useCanvasStore((s) => s.nodes);
  const edges = useCanvasStore((s) => s.edges);
  const selectedNodeId = useCanvasStore((s) => s.selectedNodeId);
  const selectedNodeIds = useCanvasStore((s) => s.selectedNodeIds);
  const selectionMode = useCanvasStore((s) => s.selectionMode);
  const isSpacePanning = useCanvasStore((s) => s.isSpacePanning);
  const setIsSpacePanning = useCanvasStore((s) => s.setIsSpacePanning);
  const onNodesChange = useCanvasStore((s) => s.onNodesChange);
  const onEdgesChange = useCanvasStore((s) => s.onEdgesChange);
  const onConnect = useCanvasStore((s) => s.onConnect);
  const evolveFromNode = useCanvasStore((s) => s.evolveFromNode);
  const setViewport = useCanvasStore((s) => s.setViewport);
  const addNode = useCanvasStore((s) => s.addNode);
  const addTextNode = useCanvasStore((s) => s.addTextNode);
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
  // 从节点拉线到空白处时的「新建哪种节点」选择
  const [spawnMenu, setSpawnMenu] = useState<{ clientX: number; clientY: number; flowX: number; flowY: number; sourceId: string } | null>(null);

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
  const handleNodeDrag = useCallback((_: any, node: any) => {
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
    useCanvasStore.getState().setActiveGuideLines([]);
    useCanvasStore.getState().triggerAutoSave();
  }, []);

  // References for drag-connection-to-empty-space logic and reliable double-click
  const connectingNodeRef = useRef<{
    nodeId: string | null;
    handleId: string | null;
    handleType: string | null;
  } | null>(null);
  const didConnectToHandleRef = useRef(false);
  const lastPaneClickTimeRef = useRef(0);
  const lastNodeCreatedTimeRef = useRef(0);

  // Initialize canvas from active project data
  useEffect(() => {
    if (!activeProject) return;
    let cancelled = false;
    let cancelWarmUp = () => {};
    const projectId = activeProject.id;
    void ImageCacheService.restoreProjectNodes(activeProject.nodes || []).then((nodes) => {
      if (cancelled) return;
      initCanvas(nodes, activeProject.edges || [], activeProject.viewport);
      if (nodes.some((node) => ImageCacheService.hasInlineImageData(node.data)) || activeProject.thumbnailUrl?.startsWith('data:image/')) {
        useCanvasStore.setState({ isSaving: false, saveStatusText: '图片仍未安全存储，已暂停工程同步' });
      }
      if (activeProject.viewport) flow.setViewport(activeProject.viewport);
      // Only legacy HTTP image assets need an offline-cache warm-up. Local
      // output URLs are already durable and should not trigger a full-project
      // database rewrite each time a canvas is opened.
      const isRemoteImage = (value: unknown) => typeof value === 'string' && /^https?:\/\//i.test(value);
      const warmUpNodes = nodes.filter((node) => {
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
            const mergedNodes = nodes.map((node) => durableById.get(node.id) || node);
            await db.projects.update(projectId, { nodes: mergedNodes, nodeCount: mergedNodes.length });
            if (db.projectCards) await db.projectCards.update(projectId, { nodeCount: mergedNodes.length });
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
                nodes: mergedNodes,
                edges: useCanvasStore.getState().edges,
              });
            }
            await ImageCacheService.pruneOutputBackedCaches(mergedNodes);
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
      if (!cancelled) initCanvas(activeProject.nodes || [], activeProject.edges || [], activeProject.viewport);
    });
    return () => {
      cancelled = true;
      cancelWarmUp();
    };
  }, [activeProject?.id]);

  // Handle double-click on empty canvas to create a new frame
  const spawnNodeAtScreenCoords = useCallback(
    (clientX: number, clientY: number) => {
      const now = Date.now();
      if (now - lastNodeCreatedTimeRef.current < 450) {
        return; // Debounce rapid double-fire
      }
      lastNodeCreatedTimeRef.current = now;

      const position = flow.screenToFlowPosition({
        x: clientX,
        y: clientY,
      });

      addNode({
        x: position.x - 210,
        y: position.y - 100,
        prompt: '',
      });
      toast('✨ 双击空白处：已创建新生图框！', 'success');
    },
    [flow, addNode, toast]
  );

  const handlePaneClick = useCallback((event: any) => {
    clearSelection();
    setContextMenu(null);

    const now = Date.now();
    const isDbl = (event && event.detail === 2) || (now - lastPaneClickTimeRef.current < 350);
    lastPaneClickTimeRef.current = now;

    if (isDbl && event && typeof event.clientX === 'number') {
      lastPaneClickTimeRef.current = 0;
      spawnNodeAtScreenCoords(event.clientX, event.clientY);
    }
  }, [clearSelection, spawnNodeAtScreenCoords]);

  const handleContainerDoubleClick = useCallback(
    (event: React.MouseEvent) => {
      const target = event.target as HTMLElement;
      if (
        target.closest('.react-flow__node') ||
        target.closest('.react-flow__controls') ||
        target.closest('header') ||
        target.closest('button') ||
        target.closest('input') ||
        target.closest('textarea') ||
        target.closest('.react-flow__edge')
      ) {
        return;
      }

      spawnNodeAtScreenCoords(event.clientX, event.clientY);
    },
    [spawnNodeAtScreenCoords]
  );

  // Connection Start: record which node & handle initiated the drag
  const handleConnectStart = useCallback((_: any, params: any) => {
    connectingNodeRef.current = params;
    didConnectToHandleRef.current = false;
  }, []);

  // Connection Success: user successfully hooked up to an existing node's handle
  const handleConnect = useCallback(
    (connection: Connection) => {
      didConnectToHandleRef.current = true;
      const currentNodes = useCanvasStore.getState().nodes;
      const targetNode = currentNodes.find((node) => node.id === connection.target);
      const sourceNode = currentNodes.find((node) => node.id === connection.source);
      const references = targetNode?.data?.params?.referenceImages || (targetNode?.data?.params?.sourceImageUrl ? [{ sourceNodeId: targetNode.data.parentId }] : []);
      const alreadyLinked = references.some((reference: any) => reference.sourceNodeId === connection.source || reference.id === `ref_${connection.source}`);
      if (targetNode?.type === 'imageNode' && sourceNode?.type !== 'textNode' && !alreadyLinked && references.length >= 2) {
        toast('一个生图节点最多接入两张参考图，请先移除一张再连接。', 'info');
        return;
      }
      onConnect(connection);
    },
    [onConnect]
  );

  // Connection End: user released connection line. If dropped on empty space, spawn an evolved node!
  const handleConnectEnd = useCallback(
    (event: any) => {
      const connecting = connectingNodeRef.current;
      connectingNodeRef.current = null;

      // If already connected to an existing handle or missing source node info, do nothing
      if (didConnectToHandleRef.current || !connecting?.nodeId) {
        didConnectToHandleRef.current = false;
        return;
      }

      const target = event.target as HTMLElement;
      // If dropped onto an existing handle or node, do not create
      if (
        target &&
        (target.closest('.react-flow__handle') ||
          target.closest('.react-flow__node') ||
          target.closest('header') ||
          target.closest('button'))
      ) {
        return;
      }

      // Extract client position
      const clientX = 'clientX' in event ? event.clientX : event.changedTouches?.[0]?.clientX;
      const clientY = 'clientY' in event ? event.clientY : event.changedTouches?.[0]?.clientY;

      if (clientX === undefined || clientY === undefined) {
        return;
      }

      const dropFlowPos = flow.screenToFlowPosition({ x: clientX, y: clientY });
      const sourceNode = useCanvasStore.getState().nodes.find((n) => n.id === connecting.nodeId);

      if (!sourceNode) return;

      // Check distance: avoid creating node if user just clicked or barely moved
      const sourceRightX = sourceNode.position.x + (sourceNode.data.width || 420);
      const sourceMidY = sourceNode.position.y + 240;
      const distance = Math.hypot(dropFlowPos.x - sourceRightX, dropFlowPos.y - sourceMidY);

      if (distance < 40) {
        return;
      }

      // 不直接建节点：先让用户选择新建文本节点还是图片节点
      setSpawnMenu({ clientX, clientY, flowX: dropFlowPos.x, flowY: dropFlowPos.y, sourceId: sourceNode.id });
    },
    [flow, evolveFromNode, toast]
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

  // Handle Context Menu on Node
  const handleNodeContextMenu = useCallback(
    (event: any, node: any) => {
      event.preventDefault();
      event.stopPropagation();
      useCanvasStore.getState().setSelectedNodeId(node.id);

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

  // Space key listener for unified pan / select: Hold Space to pan, release to box-select
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (useCanvasStore.getState().activeAnnotationNodeId) return;
      // Don't trigger space pan if user is typing in input, textarea or contentEditable
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        Boolean(target?.isContentEditable) ||
        (typeof target?.closest === 'function' &&
          Boolean(target.closest('input, textarea, [contenteditable="true"]')));

      if (isInput) return;

      if (e.code === 'Space' || e.key === ' ' || e.key === 'Spacebar') {
        // Prevent default browser scrolling down when pressing space on canvas
        if (typeof e.preventDefault === 'function') {
          e.preventDefault();
        }
        if (!useCanvasStore.getState().isSpacePanning) {
          setIsSpacePanning(true);
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (useCanvasStore.getState().activeAnnotationNodeId) return;
      if (e.code === 'Space' || e.key === ' ' || e.key === 'Spacebar') {
        if (useCanvasStore.getState().isSpacePanning) {
          setIsSpacePanning(false);
        }
      }
    };

    const handleWindowBlur = () => {
      if (useCanvasStore.getState().isSpacePanning) {
        setIsSpacePanning(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleWindowBlur);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [setIsSpacePanning]);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (useCanvasStore.getState().activeAnnotationNodeId) return;
      // Don't trigger shortcuts if user is typing in input or textarea
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || (e.target as HTMLElement)?.isContentEditable) {
        return;
      }

      const selIds = useCanvasStore.getState().selectedNodeIds;
      const selId = useCanvasStore.getState().selectedNodeId;

      // Escape: clear selection
      if (e.key === 'Escape') {
        clearSelection();
        setContextMenu(null);
      }

      // Delete / Backspace
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selIds.length > 1) {
          e.preventDefault();
          deleteSelectedNodes();
          toast(`🗑️ 已批量删除 ${selIds.length} 个选中节点`, 'info');
        } else if (selId) {
          e.preventDefault();
          deleteNode(selId);
          toast('🗑️ 已删除选中节点', 'info');
        }
      }

      // Ctrl + C / Cmd + C
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && selId) {
        e.preventDefault();
        copyNode(selId);
        toast('📋 节点数据已复制', 'info');
      }

      // Ctrl + V / Cmd + V
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        const newId = pasteNode();
        if (newId) {
          toast('📋 已粘贴节点', 'success');
        }
      }

      // Ctrl + D / Cmd + D (Duplicate)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && selId) {
        e.preventDefault();
        const newId = duplicateNode(selId);
        if (newId) {
          toast('📑 已生成节点副本', 'success');
        }
      }

      // Ctrl + 0 (Reset Zoom)
      if ((e.ctrlKey || e.metaKey) && e.key === '0') {
        e.preventDefault();
        flow.zoomTo(1.0, { duration: 300 });
      }

      // Undo: Ctrl + Z
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undo();
        toast('⏪ 已撤销上一步操作', 'info');
      }

      // Redo: Ctrl + Y or Ctrl + Shift + Z
      if (
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z')
      ) {
        e.preventDefault();
        redo();
        toast('⏩ 已重做操作', 'info');
      }

      // Group to Frame: Ctrl + G
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        const fId = useCanvasStore.getState().createFrameFromSelection();
        if (fId) {
          toast('📦 已将选中节点编组成智能画框容器！', 'success');
        }
      }

      // Ungroup Frame: Ctrl + Shift + G
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        const curNodes = useCanvasStore.getState().nodes;
        const currentSelId = useCanvasStore.getState().selectedNodeId;
        const targetFrame = curNodes.find(
          (n) => n.id === currentSelId && n.type === 'groupFrameNode'
        );
        if (targetFrame) {
          useCanvasStore.getState().ungroupFrame(targetFrame.id);
          toast('📦 已解散当前画框编组', 'info');
        } else {
          toast('请先选中需要解散的画框容器', 'info');
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [deleteNode, deleteSelectedNodes, clearSelection, copyNode, pasteNode, duplicateNode, undo, redo, flow, toast]);

  // Drag & drop external images directly onto canvas
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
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
            addNode({
              x: position.x - 210,
              y: position.y - 150,
              prompt: 'Imported: ' + file.name.replace(/\.[^/.]+$/, ''),
              title: '导入图片: ' + file.name.slice(0, 16),
              resultImageUrl: assetRef,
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
          addNode({
            x: position.x - 210,
            y: position.y - 150,
            prompt: `Imported: ${file.name.replace(/\.[^/.]+$/, '')}`,
            title: `导入图片: ${file.name.slice(0, 16)}`,
            resultImageUrl: imgUrl,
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

      {spawnMenu && (
        <div
          className="fixed z-50 w-44 overflow-hidden rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper-2)] p-1 text-xs shadow-2xl"
          style={{ left: spawnMenu.clientX, top: spawnMenu.clientY }}
          onMouseDown={(event) => event.stopPropagation()}
          data-testid="spawn-node-menu"
        >
          <p className="px-2 py-1 text-[10px] text-[var(--color-muted)]">新建节点</p>
          <button
            type="button"
            onClick={() => {
              const childId = evolveFromNode(spawnMenu.sourceId, undefined, { x: spawnMenu.flowX - 20, y: spawnMenu.flowY - 120 });
              setSpawnMenu(null);
              if (childId) toast('已创建图片节点', 'success');
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[var(--color-ink)] hover:bg-[var(--color-paper-3)]"
          >
            <ImageIcon className="h-3.5 w-3.5 text-[var(--color-muted)]" />
            <span>图片节点</span>
          </button>
          <button
            type="button"
            onClick={() => {
              addTextNode({
                x: spawnMenu.flowX - 20,
                y: spawnMenu.flowY - 120,
                parentId: spawnMenu.sourceId,
                prompt: TEXT_REVERSE_DEFAULT_PROMPT,
              });
              setSpawnMenu(null);
              toast('已创建文本节点，已填入默认反推提示词', 'success');
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[var(--color-ink)] hover:bg-[var(--color-paper-3)]"
          >
            <FileText className="h-3.5 w-3.5 text-[var(--color-muted)]" />
            <span>文本节点</span>
          </button>
          <button
            type="button"
            onClick={() => setSpawnMenu(null)}
            className="mt-0.5 flex w-full items-center justify-center rounded-lg px-2 py-1 text-[10px] text-[var(--color-muted)] hover:text-[var(--color-ink)]"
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
        connectionRadius={32}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={handleConnect}
        onConnectStart={handleConnectStart}
        onConnectEnd={handleConnectEnd}
        onNodeDrag={handleNodeDrag}
        onNodeDragStop={handleNodeDragStop}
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
        panActivationKeyCode="Space"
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
        <div className="absolute bottom-6 left-6 z-30 flex items-center gap-2">
          <Controls
            showInteractive={false}
            className="!bg-slate-900/80 !backdrop-blur-xl !border-white/10 !rounded-2xl !overflow-hidden !shadow-2xl !p-1 [&_button]:!bg-transparent [&_button]:!border-none [&_button]:!text-slate-300 [&_button:hover]:!bg-white/10 [&_button:hover]:!text-white [&_svg]:!fill-current"
          />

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
