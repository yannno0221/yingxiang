import React, { useState } from 'react';
import { Handle, Position } from '@xyflow/react';
import {
  Sparkles,
  RefreshCw,
  Sliders,
  Ratio,
  Layers,
  Trash2,
  AlertTriangle,
  CheckCircle,
  FileImage,
  Star,
  ChevronLeft,
  ChevronRight,
  GitBranch,
  Film,
  Volume2,
  VolumeX,
  Video,
  Zap,
  Cloud,
  Cpu,
  LayoutGrid,
  Trophy,
} from 'lucide-react';
import { CanvasNodeData, AspectRatio, Quality, ImageFormat } from '../../types';
import { useCanvasStore } from '../../store/canvasStore';
import { useSettingsStore } from '../../store/settingsStore';
import { AIService } from '../../services/api';
import { MotionModal } from './MotionModal';
import { PromptMatrixService } from '../../services/promptMatrix';
import { MatrixModal } from './MatrixModal';

const RATIO_OPTIONS: { label: string; value: AspectRatio }[] = [
  { label: '🤖 模型自定', value: 'auto' },
  { label: '1:1 方形', value: '1:1' },
  { label: '16:9 宽屏', value: '16:9' },
  { label: '9:16 竖屏', value: '9:16' },
  { label: '4:3 横屏', value: '4:3' },
  { label: '3:4 经典竖屏', value: '3:4' },
  { label: '3:2 相机横', value: '3:2' },
  { label: '2:3 相机竖', value: '2:3' },
  { label: '21:9 宽画幅', value: '21:9' },
];

const QUALITY_OPTIONS: { label: string; value: Quality }[] = [
  { label: '低质量 (Draft)', value: 'low' },
  { label: '标准质量 (Standard)', value: 'standard' },
  { label: '高质量 (HD)', value: 'high' },
];

const FORMAT_OPTIONS: { label: string; value: ImageFormat }[] = [
  { label: 'PNG', value: 'png' },
  { label: 'WEBP', value: 'webp' },
  { label: 'JPG', value: 'jpeg' },
  { label: 'SVG', value: 'svg' },
];

