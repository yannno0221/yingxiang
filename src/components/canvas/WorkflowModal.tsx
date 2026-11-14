import React, { useState, useEffect } from 'react';
import {
  Workflow,
  Sparkles,
  Layers,
  Check,
  X,
  Trash2,
  Download,
  FolderPlus,
  Play,
  ArrowRight,
  Bookmark,
} from 'lucide-react';
import { WorkflowMacro } from '../../types';
import { BUILTIN_WORKFLOW_MACROS } from '../../services/macroPresets';
import { useCanvasStore } from '../../store/canvasStore';
import { db } from '../../db';
import { useToast } from '../common/Toast';

interface WorkflowModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const WorkflowModal: React.FC<WorkflowModalProps> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<'builtin' | 'custom'>('builtin');
  const [customMacros, setCustomMacros] = useState<WorkflowMacro[]>([]);
  const [selectedMacroId, setSelectedMacroId] = useState<string>(BUILTIN_WORKFLOW_MACROS[0].id);

  const applyWorkflowMacro = useCanvasStore((s) => s.applyWorkflowMacro);
  const { toast } = useToast();

  const loadCustomMacros = async () => {
    try {
      const list = await db.workflowMacros.toArray();
      setCustomMacros(list || []);
    } catch (e) {
      console.error('Failed to load custom macros:', e);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadCustomMacros();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const currentList = activeTab === 'builtin' ? BUILTIN_WORKFLOW_MACROS : customMacros;
  const currentMacro = currentList.find((m) => m.id === selectedMacroId) || currentList[0] || null;

  const handleApply = (macro: WorkflowMacro) => {
    applyWorkflowMacro(macro);
    toast(`🚀 已将工作流宏【${macro.name}】实例化至画布中央！`, 'success');
    onClose();
  };

  const handleDeleteCustom = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await db.workflowMacros.delete(id);
      setCustomMacros((prev) => prev.filter((m) => m.id !== id));
      toast('🗑️ 已删除该自定义工作流宏', 'info');
      if (selectedMacroId === id) {
        setSelectedMacroId(BUILTIN_WORKFLOW_MACROS[0].id);
      }
    } catch {
      toast('删除失败', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-4xl h-[640px] bg-slate-900 border border-white/15 rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-slate-950/50">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-indigo-600/20 border border-indigo-500/30 text-indigo-400">
              <Workflow className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">工作流宏预设中心 (Workflow Macros)</h2>
              <p className="text-xs text-slate-400">
                一键向画布注入行业顶级多阶段拓扑管线，或调用沉淀的个人私有创作预设
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Tabs */}
            <div className="flex items-center p-1 rounded-2xl bg-slate-800/80 border border-white/10 text-xs">
              <button
                onClick={() => {
                  setActiveTab('builtin');
                  setSelectedMacroId(BUILTIN_WORKFLOW_MACROS[0].id);
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-medium transition-all ${
                  activeTab === 'builtin'
                    ? 'bg-indigo-600 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>精选官方管线 ({BUILTIN_WORKFLOW_MACROS.length})</span>
              </button>

              <button
                onClick={() => {
                  setActiveTab('custom');
                  if (customMacros.length > 0) setSelectedMacroId(customMacros[0].id);
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-medium transition-all ${
                  activeTab === 'custom'
                    ? 'bg-indigo-600 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>我的自定义宏 ({customMacros.length})</span>
              </button>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-all"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body: Left List + Right Detail Preview */}
        <div className="flex-1 flex overflow-hidden">
          {/* Left Column: Macro Cards */}
          <div className="w-80 border-r border-white/10 p-4 overflow-y-auto space-y-2.5 bg-slate-950/20">
            {currentList.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-500">
                <FolderPlus className="w-10 h-10 mb-3 text-slate-600" />
                <p className="text-xs font-medium text-slate-400">暂无自定义工作流宏</p>
                <p className="text-[11px] mt-1 text-slate-500">
                  按住 Shift 框选画布上的多个节点，在底部操作栏点击【存为宏模板】即可沉淀到此处
                </p>
              </div>
            ) : (
              currentList.map((macro) => {
                const isSelected = macro.id === (currentMacro?.id || selectedMacroId);
                return (
                  <div
                    key={macro.id}
                    onClick={() => setSelectedMacroId(macro.id)}
                    className={`relative p-3.5 rounded-2xl border cursor-pointer transition-all ${
                      isSelected
                        ? 'bg-indigo-600/15 border-indigo-500/50 shadow-lg shadow-indigo-950/40'
                        : 'bg-slate-800/40 border-white/5 hover:border-white/15 hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-xs font-semibold text-slate-100 line-clamp-1">
                        {macro.name}
                      </h4>
                      {macro.category === 'custom' && (
                        <button
                          onClick={(e) => handleDeleteCustom(macro.id, e)}
                          className="p-1 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-all"
                          title="删除模板"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 line-clamp-2 mt-1 leading-relaxed">
                      {macro.description}
                    </p>
                    <div className="flex items-center gap-1.5 mt-2.5 flex-wrap">
                      <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-indigo-500/20 text-indigo-300 font-mono">
                        {macro.nodes.length} 节点
                      </span>
                      {macro.tags?.slice(0, 2).map((t) => (
                        <span
                          key={t}
                          className="text-[10px] px-1.5 py-0.5 rounded-md bg-slate-700/60 text-slate-300"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Right Column: Detailed Pipeline Steps & Application */}
          <div className="flex-1 flex flex-col p-6 overflow-y-auto">
            {currentMacro ? (
              <div className="space-y-6">
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold text-white">{currentMacro.name}</h3>
                    <button
                      onClick={() => handleApply(currentMacro)}
                      className="flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs shadow-lg shadow-indigo-600/30 transition-all hover:scale-105 active:scale-95"
                    >
                      <Play className="w-4 h-4 fill-white" />
                      <span>应用至当前画布</span>
                    </button>
                  </div>
                  <p className="text-xs text-slate-300 mt-2 leading-relaxed">
                    {currentMacro.description}
                  </p>
                </div>

                {/* Pipeline Stages Breakdown */}
                <div>
                  <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
                    管线阶段拆解 ({currentMacro.nodes.length} 个递进环节)
                  </h4>
                  <div className="space-y-3">
                    {currentMacro.nodes.map((node, idx) => (
                      <div
                        key={node.id}
                        className="p-3.5 rounded-2xl bg-slate-800/50 border border-white/10 flex items-start gap-3.5"
                      >
                        <div className="w-6 h-6 rounded-xl bg-indigo-600/30 border border-indigo-400/30 text-indigo-300 flex items-center justify-center text-xs font-mono font-bold shrink-0 mt-0.5">
                          {idx + 1}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-slate-100">
                              {node.data.title || `步骤 ${idx + 1}`}
                            </span>
                            <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-400">
                              <span className="px-1.5 py-0.5 rounded bg-slate-700/60">
                                比例: {node.data.params?.aspectRatio || '1:1'}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-slate-700/60 uppercase">
                                {node.data.params?.outputFormat || 'PNG'}
                              </span>
                            </div>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                            {node.data.params?.prompt || '等待用户输入生成词'}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Topology Stats */}
                <div className="p-4 rounded-2xl bg-slate-950/40 border border-white/5 flex items-center justify-around text-xs text-slate-400">
                  <div>
                    <span>拓扑节点数：</span>
                    <span className="font-semibold text-white ml-1">{currentMacro.nodes.length}</span>
                  </div>
                  <div className="w-[1px] h-4 bg-white/10" />
                  <div>
                    <span>父子关联连线：</span>
                    <span className="font-semibold text-white ml-1">{currentMacro.edges.length} 条</span>
                  </div>
                  <div className="w-[1px] h-4 bg-white/10" />
                  <div>
                    <span>落点位置：</span>
                    <span className="text-indigo-400 ml-1">当前相机视口中心</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="h-full flex items-center justify-center text-slate-500 text-xs">
                请从左侧选择一个工作流宏查看详细管线
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
