import React, { useState } from 'react';
import { Handle, Position, NodeProps } from '@xyflow/react';
import {
  Sparkles,
  RefreshCw,
  Sliders,
  Ratio,
  Layers,
  ArrowRight,
  Trash2,
  AlertTriangle,
  CheckCircle,
  Eye,
} from 'lucide-react';
import { CanvasNodeData, AspectRatio } from '../../types';
import { useCanvasStore } from '../../store/canvasStore';

const RATIO_OPTIONS: { label: string; value: AspectRatio }[] = [
  { label: '1:1 方形', value: '1:1' },
  { label: '16:9 宽屏', value: '16:9' },
  { label: '9:16 竖屏', value: '9:16' },
  { label: '4:3 经典', value: '4:3' },
];

export const ImageNode: React.FC<any> = ({ id, data, selected }) => {
  const nodeData = data as CanvasNodeData;
  const updateParams = useCanvasStore((s) => s.updateNodeParams);
  const triggerGen = useCanvasStore((s) => s.triggerGeneration);
  const deleteNode = useCanvasStore((s) => s.deleteNode);

  const [promptInput, setPromptInput] = useState(nodeData.params.prompt);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const handlePromptChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setPromptInput(e.target.value);
    updateParams(id, { prompt: e.target.value });
  };

  const handleRatioChange = (ratio: AspectRatio) => {
    updateParams(id, { aspectRatio: ratio });
  };

  const handleGenerate = (e: React.MouseEvent) => {
    e.stopPropagation();
    triggerGen(id);
  };

  // Determine aspect ratio class
  let aspectStyle = 'aspect-square';
  if (nodeData.params.aspectRatio === '16:9') aspectStyle = 'aspect-video';
  if (nodeData.params.aspectRatio === '9:16') aspectStyle = 'aspect-[9/16]';
  if (nodeData.params.aspectRatio === '4:3') aspectStyle = 'aspect-[4/3]';

  return (
    <div
      className={`group relative rounded-2xl bg-slate-900/80 backdrop-blur-2xl border transition-all duration-200 shadow-2xl overflow-visible w-[420px] ${
        selected
          ? 'border-indigo-500 ring-2 ring-indigo-500/50 shadow-indigo-500/20'
          : 'border-white/10 hover:border-white/20'
      }`}
    >
      {/* Upstream Connector (Target Handle) */}
      <Handle
        type="target"
        position={Position.Left}
        id="target"
        className="!w-4 !h-4 !bg-indigo-500 !border-2 !border-slate-900 -ml-2 transition-transform hover:scale-125 hover:!bg-indigo-400"
      />

      {/* Node Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/5 bg-white/[0.02]">
        <div className="flex items-center gap-2">
          <div
            className={`w-2.5 h-2.5 rounded-full ${
              nodeData.status === 'generating'
                ? 'bg-amber-400 animate-ping'
                : nodeData.status === 'success'
                ? 'bg-emerald-400'
                : nodeData.status === 'error'
                ? 'bg-rose-400'
                : 'bg-slate-500'
            }`}
          />
          <span className="text-xs font-semibold text-slate-200 tracking-wide truncate max-w-[200px]">
            {nodeData.title}
          </span>
          {nodeData.parentId && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-mono">
              演化分支
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-white/5 text-slate-400 border border-white/5">
            {nodeData.params.aspectRatio}
          </span>
          <button
            onClick={() => deleteNode(id)}
            className="p-1 rounded-md text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
            title="删除节点"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="p-4 space-y-3">
        {/* Source Image Thumb (If Evolved from Parent) */}
        {nodeData.params.sourceImageUrl && (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-indigo-950/30 border border-indigo-500/20 text-xs text-indigo-300">
            <Layers className="w-3.5 h-3.5 shrink-0 text-indigo-400" />
            <span className="truncate">继承上游参考源图</span>
            <img
              src={nodeData.params.sourceImageUrl}
              alt="Source"
              className="w-5 h-5 rounded object-cover ml-auto border border-white/20"
            />
          </div>
        )}

        {/* Display Image or Placeholder */}
        {nodeData.status === 'success' && nodeData.resultImageUrl ? (
          <div className="relative rounded-xl overflow-hidden border border-white/10 group/img bg-[radial-gradient(#334155_1px,transparent_1px)] [background-size:12px_12px] bg-slate-950">
            <img
              src={nodeData.resultImageUrl}
              alt={nodeData.params.prompt}
              className={`w-full object-contain ${aspectStyle} transition-transform duration-300 group-hover/img:scale-[1.01]`}
            />
            {nodeData.hasCutout && (
              <div className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-emerald-500/90 text-white text-[10px] font-medium backdrop-blur-md shadow-lg flex items-center gap-1">
                <CheckCircle className="w-3 h-3" />
                已扣透明通道
              </div>
            )}
          </div>
        ) : nodeData.status === 'generating' ? (
          <div
            className={`w-full rounded-xl bg-slate-800/40 border border-indigo-500/30 flex flex-col items-center justify-center p-8 gap-4 overflow-hidden relative ${aspectStyle}`}
          >
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-indigo-500/10 to-transparent animate-shimmer" />
            <div className="relative z-10 w-12 h-12 rounded-full border-2 border-indigo-500/30 border-t-indigo-400 animate-spin flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-indigo-400" />
            </div>
            <div className="relative z-10 text-center space-y-1.5">
              <p className="text-xs font-medium text-slate-200">
                正在深度扩散出图中... {nodeData.progress || 30}%
              </p>
              <div className="w-48 h-1.5 bg-slate-700/50 rounded-full overflow-hidden">
                <div
                  className="h-full bg-indigo-500 rounded-full transition-all duration-300 shadow-[0_0_10px_#6366f1]"
                  style={{ width: `${nodeData.progress || 30}%` }}
                />
              </div>
            </div>
          </div>
        ) : nodeData.status === 'error' ? (
          <div className="p-4 rounded-xl bg-rose-950/30 border border-rose-500/30 flex flex-col items-center text-center gap-2">
            <AlertTriangle className="w-6 h-6 text-rose-400" />
            <p className="text-xs text-rose-300 font-medium">生成遇到问题</p>
            <p className="text-[11px] text-slate-400 max-w-xs">{nodeData.error}</p>
          </div>
        ) : null}

        {/* Prompt Input Area */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="font-medium text-slate-300">生图提示词 (Prompt)</span>
            <button
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="text-[11px] text-indigo-400 hover:text-indigo-300 flex items-center gap-1 transition-colors"
            >
              <Sliders className="w-3 h-3" />
              {showAdvanced ? '收起配置' : '微调参数'}
            </button>
          </div>
          <textarea
            value={promptInput}
            onChange={handlePromptChange}
            placeholder="输入画面的主体、环境构图、艺术风格与渲染细节..."
            rows={3}
            className="w-full text-xs bg-slate-950/60 border border-white/10 rounded-xl p-2.5 text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all resize-none font-sans"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                handleGenerate(e as any);
              }
            }}
          />
        </div>

        {/* Advanced Settings Collapse */}
        {showAdvanced && (
          <div className="space-y-2.5 pt-1 border-t border-white/5 animate-fade-in text-xs">
            <div>
              <span className="text-[11px] text-slate-400 mb-1 block">画幅比例</span>
              <div className="grid grid-cols-4 gap-1.5">
                {RATIO_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => handleRatioChange(opt.value)}
                    className={`py-1 text-[11px] font-medium rounded-lg border transition-all ${
                      nodeData.params.aspectRatio === opt.value
                        ? 'bg-indigo-600/30 border-indigo-500 text-indigo-200'
                        : 'bg-white/5 border-white/5 text-slate-400 hover:bg-white/10'
                    }`}
                  >
                    {opt.label.split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>模型架构</span>
              <span className="font-mono text-slate-300 bg-white/5 px-2 py-0.5 rounded border border-white/5 text-[11px]">
                {nodeData.params.model}
              </span>
            </div>
          </div>
        )}

        {/* Action Button */}
        <button
          onClick={handleGenerate}
          disabled={nodeData.status === 'generating'}
          className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-500 hover:to-indigo-600 disabled:opacity-50 text-white text-xs font-semibold shadow-lg shadow-indigo-600/25 flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
        >
          {nodeData.status === 'generating' ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              渲染计算中...
            </>
          ) : nodeData.status === 'success' ? (
            <>
              <RefreshCw className="w-3.5 h-3.5" />
              重新生成此画幅
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              立即生成图像 (Ctrl+Enter)
            </>
          )}
        </button>
      </div>

      {/* Downstream Connector (Source Handle) */}
      <Handle
        type="source"
        position={Position.Right}
        id="source"
        className="!w-4 !h-4 !bg-indigo-500 !border-2 !border-slate-900 -mr-2 transition-transform hover:scale-125 hover:!bg-indigo-400"
      />
    </div>
  );
};
