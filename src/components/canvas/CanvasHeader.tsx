import React, { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { useReactFlow } from '@xyflow/react';
import {
  ArrowLeft,
  Plus,
  Settings,
  PanelRightClose,
  PanelRightOpen,
  Download,
  Upload,
  Hand,
  MousePointer2,
  Undo2,
  Redo2,
  Search,
  Magnet,
  Route,
  Images,
  Folder,
} from 'lucide-react';
import { BrandMark } from '../common/BrandMark';
import { useProjectStore } from '../../store/projectStore';
import { useCanvasStore } from '../../store/canvasStore';
import { useAgentStore } from '../../store/agentStore';
import { useSettingsStore } from '../../store/settingsStore';
import { isGlobalShortcutBlocked, matchesShortcut, shortcutLabel } from '../../services/shortcuts';
import { CanvasSearchModal } from './CanvasSearchModal';
import { HistoryGalleryModal } from './HistoryGalleryModal';
import { DesktopAdapter } from '../../services/desktopAdapter';
import { useToast } from '../common/Toast';
import { CanvasEdgeType } from '../../types';
import { ThemeToggleButton } from '../common/ThemeToggleButton';
import { getStudioUiScale } from '../../services/responsiveUi';

const CanvasHeaderComponent: React.FC = () => {
  const activeProject = useProjectStore((s) => s.activeProject);
  const closeProject = useProjectStore((s) => s.closeProject);
  const addNode = useCanvasStore((s) => s.addNode);

  const isSpacePanning = useCanvasStore((s) => s.isSpacePanning);
  const exportProjectAsJson = useCanvasStore((s) => s.exportProjectAsJson);
  const importProjectFromJson = useCanvasStore((s) => s.importProjectFromJson);
  const undo = useCanvasStore((s) => s.undo);
  const redo = useCanvasStore((s) => s.redo);
  const canUndo = useCanvasStore((s) => s.canUndo);
  const canRedo = useCanvasStore((s) => s.canRedo);

  const isSidecarOpen = useAgentStore((s) => s.isSidecarOpen);
  const toggleSidecar = useAgentStore((s) => s.toggleSidecar);
  const setSettingsOpen = useSettingsStore((s) => s.setSettingsOpen);

  const setEdgeType = useCanvasStore((s) => s.setEdgeType);
  const canvasEdgeType = useSettingsStore((s) => s.canvasEdgeType || 'smoothstep');
  const smartGuidesEnabled = useSettingsStore((s) => s.smartGuidesEnabled ?? true);
  const updateSettings = useSettingsStore((s) => s.updateSettings);

  const shortcuts = useSettingsStore((state) => state.shortcuts);
  const sidecarShortcut = useSettingsStore((state) => state.sidecarShortcut);
  const bindings = { shortcuts, sidecarShortcut };
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showGalleryModal, setShowGalleryModal] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  useReactFlow();
  const headerRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const primaryGroupRef = useRef<HTMLDivElement>(null);
  const toolsGroupRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const updateToolbarLayout = () => {
      const header = headerRef.current;
      const content = contentRef.current;
      const primaryGroup = primaryGroupRef.current;
      const toolsGroup = toolsGroupRef.current;
      if (!header || !content || !primaryGroup || !toolsGroup) return;

      // 顶栏是 40px 通栏：内容按自然宽度排在两端，只有实在放不下时才整体等比缩小。
      const naturalContentWidth = primaryGroup.offsetWidth + toolsGroup.offsetWidth + 10;
      const availableWidth = Math.max(1, header.clientWidth - 20);
      const scale = Math.min(1, getStudioUiScale(availableWidth, naturalContentWidth) || 1);
      content.style.transform = scale < 0.999 ? `scale(${scale})` : '';
      document.documentElement.style.setProperty('--studio-toolbar-bottom', '40px');
    };

    updateToolbarLayout();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateToolbarLayout) : null;
    if (observer) {
      if (headerRef.current?.parentElement) observer.observe(headerRef.current.parentElement);
      if (primaryGroupRef.current) observer.observe(primaryGroupRef.current);
      if (toolsGroupRef.current) observer.observe(toolsGroupRef.current);
    }
    window.addEventListener('resize', updateToolbarLayout);
    return () => { observer?.disconnect(); window.removeEventListener('resize', updateToolbarLayout); };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const settings = useSettingsStore.getState();
      if (settings.isSettingsOpen || useCanvasStore.getState().activeAnnotationNodeId || event.repeat ||
          isGlobalShortcutBlocked(event) || !matchesShortcut(event, settings, 'search')) return;
      event.preventDefault();
      setShowSearchModal(true);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleAddNewFrame = () => {
    addNode({
      x: 350 + Math.random() * 80,
      y: 180 + Math.random() * 80,
      prompt: '',
    });
  };

  const handleExportJson = async () => {
    try {
      const jsonStr = await exportProjectAsJson();
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${activeProject?.name || 'workbench'}-${Date.now()}.canvas.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast('画布工程已导出备份 (.canvas.json)', 'success');
    } catch (error) {
      console.warn('Failed to materialize images for project export:', error);
      toast('导出图片失败，请检查浏览器存储空间后重试', 'error');
    }
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const text = event.target?.result as string;
      const res = await importProjectFromJson(text);
      toast(res.message, res.success ? 'success' : 'error');
    };
    reader.readAsText(file);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleToggleSnapping = () => {
    const next = !smartGuidesEnabled;
    updateSettings({ smartGuidesEnabled: next });
    toast(next ? '已开启智能辅助吸附导线' : '已关闭辅助吸附', 'info');
  };

  const handleCycleEdgeType = () => {
    const order: CanvasEdgeType[] = ['smoothstep', 'bezier', 'straight'];
    const currentIndex = order.indexOf(canvasEdgeType);
    const nextType = order[(currentIndex + 1) % order.length];
    setEdgeType(nextType);
    const labels: Record<CanvasEdgeType, string> = {
      smoothstep: '直角折线',
      bezier: '贝塞尔曲线',
      straight: '几何直线',
    };
    toast(`连线形态已切换为：${labels[nextType]}`, 'info');
  };

  return (
    <>
      <header ref={headerRef} className="canvas-header z-40 flex items-center pointer-events-auto font-sans text-[13px] font-semibold">
        <div ref={contentRef} className="canvas-header__content">
        {/* Left Console Group */}
        <div ref={primaryGroupRef} className="canvas-header__group flex w-max shrink-0 items-center gap-2 pointer-events-auto">
          {/* Back Button */}
          <button
            onClick={() => { useAgentStore.getState().setSidecarOpen(false); closeProject(); }}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--color-paper-2)] hover:bg-[var(--color-paper-3)] border border-[var(--color-rule)] text-[var(--color-ink)] font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
            title="返回项目大厅"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[var(--color-muted)]" />
            <span>大厅</span>
          </button>

          {/* History Gallery Modal Toggle */}
          <button
            onClick={() => setShowGalleryModal((open) => !open)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--color-paper-2)] hover:bg-[var(--color-paper-3)] border border-[var(--color-rule)] text-[var(--color-ink)] transition-colors focus-visible:outline-2 focus-visible:outline-white"
            title={showGalleryModal ? '关闭历史图库侧栏' : '打开左侧历史图库侧栏'}
          >
            <Images className="w-3.5 h-3.5 text-[var(--color-muted)]" />
            <span className="hidden sm:inline font-semibold">历史图库</span>
          </button>

          {/* Quick Search */}
          <button
            onClick={() => setShowSearchModal(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--color-paper-2)] hover:bg-[var(--color-paper-3)] border border-[var(--color-rule)] text-[var(--color-muted)] hover:text-white transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
            title={`搜索节点与提示词 (${shortcutLabel(bindings, 'search')})`}
          >
            <Search className="w-3.5 h-3.5 text-[var(--color-muted)]" />
            <span className="hidden md:inline font-semibold">搜索</span>
            <kbd className="hidden sm:inline-flex text-[11.5px] font-mono font-semibold px-1.5 py-0.2 rounded bg-[var(--color-paper-3)] border border-[var(--color-rule)] text-[var(--color-muted)]">
              {shortcutLabel(bindings, 'search')}
            </kbd>
          </button>

          {/* Undo / Redo Segmented Pair */}
          <div className="flex w-max shrink-0 items-center rounded-lg bg-[var(--color-paper-2)] border border-[var(--color-rule)] p-0.5">
            <button
              onClick={() => {
                undo();
                toast('已撤销上一步操作', 'info');
              }}
              disabled={!canUndo}
              className="p-1 rounded text-[var(--color-muted)] hover:text-white hover:bg-[var(--color-paper-3)] disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
              title={`撤销 (${shortcutLabel(bindings, 'undo')})`}
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => {
                redo();
                toast('已重做操作', 'info');
              }}
              disabled={!canRedo}
              className="p-1 rounded text-[var(--color-muted)] hover:text-white hover:bg-[var(--color-paper-3)] disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
              title={`重做 (${shortcutLabel(bindings, 'redo')})`}
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Right Creation & Tool Group */}
        <div ref={toolsGroupRef} className="canvas-header__group canvas-header__group--tools flex w-max shrink-0 items-center gap-2 pointer-events-auto">
          {/* Primary Action: Add Frame */}
          <button
            onClick={handleAddNewFrame}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-black font-bold transition-colors duration-150 hover:bg-neutral-200 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-white shadow-sm"
            title="在画布上放置一个新生图框"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>新建生图框</span>
          </button>

          {/* Unified Pointer & Space Pan Indicator Pill */}
          <div
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border transition-colors duration-150 select-none ${
              isSpacePanning
                ? 'bg-white text-black border-white shadow-sm ring-1 ring-white/30'
                : 'bg-[var(--color-paper-2)] border-[var(--color-rule)] text-[var(--color-ink-2)]'
            }`}
            title={`拖拽框选节点，按住 ${shortcutLabel(bindings, 'pan')} 拖拽平移画布`}
          >
            {isSpacePanning ? (
              <Hand className="w-3.5 h-3.5 text-black motion-safe:animate-pulse motion-reduce:animate-none" />
            ) : (
              <MousePointer2 className="w-3.5 h-3.5 text-[var(--color-muted)]" />
            )}
            <span className={`text-[12.5px] font-semibold ${isSpacePanning ? 'text-black font-bold' : 'text-[var(--color-ink-2)]'}`}>
              {isSpacePanning ? '漫游中' : '框选'}
            </span>
            <span className={`w-px h-3 ${isSpacePanning ? 'bg-black/20' : 'bg-white/10'}`} />
            <kbd
              className={`text-[11.5px] font-mono font-semibold px-1.5 py-0.2 rounded border transition-colors ${
                isSpacePanning
                  ? 'bg-black text-white border-black font-bold'
                  : 'bg-black/40 text-[var(--color-muted)] border-white/10'
              }`}
            >
              {shortcutLabel(bindings, 'pan')}
            </kbd>
          </div>

          {/* Snapping & Routing Controls */}
          <div className="flex items-center rounded-lg bg-[var(--color-paper-2)] border border-[var(--color-rule)] p-0.5 gap-0.5">
            <button
              onClick={handleToggleSnapping}
              className={`p-1 rounded transition-colors ${
                smartGuidesEnabled
                  ? 'text-white bg-[var(--color-paper-3)]'
                  : 'text-[var(--color-muted)] hover:text-white'
              }`}
              title={smartGuidesEnabled ? '智能吸附：已开启' : '智能吸附：已关闭'}
            >
              <Magnet className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={handleCycleEdgeType}
              className="flex items-center gap-1 px-1.5 py-0.5 text-[12px] font-mono font-semibold text-[var(--color-muted)] hover:text-white transition-colors"
              title={`连线形态：${canvasEdgeType === 'smoothstep' ? '折线' : canvasEdgeType === 'bezier' ? '曲线' : '直线'} (点击切换)`}
            >
              <Route className="w-3.5 h-3.5 text-[var(--color-muted)]" />
              <span className="hidden xl:inline text-[12px] font-semibold">
                {canvasEdgeType === 'smoothstep' ? '折线' : canvasEdgeType === 'bezier' ? '曲线' : '直线'}
              </span>
            </button>
          </div>

          {/* Export JSON Backup */}
          <button
            onClick={handleExportJson}
            className="p-1.5 rounded-lg bg-[var(--color-paper-2)] hover:bg-[var(--color-paper-3)] border border-[var(--color-rule)] text-[var(--color-muted)] hover:text-white transition-colors"
            title="备份导出工程 (.canvas.json)"
            aria-label="导出工程备份"
          >
            <Download className="w-3.5 h-3.5" />
          </button>

          {/* Import JSON */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="p-1.5 rounded-lg bg-[var(--color-paper-2)] hover:bg-[var(--color-paper-3)] border border-[var(--color-rule)] text-[var(--color-muted)] hover:text-white transition-colors"
            title="导入工程恢复 (.canvas.json)"
            aria-label="导入工程备份"
          >
            <Upload className="w-3.5 h-3.5" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            onChange={handleImportJson}
            className="hidden"
          />


          {/* Local Physical Outputs Folder Direct Open */}
          <button
            onClick={async () => {
              const res = await DesktopAdapter.openOutputFolder();
              toast(res.message, res.success ? 'success' : 'info');
            }}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--color-paper-2)] hover:bg-[var(--color-paper-3)] border border-[var(--color-rule)] text-[var(--color-ink)] transition-colors focus-visible:outline-2 focus-visible:outline-white"
            title="打开本地生成图片磁盘落盘目录 (Windows 资源管理器)"
          >
            <Folder className="w-3.5 h-3.5 text-[var(--color-muted)]" />
            <span className="hidden sm:inline font-semibold">物理目录</span>
          </button>

          <ThemeToggleButton compact />

          {/* Settings Modal Toggle */}
          <button
            onClick={() => setSettingsOpen(true, 'api')}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--color-paper-2)] hover:bg-[var(--color-paper-3)] border border-[var(--color-rule)] text-[var(--color-ink)] transition-colors focus-visible:outline-2 focus-visible:outline-white"
            title="系统设置 (外观 / API Key / 生图参数)"
          >
            <Settings className="w-3.5 h-3.5 text-[var(--color-muted)]" />
            <span className="hidden sm:inline font-semibold">系统设置</span>
          </button>

          {/* Sidecar Toggle */}
          <button
            onClick={toggleSidecar}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border transition-colors ${
              isSidecarOpen
                ? 'bg-white text-black border-white shadow-sm'
                : 'bg-[var(--color-paper-2)] border-[var(--color-rule)] text-[var(--color-muted)] hover:text-white'
            }`}
            title={`${isSidecarOpen ? '折叠灵感助手' : '展开灵感助手'} (${shortcutLabel(bindings, 'assistant')})`}
          >
            <BrandMark className={`w-3.5 h-3.5 shrink-0 ${isSidecarOpen ? 'text-[var(--color-accent-ink)]' : 'text-[var(--color-muted)]'}`} />
            <span className="hidden md:inline font-semibold">助手</span>
            {isSidecarOpen ? (
              <PanelRightClose className="w-3.5 h-3.5" />
            ) : (
              <PanelRightOpen className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
        </div>
      </header>

      {/* Modals */}
      {showSearchModal && <CanvasSearchModal isOpen={showSearchModal} onClose={() => setShowSearchModal(false)} />}
      {showGalleryModal && <HistoryGalleryModal isOpen={showGalleryModal} onClose={() => setShowGalleryModal(false)} />}
    </>
  );
};

export const CanvasHeader = React.memo(CanvasHeaderComponent);
