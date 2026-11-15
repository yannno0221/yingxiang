import React, { useState } from 'react';
import {
  X,
  Download,
  Image as ImageIcon,
  Sparkles,
  Layers,
  Check,
  Loader2,
  FileImage,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { useCanvasStore } from '../../store/canvasStore';
import { useProjectStore } from '../../store/projectStore';
import { ImageProcessor } from '../../services/imageProcessor';
import { useToast } from '../common/Toast';

interface ExportPosterModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ExportPosterModal: React.FC<ExportPosterModalProps> = ({ isOpen, onClose }) => {
  const nodes = useCanvasStore((s) => s.nodes);
  const edges = useCanvasStore((s) => s.edges);
  const selectedNodeIds = useCanvasStore((s) => s.selectedNodeIds);
  const activeProject = useProjectStore((s) => s.activeProject);

  const [exportScope, setExportScope] = useState<'all' | 'selected'>('all');
  const [resolutionScale, setResolutionScale] = useState<1 | 2>(1);
  const [backgroundMode, setBackgroundMode] = useState<'dark' | 'light' | 'transparent'>('dark');
  const [isExporting, setIsExporting] = useState(false);
  const { toast } = useToast();

  if (!isOpen) return null;

  const targetNodes =
    exportScope === 'selected' && selectedNodeIds.length > 0
      ? nodes.filter((n) => selectedNodeIds.includes(n.id))
      : nodes;

  const selectedSet = new Set(targetNodes.map((n) => n.id));
  const targetEdges = edges.filter(
    (e) => selectedSet.has(e.source) && selectedSet.has(e.target)
  );

  const handleExport = async () => {
    if (targetNodes.length === 0) {
      toast('没有可供导出的画布节点', 'error');
      return;
    }

    setIsExporting(true);
    toast('🎨 正在离线合成全画布高精海报...', 'info');

    try {
      const result = await ImageProcessor.exportCanvasAsImage(targetNodes, targetEdges, {
        scale: resolutionScale,
        backgroundMode,
        projectName: activeProject?.name || 'AI-Workbench',
      });

      ImageProcessor.download(result.dataUrl, result.filename);

      try {
        confetti({
          particleCount: 70,
          spread: 60,
          origin: { y: 0.65 },
        });
      } catch {
        // ignore if confetti fails in test env
      }

      toast(
        `🎉 高清全景海报已生成下载！(${result.width} × ${result.height} px)`,
        'success'
      );
      onClose();
    } catch (err: any) {
      toast(`导出失败: ${err?.message || err}`, 'error');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 select-none animate-fade-in text-xs">
      <div className="w-full max-w-lg rounded-3xl bg-slate-900 border border-white/20 p-6 space-y-5 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-600/20 text-indigo-400 border border-indigo-500/30">
              <FileImage className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-semibold text-sm text-slate-100">
                导出全景画布海报 (Canvas Poster)
              </h3>
              <p className="text-[11px] text-slate-400">
                将当前无限画布拓扑结构渲染为高分辨率完整视觉海报
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Options Form */}
        <div className="space-y-4">
          {/* 1. Scope */}
          <div className="space-y-1.5">
            <label className="text-slate-300 font-medium">导出节点范围</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setExportScope('all')}
                className={`p-3 rounded-2xl border text-left flex flex-col gap-1 transition-all ${
                  exportScope === 'all'
                    ? 'bg-indigo-600/20 border-indigo-500 text-white'
                    : 'bg-white/5 border-white/10 text-slate-400 hover:border-white/20'
                }`}
              >
                <span className="font-medium text-xs">整张完整画布</span>
                <span className="text-[10px] text-slate-400">包含全部 {nodes.length} 个节点与连线</span>
              </button>

              <button
                type="button"
                onClick={() => setExportScope('selected')}
                disabled={selectedNodeIds.length === 0}
                className={`p-3 rounded-2xl border text-left flex flex-col gap-1 transition-all disabled:opacity-30 ${
                  exportScope === 'selected'
                    ? 'bg-indigo-600/20 border-indigo-500 text-white'
                    : 'bg-white/5 border-white/10 text-slate-400 hover:border-white/20'
                }`}
              >
                <span className="font-medium text-xs">仅当前选中分支</span>
                <span className="text-[10px] text-slate-400">
                  {selectedNodeIds.length > 0 ? `当前选中 ${selectedNodeIds.length} 个节点` : '暂未多选节点'}
                </span>
              </button>
            </div>
          </div>

          {/* 2. Resolution Scale */}
          <div className="space-y-1.5">
            <label className="text-slate-300 font-medium">输出清晰度与倍率</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setResolutionScale(1)}
                className={`p-2.5 rounded-2xl border text-center transition-all ${
                  resolutionScale === 1
                    ? 'bg-indigo-600/20 border-indigo-500 text-white'
                    : 'bg-white/5 border-white/10 text-slate-400 hover:border-white/20'
                }`}
              >
                <span className="font-medium">标准输出 (1x)</span>
              </button>
              <button
                type="button"
                onClick={() => setResolutionScale(2)}
                className={`p-2.5 rounded-2xl border text-center transition-all ${
                  resolutionScale === 2
                    ? 'bg-indigo-600/20 border-indigo-500 text-white'
                    : 'bg-white/5 border-white/10 text-slate-400 hover:border-white/20'
                }`}
              >
                <span className="font-medium">印刷级高清超采 (2x Retina)</span>
              </button>
            </div>
          </div>

          {/* 3. Background Theme */}
          <div className="space-y-1.5">
            <label className="text-slate-300 font-medium">海报底色风格</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'dark', label: '沉浸极夜 (#0a0c10)' },
                { id: 'light', label: '素雅出版白' },
                { id: 'transparent', label: '透明通道 (PNG)' },
              ].map((bg) => (
                <button
                  key={bg.id}
                  type="button"
                  onClick={() => setBackgroundMode(bg.id as any)}
                  className={`p-2 rounded-xl border text-center transition-all ${
                    backgroundMode === bg.id
                      ? 'bg-indigo-600/20 border-indigo-500 text-white'
                      : 'bg-white/5 border-white/10 text-slate-400 hover:border-white/20'
                  }`}
                >
                  <span className="truncate">{bg.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
          >
            取消
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={isExporting || targetNodes.length === 0}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold shadow-lg shadow-indigo-600/30 transition-all active:scale-95 disabled:opacity-50"
          >
            {isExporting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>正在合成高精渲染海报...</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                <span>立即合成并导出海报</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
