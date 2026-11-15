import React, { useState, useMemo } from 'react';
import {
  X,
  Sparkles,
  LayoutGrid,
  CheckSquare,
  Square,
  FolderPlus,
  Play,
  Layers,
  ArrowRight,
  Info,
} from 'lucide-react';
import { PromptMatrixService, MatrixPermutation } from '../../services/promptMatrix';
import { useCanvasStore } from '../../store/canvasStore';
import { useToast } from '../common/Toast';
import { FrameThemeColor } from '../../types';

interface MatrixModalProps {
  isOpen: boolean;
  onClose: () => void;
  nodeId: string;
}

const FRAME_COLORS: Array<{ id: FrameThemeColor; label: string; bg: string }> = [
  { id: 'cyan', label: '青蓝', bg: 'bg-cyan-500' },
  { id: 'indigo', label: '靛蓝', bg: 'bg-indigo-500' },
  { id: 'purple', label: '紫晶', bg: 'bg-purple-500' },
  { id: 'emerald', label: '翡翠', bg: 'bg-emerald-500' },
  { id: 'amber', label: '琥珀', bg: 'bg-amber-500' },
  { id: 'rose', label: '玫瑰', bg: 'bg-rose-500' },
];

export const MatrixModal: React.FC<MatrixModalProps> = ({ isOpen, onClose, nodeId }) => {
  const node = useCanvasStore((s) => s.nodes.find((n) => n.id === nodeId));
  const expandPromptMatrix = useCanvasStore((s) => s.expandPromptMatrix);
  const { toast } = useToast();

  const promptText = node?.data?.params?.prompt || '';

  const parseResult = useMemo(() => {
    return PromptMatrixService.parse(promptText, 48);
  }, [promptText]);

  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const [columns, setColumns] = useState<number>(
    parseResult.permutations.length <= 4 ? 2 : 3
  );
  const [autoGroup, setAutoGroup] = useState<boolean>(true);
  const [frameTheme, setFrameTheme] = useState<FrameThemeColor>('cyan');
  const [autoGenerate, setAutoGenerate] = useState<boolean>(false);

  // Initialize selected indices to all permutations
  React.useEffect(() => {
    if (parseResult.permutations.length > 0) {
      setSelectedIndices(parseResult.permutations.map((p) => p.index));
      setColumns(parseResult.permutations.length <= 4 ? 2 : 3);
    }
  }, [parseResult.permutations]);

  if (!isOpen || !node) return null;

  const handleToggleSelectAll = () => {
    if (selectedIndices.length === parseResult.permutations.length) {
      setSelectedIndices([]);
    } else {
      setSelectedIndices(parseResult.permutations.map((p) => p.index));
    }
  };

  const handleToggleIndex = (idx: number) => {
    if (selectedIndices.includes(idx)) {
      setSelectedIndices(selectedIndices.filter((i) => i !== idx));
    } else {
      setSelectedIndices([...selectedIndices, idx]);
    }
  };

  const handleExpand = () => {
    if (selectedIndices.length === 0) {
      toast('请至少勾选一个要展开的变体分支', 'error');
      return;
    }

    const filteredPermutations = parseResult.permutations.filter((p) =>
      selectedIndices.includes(p.index)
    );

    const res = expandPromptMatrix(nodeId, {
      permutations: filteredPermutations,
      columns,
      autoGroupIntoFrame: autoGroup,
      frameTheme,
      autoGenerate,
    });

    onClose();
    toast(
      `🚀 已在画布中成功展开 ${res.createdNodeIds.length} 个矩阵变体分支！${
        res.frameId ? '并已自动编组为智能画框。' : ''
      }`,
      'success'
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fade-in">
      <div className="relative w-full max-w-4xl max-h-[90vh] bg-slate-900/95 border border-white/15 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-slate-200">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-white/[0.02]">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-cyan-600/20 text-cyan-300 border border-cyan-500/30">
              <Sparkles className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <span>提示词矩阵拓展与排列演化</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                  Prompt Matrix
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                支持标准花括号矩阵语法 <code>{'{选项A | 选项B}'}</code>，一键笛卡尔积拓扑网络铺开
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Template Prompt Card */}
          <div className="p-4 rounded-2xl bg-slate-950/70 border border-white/10 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="font-semibold text-slate-200">原始模版提示词</span>
              <span className="text-[11px] text-cyan-400 font-mono">
                检测到 {parseResult.slots.length} 个矩阵槽位 · 理论组合数: {parseResult.totalCombinations}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-slate-900/80 border border-cyan-500/20 text-xs font-mono text-cyan-100 leading-relaxed break-all select-all">
              {promptText}
            </div>

            {/* Slots breakdown badges */}
            {parseResult.slots.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {parseResult.slots.map((s, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-cyan-950/40 border border-cyan-500/30 text-cyan-200 text-[11px]"
                  >
                    <span className="font-semibold text-cyan-400">槽位 #{idx + 1}:</span>
                    <span className="truncate max-w-[200px]">
                      {s.options.join(' / ')}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">
                      ({s.options.length}选)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Configuration Controls Bar */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-4 rounded-2xl bg-slate-950/50 border border-white/10 text-xs">
            {/* 1. Layout Columns */}
            <div className="space-y-1.5">
              <span className="text-slate-300 font-medium flex items-center gap-1.5">
                <LayoutGrid className="w-3.5 h-3.5 text-cyan-400" />
                <span>画布排布列数</span>
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {[1, 2, 3].map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => setColumns(col)}
                    className={`py-1.5 rounded-lg border text-center transition-all ${
                      columns === col
                        ? 'bg-cyan-600/30 border-cyan-500 text-cyan-200 font-bold'
                        : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    {col === 1 ? '单列纵向' : `${col} 列网格`}
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Auto-Group into Frame */}
            <div className="space-y-1.5">
              <span className="text-slate-300 font-medium flex items-center gap-1.5">
                <FolderPlus className="w-3.5 h-3.5 text-purple-400" />
                <span>自动编组为画框</span>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAutoGroup(!autoGroup)}
                  className={`flex-1 py-1.5 px-2 rounded-lg border text-center transition-all ${
                    autoGroup
                      ? 'bg-purple-600/30 border-purple-500 text-purple-200 font-bold'
                      : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  {autoGroup ? '已开启画框编组' : '独立铺开 (不编组)'}
                </button>
                {autoGroup && (
                  <div className="flex items-center gap-1">
                    {FRAME_COLORS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setFrameTheme(c.id)}
                        className={`w-5 h-5 rounded-full ${c.bg} transition-all ${
                          frameTheme === c.id
                            ? 'ring-2 ring-white scale-110'
                            : 'opacity-60 hover:opacity-100'
                        }`}
                        title={`画框色彩: ${c.label}`}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* 3. Auto Generate */}
            <div className="space-y-1.5">
              <span className="text-slate-300 font-medium flex items-center gap-1.5">
                <Play className="w-3.5 h-3.5 text-emerald-400" />
                <span>生成调度</span>
              </span>
              <button
                type="button"
                onClick={() => setAutoGenerate(!autoGenerate)}
                className={`w-full py-1.5 px-2 rounded-lg border text-center transition-all ${
                  autoGenerate
                    ? 'bg-emerald-600/30 border-emerald-500 text-emerald-200 font-bold'
                    : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                {autoGenerate ? '⚡ 铺开后立即并发生成' : '仅实例化待命 (稍后出图)'}
              </button>
            </div>
          </div>

          {/* Permutations Table / Checklist */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-200">
                  矩阵组合预览清单 ({selectedIndices.length} / {parseResult.permutations.length})
                </span>
                {parseResult.isTruncated && (
                  <span className="text-[10px] text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                    为保证流畅，已截取前 48 项变体
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleToggleSelectAll}
                className="text-[11px] text-cyan-400 hover:text-cyan-300 flex items-center gap-1 transition-colors"
              >
                {selectedIndices.length === parseResult.permutations.length ? (
                  <>
                    <Square className="w-3.5 h-3.5" />
                    <span>取消全选</span>
                  </>
                ) : (
                  <>
                    <CheckSquare className="w-3.5 h-3.5" />
                    <span>全部勾选</span>
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[300px] overflow-y-auto pr-1">
              {parseResult.permutations.map((perm) => {
                const isSelected = selectedIndices.includes(perm.index);
                return (
                  <div
                    key={perm.index}
                    onClick={() => handleToggleIndex(perm.index)}
                    className={`group p-3 rounded-2xl border cursor-pointer transition-all ${
                      isSelected
                        ? 'bg-cyan-950/30 border-cyan-500/50 shadow-sm'
                        : 'bg-white/[0.02] border-white/5 opacity-60 hover:opacity-100 hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="mt-0.5 shrink-0">
                        {isSelected ? (
                          <CheckSquare className="w-4 h-4 text-cyan-400" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-600 group-hover:text-slate-400" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-cyan-300 truncate">
                            变体 #{perm.index + 1}: {perm.label}
                          </span>
                          <span className="text-[10px] font-mono text-slate-500 shrink-0">
                            #{perm.index + 1}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-300 line-clamp-2 leading-relaxed font-sans">
                          {perm.prompt}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-white/10 bg-white/[0.02] flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Info className="w-3.5 h-3.5 text-cyan-400" />
            <span>
              已就绪 {selectedIndices.length} 个子分支，将自动建立连线与血统徽章
            </span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleExpand}
              disabled={selectedIndices.length === 0}
              className="flex items-center gap-2 px-5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 disabled:hover:bg-cyan-600 text-white text-xs font-semibold shadow-lg shadow-cyan-600/30 transition-all active:scale-95"
            >
              <Sparkles className="w-4 h-4" />
              <span>在画布中展开 {selectedIndices.length} 个矩阵分支</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
