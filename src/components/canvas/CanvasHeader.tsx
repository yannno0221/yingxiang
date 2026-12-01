import React, { useState, useRef, useLayoutEffect } from 'react';
import { useReactFlow } from '@xyflow/react';
import {
  ArrowLeft,
  Plus,
  Maximize2,
  Settings,
  PanelRightClose,
  PanelRightOpen,
  CheckCircle2,
  RefreshCw,
  Sparkles,
  Workflow,
  Download,
  Upload,
  Hand,
  MousePointer2,
  Undo2,
  Redo2,
  FolderPlus,
  Search,
  Edit2,
  Check,
  StickyNote,
  Paintbrush,
  FileImage,
  Magnet,
  Route,
  Activity,
  Layers,
  Images,
  FileText,
  Folder,
} from 'lucide-react';
import { useProjectStore } from '../../store/projectStore';
import { useCanvasStore } from '../../store/canvasStore';
import { useAgentStore } from '../../store/agentStore';
import { useSettingsStore } from '../../store/settingsStore';
import { ShortcutsModal } from './ShortcutsModal';
import { WorkflowModal } from './WorkflowModal';
import { CanvasSearchModal } from './CanvasSearchModal';
import { ExportPosterModal } from './ExportPosterModal';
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
  const tidyUpLayout = useCanvasStore((s) => s.tidyUpLayout);
  const isSaving = useCanvasStore((s) => s.isSaving);
  const saveStatusText = useCanvasStore((s) => s.saveStatusText);
  const nodeCount = useCanvasStore((s) => s.nodes.length);

  const selectionMode = useCanvasStore((s) => s.selectionMode);
  const setSelectionMode = useCanvasStore((s) => s.setSelectionMode);
  const isSpacePanning = useCanvasStore((s) => s.isSpacePanning);
  const exportProjectAsJson = useCanvasStore((s) => s.exportProjectAsJson);
  const importProjectFromJson = useCanvasStore((s) => s.importProjectFromJson);
  const undo = useCanvasStore((s) => s.undo);
  const redo = useCanvasStore((s) => s.redo);
  const canUndo = useCanvasStore((s) => s.canUndo);
  const canRedo = useCanvasStore((s) => s.canRedo);
  const createFrameFromSelection = useCanvasStore((s) => s.createFrameFromSelection);
  const addStickyNote = useCanvasStore((s) => s.addStickyNote);
  const addSketchNode = useCanvasStore((s) => s.addSketchNode);
  const addTextNode = useCanvasStore((s) => s.addTextNode);

  const isSidecarOpen = useAgentStore((s) => s.isSidecarOpen);
  const toggleSidecar = useAgentStore((s) => s.toggleSidecar);
  const setSettingsOpen = useSettingsStore((s) => s.setSettingsOpen);
  const renameProject = useProjectStore((s) => s.renameProject);

  const setEdgeType = useCanvasStore((s) => s.setEdgeType);
  const canvasEdgeType = useSettingsStore((s) => s.canvasEdgeType || 'smoothstep');
  const smartGuidesEnabled = useSettingsStore((s) => s.smartGuidesEnabled ?? true);
  const updateSettings = useSettingsStore((s) => s.updateSettings);

  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showWorkflowModal, setShowWorkflowModal] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showExportPoster, setShowExportPoster] = useState(false);
  const [showGalleryModal, setShowGalleryModal] = useState(false);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleInput, setTitleInput] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const { fitView } = useReactFlow();
  const headerRef = useRef<HTMLElement>(null);
  const primaryGroupRef = useRef<HTMLDivElement>(null);
  const toolsGroupRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const updateToolbarLayout = () => {
      const header = headerRef.current;
      const primaryGroup = primaryGroupRef.current;
      const toolsGroup = toolsGroupRef.current;
      if (!header || !primaryGroup || !toolsGroup) return;

      const naturalContentWidth = primaryGroup.offsetWidth + toolsGroup.offsetWidth + 30;
      const availableWidth = Math.max(1, (header.parentElement?.clientWidth || window.innerWidth) - 28);
      const scale = getStudioUiScale(availableWidth, naturalContentWidth);
      header.style.left = '50%';
      header.style.transform = `translateX(-50%) scale(${scale})`;
      header.style.transformOrigin = 'top center';

      const bottom = header.getBoundingClientRect().bottom;
      document.documentElement.style.setProperty('--studio-toolbar-bottom', `${Math.ceil(bottom + 10)}px`);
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

  // Global Ctrl+F / Cmd+F handler for quick node search
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        const target = e.target as HTMLElement;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
          return;
        }
        e.preventDefault();
        setShowSearchModal((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleStartRename = () => {
    setTitleInput(activeProject?.name || '');
    setIsEditingTitle(true);
  };

  const handleSaveRename = async () => {
    if (!activeProject || !titleInput.trim()) {
      setIsEditingTitle(false);
      return;
    }
    await renameProject(activeProject.id, titleInput.trim());
    setIsEditingTitle(false);
    toast('工程名称已更新', 'success');
  };

  const handleAddNewFrame = () => {
    addNode({
      x: 350 + Math.random() * 80,
      y: 180 + Math.random() * 80,
      prompt: '',
      title: '空间生图框',
    });
  };

  const handleAddNewStickyNote = () => {
    addStickyNote();
    toast('已在画布添加灵感便签', 'success');
  };

  const handleAddNewSketchNode = () => {
    addSketchNode();
    toast('已在画布放置手绘草图板', 'success');
  };

  const handleTidyUp = () => {
    tidyUpLayout();
    toast('已自动整理拓扑布局', 'info');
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
      <header ref={headerRef} className="canvas-header absolute top-3.5 left-3.5 z-40 flex w-max items-center gap-3 pointer-events-none font-sans text-xs">
        {/* Left Console Group */}
        <div ref={primaryGroupRef} className="canvas-header__group flex w-max shrink-0 items-center gap-2 pointer-events-auto">
          {/* Back Button */}
          <button
            onClick={() => { useAgentStore.getState().setSidecarOpen(false); closeProject(); }}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--color-paper-2)] hover:bg-[var(--color-paper-3)] border border-[var(--color-rule)] text-[var(--color-ink)] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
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
            <span className="hidden sm:inline font-medium">历史图库</span>
          </button>

          {/* Project Breadcrumb & Status */}
          <div className="flex w-max shrink-0 items-center gap-2 whitespace-nowrap px-3 py-1.5 rounded-lg bg-[var(--color-paper-2)] border border-[var(--color-rule)] text-[var(--color-ink)]">
            {isEditingTitle ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSaveRename();
                }}
                className="flex items-center gap-1"
              >
                <input
                  type="text"
                  autoFocus
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  onBlur={handleSaveRename}
                  className="bg-[var(--color-paper-3)] border border-white/50 rounded px-1.5 py-0.5 text-xs text-white focus:outline-none w-28"
                />
                <button
                  type="submit"
                  className="p-0.5 rounded bg-white text-black hover:bg-neutral-200 transition-colors"
                >
                  <Check className="w-3 h-3" />
                </button>
              </form>
            ) : (
              <button
                onClick={handleStartRename}
                className="group flex items-center gap-1.5 font-medium text-[var(--color-ink)] hover:text-white transition-colors"
                title="点击重命名工程"
              >
                <span className="max-w-[140px] truncate">{activeProject?.name || '无限创作画布'}</span>
                <Edit2 className="w-3 h-3 text-[var(--color-muted)] opacity-0 group-hover:opacity-100 transition-opacity" />
              </button>
            )}

            <span className="w-0.5 h-3 bg-[var(--color-rule)]" />
            <span className="text-[var(--color-muted)] font-mono">{nodeCount} 节点</span>
          </div>

          {/* Quick Search */}
          <button
            onClick={() => setShowSearchModal(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--color-paper-2)] hover:bg-[var(--color-paper-3)] border border-[var(--color-rule)] text-[var(--color-muted)] hover:text-white transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
            title="全局搜索节点与提示词 (Ctrl + F)"
          >
            <Search className="w-3.5 h-3.5 text-[var(--color-muted)]" />
            <span className="hidden md:inline">搜索</span>
            <kbd className="hidden sm:inline-flex text-[10px] font-mono px-1 py-0.2 rounded bg-[var(--color-paper-3)] border border-[var(--color-rule)] text-[var(--color-muted)]">
              Ctrl+F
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
              title="撤销 (Ctrl+Z)"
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
              title="重做 (Ctrl+Y)"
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
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-black font-semibold transition-colors duration-150 hover:bg-neutral-200 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-white shadow-sm"
            title="在画布上放置一个新生图框"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>新建生图框</span>
          </button>

          {/* Creation Group: Frame / Note / Sketchboard / Macro */}
          <div className="flex w-max shrink-0 items-center rounded-lg bg-[var(--color-paper-2)] border border-[var(--color-rule)] p-0.5 gap-0.5">
            <button
              onClick={() => {
                const fId = createFrameFromSelection();
                if (fId) toast('已编组成智能画框容器 (Ctrl+G)', 'success');
              }}
              className="flex items-center gap-1 px-2 py-1 rounded text-[var(--color-ink-2)] hover:text-white hover:bg-[var(--color-paper-3)] transition-colors"
              title="编组智能画框容器 (Ctrl+G)"
            >
              <FolderPlus className="w-3.5 h-3.5 text-[var(--color-muted)]" />
              <span>画框</span>
            </button>

            <button
              onClick={handleAddNewStickyNote}
              className="flex items-center gap-1 px-2 py-1 rounded text-[var(--color-ink-2)] hover:text-white hover:bg-[var(--color-paper-3)] transition-colors"
              title="添加灵感便签"
            >
              <StickyNote className="w-3.5 h-3.5 text-neutral-300" />
              <span>便签</span>
            </button>

            <button
              onClick={handleAddNewSketchNode}
              className="flex items-center gap-1 px-2 py-1 rounded text-[var(--color-ink-2)] hover:text-white hover:bg-[var(--color-paper-3)] transition-colors"
              title="放置手绘草图板"
            >
              <Paintbrush className="w-3.5 h-3.5 text-[var(--color-cool)]" />
              <span>草图</span>
            </button>

            <button
              onClick={() => {
                addTextNode();
                toast('📝 已创建文本节点：可直接输入提示词生图，或拉线接入图片做视觉反推', 'success');
              }}
              className="flex items-center gap-1 px-2 py-1 rounded text-[var(--color-ink-2)] hover:text-white hover:bg-[var(--color-paper-3)] transition-colors"
              title="添加文本节点：可直接写提示词生图，也可接入图片反推提示词"
            >
              <FileText className="w-3.5 h-3.5 text-emerald-400" />
              <span>文本节点</span>
            </button>

            <button
              onClick={() => setShowWorkflowModal(true)}
              className="flex items-center gap-1 px-2 py-1 rounded text-[var(--color-ink-2)] hover:text-white hover:bg-[var(--color-paper-3)] transition-colors"
              title="工业级工作流宏模板"
            >
              <Workflow className="w-3.5 h-3.5 text-[var(--color-ok)]" />
              <span>宏模板</span>
            </button>
          </div>

          {/* Unified Pointer & Space Pan Indicator Pill */}
          <div
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border transition-colors duration-150 select-none ${
              isSpacePanning
                ? 'bg-white text-black border-white shadow-sm ring-1 ring-white/30'
                : 'bg-[var(--color-paper-2)] border-[var(--color-rule)] text-[var(--color-ink-2)]'
            }`}
            title="一体化操作模式：默认直接拖拽框选节点；按住 Space (空格键) 拖拽即可漫游画布"
          >
            {isSpacePanning ? (
              <Hand className="w-3.5 h-3.5 text-black motion-safe:animate-pulse motion-reduce:animate-none" />
            ) : (
              <MousePointer2 className="w-3.5 h-3.5 text-neutral-300" />
            )}
            <span className={`text-[11px] font-medium ${isSpacePanning ? 'text-black font-semibold' : 'text-slate-200'}`}>
              {isSpacePanning ? '漫游中' : '框选'}
            </span>
            <span className={`w-px h-3 ${isSpacePanning ? 'bg-black/20' : 'bg-white/10'}`} />
            <kbd
              className={`text-[10px] font-mono px-1.5 py-0.2 rounded border transition-colors ${
                isSpacePanning
                  ? 'bg-black text-white border-black font-bold'
                  : 'bg-black/40 text-[var(--color-muted)] border-white/10'
              }`}
            >
              Space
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
              className="flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-mono text-[var(--color-muted)] hover:text-white transition-colors"
              title={`连线形态：${canvasEdgeType === 'smoothstep' ? '折线' : canvasEdgeType === 'bezier' ? '曲线' : '直线'} (点击切换)`}
            >
              <Route className="w-3.5 h-3.5 text-[var(--color-cool)]" />
              <span className="hidden xl:inline text-[10px]">
                {canvasEdgeType === 'smoothstep' ? '折线' : canvasEdgeType === 'bezier' ? '曲线' : '直线'}
              </span>
            </button>
          </div>

          {/* Export Poster Button */}
          <button
            onClick={() => setShowExportPoster(true)}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--color-paper-2)] hover:bg-[var(--color-paper-3)] border border-[var(--color-rule)] text-[var(--color-ink)] transition-colors focus-visible:outline-2 focus-visible:outline-white"
            title="导出高清全景长图海报 (PNG / 2x Retina)"
          >
            <FileImage className="w-3.5 h-3.5 text-[var(--color-muted)]" />
            <span className="hidden sm:inline">导出海报</span>
          </button>

          {/* Export JSON Backup */}
          <button
            onClick={handleExportJson}
            className="p-1.5 rounded-lg bg-[var(--color-paper-2)] hover:bg-[var(--color-paper-3)] border border-[var(--color-rule)] text-[var(--color-muted)] hover:text-white transition-colors"
            title="备份导出工程 (.canvas.json)"
          >
            <Download className="w-3.5 h-3.5" />
          </button>

          {/* Import JSON */}
          <label
            className="p-1.5 rounded-lg bg-[var(--color-paper-2)] hover:bg-[var(--color-paper-3)] border border-[var(--color-rule)] text-[var(--color-muted)] hover:text-white transition-colors cursor-pointer"
            title="导入工程恢复 (.canvas.json)"
          >
            <Upload className="w-3.5 h-3.5" />
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={handleImportJson}
              className="hidden"
            />
          </label>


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
            <span className="hidden sm:inline font-medium">物理目录</span>
          </button>

          <ThemeToggleButton compact />

          {/* Settings Modal Toggle */}
          <button
            onClick={() => setSettingsOpen(true, 'api')}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--color-paper-2)] hover:bg-[var(--color-paper-3)] border border-[var(--color-rule)] text-[var(--color-ink)] transition-colors focus-visible:outline-2 focus-visible:outline-white"
            title="系统设置 (外观 / API Key / 生图参数)"
          >
            <Settings className="w-3.5 h-3.5 text-[var(--color-muted)]" />
            <span className="hidden sm:inline font-medium">系统设置</span>
          </button>

          {/* Sidecar Toggle */}
          <button
            onClick={toggleSidecar}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border transition-colors ${
              isSidecarOpen
                ? 'bg-white text-black border-white shadow-sm'
                : 'bg-[var(--color-paper-2)] border-[var(--color-rule)] text-[var(--color-muted)] hover:text-white'
            }`}
            title={isSidecarOpen ? '折叠灵感助手' : '展开灵感助手'}
          >
            <Sparkles className={`w-3.5 h-3.5 ${isSidecarOpen ? 'text-[var(--color-accent-ink)]' : 'text-[var(--color-muted)]'}`} />
            <span className="hidden md:inline font-medium">助手</span>
            {isSidecarOpen ? (
              <PanelRightClose className="w-3.5 h-3.5" />
            ) : (
              <PanelRightOpen className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </header>

      {/* Modals */}
      {showShortcuts && <ShortcutsModal isOpen={showShortcuts} onClose={() => setShowShortcuts(false)} />}
      {showWorkflowModal && <WorkflowModal isOpen={showWorkflowModal} onClose={() => setShowWorkflowModal(false)} />}
      {showSearchModal && <CanvasSearchModal isOpen={showSearchModal} onClose={() => setShowSearchModal(false)} />}
      {showExportPoster && <ExportPosterModal isOpen={showExportPoster} onClose={() => setShowExportPoster(false)} />}
      {showGalleryModal && <HistoryGalleryModal isOpen={showGalleryModal} onClose={() => setShowGalleryModal(false)} />}
    </>
  );
};

export const CanvasHeader = React.memo(CanvasHeaderComponent);
