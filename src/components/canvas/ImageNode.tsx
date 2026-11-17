import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Handle, Position } from '@xyflow/react';
import {
  Sparkles,
  RefreshCw,
  Sliders,
  Layers,
  Trash2,
  AlertTriangle,
  CheckCircle,
  Star,
  ChevronLeft,
  ChevronRight,
  GitBranch,
  Film,
  Volume2,
  VolumeX,
  Zap,
  Cloud,
  Cpu,
  LayoutGrid,
  Trophy,
  ChevronDown,
  Check,
  DownloadCloud,
} from 'lucide-react';
import { CanvasNodeData, AspectRatio, Quality, ImageFormat } from '../../types';
import { useCanvasStore } from '../../store/canvasStore';
import { useSettingsStore } from '../../store/settingsStore';
import { AIService } from '../../services/api';
import { PlaceholderGenerator } from '../../services/placeholderGenerator';
import { MotionModal } from './MotionModal';
import { PromptMatrixService } from '../../services/promptMatrix';
import { MatrixModal } from './MatrixModal';
import { useToast } from '../common/Toast';

const PRESET_IMAGE_MODELS = [
  { id: 'gpt-image-2.6', name: 'GPT-Image 2.6 (支持GIF/SVG)', tags: ['PNG', 'GIF', 'SVG', 'WEBP'] },
  { id: 'dall-e-3', name: 'OpenAI DALL-E 3', tags: ['PNG', 'WEBP', 'JPG'] },
  { id: 'black-forest-labs/FLUX.1-schnell', name: 'FLUX.1 Schnell', tags: ['WEBP', 'PNG', 'JPG'] },
  { id: 'black-forest-labs/FLUX.1-dev', name: 'FLUX.1 Dev', tags: ['WEBP', 'PNG', 'JPG'] },
  { id: 'recraft-v3', name: 'Recraft V3 (矢量/位图)', tags: ['SVG', 'PNG', 'WEBP', 'GIF'] },
  { id: 'stabilityai/stable-diffusion-3.5-large', name: 'SD 3.5 Large', tags: ['PNG', 'JPG'] },
  { id: 'deepseek-ai/Janus-Pro-7B', name: 'Janus Pro 7B', tags: ['PNG', 'JPG'] },
];

const RATIO_OPTIONS: { label: string; value: AspectRatio }[] = [
  { label: '自定比例', value: 'auto' },
  { label: '1:1 方形', value: '1:1' },
  { label: '16:9 宽屏', value: '16:9' },
  { label: '9:16 竖屏', value: '9:16' },
  { label: '4:3 横屏', value: '4:3' },
  { label: '3:4 经典竖屏', value: '3:4' },
  { label: '3:2 相机横', value: '3:2' },
  { label: '2:3 相机竖', value: '2:3' },
  { label: '21:9 宽画幅', value: '21:9' },
];

