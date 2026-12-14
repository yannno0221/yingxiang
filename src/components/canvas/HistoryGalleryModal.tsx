import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronLeft, ChevronRight, Copy, Download, Images, Maximize2, PanelRight, Search, Star, Trash2, X } from 'lucide-react';
import { useCanvasStore } from '../../store/canvasStore';
import { useProjectStore } from '../../store/projectStore';
import { useCanvasWorkspaceStore } from '../../store/canvasWorkspaceStore';
import { db } from '../../db';
import { ProjectData, ProjectMetadata } from '../../types';
import { useToast } from '../common/Toast';
import { CanvasImage } from '../common/CanvasImage';
import { ImageProcessor } from '../../services/imageProcessor';
import { ImageCacheService } from '../../services/imageCache';
import { NativeBackendBridge } from '../../services/nativeBackendBridge';
import { collectHistoryGalleryAssets, GeneratedOutputImage, HistoryGalleryAsset, HISTORY_GALLERY_DRAG_TYPE, mergeHistoryGalleryAssets, removeHistoryGalleryAssetsFromNodes } from '../../services/historyGallery';

type GalleryResizeDirection = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

const getToolbarBottom = () => typeof document === 'undefined' ? 88 : Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--studio-toolbar-bottom')) || 88;

const GALLERY_RESIZE_HANDLES: Array<{ direction: GalleryResizeDirection; className: string; label: string }> = [
  { direction: 'n', className: 'absolute -top-1.5 left-4 right-4 z-40 h-3 cursor-ns-resize', label: '上边' },
  { direction: 's', className: 'absolute -bottom-1.5 left-4 right-4 z-40 h-3 cursor-ns-resize', label: '下边' },
  { direction: 'w', className: 'absolute -left-1.5 top-4 bottom-4 z-40 w-3 cursor-ew-resize', label: '左边' },
  { direction: 'e', className: 'absolute -right-1.5 top-4 bottom-4 z-40 w-3 cursor-ew-resize', label: '右边' },
  { direction: 'nw', className: 'absolute -left-1.5 -top-1.5 z-50 h-4 w-4 cursor-nwse-resize', label: '左上角' },
  { direction: 'ne', className: 'absolute -right-1.5 -top-1.5 z-50 h-4 w-4 cursor-nesw-resize', label: '右上角' },
  { direction: 'sw', className: 'absolute -bottom-1.5 -left-1.5 z-50 h-4 w-4 cursor-nesw-resize', label: '左下角' },
  { direction: 'se', className: 'absolute -bottom-1.5 -right-1.5 z-50 h-5 w-5 cursor-nwse-resize', label: '右下角' },
];

interface HistoryGalleryModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const HistoryGalleryModal: React.FC<HistoryGalleryModalProps> = ({ isOpen, onClose }) => {
  const nodes = useCanvasStore((state) => state.nodes);
  const activeProject = useProjectStore((state) => state.activeProject);
  const addNode = useCanvasStore((state) => state.addNode);
  const deleteGalleryAssets = useCanvasStore((state) => state.deleteGalleryAssets);
  const { toast } = useToast();
  const searchQuery = useCanvasWorkspaceStore((state) => state.gallerySearchQuery);
  const setSearchQuery = useCanvasWorkspaceStore((state) => state.setGallerySearchQuery);
  const onlyFavorites = useCanvasWorkspaceStore((state) => state.galleryOnlyFavorites);
  const setOnlyFavorites = useCanvasWorkspaceStore((state) => state.setGalleryOnlyFavorites);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [previewItem, setPreviewItem] = useState<HistoryGalleryAsset | null>(null);
  const [previewZoom, setPreviewZoom] = useState(1);
  const [previewPan, setPreviewPan] = useState({ x: 0, y: 0 });
  const [previewSpaceHeld, setPreviewSpaceHeld] = useState(false);
  const [previewImageLoaded, setPreviewImageLoaded] = useState(false);
  const previewViewportRef = useRef<HTMLDivElement>(null);
  const previewDragRef = useRef({ active: false, pointerId: -1, startX: 0, startY: 0, originX: 0, originY: 0, moved: false });
  const suppressPreviewClickRef = useRef(false);
  const previewSpaceRef = useRef(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deleteConfirmAssets, setDeleteConfirmAssets] = useState<HistoryGalleryAsset[] | null>(null);
  const [outputImages, setOutputImages] = useState<GeneratedOutputImage[]>([]);
  const [galleryProjects, setGalleryProjects] = useState<ProjectMetadata[]>([]);
  const [galleryProjectData, setGalleryProjectData] = useState<ProjectData[]>([]);
  const galleryScope = useCanvasWorkspaceStore((state) => state.galleryScope);
  const setGalleryScope = useCanvasWorkspaceStore((state) => state.setGalleryScope);
  const [isLoadingOutputs, setIsLoadingOutputs] = useState(false);
  const panelMode = useCanvasWorkspaceStore((state) => state.galleryMode);
  const setPanelMode = useCanvasWorkspaceStore((state) => state.setGalleryMode);
  const panelWidth = useCanvasWorkspaceStore((state) => state.galleryWidth);
  const setPanelWidth = useCanvasWorkspaceStore((state) => state.setGalleryWidth);
  const panelHeight = useCanvasWorkspaceStore((state) => state.galleryHeight);
  const setPanelHeight = useCanvasWorkspaceStore((state) => state.setGalleryHeight);
  const panelPosition = useCanvasWorkspaceStore((state) => state.galleryPosition);
  const setPanelPosition = useCanvasWorkspaceStore((state) => state.setGalleryPosition);
  const [isDraggingPanel, setIsDraggingPanel] = useState(false);
  const [isResizingDocked, setIsResizingDocked] = useState(false);
  const [isResizingFloating, setIsResizingFloating] = useState(false);
  const dragRef = useRef({ startX: 0, startY: 0, initialX: 12, initialY: 64, hasDetached: false });
  const panelRef = useRef<HTMLElement>(null);
  const resizeRef = useRef({ startX: 0, startY: 0, initialX: 12, initialY: 64, initialWidth: 480, initialHeight: 680, direction: 'se' as GalleryResizeDirection });