export const ImageNode: React.FC<any> = ({ id, data, selected }) => {
  const nodeData = data as CanvasNodeData;
  const updateParams = useCanvasStore((s) => s.updateNodeParams);
  const triggerGen = useCanvasStore((s) => s.triggerGeneration);
  const deleteNode = useCanvasStore((s) => s.deleteNode);
  const switchNodeVariation = useCanvasStore((s) => s.switchNodeVariation);
  const toggleNodeFavorite = useCanvasStore((s) => s.toggleNodeFavorite);
  const branchFromVariation = useCanvasStore((s) => s.branchFromVariation);
  const updateReferenceImage = useCanvasStore((s) => s.updateReferenceImage);
  const removeReferenceImage = useCanvasStore((s) => s.removeReferenceImage);

  const activeVarIndex = nodeData.activeVariationIndex ?? (nodeData.variations ? nodeData.variations.length - 1 : 0);

  const globalEngineMode = useSettingsStore((s) => s.engineMode);
  const effectiveEngine = nodeData.params.engineMode || globalEngineMode || 'cloud';

  const [promptInput, setPromptInput] = useState(nodeData.params.prompt);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showMotionModal, setShowMotionModal] = useState(false);
  const [showMatrixModal, setShowMatrixModal] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(true);

  const matrixResult = React.useMemo(() => {
    return PromptMatrixService.parse(promptInput);
  }, [promptInput]);

  // Sync external prompt updates (e.g. from Agent card fill)
  React.useEffect(() => {
    setPromptInput(nodeData.params.prompt);
  }, [nodeData.params.prompt]);

  const handlePromptChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setPromptInput(e.target.value);
    updateParams(id, { prompt: e.target.value });
  };

  const handleEngineChange = (engine: 'cloud' | 'local') => {
    updateParams(id, { engineMode: engine });
  };

  const handleRatioChange = (ratio: AspectRatio) => {
    // Only adjust parameter dropdown - does NOT overwrite prompt text
    updateParams(id, { aspectRatio: ratio });
  };

  const handleQualityChange = (q: Quality) => {
    updateParams(id, { quality: q });
  };

  const handleFormatChange = (fmt: ImageFormat) => {
    updateParams(id, { outputFormat: fmt });
  };

  const handleGenerate = (e: React.MouseEvent) => {
    e.stopPropagation();
    triggerGen(id);
  };

  // Resolve all effective parameters: Prompt takes primary precedence over UI settings
  const {
    effectiveRatio,
    effectiveQuality,
    effectiveFormat,
    promptOverrides,
  } = AIService.resolveEffectiveParameters(nodeData.params);

  // Determine aspect ratio class
  let aspectStyle = 'aspect-square';
  if (effectiveRatio === '16:9') aspectStyle = 'aspect-video';
  if (effectiveRatio === '9:16') aspectStyle = 'aspect-[9/16]';
  if (effectiveRatio === '4:3') aspectStyle = 'aspect-[4/3]';
  if (effectiveRatio === '3:4') aspectStyle = 'aspect-[3/4]';
  if (effectiveRatio === '3:2') aspectStyle = 'aspect-[3/2]';
  if (effectiveRatio === '2:3') aspectStyle = 'aspect-[2/3]';
  if (effectiveRatio === '21:9') aspectStyle = 'aspect-[21/9]';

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
          <span className="text-xs font-semibold text-slate-200 tracking-wide truncate max-w-[160px]">
            {nodeData.title}
          </span>
          {nodeData.parentId && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-mono">
              演化
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {promptOverrides.ratio ? (
            <span
              className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/40 font-semibold"
              title="提示词中指定了构图，优先按提示词出图"
            >
              词控比例: {effectiveRatio}
            </span>
          ) : (
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-white/5 text-slate-400 border border-white/5">
              {nodeData.params.aspectRatio === 'auto' ? '自定比例' : nodeData.params.aspectRatio}
            </span>
          )}

          {promptOverrides.format ? (
            <span
              className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 font-semibold"
              title="提示词指定了输出格式"
            >
              词控: {effectiveFormat}
            </span>
          ) : (
            <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
              {nodeData.params.outputFormat || 'PNG'}
            </span>
          )}

          {promptOverrides.quality && (
            <span
              className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 font-semibold"
              title="提示词指定了画质级别"
            >
              词控: {effectiveQuality === 'low' ? '低质量' : effectiveQuality === 'standard' ? '标清' : '高清'}
            </span>
          )}

          {effectiveEngine === 'local' ? (
            <span
              className="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30 flex items-center gap-1 font-mono font-medium"
              title="当前采用本地 ComfyUI 算力 (8188 端口)"
            >
              <Zap className="w-2.5 h-2.5 text-purple-400" />
              ComfyUI
            </span>
          ) : (
            <span
              className="text-[10px] px-1.5 py-0.5 rounded bg-white/5 text-slate-400 border border-white/5 flex items-center gap-1 font-mono"
              title="当前采用云端 API 算力"
            >
              <Cloud className="w-2.5 h-2.5 text-indigo-400" />
              云端API
            </span>
          )}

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
        {/* Multi-Reference Condition / Image Blender Shelf */}
        {nodeData.params.referenceImages && nodeData.params.referenceImages.length > 0 ? (
          <div className="p-3 rounded-2xl bg-indigo-950/40 border border-indigo-500/25 space-y-2.5 backdrop-blur-md">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-200">
                <Sliders className="w-3.5 h-3.5 text-indigo-400" />
                <span>多参考图融合 (Blender)</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 font-mono">
                  {nodeData.params.referenceImages.length} 图已接入
                </span>
              </div>
              {nodeData.params.referenceImages.length >= 2 ? (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-semibold flex items-center gap-1">
                  <Sparkles className="w-2.5 h-2.5 text-emerald-400 animate-pulse" />
                  融合模式激活
                </span>
              ) : (
                <span className="text-[10px] text-slate-400">单参考源</span>
              )}
            </div>

            {/* Reference Items List */}
            <div className="space-y-2">
              {nodeData.params.referenceImages.map((ref, idx) => (
                <div
                  key={ref.id || `ref_${idx}`}
                  className="p-2 rounded-xl bg-slate-900/80 border border-white/10 flex flex-col gap-2"
                >
                  <div className="flex items-center gap-2">
                    <img
                      src={ref.imageUrl}
                      alt={ref.title || `Ref ${idx + 1}`}
                      className="w-9 h-9 rounded-lg object-cover border border-white/20 shrink-0 bg-black/40"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="font-medium text-slate-200 truncate max-w-[130px]">
                          {ref.title || `参考源 #${idx + 1}`}
                        </span>
                        <span className="text-[10px] font-mono text-indigo-300">
                          权重: {(ref.weight * 100).toFixed(0)}%
                        </span>
                      </div>
                      {/* Weight Slider */}
                      <input
                        type="range"
                        min="0.1"
                        max="1.0"
                        step="0.05"
                        value={ref.weight}
                        onChange={(e) =>
                          updateReferenceImage(id, ref.id, { weight: parseFloat(e.target.value) })
                        }
                        className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                      />
                    </div>
                    {/* Unlink / Remove button */}
                    <button
                      type="button"
                      onClick={() => removeReferenceImage(id, ref.id)}
                      className="p-1 rounded-md text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors shrink-0"
                      title="断开此参考条件"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Role Selector Pills */}
                  <div className="flex items-center gap-1 text-[9px] pt-1 border-t border-white/5">
                    <span className="text-slate-500 shrink-0">角色:</span>
                    {[
                      { role: 'style' as const, label: '🎨 画风' },
                      { role: 'composition' as const, label: '📐 构图' },
                      { role: 'character' as const, label: '👤 角色' },
                      { role: 'content' as const, label: '🌿 内容' },
                    ].map((r) => (
                      <button
                        key={r.role}
                        type="button"
                        onClick={() => updateReferenceImage(id, ref.id, { role: r.role })}
                        className={`px-1.5 py-0.5 rounded-md transition-all font-medium ${
                          ref.role === r.role
                            ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/30'
                            : 'bg-white/5 text-slate-400 hover:bg-white/10'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Guide hint when single reference */}
            {nodeData.params.referenceImages.length === 1 && (
              <div className="text-[10px] text-slate-400 bg-white/5 p-2 rounded-xl border border-white/5 flex items-start gap-1.5">
                <Sparkles className="w-3 h-3 text-amber-400 shrink-0 mt-0.5" />
                <span>从其他图片右侧发光锚点拖拽连线至此，即可接入第 2、第 3 个参考源（如分别指定画风与构图）。</span>
              </div>
            )}
          </div>
        ) : nodeData.params.sourceImageUrl ? (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-indigo-950/30 border border-indigo-500/20 text-xs text-indigo-300">
            <Layers className="w-3.5 h-3.5 shrink-0 text-indigo-400" />
            <span className="truncate">继承上游参考源图</span>
            <img
              src={nodeData.params.sourceImageUrl}
              alt="Source"
              className="w-5 h-5 rounded object-cover ml-auto border border-white/20"
            />
          </div>
        ) : null}

        {/* Display Image, Video, or Placeholder */}
        {nodeData.status === 'success' && (nodeData.resultImageUrl || nodeData.resultVideoUrl) ? (
          <div className="relative rounded-xl overflow-hidden border border-white/10 group/img bg-[radial-gradient(#334155_1px,transparent_1px)] [background-size:12px_12px] bg-slate-950">
            {nodeData.mediaType === 'video' && nodeData.resultVideoUrl ? (
              <div className="relative w-full overflow-hidden flex items-center justify-center">
                <video
                  src={nodeData.resultVideoUrl}
                  poster={nodeData.resultImageUrl}
                  autoPlay
                  loop
                  muted={isVideoMuted}
                  playsInline
                  className={`w-full object-contain ${aspectStyle}`}
                />
                {/* Video Audio Control */}
                <div className="absolute bottom-2 right-2 flex items-center gap-1.5 opacity-0 group-hover/img:opacity-100 transition-opacity bg-black/70 backdrop-blur-md px-2 py-1 rounded-xl border border-white/10 text-white text-[10px]">
                  <button
                    onClick={() => setIsVideoMuted(!isVideoMuted)}
                    className="p-1 rounded hover:bg-white/20 transition-colors"
                    title={isVideoMuted ? '点击开启声音' : '静音'}
                  >
                    {isVideoMuted ? (
                      <VolumeX className="w-3.5 h-3.5 text-slate-400" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5 text-pink-400" />
                    )}
                  </button>
                </div>
              </div>
            ) : (
              <img
                src={nodeData.resultImageUrl}
                alt={nodeData.params.prompt}
                className={`w-full object-contain ${aspectStyle} transition-transform duration-300 group-hover/img:scale-[1.01]`}
              />
            )}

            {/* Favorite Star Button */}
            <button
              onClick={() => toggleNodeFavorite(id)}
              className={`absolute top-2 left-2 p-1.5 rounded-full backdrop-blur-md border transition-all ${
                nodeData.isFavorite
                  ? 'bg-amber-500/90 border-amber-300 text-white shadow-lg shadow-amber-500/30'
                  : 'bg-black/50 border-white/10 text-white/50 hover:text-white hover:bg-black/70 opacity-0 group-hover/img:opacity-100'
              }`}
              title={nodeData.isFavorite ? '已收藏 (点击取消)' : '星标收藏此图'}
            >
              <Star className={`w-3.5 h-3.5 ${nodeData.isFavorite ? 'fill-current text-white' : ''}`} />
            </button>

            {/* Winner Trophy Badge */}
            {nodeData.isWinner && (
              <div
                className="absolute top-2 left-10 px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-300 text-slate-950 text-[10px] font-bold backdrop-blur-md shadow-lg shadow-amber-500/30 flex items-center gap-1 border border-yellow-200 z-10"
                title="本次演化盲测优胜方案"
              >
                <Trophy className="w-3 h-3 text-slate-950 fill-current" />
                <span>优胜方案</span>
              </div>
            )}

            {/* Motion Video Badge */}
            {nodeData.mediaType === 'video' ? (
              <div className="absolute top-2 right-2 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-pink-600 to-indigo-600 text-white text-[10px] font-bold backdrop-blur-md shadow-lg flex items-center gap-1">
                <Film className="w-3 h-3 text-pink-200 animate-pulse" />
                <span>运镜视频</span>
              </div>
            ) : (
              <button
                onClick={() => setShowMotionModal(true)}
                className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-black/60 hover:bg-pink-600/90 text-white/70 hover:text-white text-[10px] font-medium backdrop-blur-md border border-white/15 opacity-0 group-hover/img:opacity-100 transition-all flex items-center gap-1 shadow-md"
                title="以此图为基础生成动态运镜视频 (Image-to-Video)"
              >
                <Film className="w-3 h-3 text-amber-300" />
                <span>运镜</span>
              </button>
            )}

            {/* Variations / History Iterations Carousel Controller */}
            {nodeData.variations && nodeData.variations.length > 1 && (
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 px-2 py-1 rounded-xl bg-slate-950/85 backdrop-blur-md border border-white/15 text-[10px] text-slate-300 flex items-center gap-1.5 shadow-xl opacity-90 hover:opacity-100 transition-opacity">
                <button
                  disabled={activeVarIndex <= 0}
                  onClick={() => switchNodeVariation(id, activeVarIndex - 1)}
                  className="p-0.5 rounded hover:bg-white/10 text-slate-400 hover:text-white disabled:opacity-30 disabled:hover:bg-transparent"
                  title="查看上一变体版本"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono text-indigo-300 font-medium">
                  V{activeVarIndex + 1}/{nodeData.variations.length}
                </span>
                <button
                  disabled={activeVarIndex >= nodeData.variations.length - 1}
                  onClick={() => switchNodeVariation(id, activeVarIndex + 1)}
                  className="p-0.5 rounded hover:bg-white/10 text-slate-400 hover:text-white disabled:opacity-30 disabled:hover:bg-transparent"
                  title="查看下一变体版本"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>

                <div className="w-[1px] h-3 bg-white/15 mx-0.5" />

                <button
                  onClick={() => branchFromVariation(id, activeVarIndex)}
                  className="flex items-center gap-1 hover:text-indigo-300 transition-colors"
                  title="将当前变体另存为独立分支"
                >
                  <GitBranch className="w-3 h-3 text-indigo-400" />
                  <span>分叉</span>
                </button>
              </div>
            )}

            {nodeData.hasCutout && (
              <div className="absolute top-2 right-16 px-2 py-0.5 rounded-full bg-emerald-500/90 text-white text-[10px] font-medium backdrop-blur-md shadow-lg flex items-center gap-1">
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
            <div className="relative z-10 text-center space-y-1.5 px-4">
              <p className="text-xs font-medium text-slate-200">
                {nodeData.statusText || `深度扩散生成中... ${nodeData.progress || 30}%`}
              </p>
              <div className="w-48 h-1.5 bg-slate-700/50 rounded-full overflow-hidden mx-auto">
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
              {showAdvanced ? '收起配置' : '展开参数 (自定比例/格式/质量)'}
            </button>
          </div>
          <textarea
            value={promptInput}
            onChange={handlePromptChange}
            placeholder="输入画面构想... (提示词中若包含构图比例、画质、格式如「3比4」「高质量」「SVG」，将优先以提示词为准)"
            rows={3}
            className="w-full text-xs bg-slate-950/60 border border-white/10 rounded-xl p-2.5 text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all resize-none font-sans"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                handleGenerate(e as any);
              }
            }}
          />

          {/* Prompt Matrix Permutation Trigger Pill */}
          {matrixResult.hasMatrix && matrixResult.totalCombinations > 1 && (
            <div className="flex items-center justify-between p-2 rounded-xl bg-cyan-950/40 border border-cyan-500/30 text-cyan-200 text-[11px] animate-fade-in shadow-sm">
              <div className="flex items-center gap-1.5 truncate">
                <Sparkles className="w-3.5 h-3.5 text-cyan-400 shrink-0 animate-pulse" />
                <span className="font-semibold text-cyan-300">
                  矩阵语法: {matrixResult.slots.length} 槽位 · {matrixResult.totalCombinations} 组合
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowMatrixModal(true)}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-medium shadow-sm transition-all hover:scale-105 active:scale-95 shrink-0"
                title="预览并展开笛卡尔积变体网络"
              >
                <LayoutGrid className="w-3 h-3" />
                <span>展开矩阵</span>
              </button>
            </div>
          )}

          {/* Prompt Priority Active Banner */}
          {(promptOverrides.ratio || promptOverrides.quality || promptOverrides.format) && (
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-300 text-[11px]">
              <Sparkles className="w-3.5 h-3.5 flex-shrink-0 animate-pulse" />
              <div className="truncate">
                <span className="font-semibold">提示词参数优先: </span>
                {promptOverrides.ratio && `画幅(${promptOverrides.ratio}) `}
                {promptOverrides.quality && `· 画质(${promptOverrides.quality === 'low' ? '低质量' : promptOverrides.quality === 'standard' ? '标清' : '高质量'}) `}
                {promptOverrides.format && `· 格式(${promptOverrides.format.toUpperCase()})`}
              </div>
            </div>
          )}
        </div>

        {/* Advanced Settings Collapse */}
        {showAdvanced && (
          <div className="space-y-3 pt-2 border-t border-white/5 animate-fade-in text-xs">
            {/* Aspect Ratio Selector */}
            <div>
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
                <span>画幅比例 (共 9 项，含模型自定)</span>
                {promptOverrides.ratio && (
                  <span className="text-[10px] text-amber-300 font-medium">✨ 词控优先: {effectiveRatio}</span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-1">
                {RATIO_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => handleRatioChange(opt.value)}
                    className={`py-1 px-1 text-[10px] font-medium rounded-lg border transition-all truncate text-center ${
                      nodeData.params.aspectRatio === opt.value
                        ? 'bg-indigo-600/30 border-indigo-500 text-indigo-200 font-bold'
                        : 'bg-white/5 border-white/5 text-slate-400 hover:bg-white/10'
                    } ${promptOverrides.ratio && opt.value === effectiveRatio ? 'ring-1 ring-amber-400/60' : ''}`}
                  >
                    {opt.label}
                    {promptOverrides.ratio && opt.value === effectiveRatio ? ' 🌟' : ''}
                  </button>
                ))}
              </div>
            </div>

            {/* Quality Selector */}
            <div>
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
                <span>渲染画质 (Quality)</span>
                {promptOverrides.quality && (
                  <span className="text-[10px] text-amber-300 font-medium">
                    ✨ 词控优先: {effectiveQuality === 'low' ? '低质量' : effectiveQuality === 'standard' ? '标清' : '高清'}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-1">
                {QUALITY_OPTIONS.map((q) => (
                  <button
                    key={q.value}
                    onClick={() => handleQualityChange(q.value)}
                    className={`py-1 text-[10px] font-medium rounded-lg border transition-all text-center ${
                      nodeData.params.quality === q.value
                        ? 'bg-indigo-600/30 border-indigo-500 text-indigo-200 font-bold'
                        : 'bg-white/5 border-white/5 text-slate-400 hover:bg-white/10'
                    } ${promptOverrides.quality && q.value === effectiveQuality ? 'ring-1 ring-amber-400/60' : ''}`}
                  >
                    {q.label}
                    {promptOverrides.quality && q.value === effectiveQuality ? ' 🌟' : ''}
                  </button>
                ))}
              </div>
            </div>

            {/* Format Selector */}
            <div>
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
                <span>输出格式 (PNG/WEBP/JPG/SVG)</span>
                {promptOverrides.format && (
                  <span className="text-[10px] text-amber-300 font-medium">
                    ✨ 词控优先: {effectiveFormat.toUpperCase()}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-4 gap-1">
                {FORMAT_OPTIONS.map((fmt) => (
                  <button
                    key={fmt.value}
                    onClick={() => handleFormatChange(fmt.value)}
                    className={`py-1 text-[10px] font-medium rounded-lg border transition-all text-center ${
                      (nodeData.params.outputFormat || 'png') === fmt.value
                        ? 'bg-indigo-600/30 border-indigo-500 text-indigo-200 font-bold'
                        : 'bg-white/5 border-white/5 text-slate-400 hover:bg-white/10'
                    } ${promptOverrides.format && fmt.value === effectiveFormat ? 'ring-1 ring-amber-400/60' : ''}`}
                  >
                    {fmt.label}
                    {promptOverrides.format && fmt.value === effectiveFormat ? ' 🌟' : ''}
                  </button>
                ))}
              </div>
            </div>

            {/* Compute Engine Selector */}
            <div className="pt-2 border-t border-white/5">
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
                <span className="flex items-center gap-1">
                  <Cpu className="w-3 h-3 text-indigo-400" />
                  算力执行引擎 (Compute Engine)
                </span>
                <span className="text-[10px] text-indigo-300 font-mono">
                  {effectiveEngine === 'local' ? '本地 ComfyUI' : '云端 GPT-Image'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleEngineChange('cloud')}
                  className={`py-1.5 px-2 text-[10px] font-medium rounded-lg border transition-all flex items-center justify-center gap-1.5 ${
                    effectiveEngine === 'cloud'
                      ? 'bg-indigo-600/30 border-indigo-500 text-white font-bold ring-1 ring-indigo-500/50'
                      : 'bg-white/5 border-white/5 text-slate-400 hover:bg-white/10'
                  }`}
                >
                  <Cloud className="w-3 h-3 text-indigo-400" />
                  <span>☁️ 云端 API</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleEngineChange('local')}
                  className={`py-1.5 px-2 text-[10px] font-medium rounded-lg border transition-all flex items-center justify-center gap-1.5 ${
                    effectiveEngine === 'local'
                      ? 'bg-purple-600/30 border-purple-500 text-purple-200 font-bold ring-1 ring-purple-500/50'
                      : 'bg-white/5 border-white/5 text-slate-400 hover:bg-white/10'
                  }`}
                >
                  <Zap className="w-3 h-3 text-purple-400" />
                  <span>⚡ 本地 ComfyUI</span>
                </button>
              </div>
            </div>

            {/* ComfyUI Fine-tuning (When local engine selected) */}
            {effectiveEngine === 'local' && (
              <div className="p-2.5 rounded-xl bg-purple-950/20 border border-purple-500/20 space-y-2">
                <div className="flex items-center justify-between text-[10px] text-purple-300 font-medium">
                  <span>ComfyUI 采样调度参数</span>
                  <span className="text-slate-500 font-mono">端口 8188</span>
                </div>
                
                {/* Steps */}
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-slate-400">采样步数 (Steps)</span>
                  <div className="flex items-center gap-1">
                    {[15, 20, 28, 35].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => updateParams(id, { comfyuiSteps: st })}
                        className={`px-1.5 py-0.5 rounded text-[9px] font-mono border transition-all ${
                          (nodeData.params.comfyuiSteps || 20) === st
                            ? 'bg-purple-600/40 border-purple-400 text-white font-bold'
                            : 'bg-white/5 border-white/5 text-slate-400 hover:bg-white/10'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                {/* CFG Scale */}
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-slate-400">提示词引导 (CFG)</span>
                  <div className="flex items-center gap-1">
                    {[5.0, 7.0, 9.0].map((cfgVal) => (
                      <button
                        key={cfgVal}
                        type="button"
                        onClick={() => updateParams(id, { comfyuiCfg: cfgVal })}
                        className={`px-1.5 py-0.5 rounded text-[9px] font-mono border transition-all ${
                          (nodeData.params.comfyuiCfg || 7.0) === cfgVal
                            ? 'bg-purple-600/40 border-purple-400 text-white font-bold'
                            : 'bg-white/5 border-white/5 text-slate-400 hover:bg-white/10'
                        }`}
                      >
                        {cfgVal.toFixed(1)}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Sampler */}
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-slate-400">采样器 (Sampler)</span>
                  <div className="flex items-center gap-1">
                    {[
                      { label: 'Euler', value: 'euler' },
                      { label: 'DPM++ 2M', value: 'dpmpp_2m_karras' },
                      { label: 'Ancestral', value: 'euler_ancestral' },
                    ].map((smp) => (
                      <button
                        key={smp.value}
                        type="button"
                        onClick={() => updateParams(id, { comfyuiSampler: smp.value })}
                        className={`px-1.5 py-0.5 rounded text-[9px] font-mono border transition-all ${
                          (nodeData.params.comfyuiSampler || 'euler') === smp.value
                            ? 'bg-purple-600/40 border-purple-400 text-white font-bold'
                            : 'bg-white/5 border-white/5 text-slate-400 hover:bg-white/10'
                        }`}
                      >
                        {smp.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between text-xs text-slate-400 pt-1 border-t border-white/5">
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
        title="往后拉到空处：自动生成衍生生图框（自动继承原图为参考图）"
        className="!w-5 !h-5 !bg-indigo-500 !border-2 !border-slate-900 -mr-2.5 transition-transform hover:scale-125 hover:!bg-indigo-400 cursor-crosshair flex items-center justify-center shadow-lg shadow-indigo-500/40"
      >
        <span className="w-1.5 h-1.5 rounded-full bg-white opacity-90 pointer-events-none" />
      </Handle>

      {/* Motion Video Generation Modal */}
      {showMotionModal && (
        <MotionModal
          isOpen={showMotionModal}
          onClose={() => setShowMotionModal(false)}
          nodeId={id}
          sourceImageUrl={nodeData.resultImageUrl || ''}
          currentPrompt={nodeData.params?.prompt}
        />
      )}

      {/* Prompt Matrix Expansion Modal */}
      {showMatrixModal && (
        <MatrixModal
          isOpen={showMatrixModal}
          onClose={() => setShowMatrixModal(false)}
          nodeId={id}
        />
      )}
    </div>
  );
};