const FORMAT_OPTIONS: { label: string; value: ImageFormat }[] = [
  { label: 'PNG', value: 'png' },
  { label: 'WEBP', value: 'webp' },
  { label: 'JPG', value: 'jpeg' },
  { label: 'SVG', value: 'svg' },
  { label: 'GIF', value: 'gif' },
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
  const globalImageModel = useSettingsStore((s) => s.imageModel);
  const availableImageModels = useSettingsStore((s) => s.availableImageModels);
  const fetchImageModels = useSettingsStore((s) => s.fetchImageModels);
  const { toast } = useToast();

  const currentModel = nodeData.params.model || globalImageModel || 'dall-e-3';
  const supportedMeta = useMemo(() => {
    return AIService.getSupportedFormatsForModel(currentModel);
  }, [currentModel]);

  const [showModelMenu, setShowModelMenu] = useState(false);
  const [isFetchingModels, setIsFetchingModels] = useState(false);
  const [customModelText, setCustomModelText] = useState('');
  const modelMenuRef = useRef<HTMLDivElement>(null);

  const effectiveEngine = nodeData.params.engineMode || globalEngineMode || 'cloud';

  const [promptInput, setPromptInput] = useState(nodeData.params.prompt);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showMotionModal, setShowMotionModal] = useState(false);
  const [showMatrixModal, setShowMatrixModal] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(true);
  const [imageError, setImageError] = useState(false);

  const renderedImageUrl = useMemo(() => {
    const raw = nodeData.resultImageUrl;
    if (!raw) return '';
    // If raw string is an SVG XML or markdown block, automatically normalize to safe Base64 data URI
    if (!raw.startsWith('http://') && !raw.startsWith('https://') && !raw.startsWith('data:image/')) {
      if (raw.includes('<svg') || raw.includes('```xml') || raw.includes('```svg')) {
        return AIService.normalizeSvgToDataUri(raw);
      }
    }
    return raw;
  }, [nodeData.resultImageUrl]);

  useEffect(() => {
    setImageError(false);
  }, [nodeData.resultImageUrl]);

  // Ensure node outputFormat stays valid for the current model
  useEffect(() => {
    const currentFormat = nodeData.params.outputFormat;
    if (currentFormat && !supportedMeta.formats.includes(currentFormat)) {
      updateParams(id, { outputFormat: supportedMeta.defaultFormat });
    }
  }, [currentModel, supportedMeta, nodeData.params.outputFormat, id, updateParams]);

  // Close model menu when clicked outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (modelMenuRef.current && !modelMenuRef.current.contains(e.target as Node)) {
        setShowModelMenu(false);
      }
    };
    if (showModelMenu) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showModelMenu]);

  const matrixResult = useMemo(() => {
    return PromptMatrixService.parse(promptInput);
  }, [promptInput]);

  useEffect(() => {
    setPromptInput(nodeData.params.prompt);
  }, [nodeData.params.prompt]);

  const handlePromptChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setPromptInput(e.target.value);
    updateParams(id, { prompt: e.target.value });
  };

  const handleModelChange = (newModel: string) => {
    const trimmed = newModel.trim();
    if (!trimmed) return;
    const meta = AIService.getSupportedFormatsForModel(trimmed);
    const curFmt = nodeData.params.outputFormat || 'png';
    const nextFmt = meta.formats.includes(curFmt) ? curFmt : meta.defaultFormat;

    updateParams(id, {
      model: trimmed,
      outputFormat: nextFmt,
    });
    setShowModelMenu(false);
    setCustomModelText('');
    toast(`生图模型已设为: ${trimmed} (输出格式动态适配为 ${nextFmt.toUpperCase()})`, 'info');
  };

  const handleFormatChange = (fmt: ImageFormat) => {
    updateParams(id, { outputFormat: fmt });
  };

  const handlePullOnlineModels = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsFetchingModels(true);
    try {
      const res = await fetchImageModels();
      if (res.ok) {
        toast(res.message, 'success');
      } else {
        toast(res.message, 'error');
      }
    } finally {
      setIsFetchingModels(false);
    }
  };

  const handleEngineChange = (engine: 'cloud' | 'local') => {
    updateParams(id, { engineMode: engine });
  };

  const handleRatioChange = (ratio: AspectRatio) => {
    updateParams(id, { aspectRatio: ratio });
  };

  const handleGenerate = (e: React.MouseEvent) => {
    e.stopPropagation();
    triggerGen(id);
  };

  const {
    effectiveRatio,
    effectiveQuality,
    effectiveFormat,
    promptOverrides,
  } = AIService.resolveEffectiveParameters({
    ...nodeData.params,
    model: currentModel,
  });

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
      className={`group relative rounded-xl bg-[var(--color-paper-2,#161a24)] border w-[420px] select-none font-sans overflow-visible transition-colors duration-150 shadow-2xl ${
        selected
          ? 'border-white ring-1 ring-white/40'
          : 'border-[var(--color-rule,rgba(255,255,255,0.12))] hover:border-[var(--color-rule-2,rgba(255,255,255,0.25))]'
      }`}
    >
      {/* Upstream Connector (Target Handle) */}
      <Handle
        type="target"
        position={Position.Left}
        id="target"
        className="!w-3.5 !h-3.5 !bg-[var(--color-paper-3,#11141c)] !border-2 !border-white/80 -ml-2 transition-transform hover:scale-125"
      />

      {/* Node Header Strip */}
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[var(--color-rule,rgba(255,255,255,0.08))] bg-[var(--color-paper-3,#11141c)]/40 rounded-t-xl">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`w-2 h-2 rounded-full shrink-0 ${
              nodeData.status === 'generating'
                ? 'bg-[var(--color-cool,#38bdf8)] animate-pulse'
                : nodeData.status === 'success'
                ? 'bg-[var(--color-ok,#10b981)]'
                : nodeData.status === 'error'
                ? 'bg-[var(--color-bad,#f87171)]'
                : 'bg-[var(--color-muted,#64748b)]'
            }`}
          />
          <span className="text-xs font-medium text-[var(--color-ink,#f1f5f9)] tracking-tight truncate max-w-[150px]">
            {nodeData.title}
          </span>
          {nodeData.parentId && (
            <span className="text-[10px] px-1.5 py-0.2 rounded bg-[var(--color-paper-3,#11141c)] text-[var(--color-muted,#94a3b8)] border border-[var(--color-rule,rgba(255,255,255,0.1))] font-mono">
              衍生
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Model indicator pill */}
          <button
            type="button"
            onClick={() => setShowModelMenu((v) => !v)}
            className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--color-paper-3,#11141c)] text-[var(--color-ink-2,#cbd5e1)] hover:text-white border border-[var(--color-rule,rgba(255,255,255,0.1))] max-w-[90px] truncate transition-colors"
            title={`生图模型: ${currentModel} (点击切换)`}
          >
            {currentModel}
          </button>

          {promptOverrides.ratio ? (
            <span
              className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-white border border-white/20 font-medium"
              title="提示词中指定了画幅比例"
            >
              词控:{effectiveRatio}
            </span>
          ) : (
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--color-paper-3,#11141c)] text-[var(--color-muted,#94a3b8)] border border-[var(--color-rule,rgba(255,255,255,0.08))]">
              {nodeData.params.aspectRatio === 'auto' ? '自定比例' : nodeData.params.aspectRatio}
            </span>
          )}

          {promptOverrides.format ? (
            <span
              className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-white/10 text-white border border-white/20 font-medium"
              title="提示词指定了输出格式"
            >
              词控:{effectiveFormat}
            </span>
          ) : (
            <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-[var(--color-paper-3,#11141c)] text-[var(--color-muted,#94a3b8)] border border-[var(--color-rule,rgba(255,255,255,0.08))]">
              {nodeData.params.outputFormat || 'PNG'}
            </span>
          )}

          {effectiveEngine === 'local' ? (
            <span
              className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--color-paper-3,#11141c)] text-[var(--color-cool,#38bdf8)] border border-[var(--color-rule,rgba(255,255,255,0.08))] flex items-center gap-1 font-mono font-medium"
              title="本地 ComfyUI"
            >
              <Zap className="w-2.5 h-2.5 text-[var(--color-cool,#38bdf8)]" />
              ComfyUI
            </span>
          ) : (
            <span
              className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--color-paper-3,#11141c)] text-[var(--color-muted,#94a3b8)] border border-[var(--color-rule,rgba(255,255,255,0.08))] flex items-center gap-1 font-mono"
              title="云端 API"
            >
              <Cloud className="w-2.5 h-2.5 text-[var(--color-muted,#94a3b8)]" />
              云端
            </span>
          )}

          <button
            onClick={() => deleteNode(id)}
            className="p-1 rounded text-[var(--color-muted,#64748b)] hover:text-[var(--color-bad,#f87171)] hover:bg-[var(--color-bad-soft,#3f1515)] transition-colors"
            title="删除节点"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="p-3.5 space-y-3">
        {/* Multi-Reference Condition / Blender Shelf */}
        {nodeData.params.referenceImages && nodeData.params.referenceImages.length > 0 ? (
          <div className="p-2.5 rounded-lg bg-[var(--color-paper-3,#11141c)] border border-[var(--color-rule,rgba(255,255,255,0.1))] space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-[var(--color-ink-2,#cbd5e1)]">
              <div className="flex items-center gap-1.5">
                <Sliders className="w-3 h-3 text-white/90" />
                <span>多参考源融合</span>
                <span className="text-[10px] px-1 py-0.2 rounded bg-[var(--color-paper-2,#161a24)] text-[var(--color-muted,#94a3b8)] font-mono">
                  {nodeData.params.referenceImages.length}
                </span>
              </div>
              {nodeData.params.referenceImages.length >= 2 && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--color-ok-soft,#122a20)] text-[var(--color-ok,#10b981)] font-mono">
                  融合激活
                </span>
              )}
            </div>

            <div className="space-y-1.5">
              {nodeData.params.referenceImages.map((ref, idx) => (
                <div
                  key={ref.id || `ref_${idx}`}
                  className="p-2 rounded bg-[var(--color-paper-2,#161a24)] border border-[var(--color-rule,rgba(255,255,255,0.08))] flex flex-col gap-1.5"
                >
                  <div className="flex items-center gap-2">
                    <img
                      src={ref.imageUrl}
                      alt={ref.title || `Ref ${idx + 1}`}
                      className="w-8 h-8 rounded object-cover border border-[var(--color-rule,rgba(255,255,255,0.15))] shrink-0 bg-black/40"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between text-[11px] mb-0.5">
                        <span className="font-medium text-[var(--color-ink,#f1f5f9)] truncate max-w-[120px]">
                          {ref.title || `参考源 #${idx + 1}`}
                        </span>
                        <span className="text-[10px] font-mono text-white font-medium">
                          {(ref.weight * 100).toFixed(0)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0.1"
                        max="1.0"
                        step="0.05"
                        value={ref.weight}
                        onChange={(e) =>
                          updateReferenceImage(id, ref.id, { weight: parseFloat(e.target.value) })
                        }
                        onMouseDown={(e) => e.stopPropagation()}
                        className="w-full h-1 bg-[var(--color-paper-3,#11141c)] rounded appearance-none cursor-pointer accent-white nodrag nopan"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => removeReferenceImage(id, ref.id)}
                      className="p-1 rounded text-[var(--color-muted,#64748b)] hover:text-[var(--color-bad,#f87171)] transition-colors shrink-0"
                      title="断开此参考条件"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1 text-[9px] pt-1 border-t border-[var(--color-rule,rgba(255,255,255,0.06))]">
                    <span className="text-[var(--color-muted,#64748b)] shrink-0">角色:</span>
                    {[
                      { role: 'style' as const, label: '画风' },
                      { role: 'composition' as const, label: '构图' },
                      { role: 'character' as const, label: '角色' },
                      { role: 'content' as const, label: '内容' },
                    ].map((r) => (
                      <button
                        key={r.role}
                        type="button"
                        onClick={() => updateReferenceImage(id, ref.id, { role: r.role })}
                        className={`px-1.5 py-0.5 rounded transition-colors font-medium ${
                          ref.role === r.role
                            ? 'bg-white text-black font-semibold'
                            : 'bg-[var(--color-paper-3,#11141c)] text-[var(--color-muted,#94a3b8)] hover:text-white'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : nodeData.params.sourceImageUrl ? (
          <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--color-paper-3,#11141c)] border border-[var(--color-rule,rgba(255,255,255,0.08))] text-xs text-[var(--color-muted,#94a3b8)]">
            <Layers className="w-3 h-3 shrink-0 text-white/90" />
            <span className="truncate">继承上游参考源</span>
            <img
              src={nodeData.params.sourceImageUrl}
              alt="Source"
              className="w-5 h-5 rounded object-cover ml-auto border border-white/20"
            />
          </div>
        ) : null}

        {/* Display Image, Video, or Status Placeholder */}
        {nodeData.status === 'success' && (nodeData.resultImageUrl || nodeData.resultVideoUrl) ? (
          <div className="relative rounded-lg overflow-hidden border border-[var(--color-rule,rgba(255,255,255,0.1))] group/img bg-[var(--color-paper-3,#11141c)]">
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
                <div className="absolute bottom-2 right-2 flex items-center gap-1 bg-[var(--color-paper,#0b0d13)]/90 px-1.5 py-0.5 rounded border border-[var(--color-rule,rgba(255,255,255,0.15))] text-white text-[10px]">
                  <button
                    onClick={() => setIsVideoMuted(!isVideoMuted)}
                    className="p-0.5 rounded hover:text-white transition-colors"
                    title={isVideoMuted ? '开声音' : '静音'}
                  >
                    {isVideoMuted ? (
                      <VolumeX className="w-3 h-3 text-[var(--color-muted,#94a3b8)]" />
                    ) : (
                      <Volume2 className="w-3 h-3 text-[var(--color-accent,#f59e0b)]" />
                    )}
                  </button>
                </div>
              </div>
            ) : imageError ? (
              <div className={`w-full flex flex-col items-center justify-center p-6 text-center gap-2.5 bg-neutral-950/90 border border-neutral-700/50 rounded-lg ${aspectStyle}`}>
                <AlertTriangle className="w-6 h-6 text-amber-400" />
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-neutral-200">图像未能正常显示</p>
                  <p className="text-[10px] text-neutral-400 max-w-[280px]">
                    可能由于外部网络限制或格式异常。可一键重试或替换为离线动图/矢量占位图。
                  </p>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setImageError(false)}
                    className="px-2.5 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-[11px] font-medium border border-neutral-700 transition-colors"
                  >
                    重试加载
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const fallback = PlaceholderGenerator.getFallbackForFormat(
                        effectiveFormat,
                        nodeData.params.prompt,
                        effectiveRatio
                      );
                      useCanvasStore.getState().updateNodeData(id, { resultImageUrl: fallback });
                      setImageError(false);
                    }}
                    className="px-2.5 py-1 rounded bg-white text-black hover:bg-neutral-200 text-[11px] font-semibold transition-colors"
                  >
                    载入离线高清图
                  </button>
                </div>
              </div>
            ) : (
              <img
                src={renderedImageUrl}
                alt={nodeData.params.prompt}
                className={`w-full object-contain ${aspectStyle}`}
                onError={() => setImageError(true)}
              />
            )}

            {/* Favorite Star Button */}
            <button
              onClick={() => toggleNodeFavorite(id)}
              className={`absolute top-2 left-2 p-1.5 rounded-lg border transition-colors ${
                nodeData.isFavorite
                  ? 'bg-white border-white text-black shadow-sm'
                  : 'bg-[var(--color-paper,#0b0d13)]/80 border-[var(--color-rule,rgba(255,255,255,0.15))] text-[var(--color-muted,#94a3b8)] hover:text-white opacity-0 group-hover/img:opacity-100'
              }`}
              title={nodeData.isFavorite ? '已收藏' : '标星收藏'}
            >
              <Star className={`w-3 h-3 ${nodeData.isFavorite ? 'fill-current' : ''}`} />
            </button>

            {/* Winner Trophy Badge */}
            {nodeData.isWinner && (
              <div
                className="absolute top-2 left-9 px-2 py-0.5 rounded-md bg-white text-black text-[10px] font-bold shadow-sm flex items-center gap-1 border border-neutral-300 z-10"
                title="本次演化优胜方案"
              >
                <Trophy className="w-3 h-3 fill-current text-black" />
                <span>优胜方案</span>
              </div>
            )}

            {/* Variations / History Iterations Carousel */}
            {nodeData.variations && nodeData.variations.length > 1 && (
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-md bg-[var(--color-paper,#0b0d13)]/95 border border-[var(--color-rule,rgba(255,255,255,0.15))] text-[10px] text-[var(--color-ink-2,#cbd5e1)] flex items-center gap-1.5 shadow-lg">
                <button
                  disabled={activeVarIndex <= 0}
                  onClick={() => switchNodeVariation(id, activeVarIndex - 1)}
                  className="p-0.5 rounded hover:text-white disabled:opacity-20 transition-colors"
                  title="上一变体"
                >
                  <ChevronLeft className="w-3 h-3" />
                </button>
                <span className="font-mono text-white font-bold">
                  V{activeVarIndex + 1}/{nodeData.variations.length}
                </span>
                <button
                  disabled={activeVarIndex >= nodeData.variations.length - 1}
                  onClick={() => switchNodeVariation(id, activeVarIndex + 1)}
                  className="p-0.5 rounded hover:text-white disabled:opacity-20 transition-colors"
                  title="下一变体"
                >
                  <ChevronRight className="w-3 h-3" />
                </button>

                <span className="w-px h-2.5 bg-[var(--color-rule,rgba(255,255,255,0.15))]" />

                <button
                  onClick={() => branchFromVariation(id, activeVarIndex)}
                  className="flex items-center gap-0.5 text-[var(--color-muted,#94a3b8)] hover:text-white transition-colors"
                  title="另存为独立分支"
                >
                  <GitBranch className="w-3 h-3 text-[var(--color-cool,#38bdf8)]" />
                  <span>分叉</span>
                </button>
              </div>
            )}

            {nodeData.hasCutout && (
              <div className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-[var(--color-ok,#10b981)] text-black text-[9px] font-semibold flex items-center gap-1">
                <CheckCircle className="w-2.5 h-2.5" />
                透明通道
              </div>
            )}
          </div>
        ) : nodeData.status === 'generating' ? (
          <div
            className={`w-full rounded-lg bg-[var(--color-paper-3,#11141c)] border border-[var(--color-rule,rgba(255,255,255,0.1))] flex flex-col items-center justify-center p-6 gap-3 ${aspectStyle}`}
          >
            <div className="w-8 h-8 rounded-full border-2 border-[var(--color-rule,rgba(255,255,255,0.2))] border-t-white animate-spin" />
            <div className="text-center space-y-1 px-4">
              <p className="text-xs text-[var(--color-ink-2,#cbd5e1)] font-medium">
                {nodeData.statusText || `深度扩散渲染中... ${nodeData.progress || 30}%`}
              </p>
              <div className="w-40 h-1 bg-[var(--color-paper-2,#161a24)] rounded-full overflow-hidden mx-auto">
                <div
                  className="h-full bg-white transition-all duration-300"
                  style={{ width: `${nodeData.progress || 30}%` }}
                />
              </div>
            </div>
          </div>
        ) : nodeData.status === 'error' ? (
          <div className="p-3.5 rounded-lg bg-[var(--color-bad-soft,#3f1515)] border border-[var(--color-bad,#f87171)]/30 flex flex-col items-center text-center gap-1.5">
            <AlertTriangle className="w-5 h-5 text-[var(--color-bad,#f87171)]" />
            <p className="text-xs text-[var(--color-bad,#f87171)] font-medium">生成遇到异常</p>
            <p className="text-[11px] text-[var(--color-muted,#94a3b8)] max-w-xs">{nodeData.error}</p>
          </div>
        ) : null}

        {/* Prompt Input Area */}
        <div className="space-y-2">
          {/* Model Selector Strip */}
          <div className="relative" ref={modelMenuRef}>
            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[var(--color-paper-3,#11141c)] border border-[var(--color-rule,rgba(255,255,255,0.08))] text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Cpu className="w-3.5 h-3.5 text-white/80 shrink-0" />
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] text-[var(--color-muted,#94a3b8)] leading-none">生图模型:</span>
                    <button
                      type="button"
                      onClick={() => setShowModelMenu(!showModelMenu)}
                      className="text-xs font-mono font-medium text-white hover:text-cyan-300 transition-colors flex items-center gap-1 truncate text-left"
                      title={`当前节点生图模型: ${currentModel} (点击切换)`}
                    >
                      <span className="truncate max-w-[170px]">{currentModel}</span>
                      <ChevronDown className={`w-3 h-3 text-[var(--color-muted,#94a3b8)] transition-transform shrink-0 ${showModelMenu ? 'rotate-180' : ''}`} />
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-white/5 text-[var(--color-ink-2,#cbd5e1)] border border-white/10"
                  title={supportedMeta.description}
                >
                  {supportedMeta.formats.map((f) => f.toUpperCase()).join('/')}
                </span>
                <button
                  type="button"
                  disabled={isFetchingModels}
                  onClick={handlePullOnlineModels}
                  className="p-1 rounded text-[var(--color-muted,#94a3b8)] hover:text-white hover:bg-white/10 transition-colors disabled:opacity-50"
                  title="从已填写的 API Key 在线拉取/检测模型"
                >
                  <RefreshCw className={`w-3 h-3 ${isFetchingModels ? 'animate-spin text-white' : ''}`} />
                </button>
              </div>
            </div>

            {/* Model Dropdown Menu */}
            {showModelMenu && (
              <div className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-xl bg-[#0d1017]/98 backdrop-blur-xl border border-white/20 p-2.5 shadow-2xl text-xs space-y-2 animate-in fade-in-0 duration-150">
                {/* Header */}
                <div className="flex items-center justify-between pb-1.5 border-b border-white/10 text-[11px] text-[var(--color-muted,#94a3b8)]">
                  <span>选择生图模型</span>
                  <button
                    type="button"
                    onClick={handlePullOnlineModels}
                    disabled={isFetchingModels}
                    className="text-[10px] text-white/80 hover:text-white flex items-center gap-1 transition-colors"
                  >
                    <DownloadCloud className="w-3 h-3" />
                    <span>{isFetchingModels ? '拉取中...' : '在线拉取'}</span>
                  </button>
                </div>

                {/* Online models from API Key (if any) */}
                {availableImageModels && availableImageModels.length > 0 && (
                  <div>
                    <div className="text-[10px] text-[var(--color-cool,#38bdf8)] font-mono font-medium px-1 mb-1">
                      在线检测模型库 ({availableImageModels.length})
                    </div>
                    <div className="max-h-36 overflow-y-auto space-y-0.5 pr-1">
                      {availableImageModels.map((m) => {
                        const isCur = currentModel === m;
                        return (
                          <button
                            key={m}
                            type="button"
                            onClick={() => handleModelChange(m)}
                            className={`w-full px-2 py-1.5 rounded text-left font-mono text-[11px] flex items-center justify-between transition-colors ${
                              isCur
                                ? 'bg-white text-black font-semibold shadow-sm'
                                : 'text-[var(--color-ink,#f1f5f9)] hover:bg-white/10'
                            }`}
                          >
                            <span className="truncate">{m}</span>
                            {isCur && <Check className="w-3 h-3 text-black shrink-0 ml-1" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Preset Mainstream Models */}
                <div>
                  <div className="text-[10px] text-[var(--color-muted,#94a3b8)] px-1 mb-1">
                    常用生图模型预设
                  </div>
                  <div className="grid grid-cols-1 gap-1 max-h-48 overflow-y-auto custom-scrollbar">
                    {PRESET_IMAGE_MODELS.map((pm) => {
                      const isCur = currentModel.toLowerCase() === pm.id.toLowerCase();
                      return (
                        <button
                          key={pm.id}
                          type="button"
                          onClick={() => handleModelChange(pm.id)}
                          className={`w-full px-2 py-1 rounded text-left text-[11px] flex items-center justify-between transition-colors ${
                            isCur
                              ? 'bg-white text-black font-semibold shadow-sm'
                              : 'text-[var(--color-ink,#f1f5f9)] hover:bg-white/10'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 truncate">
                            <span className="truncate">{pm.name}</span>
                          </div>
                          <span className={`text-[9px] font-mono px-1 py-0.2 rounded shrink-0 ml-1 ${isCur ? 'bg-black/20 text-black' : 'bg-white/10 text-[var(--color-muted,#94a3b8)]'}`}>
                            {pm.tags.join('/')}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Custom Model Input */}
                <div className="pt-1.5 border-t border-white/10">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (customModelText.trim()) {
                        handleModelChange(customModelText.trim());
                      }
                    }}
                    className="flex items-center gap-1"
                  >
                    <input
                      type="text"
                      value={customModelText}
                      onChange={(e) => setCustomModelText(e.target.value)}
                      onMouseDown={(e) => e.stopPropagation()}
                      placeholder="手动输入任意自定义模型..."
                      className="flex-1 bg-black/50 border border-white/15 rounded px-2 py-1 text-[11px] font-mono text-white placeholder-slate-500 focus:outline-none focus:border-white/50 select-text nodrag nopan"
                    />
                    <button
                      type="submit"
                      disabled={!customModelText.trim()}
                      className="px-2 py-1 rounded bg-white text-black font-semibold text-[10px] hover:bg-slate-200 disabled:opacity-30 shrink-0"
                    >
                      确定
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between text-xs text-[var(--color-muted,#94a3b8)]">
            <span className="font-medium text-[var(--color-ink-2,#cbd5e1)]">生图提示词 (Prompt)</span>
            <button
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="text-[11px] text-white/80 hover:text-white hover:underline flex items-center gap-1 transition-colors"
            >
              <Sliders className="w-3 h-3" />
              <span>{showAdvanced ? '收起配置' : '展开参数'}</span>
            </button>
          </div>

          <textarea
            value={promptInput}
            onChange={handlePromptChange}
            onMouseDown={(e) => e.stopPropagation()}
            placeholder="输入画面构想... (提示词中若包含构图比例、画质，将优先以提示词为准)"
            rows={3}
            className="w-full text-xs bg-[var(--color-paper-3,#11141c)] border border-[var(--color-rule,rgba(255,255,255,0.1))] rounded-lg p-2.5 text-[var(--color-ink,#f1f5f9)] placeholder-[var(--color-muted,#64748b)] focus:outline-none focus:border-white/50 transition-colors resize-none font-sans select-text nodrag nopan nowheel"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                handleGenerate(e as any);
              }
            }}
          />

          {/* Matrix Syntax Pill */}
          {matrixResult.hasMatrix && matrixResult.totalCombinations > 1 && (
            <div className="flex items-center justify-between p-2 rounded-lg bg-[var(--color-paper-3,#11141c)] border border-[var(--color-cool,#38bdf8)]/30 text-[11px]">
              <div className="flex items-center gap-1.5 truncate">
                <Sparkles className="w-3 h-3 text-[var(--color-cool,#38bdf8)] shrink-0" />
                <span className="font-medium text-[var(--color-cool,#38bdf8)]">
                  矩阵语法: {matrixResult.slots.length} 槽位 · {matrixResult.totalCombinations} 组合
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowMatrixModal(true)}
                className="flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--color-cool,#38bdf8)] text-black font-semibold text-[11px] shrink-0"
              >
                <LayoutGrid className="w-3 h-3" />
                <span>展开</span>
              </button>
            </div>
          )}

          {/* Prompt Priority Active Notice */}
          {(promptOverrides.ratio || promptOverrides.format) && (
            <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-[var(--color-paper-3,#11141c)] border border-white/20 text-white text-[10px] font-mono">
              <Sparkles className="w-3 h-3 shrink-0 text-white/80" />
              <div className="truncate">
                <span>词控优先: </span>
                {promptOverrides.ratio && `画幅(${promptOverrides.ratio}) `}
                {promptOverrides.format && `· 格式(${promptOverrides.format.toUpperCase()})`}
              </div>
            </div>
          )}
        </div>

        {/* Advanced Parameter Drawer */}
        {showAdvanced && (
          <div className="space-y-3 pt-2.5 border-t border-[var(--color-rule,rgba(255,255,255,0.08))] text-xs">
            {/* Aspect Ratio Selector */}
            <div>
              <div className="flex items-center justify-between text-[11px] text-[var(--color-muted,#94a3b8)] mb-1">
                <span>画幅比例</span>
                {promptOverrides.ratio && (
                  <span className="text-[10px] text-white font-mono font-medium">优先: {effectiveRatio}</span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-1">
                {RATIO_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => handleRatioChange(opt.value)}
                    className={`py-1 px-1 text-[10px] rounded border transition-colors truncate text-center ${
                      nodeData.params.aspectRatio === opt.value
                        ? 'bg-[var(--color-paper-3,#11141c)] border-white text-white font-semibold shadow-sm'
                        : 'bg-[var(--color-paper-3,#11141c)]/50 border-[var(--color-rule,rgba(255,255,255,0.08))] text-[var(--color-muted,#94a3b8)] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Format Selector (Dynamically filtered by currentModel) */}
            <div>
              <div className="flex items-center justify-between text-[11px] text-[var(--color-muted,#94a3b8)] mb-1">
                <span className="flex items-center gap-1">
                  <span>输出格式</span>
                  <span className="text-[9px] px-1 py-0.2 rounded bg-white/10 text-white font-mono">
                    模型适配
                  </span>
                </span>
                <span className="text-[10px] text-white/80 font-mono">
                  支持 {supportedMeta.formats.length} 种格式
                </span>
              </div>
              <div className={`grid gap-1 ${supportedMeta.formats.length <= 3 ? 'grid-cols-3' : supportedMeta.formats.length === 4 ? 'grid-cols-4' : 'grid-cols-5'}`}>
                {supportedMeta.formats.map((fmt) => {
                  const isSelected = (nodeData.params.outputFormat || supportedMeta.defaultFormat) === fmt;
                  return (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => handleFormatChange(fmt)}
                      className={`py-1 text-[10px] rounded border transition-colors text-center font-mono ${
                        isSelected
                          ? 'bg-[var(--color-paper-3,#11141c)] border-white text-white font-semibold shadow-sm'
                          : 'bg-[var(--color-paper-3,#11141c)]/50 border-[var(--color-rule,rgba(255,255,255,0.08))] text-[var(--color-muted,#94a3b8)] hover:text-white'
                      }`}
                    >
                      {fmt.toUpperCase()}
                      {fmt === 'svg' && ' (矢量)'}
                      {fmt === 'gif' && ' (动图)'}
                      {fmt === 'webp' && fmt === supportedMeta.defaultFormat && ' (推荐)'}
                    </button>
                  );
                })}
              </div>
              <p className="text-[10px] text-[var(--color-muted,#64748b)] mt-1">
                {supportedMeta.description}
              </p>
            </div>

            {/* Compute Engine Selector */}
            <div className="pt-2 border-t border-[var(--color-rule,rgba(255,255,255,0.06))]">
              <div className="flex items-center justify-between text-[11px] text-[var(--color-muted,#94a3b8)] mb-1">
                <span className="flex items-center gap-1">
                  <Cpu className="w-3 h-3 text-[var(--color-muted,#94a3b8)]" />
                  算力执行引擎
                </span>
                <span className="text-[10px] text-[var(--color-ink-2,#cbd5e1)] font-mono">
                  {effectiveEngine === 'local' ? '本地 ComfyUI' : '云端 API'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleEngineChange('cloud')}
                  className={`py-1.5 px-2 text-[10px] rounded border transition-colors flex items-center justify-center gap-1.5 ${
                    effectiveEngine === 'cloud'
                      ? 'bg-[var(--color-paper-3,#11141c)] border-white text-white font-semibold shadow-sm'
                      : 'bg-[var(--color-paper-3,#11141c)]/40 border-[var(--color-rule,rgba(255,255,255,0.08))] text-[var(--color-muted,#94a3b8)]'
                  }`}
                >
                  <Cloud className="w-3 h-3" />
                  <span>云端 API</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleEngineChange('local')}
                  className={`py-1.5 px-2 text-[10px] rounded border transition-colors flex items-center justify-center gap-1.5 ${
                    effectiveEngine === 'local'
                      ? 'bg-[var(--color-paper-3,#11141c)] border-[var(--color-cool,#38bdf8)] text-[var(--color-cool,#38bdf8)] font-medium'
                      : 'bg-[var(--color-paper-3,#11141c)]/40 border-[var(--color-rule,rgba(255,255,255,0.08))] text-[var(--color-muted,#94a3b8)]'
                  }`}
                >
                  <Zap className="w-3 h-3" />
                  <span>本地 ComfyUI</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Primary Action Button */}
        <button
          onClick={handleGenerate}
          disabled={nodeData.status === 'generating'}
          className="w-full py-2.5 px-4 rounded-lg bg-white text-black hover:bg-neutral-200 active:scale-[0.98] disabled:opacity-50 disabled:hover:bg-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shadow-sm focus-visible:outline-2 focus-visible:outline-white"
        >
          {nodeData.status === 'generating' ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>计算中...</span>
            </>
          ) : nodeData.status === 'success' ? (
            <>
              <RefreshCw className="w-3.5 h-3.5" />
              <span>重新出图</span>
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              <span>立即生成图像 (Ctrl+Enter)</span>
            </>
          )}
        </button>
      </div>

      {/* Downstream Connector (Source Handle) */}
      <Handle
        type="source"
        position={Position.Right}
        id="source"
        title="拖拽拉线：派生演化下一代生图节点"
        className="!w-4 !h-4 !bg-[var(--color-paper-3,#11141c)] !border-2 !border-white/80 -mr-2 transition-transform hover:scale-125 cursor-crosshair flex items-center justify-center"
      >
        <span className="w-1 h-1 rounded-full bg-white" />
      </Handle>

      {/* Motion Modal */}
      {showMotionModal && (
        <MotionModal
          isOpen={showMotionModal}
          onClose={() => setShowMotionModal(false)}
          nodeId={id}
          sourceImageUrl={nodeData.resultImageUrl || ''}
          currentPrompt={nodeData.params?.prompt}
        />
      )}

      {/* Matrix Modal */}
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
