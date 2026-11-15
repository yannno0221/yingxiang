import React, { useState } from 'react';
import {
  Layers,
  AlignHorizontalDistributeCenter,
  AlignVerticalDistributeCenter,
  Play,
  Download,
  Trash2,
  X,
  Sparkles,
  BookmarkPlus,
  Loader2,
  Check,
  FolderPlus,
  SlidersHorizontal,
} from 'lucide-react';
import { useCanvasStore } from '../../store/canvasStore';
import { useAgentStore } from '../../store/agentStore';
import { useToast } from '../common/Toast';
import { CompareModal } from './CompareModal';

export const BatchActionBar: React.FC = () => {
  const selectedNodeIds = useCanvasStore((s) => s.selectedNodeIds);
  const nodes = useCanvasStore((s) => s.nodes);
  const alignSelectedNodes = useCanvasStore((s) => s.alignSelectedNodes);
  const deleteSelectedNodes = useCanvasStore((s) => s.deleteSelectedNodes);
  const batchGenerate = useCanvasStore((s) => s.batchGenerate);
  const batchDownload = useCanvasStore((s) => s.batchDownload);
  const saveSelectedAsMacro = useCanvasStore((s) => s.saveSelectedAsMacro);
  const createFrameFromSelection = useCanvasStore((s) => s.createFrameFromSelection);
  const clearSelection = useCanvasStore((s) => s.clearSelection);

  const setPendingImage = useAgentStore((s) => s.setPendingImage);
  const setSidecarOpen = useAgentStore((s) => s.setSidecarOpen);
  const { toast } = useToast();

  const [isSavingMacro, setIsSavingMacro] = useState(false);
  const [showCompareModal, setShowCompareModal] = useState(false);
  const [macroName, setMacroName] = useState('');
  const [macroDesc, setMacroDesc] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  // Only render when 2 or more nodes are selected
  if (selectedNodeIds.length < 2) {
    return null;
  }

  const selectedNodes = nodes.filter((n) => selectedNodeIds.includes(n.id));
  const idleCount = selectedNodes.filter(
    (n) => n.data.status === 'idle' || n.data.status === 'error'
  ).length;
  const readyCount = selectedNodes.filter((n) => Boolean(n.data.resultImageUrl)).length;

  const handleAlignHorizontal = () => {
    alignSelectedNodes('horizontal');
    toast('📐 已横向等距对齐选中的节点！', 'success');
  };

  const handleAlignVertical = () => {
    alignSelectedNodes('vertical');
    toast('📐 已纵向等距对齐选中的节点！', 'success');
  };

  const handleBatchGenerate = async () => {
    if (idleCount === 0) {
      toast('选中的节点已全部完成渲染，无需出图', 'info');
      return;
    }
    setIsProcessing(true);
    toast(`⚡ 正在并发触发 ${idleCount} 个节点的图像生成...`, 'info');
    await batchGenerate();
    setIsProcessing(false);
    toast(`✨ 已触发 ${idleCount} 个节点的生成任务！`, 'success');
  };

  const handleBatchDownload = async () => {
    if (readyCount === 0) {
      toast('选中的节点中没有已完成的图像可供下载', 'error');
      return;
    }
    const res = await batchDownload();
    toast(`📥 已批量触发 ${res.count} 张高清图像的本地下载！`, 'success');
  };

  const handleSendToAgent = () => {
    // Send first ready image to agent with context
    const firstReady = selectedNodes.find((n) => n.data.resultImageUrl);
    if (firstReady && firstReady.data.resultImageUrl) {
      setPendingImage(firstReady.data.resultImageUrl);
      toast(`💬 已将选区中的参考图载入灵感助手，准备进行综合比对分析！`, 'info');
    } else {
      setSidecarOpen(true);
      toast(`💬 已打开灵感助手`, 'info');
    }
  };

  const handleConfirmSaveMacro = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!macroName.trim()) {
      toast('请输入宏模板名称', 'error');
      return;
    }

    const macro = await saveSelectedAsMacro(macroName, macroDesc, ['自定义', '多节点']);
    if (macro) {
      setIsSavingMacro(false);
      setMacroName('');
      setMacroDesc('');
      toast(`🎉 成功将 ${selectedNodes.length} 个节点保存为工作流宏【${macro.name}】！`, 'success');
    } else {
      toast('保存工作流宏失败', 'error');
    }
  };

  return (
    <>
      <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1.5 p-1.5 rounded-2xl bg-slate-950/85 backdrop-blur-2xl border border-indigo-500/30 shadow-2xl shadow-indigo-950/60 text-xs animate-in fade-in slide-in-from-bottom-4 duration-200">
        {/* Selection Badge */}
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-indigo-600/20 text-indigo-300 font-semibold border border-indigo-500/30">
          <Layers className="w-4 h-4 text-indigo-400" />
          <span>已选 {selectedNodeIds.length} 项</span>
        </div>

        <div className="w-[1px] h-5 bg-white/10 mx-0.5" />

        {/* Alignment */}
        <button
          onClick={handleAlignHorizontal}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-slate-200 hover:text-white transition-all active:scale-95"
          title="横向等距对齐选中的节点"
        >
          <AlignHorizontalDistributeCenter className="w-4 h-4 text-sky-400" />
          <span>横向对齐</span>
        </button>

        <button
          onClick={handleAlignVertical}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-slate-200 hover:text-white transition-all active:scale-95"
          title="纵向等距对齐选中的节点"
        >
          <AlignVerticalDistributeCenter className="w-4 h-4 text-sky-400" />
          <span>纵向对齐</span>
        </button>

        <div className="w-[1px] h-5 bg-white/10 mx-0.5" />

        {/* Batch Generate */}
        <button
          onClick={handleBatchGenerate}
          disabled={isProcessing}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-indigo-600/30 text-indigo-300 hover:text-indigo-100 transition-all active:scale-95 disabled:opacity-50"
          title="并发触发未出图节点的生成"
        >
          {isProcessing ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Play className="w-4 h-4 fill-indigo-400 text-indigo-400" />
          )}
          <span>批量出图 {idleCount > 0 ? `(${idleCount})` : ''}</span>
        </button>

        {/* Batch Download */}
        <button
          onClick={handleBatchDownload}
          disabled={readyCount === 0}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-emerald-600/20 text-emerald-300 hover:text-emerald-100 transition-all active:scale-95 disabled:opacity-40"
          title="批量下载选中的所有已完成图像"
        >
          <Download className="w-4 h-4" />
          <span>批量下载 {readyCount > 0 ? `(${readyCount})` : ''}</span>
        </button>

        {/* Send to Sidecar */}
        <button
          onClick={handleSendToAgent}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-purple-600/20 text-purple-300 hover:text-purple-100 transition-all active:scale-95"
          title="将选区发给灵感助手探讨"
        >
          <Sparkles className="w-4 h-4" />
          <span>送至助手</span>
        </button>

        {/* Save as Macro */}
        <button
          onClick={() => setIsSavingMacro(true)}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-amber-600/20 text-amber-300 hover:text-amber-100 transition-all active:scale-95"
          title="将选中的节点与连线保存为可复用工作流宏模板"
        >
          <BookmarkPlus className="w-4 h-4 text-amber-400" />
          <span>存为宏模板</span>
        </button>

        {/* A/B Compare Button for exactly 2 nodes */}
        {selectedNodeIds.length === 2 && readyCount === 2 && (
          <button
            onClick={() => setShowCompareModal(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-sky-600/30 to-indigo-600/30 hover:from-sky-600/50 hover:to-indigo-600/50 text-sky-200 hover:text-white border border-sky-400/30 transition-all active:scale-95 shadow-md shadow-sky-950/40"
            title="开启两图深度对比评测镜 (A/B Compare)"
          >
            <SlidersHorizontal className="w-4 h-4 text-sky-300" />
            <span>A/B 深度对比</span>
          </button>
        )}

        {/* Group into Frame */}
        <button
          onClick={() => {
            const fId = createFrameFromSelection();
            if (fId) {
              toast('📦 已将选中节点编组成智能画框容器！', 'success');
            }
          }}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-indigo-600/30 text-indigo-300 hover:text-indigo-100 transition-all active:scale-95"
          title="将选中的节点编组成智能画框容器 (Ctrl+G)"
        >
          <FolderPlus className="w-4 h-4 text-indigo-400" />
          <span>编组画框</span>
        </button>

        <div className="w-[1px] h-5 bg-white/10 mx-0.5" />

        {/* Batch Delete */}
        <button
          onClick={() => {
            deleteSelectedNodes();
            toast(`🗑️ 已删除 ${selectedNodes.length} 个选中节点`, 'info');
          }}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-rose-600/30 text-rose-300 hover:text-rose-100 transition-all active:scale-95"
          title="批量删除所有选中节点及其连线"
        >
          <Trash2 className="w-4 h-4" />
          <span>删除</span>
        </button>

        {/* Clear Selection */}
        <button
          onClick={clearSelection}
          className="p-1.5 rounded-xl hover:bg-white/10 text-slate-400 hover:text-slate-200 transition-all active:scale-95"
          title="取消多选 (Esc)"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Save Macro Modal */}
      {isSavingMacro && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-slate-900 border border-white/15 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/20 border border-amber-500/30 text-amber-400">
                  <BookmarkPlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-white">存为工作流宏模板</h3>
                  <p className="text-xs text-slate-400">
                    将当前选中的 {selectedNodes.length} 个节点及拓扑连线沉淀为自定义模板
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsSavingMacro(false)}
                className="p-1 rounded-xl text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmSaveMacro} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  宏模板名称
                </label>
                <input
                  type="text"
                  value={macroName}
                  onChange={(e) => setMacroName(e.target.value)}
                  placeholder="例如：3D 角色三视图演化流"
                  autoFocus
                  required
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-slate-800/80 border border-white/10 text-white text-sm focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  模板说明 (可选)
                </label>
                <textarea
                  value={macroDesc}
                  onChange={(e) => setMacroDesc(e.target.value)}
                  placeholder="记录该工作流的创作意图、适用场景或推荐参数配置..."
                  rows={3}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-slate-800/80 border border-white/10 text-white text-sm focus:outline-none focus:border-amber-400 resize-none"
                />
              </div>

              <div className="p-3 rounded-2xl bg-slate-800/40 border border-white/5 space-y-1.5 text-xs text-slate-400">
                <div className="flex justify-between">
                  <span>包含节点数:</span>
                  <span className="font-mono text-slate-200">{selectedNodes.length}</span>
                </div>
                <div className="flex justify-between">
                  <span>模板保存位置:</span>
                  <span className="text-amber-400">本地 IndexedDB (离线可用)</span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsSavingMacro(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:bg-white/10"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs transition-all shadow-lg shadow-amber-500/20"
                >
                  <Check className="w-4 h-4" />
                  <span>确定保存</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* A/B Multi-Mode Compare Modal */}
      {showCompareModal && selectedNodes.length === 2 && (
        <CompareModal
          isOpen={showCompareModal}
          onClose={() => setShowCompareModal(false)}
          nodeA={selectedNodes[0] as any}
          nodeB={selectedNodes[1] as any}
        />
      )}
    </>
  );
};
