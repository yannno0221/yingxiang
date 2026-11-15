import React, { useState, useRef } from 'react';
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
  LayoutGrid,
  Keyboard,
  Workflow,
  Download,
  Upload,
  Hand,
  MousePointer2,
  Undo2,
  Redo2,
  FolderPlus,
} from 'lucide-react';
import { useProjectStore } from '../../store/projectStore';
import { useCanvasStore } from '../../store/canvasStore';
import { useAgentStore } from '../../store/agentStore';
import { useSettingsStore } from '../../store/settingsStore';
import { ShortcutsModal } from './ShortcutsModal';
import { WorkflowModal } from './WorkflowModal';
import { useToast } from '../common/Toast';

export const CanvasHeader: React.FC = () => {
  const activeProject = useProjectStore((s) => s.activeProject);
  const closeProject = useProjectStore((s) => s.closeProject);
  const addNode = useCanvasStore((s) => s.addNode);
  const tidyUpLayout = useCanvasStore((s) => s.tidyUpLayout);
  const isSaving = useCanvasStore((s) => s.isSaving);
  const saveStatusText = useCanvasStore((s) => s.saveStatusText);
  const nodes = useCanvasStore((s) => s.nodes);

  const selectionMode = useCanvasStore((s) => s.selectionMode);
  const setSelectionMode = useCanvasStore((s) => s.setSelectionMode);
  const exportProjectAsJson = useCanvasStore((s) => s.exportProjectAsJson);
  const importProjectFromJson = useCanvasStore((s) => s.importProjectFromJson);
  const undo = useCanvasStore((s) => s.undo);
  const redo = useCanvasStore((s) => s.redo);
  const canUndo = useCanvasStore((s) => s.canUndo);
  const canRedo = useCanvasStore((s) => s.canRedo);
  const createFrameFromSelection = useCanvasStore((s) => s.createFrameFromSelection);

  const isSidecarOpen = useAgentStore((s) => s.isSidecarOpen);
  const toggleSidecar = useAgentStore((s) => s.toggleSidecar);
  const setSettingsOpen = useSettingsStore((s) => s.setSettingsOpen);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showWorkflowModal, setShowWorkflowModal] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const { fitView } = useReactFlow();

  const handleAddNewFrame = () => {
    addNode({
      x: 350 + Math.random() * 80,
      y: 180 + Math.random() * 80,
      prompt: '',
      title: '空间生图框 (New Frame)',
    });
  };

  const handleTidyUp = () => {
    tidyUpLayout();
    toast('🪄 已自动梳理演化拓扑布局！', 'success');
  };

  const handleExportJson = () => {
    const jsonStr = exportProjectAsJson();
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeProject?.name || 'workbench'}-${Date.now()}.canvas.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast('💾 画布工程已完整导出为 .canvas.json 备份文件！', 'success');
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      const res = importProjectFromJson(text);
      toast(res.message, res.success ? 'success' : 'error');
    };
    reader.readAsText(file);
    // Reset file input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <>
      <header className="absolute top-4 left-4 right-4 z-40 flex items-center justify-between pointer-events-none">
        {/* Left Group: Back to dashboard & project info */}
        <div className="flex items-center gap-3 pointer-events-auto">
          <button
            onClick={closeProject}
            className="flex items-center gap-2 px-3 py-2 rounded-2xl bg-slate-900/80 hover:bg-slate-800/90 backdrop-blur-xl border border-white/10 text-slate-200 text-xs font-medium shadow-xl transition-all hover:scale-105 active:scale-95"
            title="返回项目启动大厅"
          >
            <ArrowLeft className="w-4 h-4 text-slate-400" />
            <span>大厅</span>
          </button>

          <div className="flex items-center gap-3 px-4 py-2 rounded-2xl bg-slate-900/80 backdrop-blur-xl border border-white/10 shadow-xl text-xs">
            <span className="font-semibold text-slate-100 tracking-wide">
              {activeProject?.name || '无限创作画布'}
            </span>
            <span className="w-1 h-1 rounded-full bg-slate-600" />
            <span className="text-slate-400 font-mono">{nodes.length} 个节点</span>
            <span className="w-1 h-1 rounded-full bg-slate-600" />
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-400">
              {isSaving ? (
                <RefreshCw className="w-3 h-3 animate-spin text-amber-400" />
              ) : (
                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
              )}
              <span className={isSaving ? 'text-amber-300' : 'text-slate-400'}>
                {saveStatusText}
              </span>
            </div>
          </div>

          {/* Undo / Redo */}
          <div className="flex items-center p-1 rounded-2xl bg-slate-900/80 backdrop-blur-xl border border-white/10 shadow-xl">
            <button
              onClick={() => {
                undo();
                toast('⏪ 已撤销上一步操作', 'info');
              }}
              disabled={!canUndo}
              className="p-1.5 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent transition-all"
              title="撤销上一步操作 (Ctrl+Z)"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              onClick={() => {
                redo();
                toast('⏩ 已重做操作', 'info');
              }}
              disabled={!canRedo}
              className="p-1.5 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent transition-all"
              title="重做操作 (Ctrl+Y / Ctrl+Shift+Z)"
            >
              <Redo2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Right Group: Canvas Controls & Agent Toggle */}
        <div className="flex items-center gap-2 pointer-events-auto">
          {/* Add Frame Button */}
          <button
            onClick={handleAddNewFrame}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-indigo-600/90 hover:bg-indigo-500 backdrop-blur-xl border border-indigo-400/30 text-white text-xs font-semibold shadow-lg shadow-indigo-600/30 transition-all hover:scale-105 active:scale-95"
            title="在画布上放置一个新生图框"
          >
            <Plus className="w-4 h-4" />
            <span>新建生图框</span>
          </button>

          {/* Create Group Frame Button */}
          <button
            onClick={() => {
              const fId = createFrameFromSelection();
              if (fId) {
                toast('📦 已生成智能画框容器！(快捷键: Ctrl+G)', 'success');
              }
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-purple-600/90 hover:bg-purple-500 backdrop-blur-xl border border-purple-400/30 text-white text-xs font-semibold shadow-lg shadow-purple-600/30 transition-all hover:scale-105 active:scale-95"
            title="将选中节点编组成智能画框容器，或在画布中心新建画框 (Ctrl+G)"
          >
            <FolderPlus className="w-4 h-4" />
            <span>智能画框</span>
          </button>

          {/* Workflow Macro Presets Button */}
          <button
            onClick={() => setShowWorkflowModal(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-slate-900/80 hover:bg-slate-800 backdrop-blur-xl border border-white/10 text-slate-200 text-xs font-medium shadow-xl transition-all hover:scale-105 active:scale-95"
            title="浏览并应用工业级工作流宏预设"
          >
            <Workflow className="w-4 h-4 text-amber-400" />
            <span>工作流宏</span>
          </button>

          {/* Mode Switch: Pan vs Select */}
          <div className="flex items-center p-1 rounded-2xl bg-slate-900/80 backdrop-blur-xl border border-white/10 shadow-xl">
            <button
              onClick={() => {
                setSelectionMode('pan');
                toast('🖐️ 已切换为漫游模式（按住 Shift 亦可随时框选）', 'info');
              }}
              className={`p-1.5 rounded-xl transition-all ${
                selectionMode === 'pan'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="漫游拖拽模式 (可按住 Shift 框选)"
            >
              <Hand className="w-4 h-4" />
            </button>
            <button
              onClick={() => {
                setSelectionMode('select');
                toast('⬚ 已切换为框选模式（左键拖拽即可多选节点）', 'info');
              }}
              className={`p-1.5 rounded-xl transition-all ${
                selectionMode === 'select'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="框选模式 (左键拖动绘制选框)"
            >
              <MousePointer2 className="w-4 h-4" />
            </button>
          </div>

          {/* Export Project JSON */}
          <button
            onClick={handleExportJson}
            className="p-2.5 rounded-2xl bg-slate-900/80 hover:bg-slate-800 backdrop-blur-xl border border-white/10 text-slate-300 hover:text-white shadow-xl transition-all"
            title="导出当前画布工程备份 (.canvas.json)"
          >
            <Download className="w-4 h-4" />
          </button>

          {/* Import Project JSON */}
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleImportJson}
            accept=".json,.canvas.json"
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="p-2.5 rounded-2xl bg-slate-900/80 hover:bg-slate-800 backdrop-blur-xl border border-white/10 text-slate-300 hover:text-white shadow-xl transition-all"
            title="导入本地工程文件 (.canvas.json)"
          >
            <Upload className="w-4 h-4" />
          </button>

          {/* Tidy Up Auto Layout */}
          <button
            onClick={handleTidyUp}
            className="p-2.5 rounded-2xl bg-slate-900/80 hover:bg-slate-800 backdrop-blur-xl border border-white/10 text-slate-300 hover:text-sky-300 shadow-xl transition-all"
            title="一键梳理演化拓扑布局"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>

          {/* Viewport Fit */}
          <button
            onClick={() => fitView({ duration: 500, padding: 0.2 })}
            className="p-2.5 rounded-2xl bg-slate-900/80 hover:bg-slate-800 backdrop-blur-xl border border-white/10 text-slate-300 hover:text-white shadow-xl transition-all"
            title="自适应全局视野 (Fit View)"
          >
            <Maximize2 className="w-4 h-4" />
          </button>

          {/* Shortcuts Guide */}
          <button
            onClick={() => setShowShortcuts(true)}
            className="p-2.5 rounded-2xl bg-slate-900/80 hover:bg-slate-800 backdrop-blur-xl border border-white/10 text-slate-300 hover:text-white shadow-xl transition-all"
            title="快捷键速查"
          >
            <Keyboard className="w-4 h-4" />
          </button>

          {/* Settings */}
          <button
            onClick={() => setSettingsOpen(true)}
            className="p-2.5 rounded-2xl bg-slate-900/80 hover:bg-slate-800 backdrop-blur-xl border border-white/10 text-slate-300 hover:text-white shadow-xl transition-all"
            title="系统设置与换肤"
          >
            <Settings className="w-4 h-4" />
          </button>

          {/* Toggle Agent Sidecar */}
          <button
            onClick={toggleSidecar}
            className={`flex items-center gap-2 px-3 py-2 rounded-2xl backdrop-blur-xl border text-xs font-medium shadow-xl transition-all ${
              isSidecarOpen
                ? 'bg-indigo-600/20 border-indigo-500/40 text-indigo-200'
                : 'bg-slate-900/80 border-white/10 text-slate-300 hover:text-white'
            }`}
            title="切换 AI 协同侧边栏 (Ctrl+J)"
          >
            <Sparkles className="w-4 h-4 text-indigo-400" />
            <span className="hidden sm:inline">灵感助手</span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-slate-400">
              Ctrl+J
            </span>
            {isSidecarOpen ? (
              <PanelRightClose className="w-4 h-4" />
            ) : (
              <PanelRightOpen className="w-4 h-4" />
            )}
          </button>
        </div>
      </header>

      {/* Shortcuts Guide Modal */}
      <ShortcutsModal isOpen={showShortcuts} onClose={() => setShowShortcuts(false)} />

      {/* Workflow Macro Modal */}
      <WorkflowModal isOpen={showWorkflowModal} onClose={() => setShowWorkflowModal(false)} />
    </>
  );
};