  const refreshOutputImages = useCallback(async () => {
    setIsLoadingOutputs(true);
    try {
      const [images, cards] = await Promise.all([NativeBackendBridge.getHistoryImages(500), db.projectCards.toArray()]);
      setOutputImages(images);
      if (cards.length) {
        setGalleryProjects(cards.sort((left, right) => right.updatedAt - left.updatedAt));
        setGalleryProjectData([]);
      } else {
        // Compatibility for tests/legacy entry points before the hall migration runs.
        const legacy = await db.projects.toArray();
        setGalleryProjects(legacy.map(({ nodes: _nodes, edges: _edges, ...metadata }) => metadata).sort((left, right) => right.updatedAt - left.updatedAt));
        setGalleryProjectData(legacy);
      }
    } finally {
      setIsLoadingOutputs(false);
    }
  }, []);

  useEffect(() => {
    setSelectedIds([]);
    setPreviewItem(null);
    setDeleteConfirmAssets(null);
  }, [activeProject?.id]);

  useEffect(() => {
    if (isOpen) void refreshOutputImages();
  }, [isOpen, refreshOutputImages]);

  useEffect(() => {
    let cancelled = false;
    if (!isOpen || galleryScope === 'current') return () => { cancelled = true; };

    const existingIds = new Set(galleryProjectData.map((project) => project.id));
    const requested = (galleryScope === 'all'
      ? galleryProjects.map((project) => project.id)
      : [galleryScope])
      .filter((id) => id !== activeProject?.id && !existingIds.has(id));
    if (requested.length === 0) return () => { cancelled = true; };

    void Promise.all(requested.map(async (id) => {
      const project = await db.projects.get(id);
      if (!project) return null;
      return { ...project, nodes: await ImageCacheService.restoreProjectNodes(project.nodes || []) } as ProjectData;
    })).then((loaded) => {
      if (cancelled) return;
      const byId = new Map(loaded.filter(Boolean).map((project) => [project!.id, project!]));
      setGalleryProjectData((current) => {
        const merged = new Map(current.map((project) => [project.id, project]));
        byId.forEach((project, id) => merged.set(id, project));
        return [...merged.values()];
      });
    }).catch((error) => console.warn('Failed to load selected gallery project assets:', error));

    return () => { cancelled = true; };
  }, [isOpen, galleryScope, galleryProjects, galleryProjectData, activeProject?.id]);

  useEffect(() => {
    if (!isResizingDocked) return;
    const handleMouseMove = (event: MouseEvent) => {
      const maxWidth = Math.max(320, Math.min(880, window.innerWidth - 24));
      setPanelWidth(Math.max(320, Math.min(maxWidth, event.clientX - 12)));
    };
    const handleMouseUp = () => setIsResizingDocked(false);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => { window.removeEventListener('mousemove', handleMouseMove); window.removeEventListener('mouseup', handleMouseUp); };
  }, [isResizingDocked]);

  useEffect(() => {
    if (!isDraggingPanel) return;
    const handleMouseMove = (event: MouseEvent) => {
      const deltaX = event.clientX - dragRef.current.startX;
      const deltaY = event.clientY - dragRef.current.startY;
      let height = panelHeight;
      if (panelMode === 'docked' && !dragRef.current.hasDetached && Math.hypot(deltaX, deltaY) > 4) {
        // 拖动即脱离：收成小窗，位置从当前停靠位置接续，避免跳变。
        dragRef.current.hasDetached = true;
        height = Math.max(360, Math.min(560, window.innerHeight - getToolbarBottom() - 120));
        setPanelHeight(height);
        setPanelMode('floating');
      }
      const width = Math.min(panelWidth, window.innerWidth - 16);
      const maxX = Math.max(8, window.innerWidth - width - 8);
      const maxY = Math.max(getToolbarBottom() + 8, window.innerHeight - (panelMode === 'docked' ? height : panelHeight) - 10);
      setPanelPosition({
        x: Math.max(8, Math.min(maxX, dragRef.current.initialX + deltaX)),
        y: Math.max(getToolbarBottom() + 8, Math.min(maxY, dragRef.current.initialY + deltaY)),
      });
    };
    const handleMouseUp = () => setIsDraggingPanel(false);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => { window.removeEventListener('mousemove', handleMouseMove); window.removeEventListener('mouseup', handleMouseUp); };
  }, [isDraggingPanel, panelMode, panelWidth, panelHeight]);

  useEffect(() => {
    if (!isResizingFloating) return;
    const handleMouseMove = (event: MouseEvent) => {
      const { startX, startY, initialX, initialY, initialWidth, initialHeight, direction } = resizeRef.current;
      const deltaX = event.clientX - startX;
      const deltaY = event.clientY - startY;
      const minWidth = 320;
      const maxWidth = Math.max(minWidth, Math.min(1280, window.innerWidth - 16));
      const minHeight = 360;
      const maxHeight = Math.max(minHeight, Math.min(1200, window.innerHeight - 16));
      let width = initialWidth;
      let height = initialHeight;
      let x = initialX;
      let y = initialY;
      if (direction.includes('e')) width = Math.max(minWidth, Math.min(maxWidth, initialWidth + deltaX));
      else if (direction.includes('w')) { width = Math.max(minWidth, Math.min(maxWidth, initialWidth - deltaX)); x = initialX + initialWidth - width; }
      if (direction.includes('s')) height = Math.max(minHeight, Math.min(maxHeight, initialHeight + deltaY));
      else if (direction.includes('n')) { height = Math.max(minHeight, Math.min(maxHeight, initialHeight - deltaY)); y = initialY + initialHeight - height; }
      setPanelWidth(width);
      setPanelHeight(height);
      setPanelPosition({ x: Math.max(8, Math.min(window.innerWidth - Math.min(width, window.innerWidth - 16) - 8, x)), y: Math.max(getToolbarBottom() + 8, Math.min(window.innerHeight - Math.min(height, window.innerHeight - 16) - 8, y)) });
    };
    const handleMouseUp = () => setIsResizingFloating(false);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => { window.removeEventListener('mousemove', handleMouseMove); window.removeEventListener('mouseup', handleMouseUp); };
  }, [isResizingFloating]);

  const projectAssets = useMemo(() => {
    if (galleryScope === 'current') {
      return collectHistoryGalleryAssets(nodes, { id: activeProject?.id || 'current', name: activeProject?.name || '当前工程' }).map((asset) => ({ ...asset, id: `${activeProject?.id || 'current'}:${asset.id}` }));
    }
    const currentId = activeProject?.id;
    const sources = galleryProjectData.map((project) => currentId === project.id && activeProject ? { ...project, ...activeProject, nodes } : project);
    if (galleryScope === 'all' && activeProject && !sources.some((project) => project.id === activeProject.id)) sources.unshift({ ...activeProject, nodes });
    const selectedProjects = galleryScope === 'all'
      ? sources
      : sources.filter((project) => project.id === galleryScope);
    return selectedProjects.flatMap((project) => collectHistoryGalleryAssets(project.nodes || [], { id: project.id, name: project.name }).map((asset) => ({ ...asset, id: `${project.id}:${asset.id}` })));
  }, [nodes, activeProject?.id, activeProject?.name, galleryProjectData, galleryScope]);
  const mergedAssets = useMemo(() => mergeHistoryGalleryAssets(projectAssets, outputImages), [projectAssets, outputImages]);
  const allAssets = useMemo(() => {
    if (galleryScope === 'all') return mergedAssets;
    const projectId = galleryScope === 'current' ? activeProject?.id || 'current' : galleryScope;
    return mergedAssets.filter((item) => item.projectId === projectId);
  }, [mergedAssets, galleryScope, activeProject?.id]);
  const filteredAssets = useMemo(() => allAssets.filter((item) => {
    if (onlyFavorites && !item.isFavorite) return false;
    if (!searchQuery.trim()) return true;
    const query = searchQuery.toLocaleLowerCase();
    return item.prompt.toLocaleLowerCase().includes(query) ||
      item.nodeTitle.toLocaleLowerCase().includes(query) ||
      (item.model || '').toLocaleLowerCase().includes(query) ||
      (item.projectName || '').toLocaleLowerCase().includes(query);
  }), [allAssets, searchQuery, onlyFavorites]);

  const getCanvasPosition = () => {
    const viewport = useCanvasStore.getState().viewport;
    return {
      x: (-viewport.x + 360) / (viewport.zoom || 1),
      y: (-viewport.y + 180) / (viewport.zoom || 1),
    };
  };

  const handleAddToCanvas = (item: HistoryGalleryAsset, position = getCanvasPosition()) => {
    addNode({
      x: position.x,
      y: position.y,
      prompt: item.prompt,
      title: `${item.nodeTitle.replace(/ \(.*\)/, '')} (图库引入)`,
      resultImageUrl: item.url,
      resultPrompt: item.prompt || undefined,
      aspectRatio: 'auto',
    });
    toast('已将图片放置到画布', 'success');
  };

  const handleDragStart = (event: React.DragEvent, item: HistoryGalleryAsset) => {
    event.dataTransfer.effectAllowed = 'copy';
    event.dataTransfer.setData(HISTORY_GALLERY_DRAG_TYPE, JSON.stringify({
      url: item.url,
      prompt: item.prompt,
      title: item.nodeTitle.replace(/ \(.*\)/, ''),
    }));
    event.dataTransfer.setData('text/plain', item.url);
  };

  const handleDelete = (assets: HistoryGalleryAsset[]) => {
    if (assets.length) setDeleteConfirmAssets(assets);
  };

  const confirmDelete = async () => {
    const assets = deleteConfirmAssets || [];
    const outputAssets = assets.filter((asset) => asset.kind === 'output' && asset.outputRelativePath);
    const deletion = outputAssets.length
      ? await NativeBackendBridge.deleteHistoryImages([...new Set(outputAssets.map((asset) => asset.outputRelativePath!))])
      : { success: true, deletedRelativePaths: [], failedRelativePaths: [] };
    const deletedPaths = new Set(deletion.deletedRelativePaths);
    const deletableAssets = assets.filter((asset) => !asset.outputRelativePath || deletedPaths.has(asset.outputRelativePath));
    let removedReferences = 0;
    const logicalAssets = deletableAssets.filter((asset) => asset.kind !== 'output');
    const byProject = new Map<string, HistoryGalleryAsset[]>();
    logicalAssets.forEach((asset) => {
      if (!asset.projectId) return;
      const group = byProject.get(asset.projectId) || [];
      group.push(asset);
      byProject.set(asset.projectId, group);
    });
    for (const [projectId, projectAssets] of byProject) {
      const scopedAssets = projectAssets;
      const loadedProject = galleryProjectData.find((project) => project.id === projectId);
      const storedProject = projectId === activeProject?.id ? activeProject : loadedProject || await db.projects.get(projectId);
      const resultProject = { project: storedProject, nodes: projectId === activeProject?.id ? useCanvasStore.getState().nodes : storedProject?.nodes || [] };
      if (!resultProject.project) continue;
      const result = removeHistoryGalleryAssetsFromNodes(resultProject.nodes, scopedAssets);
      if (!result.removedCount) continue;

      if (projectId === activeProject?.id) {
        removedReferences += deleteGalleryAssets(scopedAssets.map((asset) => asset.id));
        continue;
      }

      const updatedAt = Date.now();
      const removedConnections = new Set(result.removedConnections.map((connection) => connection.targetNodeId + ':' + connection.sourceNodeId));
      const edges = (resultProject.project.edges || []).filter((edge: any) => !removedConnections.has(edge.target + ':' + edge.source));
      await db.projects.update(projectId, { nodes: result.nodes, edges, nodeCount: result.nodes.length, updatedAt });
      if (db.projectCards) await db.projectCards.update(projectId, { nodeCount: result.nodes.length, updatedAt });
      removedReferences += result.removedCount;
      setGalleryProjectData((current) => current.map((item) => item.id === projectId ? { ...item, nodes: result.nodes, edges, nodeCount: result.nodes.length, updatedAt } : item));
      const sync = await NativeBackendBridge.syncToSqlite({
        project: { id: resultProject.project.id, title: resultProject.project.name, description: resultProject.project.description, viewport: resultProject.project.viewport, createdAt: resultProject.project.createdAt, updatedAt },
        nodes: result.nodes,
        edges,
      });
      if (!sync.success) toast('工程本地存储已更新，但桌面 SQLite 镜像同步失败。', 'error');
    }
    const removedIds = new Set(deletableAssets.map((asset) => asset.id));
    setSelectedIds((current) => current.filter((id) => !removedIds.has(id)));
    if (previewItem && removedIds.has(previewItem.id)) setPreviewItem(null);
    setOutputImages((current) => current.filter((image) => !deletedPaths.has(image.relativePath)));
    setDeleteConfirmAssets(null);

    const removedCount = Math.max(removedReferences, deletableAssets.filter((asset) => asset.kind === 'output').length);
    if (deletion.failedRelativePaths.length) {
      toast(removedCount
        ? `已删除 ${removedCount} 张，另有 ${deletion.failedRelativePaths.length} 张无法从输出文件夹删除`
        : '无法访问输出文件夹删除图片', 'error');
    } else {
      toast(removedCount ? `已删除 ${removedCount} 张历史图片` : '没有可删除的图片', removedCount ? 'success' : 'info');
    }
  };

  const handleToggleSelection = (item: HistoryGalleryAsset, event?: React.MouseEvent) => {
    event?.stopPropagation();
    setSelectedIds((current) => current.includes(item.id)
      ? current.filter((id) => id !== item.id)
      : [...current, item.id]);
  };

  const handleCopyPrompt = async (item: HistoryGalleryAsset, event?: React.MouseEvent) => {
    event?.stopPropagation();
    if (!item.prompt) return;
    try {
      await navigator.clipboard.writeText(item.prompt);
      setCopiedId(item.id);
      toast('提示词已复制', 'success');
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      toast('无法访问剪贴板', 'error');
    }
  };

  const selectedAssets = allAssets.filter((asset) => selectedIds.includes(asset.id));
  const previewIndex = previewItem ? filteredAssets.findIndex((asset) => asset.id === previewItem.id) : -1;

  const navigatePreview = (delta: number) => {
    if (previewIndex < 0) return;
    const next = filteredAssets[previewIndex + delta];
    if (next) setPreviewItem(next);
  };

  const handlePreviewWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!event.altKey) {
      setPreviewPan((current) => ({ x: current.x - event.deltaX, y: current.y - event.deltaY }));
      return;
    }
    const viewport = previewViewportRef.current;
    if (!viewport) return;
    const bounds = viewport.getBoundingClientRect();
    const pointX = event.clientX - bounds.left - bounds.width / 2;
    const pointY = event.clientY - bounds.top - bounds.height / 2;
    setPreviewZoom((currentZoom) => {
      const nextZoom = Math.max(1, Math.min(8, currentZoom * (event.deltaY < 0 ? 1.12 : 1 / 1.12)));
      setPreviewPan((currentPan) => {
        if (nextZoom === 1) return { x: 0, y: 0 };
        const contentX = (pointX - currentPan.x) / currentZoom;
        const contentY = (pointY - currentPan.y) / currentZoom;
        return { x: pointX - contentX * nextZoom, y: pointY - contentY * nextZoom };
      });
      return nextZoom;
    });
  };

  const handlePreviewPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!previewSpaceRef.current || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    previewDragRef.current = { active: true, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, originX: previewPan.x, originY: previewPan.y, moved: false };
  };
  const handlePreviewPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = previewDragRef.current;
    if (!drag.active || drag.pointerId !== event.pointerId) return;
    if (Math.abs(event.clientX - drag.startX) + Math.abs(event.clientY - drag.startY) > 3) drag.moved = true;
    setPreviewPan({ x: drag.originX + event.clientX - drag.startX, y: drag.originY + event.clientY - drag.startY });
  };
  const handlePreviewPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (previewDragRef.current.pointerId !== event.pointerId) return;
    const didMove = previewDragRef.current.moved;
    previewDragRef.current.active = false;
    // Pointer capture retargets the browser's trailing click to the viewport. Consume it
    // so releasing a Space-drag never looks like a deliberate blank-area dismiss.
    if (didMove) {
      suppressPreviewClickRef.current = true;
      window.setTimeout(() => { suppressPreviewClickRef.current = false; }, 0);
    }
  };

  const handlePreviewBlankClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (suppressPreviewClickRef.current) {
      suppressPreviewClickRef.current = false;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (event.target === event.currentTarget) setPreviewItem(null);
  };

  useEffect(() => {
    setPreviewZoom(1);
    setPreviewPan({ x: 0, y: 0 });
    setPreviewImageLoaded(false);
    previewDragRef.current.active = false;
  }, [previewItem?.id]);

  useEffect(() => {
    if (!previewItem) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Space' && !event.repeat) {
        previewSpaceRef.current = true;
        setPreviewSpaceHeld(true);
        event.preventDefault();
        event.stopPropagation();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        event.stopPropagation();
        navigatePreview(-1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        event.stopPropagation();
        navigatePreview(1);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setPreviewItem(null);
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'Space') {
        previewSpaceRef.current = false;
        setPreviewSpaceHeld(false);
        previewDragRef.current.active = false;
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      previewSpaceRef.current = false;
      setPreviewSpaceHeld(false);
      previewDragRef.current.active = false;
    };
  }, [previewItem?.id, previewIndex, filteredAssets]);

  const isFloating = panelMode === 'floating';
  const visibleWidth = Math.min(panelWidth, Math.max(320, window.innerWidth - 24));
  const panelStyle: React.CSSProperties = isFloating
    ? { left: panelPosition.x, top: `max(calc(var(--studio-toolbar-bottom, 88px) + 8px), ${panelPosition.y}px)`, width: visibleWidth, height: panelHeight, maxWidth: 'calc(100vw - 16px)', maxHeight: 'calc(100dvh - var(--studio-toolbar-bottom, 88px) - 16px)' }
    : { left: 12, bottom: 12, width: visibleWidth };

  const handleHeaderMouseDown = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest('button, input, textarea, select, label')) return;
    event.preventDefault();
    const rect = panelRef.current?.getBoundingClientRect();
    dragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      initialX: isFloating ? panelPosition.x : Math.round(rect?.left ?? 12),
      initialY: isFloating ? Math.max(getToolbarBottom() + 8, panelPosition.y) : Math.round(rect?.top ?? getToolbarBottom() + 8),
      hasDetached: false,
    };
    setIsDraggingPanel(true);
  };

  const handleResizeStart = (direction: GalleryResizeDirection, event: React.MouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    resizeRef.current = { startX: event.clientX, startY: event.clientY, initialX: panelPosition.x, initialY: panelPosition.y, initialWidth: panelWidth, initialHeight: panelHeight, direction };
    setIsResizingFloating(true);
  };

  const togglePanelMode = () => {
    if (!isFloating) { const toolbarBottom = getToolbarBottom(); setPanelPosition({ x: 12, y: toolbarBottom + 8 }); setPanelHeight(Math.max(360, Math.min(680, window.innerHeight - toolbarBottom - 20))); setPanelMode('floating'); }
    else setPanelMode('docked');
  };

  if (!isOpen) return null;

  return (
    <>
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="false"
        aria-label="历史图库"
        data-mode={panelMode}
        data-testid="history-gallery-panel"
        style={panelStyle}
        className={`history-gallery-panel fixed z-50 flex flex-col overflow-hidden rounded-xl border text-xs shadow-2xl studio-sidecar ${isDraggingPanel ? 'ring-2 ring-white/30' : ''}`}
      >
        {panelMode === 'docked' && <div role="separator" aria-label="调整历史图库宽度" data-testid="history-gallery-docked-resize" onMouseDown={(event) => { event.preventDefault(); setIsResizingDocked(true); }} className="history-gallery__dock-resize-hitbox" title="拖动调整图库宽度"><div className="history-gallery__dock-resize-indicator" /></div>}
        <div data-testid="history-gallery-titlebar" onMouseDown={handleHeaderMouseDown} onDoubleClick={() => { if (isFloating) setPanelMode('docked'); }} title={isFloating ? '按住拖拽移动 · 双击重新停靠' : '按住标题栏拖出为小窗'} className={`studio-sidecar__header flex h-[46px] shrink-0 items-center justify-between gap-2 border-b px-3 ${isFloating ? 'cursor-move' : 'cursor-grab active:cursor-grabbing'}`}>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="studio-drag-grip" aria-hidden="true" />
            <Images className="h-4 w-4 shrink-0 text-[var(--color-ink-2)]" />
            <h2 className="shrink-0 truncate text-[13px] font-semibold text-[var(--color-ink)]">历史图库</h2>
            <label className="flex min-w-0 items-center gap-1.5 text-[10px] text-[var(--color-muted)]">
              <span className="shrink-0">工程</span>
              <select aria-label="选择历史图库工程范围" value={galleryScope} onChange={(event) => { setGalleryScope(event.target.value); setSelectedIds([]); }} className="history-gallery__project-select">
                <option value="current">本画布 · {activeProject?.name || '当前工程'}</option>
                {galleryProjects.filter((project) => project.id !== activeProject?.id).map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
                <option value="all">所有画布</option>
              </select>
            </label>
            <span className="shrink-0 rounded border border-[var(--color-rule)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--color-muted)]">{filteredAssets.length}/{allAssets.length}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1" onMouseDown={(event) => event.stopPropagation()}>
            <button type="button" onClick={() => void refreshOutputImages()} aria-label="刷新图库" title="重新扫描输出文件夹" className="studio-control-muted rounded-md border px-2 py-1.5 text-[11px] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]">
              {isLoadingOutputs ? '扫描中…' : '刷新'}
            </button>
            <button type="button" aria-label={isFloating ? '停靠历史图库' : '浮动历史图库'} title={isFloating ? '重新停靠到左侧' : '脱离为自由浮窗'} onClick={togglePanelMode} className="studio-control-muted flex h-8 w-8 items-center justify-center rounded-md border focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]">
              {isFloating ? <PanelRight className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
            <button type="button" onClick={onClose} aria-label="关闭" className="studio-control-muted flex h-8 w-8 items-center justify-center rounded-md border focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"><X className="h-4 w-4" /></button>
          </div>
        </div>

        <div className="space-y-2 border-b border-[var(--color-rule)] px-3 py-2.5">
          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--color-muted)]" />
              <input
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="搜索提示词、模型或节点..."
                aria-label="搜索历史图库"
                className="w-full rounded-md border border-[var(--color-rule)] bg-[var(--color-paper-3)] py-1.5 pl-8 pr-2 text-[11px] text-[var(--color-ink)] outline-none placeholder:text-[var(--color-muted)] focus:border-[var(--color-focus)]"
              />
            </div>
            <button
              type="button"
              onClick={() => setOnlyFavorites((current) => !current)}
              aria-pressed={onlyFavorites}
              className={`studio-control-muted flex shrink-0 items-center gap-1 rounded-md border px-2 py-1.5 text-[11px] ${onlyFavorites ? 'studio-toolbar-button--active' : ''}`}
              title="仅显示星标图片"
            >
              <Star className={`h-3 w-3 ${onlyFavorites ? 'fill-current' : ''}`} />
              星标
            </button>
          </div>
          {selectedIds.length > 0 && (
            <div className="flex items-center justify-between rounded-md border border-[var(--color-rule)] bg-[var(--color-paper-3)] px-2 py-1.5">
              <span className="text-[11px] text-[var(--color-ink-2)]">已选择 {selectedIds.length} 张</span>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => setSelectedIds(filteredAssets.map((asset) => asset.id))} className="px-1.5 py-1 text-[11px] text-[var(--color-muted)] hover:text-[var(--color-ink)]">全选当前结果</button>
                <button type="button" onClick={() => handleDelete(selectedAssets)} className="flex items-center gap-1 studio-control-muted rounded border px-2 py-1 text-[11px]">
                  <Trash2 className="h-3 w-3" />删除所选
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
          {filteredAssets.length ? (
            <div className="history-gallery-grid">
              {filteredAssets.map((item, index) => {
                const isSelected = selectedIds.includes(item.id);
                return (
                  <article
                    key={item.id}
                    draggable
                    onDragStart={(event) => handleDragStart(event, item)}
                    onClick={() => setPreviewItem(item)}
                    className={`history-gallery__asset-card group relative min-w-0 cursor-grab overflow-hidden rounded-md border bg-[var(--color-paper-3)] active:cursor-grabbing ${isSelected ? 'border-[var(--color-ink-2)] ring-1 ring-[var(--color-ink-2)]' : 'border-[var(--color-rule)] hover:border-[var(--color-rule-2)]'}`}
                    title="拖拽图片到画布；点击预览；勾选后可批量删除"
                  >
                    <div className="relative aspect-square bg-[var(--color-paper-3)]">
                      <CanvasImage
                        src={item.url}
                        alt={item.prompt || item.nodeTitle}
                        draggable={false}
                        loading={index === 0 ? "eager" : "lazy"}
                        {...({ fetchpriority: index === 0 ? "high" : "auto" } as any)}
                        className="h-full w-full select-none object-cover"
                        onError={async (event) => {
                          const image = event.currentTarget;
                          image.onerror = null;
                          image.src = await ImageCacheService.recoverImage(item.url, item.prompt);
                        }}
                      />
                      <button
                        type="button"
                        aria-label={isSelected ? '取消选择' : '选择图片'}
                        aria-pressed={isSelected}
                        onClick={(event) => handleToggleSelection(item, event)}
                        className={`absolute left-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded border ${isSelected ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-[var(--color-accent-ink)]' : 'border-[var(--color-rule-2)] bg-[var(--color-paper)]/80 text-transparent opacity-70 hover:text-[var(--color-ink)]'}`}
                      >
                        {isSelected && <Check className="h-3 w-3" />}
                      </button>
                      {item.isFavorite && <div className="absolute bottom-2 left-2 z-10 flex h-7 w-7 items-center justify-center rounded-md border border-white/40 bg-black/85 text-white shadow-lg" aria-label="已收藏" title="已收藏"><Star className="h-4 w-4 fill-current" /></div>}
                      <div aria-label="图片操作" className="history-gallery__asset-actions absolute right-2 top-2 z-10 flex items-center gap-1.5 rounded-lg border border-white/75 bg-black/90 p-1.5 shadow-[0_4px_18px_rgba(0,0,0,0.55)] backdrop-blur-sm">
                        <button type="button" aria-label="放置到画布" onClick={(event) => { event.stopPropagation(); handleAddToCanvas(item); }} className="history-gallery__asset-action flex h-8 w-8 items-center justify-center rounded-md border border-black/20 bg-white text-black shadow-sm transition-colors hover:border-white hover:bg-black hover:text-white focus-visible:outline-2 focus-visible:outline-white" title="放置到画布中央">
                          <Images className="h-4 w-4" />
                        </button>
                        <button type="button" aria-label="复制提示词" onClick={(event) => void handleCopyPrompt(item, event)} disabled={!item.prompt} className="history-gallery__asset-action flex h-8 w-8 items-center justify-center rounded-md border border-black/20 bg-white text-black transition-colors hover:border-white hover:bg-black hover:text-white focus-visible:outline-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-40" title="复制提示词">
                          {copiedId === item.id ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                        </button>
                        <button type="button" aria-label="下载图片" onClick={(event) => { event.stopPropagation(); void ImageProcessor.download(item.url, `canvas_asset_${item.id}.png`); }} className="history-gallery__asset-action flex h-8 w-8 items-center justify-center rounded-md border border-black/20 bg-white text-black transition-colors hover:border-white hover:bg-black hover:text-white focus-visible:outline-2 focus-visible:outline-white" title="下载图片">
                          <Download className="h-4 w-4" />
                        </button>
                        <button type="button" aria-label="删除图片" onClick={(event) => { event.stopPropagation(); handleDelete([item]); }} className="history-gallery__asset-action flex h-8 w-8 items-center justify-center rounded-md border border-black/20 bg-white text-black transition-colors hover:border-white hover:bg-black hover:text-white focus-visible:outline-2 focus-visible:outline-white" title="删除图片">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    <div className="space-y-0.5 p-2">
                      <p className="truncate text-[10px] font-medium text-[var(--color-ink)]">{item.nodeTitle}</p>
                      <p className="line-clamp-2 min-h-6 text-[10px] leading-4 text-[var(--color-muted)]" title={item.prompt}>{item.prompt || '无提示词'}</p>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="flex h-full min-h-40 items-center justify-center text-[11px] text-[var(--color-muted)]">{isLoadingOutputs ? '正在扫描输出文件夹…' : '没有匹配的历史图片'}</div>
          )}
        </div>
        {isFloating && GALLERY_RESIZE_HANDLES.map((handle) => (
          <div key={handle.direction} role="separator" aria-label={`调整历史图库大小：${handle.label}`} data-testid={`history-gallery-resize-${handle.direction}`} onMouseDown={(event) => handleResizeStart(handle.direction, event)} className={`history-gallery__floating-resize-handle ${handle.className}`} title={`拖动${handle.label}调整图库大小`} />
        ))}
      </aside>

      {deleteConfirmAssets && (
        <div className="fixed inset-0 z-[55] flex items-center justify-center bg-black/65 p-4" onClick={() => setDeleteConfirmAssets(null)}>
          <div role="alertdialog" aria-modal="true" className="w-full max-w-sm rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper-2)] p-4 shadow-lg" onClick={(event) => event.stopPropagation()}>
            <h3 className="text-sm font-semibold">删除所选历史图片？</h3>
            <p className="mt-2 text-[11px] leading-relaxed text-[var(--color-muted)]">{deleteConfirmAssets.some((asset) => asset.outputRelativePath) ? `将从输出文件夹永久删除所选物理图片；同时，仅从当前选择范围里的对应工程节点移除引用${[...new Set(deleteConfirmAssets.map((asset) => asset.projectName).filter(Boolean))].length ? `（${[...new Set(deleteConfirmAssets.map((asset) => asset.projectName).filter(Boolean))].join('、')}）` : ''}。` : `将从 ${[...new Set(deleteConfirmAssets.map((asset) => asset.projectName).filter(Boolean))].join('、') || '本画布'} 的节点结果、变体和参考图中移除所选图片引用。`}</p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteConfirmAssets(null)} className="studio-control-muted rounded border px-3 py-1.5 text-[11px]">取消</button>
              <button type="button" onClick={confirmDelete} className="studio-primary-action rounded px-3 py-1.5 text-[11px]">确认删除</button>
            </div>
          </div>
        </div>
      )}

      {previewItem && createPortal(
        <div data-testid="history-gallery-preview-backdrop" className="fixed inset-0 flex items-center justify-center bg-black/90 p-3 sm:p-6" style={{ zIndex: 2147483647 }} onClick={handlePreviewBlankClick}>
          <section role="dialog" aria-modal="true" aria-label="图片原图预览" className="relative flex h-[94dvh] w-[96vw] max-w-[1440px] flex-col overflow-hidden rounded-lg border border-white/15 bg-[var(--color-paper-2)] text-[var(--color-ink)] shadow-2xl" onClick={(event) => { event.stopPropagation(); if (!(event.target as HTMLElement).closest('button, a, input, select, textarea, img')) setPreviewItem(null); }}>
            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--color-rule)] px-3 py-2">
              <div className="min-w-0"><p className="truncate text-xs font-medium">{previewItem.nodeTitle}</p><p className="truncate text-[10px] text-[var(--color-muted)]">原图预览 · {previewZoom.toFixed(1)}×</p></div>
              <div className="flex shrink-0 items-center gap-2 text-[10px] text-[var(--color-muted)]"><span className="hidden md:inline">Alt+滚轮缩放 · 空格+拖拽移动 · 滚轮上下查看</span><button type="button" onClick={() => { setPreviewZoom(1); setPreviewPan({ x: 0, y: 0 }); }} className="studio-control-muted rounded border px-2 py-1">重置</button><button type="button" onClick={() => setPreviewItem(null)} aria-label="关闭预览" className="studio-control-muted rounded border p-1.5"><X className="h-4 w-4" /></button></div>
            </header>
            <div ref={previewViewportRef} className={'relative min-h-0 min-w-0 flex-1 overflow-hidden overscroll-contain bg-black ' + (previewSpaceHeld ? 'cursor-grab active:cursor-grabbing' : 'cursor-default')} onClick={handlePreviewBlankClick} onWheel={handlePreviewWheel} onPointerDown={handlePreviewPointerDown} onPointerMove={handlePreviewPointerMove} onPointerUp={handlePreviewPointerUp} onPointerCancel={handlePreviewPointerUp}>
              {!previewImageLoaded && <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center text-xs text-white/60">正在加载原图…</div>}
              <div className="absolute inset-0 flex items-center justify-center" onClick={handlePreviewBlankClick} style={{ transform: 'translate(' + previewPan.x + 'px, ' + previewPan.y + 'px) scale(' + previewZoom + ')', transformOrigin: 'center center' }}>
                <CanvasImage src={previewItem.url} rendition="original" alt={previewItem.prompt || previewItem.nodeTitle} draggable={false} onDragStart={(event) => event.preventDefault()} onLoad={() => setPreviewImageLoaded(true)} onError={async (event) => { event.currentTarget.src = await ImageCacheService.recoverImage(previewItem.url, previewItem.prompt); setPreviewImageLoaded(true); }} className="max-h-[calc(94dvh-150px)] max-w-[calc(96vw-48px)] select-none object-contain" />
              </div>
              {previewIndex > 0 && <button type="button" aria-label="上一张图片" onClick={() => navigatePreview(-1)} className="absolute left-3 top-1/2 z-20 -translate-y-1/2 rounded-full border border-white/20 bg-black/55 p-2 text-white hover:bg-black/80"><ChevronLeft className="h-6 w-6" /></button>}
              {previewIndex >= 0 && previewIndex < filteredAssets.length - 1 && <button type="button" aria-label="下一张图片" onClick={() => navigatePreview(1)} className="absolute right-3 top-1/2 z-20 -translate-y-1/2 rounded-full border border-white/20 bg-black/55 p-2 text-white hover:bg-black/80"><ChevronRight className="h-6 w-6" /></button>}
            </div>
            <footer className="flex shrink-0 items-center justify-between gap-4 border-t border-[var(--color-rule)] px-3 py-2.5">
              <div className="min-w-0 flex-1"><p className="truncate text-[11px] font-medium">{previewItem.nodeTitle}</p><p className="mt-1 line-clamp-2 max-h-10 overflow-y-auto text-[10px] leading-4 text-[var(--color-muted)]" title={previewItem.prompt}>{previewItem.prompt || '导入图片 · 未记录生成提示词'}</p><p className="mt-1 text-[10px] text-[var(--color-muted)]">{previewIndex >= 0 ? (previewIndex + 1) + ' / ' + filteredAssets.length : ''}</p></div>
              <button type="button" onClick={() => handleAddToCanvas(previewItem)} className="shrink-0 studio-primary-action rounded px-2.5 py-1.5 text-[11px] font-semibold">放置到画布</button>
            </footer>
          </section>
        </div>,
        document.body
      )}
    </>
  );
};
