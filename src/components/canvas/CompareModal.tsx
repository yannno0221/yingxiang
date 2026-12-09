import React, { useState, useEffect, useRef } from 'react';
import { CanvasImage } from '../common/CanvasImage';
import {
  X,
  SlidersHorizontal,
  Columns,
  Eye,
  Activity,
  Layers,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ArrowLeftRight,
  Trophy,
  Copy,
  Check,
  ArrowUpRight,
  Play,
  Pause,
} from 'lucide-react';
import { CanvasNodeData, ComparisonMode } from '../../types';
import { BrandMark } from '../common/BrandMark';
import { PromptDiffService, PromptDiffResult } from '../../services/promptDiff';
import { useCanvasStore } from '../../store/canvasStore';
import { useToast } from '../common/Toast';
import { PlaceholderGenerator } from '../../services/placeholderGenerator';

export interface CompareModalProps {
  isOpen: boolean;
  onClose: () => void;
  nodeA?: (CanvasNodeData & { id: string }) | null;
  nodeB?: (CanvasNodeData & { id: string }) | null;
  beforeUrl?: string;
  afterUrl?: string;
  titleBefore?: string;
  titleAfter?: string;
}

export const CompareModal: React.FC<CompareModalProps> = ({
  isOpen,
  onClose,
  nodeA,
  nodeB,
  beforeUrl,
  afterUrl,
  titleBefore = '方案 A (左)',
  titleAfter = '方案 B (右)',
}) => {
  const setNodeWinner = useCanvasStore((s) => s.setNodeWinner);
  const evolveFromNode = useCanvasStore((s) => s.evolveFromNode);
  const { toast } = useToast();

  // Swapped state
  const [isSwapped, setIsSwapped] = useState<boolean>(false);

  // Active mode
  const [mode, setMode] = useState<ComparisonMode>('curtain');

  // Mode 1: Curtain slider
  const [sliderPosition, setSliderPosition] = useState<number>(50);

  // Mode 2: Synchronized pan & zoom
  const [zoom, setZoom] = useState<number>(1.0);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const dragStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Mode 3: Difference Heatmap
  const [diffAmplified, setDiffAmplified] = useState<boolean>(false);

  // Mode 4: Flicker / Onion Skin
  const [flickerActive, setFlickerActive] = useState<boolean>(false);
  const [flickerIndex, setFlickerIndex] = useState<0 | 1>(0);
  const [flickerSpeed, setFlickerSpeed] = useState<number>(1000); // ms
  const [onionSkinOpacity, setOnionSkinOpacity] = useState<number>(50); // 0 to 100

  // Copied prompt tracking
  const [copiedPromptA, setCopiedPromptA] = useState<boolean>(false);
  const [copiedPromptB, setCopiedPromptB] = useState<boolean>(false);

  // Reset states on open
  useEffect(() => {
    if (isOpen) {
      setSliderPosition(50);
      setZoom(1.0);
      setPan({ x: 0, y: 0 });
      setIsSwapped(false);
      setFlickerActive(false);
      setFlickerIndex(0);
    }
  }, [isOpen]);

  // Flicker interval
  useEffect(() => {
    if (!isOpen || mode !== 'flicker' || !flickerActive) return;
    const interval = setInterval(() => {
      setFlickerIndex((prev) => (prev === 0 ? 1 : 0));
    }, flickerSpeed);
    return () => clearInterval(interval);
  }, [isOpen, mode, flickerActive, flickerSpeed]);

  if (!isOpen) return null;

  // Resolve active A and B based on isSwapped
  const rawA = isSwapped ? nodeB : nodeA;
  const rawB = isSwapped ? nodeA : nodeB;

  const activeUrlA =
    rawA?.resultImageUrl ||
    (rawA?.originalImageUrl as string) ||
    (rawA?.params?.sourceImageUrl as string) ||
    (isSwapped ? afterUrl : beforeUrl) ||
    '';

  const activeUrlB =
    rawB?.resultImageUrl ||
    (rawB?.params?.sourceImageUrl as string) ||
    (isSwapped ? beforeUrl : afterUrl) ||
    '';

  const activeTitleA = rawA?.title || (isSwapped ? titleAfter : titleBefore);
  const activeTitleB = rawB?.title || (isSwapped ? titleBefore : titleAfter);

  const promptA = rawA?.params?.prompt || '';
  const promptB = rawB?.params?.prompt || '';

  const handleImgError = (title: string) => (e: React.SyntheticEvent<HTMLImageElement>) => {
    const target = e.currentTarget;
    target.onerror = null;
    target.src = PlaceholderGenerator.getFallbackForFormat('png', title);
  };

  const diffResult: PromptDiffResult = PromptDiffService.computeDiff(promptA, promptB);

  // Synchronized Pan & Zoom Handlers
  const handleMouseDown = (e: React.MouseEvent) => {
    if (mode !== 'side-by-side') return;
    setIsDragging(true);
    dragStartRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || mode !== 'side-by-side') return;
    setPan({
      x: e.clientX - dragStartRef.current.x,
      y: e.clientY - dragStartRef.current.y,
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (mode !== 'side-by-side') return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.15 : -0.15;
    setZoom((prev) => Math.max(0.5, Math.min(4.0, Number((prev + delta).toFixed(2)))));
  };

  const handleResetZoom = () => {
    setZoom(1.0);
    setPan({ x: 0, y: 0 });
  };

  // Winner Selection
  const handlePickWinner = (targetNode: (CanvasNodeData & { id: string }) | null | undefined, label: string) => {
    if (!targetNode?.id) {
      toast(`🏆 已标记【${label}】为优胜方案！`, 'success');
      return;
    }
    setNodeWinner(targetNode.id, true);
    toast(`🏆 已将【${targetNode.title}】设为本次演化胜出方案！`, 'success');
  };

  // Copy Prompts
  const handleCopyPrompt = async (text: string, isA: boolean) => {
    try {
      await navigator.clipboard.writeText(text);
      if (isA) {
        setCopiedPromptA(true);
        setTimeout(() => setCopiedPromptA(false), 2000);
      } else {
        setCopiedPromptB(true);
        setTimeout(() => setCopiedPromptB(false), 2000);
      }
      toast('📋 提示词已成功复制到剪贴板！', 'success');
    } catch {
      toast('复制失败', 'error');
    }
  };

  // Evolve Further
  const handleEvolve = (targetNode: (CanvasNodeData & { id: string }) | null | undefined) => {
    if (!targetNode?.id) return;
    const childId = evolveFromNode(targetNode.id);
    if (childId) {
      toast(`🌿 已从【${targetNode.title}】拉出演化子节点！`, 'success');
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 select-none animate-fade-in text-xs">
      <div className="w-full max-w-5xl max-h-[92vh] rounded-3xl bg-slate-900 border border-white/15 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-3.5 border-b border-white/10 bg-white/[0.02]">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-white/10 text-white border border-white/20 shadow-sm">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-sm text-slate-100">
                  深度双图对比与评测镜 (A/B Diff Inspector)
                </h3>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-white border border-white/15 font-mono">
                  相似度: {diffResult.similarityPercentage}%
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                支持卷帘对比、双路像素级漫游缩放、差值热力图与提示词语义差异高亮
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Swap Left/Right */}
            <button
              type="button"
              onClick={() => setIsSwapped(!isSwapped)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/10 transition-all active:scale-95"
              title="交换 A / B 左右位置"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>交换 A/B</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mode Selector Toolbar */}
        <div className="px-6 py-2 border-b border-white/5 bg-slate-950/60 flex items-center justify-between">
          <div className="flex items-center gap-1 bg-white/5 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setMode('curtain')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                mode === 'curtain'
                  ? 'bg-white text-black font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>中线卷帘 (Curtain)</span>
            </button>

            <button
              type="button"
              onClick={() => setMode('side-by-side')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                mode === 'side-by-side'
                  ? 'bg-white text-black font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Columns className="w-3.5 h-3.5" />
              <span>左右双路同步 (Dual Pan & Zoom)</span>
            </button>

            <button
              type="button"
              onClick={() => setMode('difference')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                mode === 'difference'
                  ? 'bg-white text-black font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>差值热力图 (Difference)</span>
            </button>

            <button
              type="button"
              onClick={() => setMode('flicker')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                mode === 'flicker'
                  ? 'bg-white text-black font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>闪烁与洋葱皮 (Flicker)</span>
            </button>
          </div>

          {/* Mode-specific quick controls */}
          {mode === 'side-by-side' && (
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono text-slate-400">
                缩放: {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.2).toFixed(2))))}
                className="p-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300"
                title="缩小"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(4.0, Number((z + 0.2).toFixed(2))))}
                className="p-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300"
                title="放大"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleResetZoom}
                className="p-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300"
                title="重置缩放与漫游"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {mode === 'difference' && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDiffAmplified(!diffAmplified)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                  diffAmplified
                    ? 'bg-white text-black font-semibold shadow-sm'
                    : 'bg-white/5 text-slate-300 hover:text-white'
                }`}
              >
                高反差增强 {diffAmplified ? '已开启' : '关闭'}
              </button>
            </div>
          )}

          {mode === 'flicker' && (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setFlickerActive(!flickerActive)}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                  flickerActive
                    ? 'bg-white text-black font-semibold shadow-sm'
                    : 'bg-white/5 text-slate-300 hover:text-white'
                }`}
              >
                {flickerActive ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                <span>{flickerActive ? '停止交替' : '循环交替闪烁'}</span>
              </button>

              <div className="flex items-center gap-1.5 text-slate-400">
                <span>洋葱皮透明度:</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={onionSkinOpacity}
                  onChange={(e) => setOnionSkinOpacity(Number(e.target.value))}
                  className="w-20 accent-white cursor-pointer h-1.5"
                />
                <span className="font-mono text-slate-200">{onionSkinOpacity}%</span>
              </div>
            </div>
          )}
        </div>

        {/* Visual Comparison Stage */}
        <div className="relative p-6 flex items-center justify-center bg-slate-950 overflow-hidden min-h-[380px] max-h-[460px]">
          {/* Mode 1: Curtain Split Slider */}
          {mode === 'curtain' && (
            <div className="relative max-h-[420px] max-w-full rounded-2xl overflow-hidden shadow-2xl border border-white/10 select-none">
              {/* After Image B (Background) */}
              <CanvasImage
                src={activeUrlB}
                alt={activeTitleB}
                className="max-h-[400px] w-auto object-contain block pointer-events-none"
                onError={(e) => {
                  const target = e.currentTarget;
                  target.onerror = null;
                  target.src = PlaceholderGenerator.getFallbackForFormat('png', activeTitleB);
                }}
              />

              {/* Before Image A (Clipped) */}
              <div
                className="absolute inset-0 overflow-hidden pointer-events-none"
                style={{ clipPath: `inset(0 ${100 - sliderPosition}% 0 0)` }}
              >
                <CanvasImage
                  src={activeUrlA}
                  alt={activeTitleA}
                  className="max-h-[400px] w-auto object-contain block"
                  onError={(e) => {
                    const target = e.currentTarget;
                    target.onerror = null;
                    target.src = PlaceholderGenerator.getFallbackForFormat('png', activeTitleA);
                  }}
                />
              </div>

              {/* Split Line */}
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_12px_rgba(255,255,255,0.8)] pointer-events-none"
                style={{ left: `${sliderPosition}%` }}
              >
                <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-slate-900 border-2 border-white shadow-xl flex items-center justify-center text-white">
                  <SlidersHorizontal className="w-3.5 h-3.5 rotate-90" />
                </div>
              </div>

              {/* Badges */}
              <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-md text-white text-[10px] font-medium border border-white/15 pointer-events-none">
                {activeTitleA}
              </div>
              <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-white/20 backdrop-blur-md text-white text-[10px] font-medium border border-white/20 pointer-events-none">
                {activeTitleB}
              </div>

              {/* Range input */}
              <input
                type="range"
                min={0}
                max={100}
                value={sliderPosition}
                onChange={(e) => setSliderPosition(Number(e.target.value))}
                className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize z-20"
              />
            </div>
          )}

          {/* Mode 2: Synchronized Pan & Zoom */}
          {mode === 'side-by-side' && (
            <div
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              onWheel={handleWheel}
              className={`w-full h-[400px] grid grid-cols-2 gap-4 cursor-${
                isDragging ? 'grabbing' : 'grab'
              }`}
            >
              {/* Left Viewport (A) */}
              <div className="relative rounded-2xl overflow-hidden border border-white/10 bg-black/40 flex items-center justify-center shadow-inner">
                <div className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded bg-black/70 backdrop-blur-md text-[10px] text-white">
                  {activeTitleA}
                </div>
                <div
                  style={{
                     transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                     transition: isDragging ? 'none' : 'transform 0.08s ease-out',
                  }}
                  className="w-full h-full flex items-center justify-center"
                >
                  <CanvasImage
                    src={activeUrlA}
                    alt={activeTitleA}
                    className="max-h-[360px] max-w-full object-contain pointer-events-none"
                    onError={handleImgError(activeTitleA)}
                  />
                </div>
              </div>

              {/* Right Viewport (B) */}
              <div className="relative rounded-2xl overflow-hidden border border-white/10 bg-black/40 flex items-center justify-center shadow-inner">
                <div className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded bg-white/20 backdrop-blur-md text-[10px] text-white border border-white/10">
                  {activeTitleB}
                </div>
                <div
                  style={{
                    transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                    transition: isDragging ? 'none' : 'transform 0.08s ease-out',
                  }}
                  className="w-full h-full flex items-center justify-center"
                >
                  <CanvasImage
                    src={activeUrlB}
                    alt={activeTitleB}
                    className="max-h-[360px] max-w-full object-contain pointer-events-none"
                    onError={handleImgError(activeTitleB)}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Mode 3: Difference Heatmap */}
          {mode === 'difference' && (
            <div className="relative max-h-[420px] max-w-full rounded-2xl overflow-hidden shadow-2xl border border-white/10 bg-black flex items-center justify-center">
              {/* Base Image A */}
              <CanvasImage
                src={activeUrlA}
                alt={activeTitleA}
                className="max-h-[400px] w-auto object-contain block"
                onError={handleImgError(activeTitleA)}
              />

              {/* Difference Blend Image B */}
              <CanvasImage
                src={activeUrlB}
                alt={activeTitleB}
                style={{
                  mixBlendMode: 'difference',
                  filter: diffAmplified ? 'contrast(300%) brightness(150%)' : 'none',
                }}
                className="absolute inset-0 max-h-[400px] w-full h-full object-contain block pointer-events-none"
                onError={handleImgError(activeTitleB)}
              />

              <div className="absolute bottom-2 left-2 px-2.5 py-1 rounded-lg bg-black/80 backdrop-blur-md text-[10px] text-slate-300 border border-white/20">
                纯黑处代表完全一致，彩色高亮处代表差异像素
              </div>
            </div>
          )}

          {/* Mode 4: Flicker / Onion Skin */}
          {mode === 'flicker' && (
            <div className="relative max-h-[420px] max-w-full rounded-2xl overflow-hidden shadow-2xl border border-white/10 bg-black flex items-center justify-center">
              {/* If flickerActive, swap based on flickerIndex */}
              {flickerActive ? (
                <>
                  <CanvasImage
                    src={flickerIndex === 0 ? activeUrlA : activeUrlB}
                    alt="Flickering"
                    className="max-h-[400px] w-auto object-contain block"
                    onError={handleImgError(flickerIndex === 0 ? activeTitleA : activeTitleB)}
                  />
                  <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-black/80 backdrop-blur-md text-white text-[10px] font-mono">
                    当前展示: {flickerIndex === 0 ? activeTitleA : activeTitleB}
                  </div>
                </>
              ) : (
                /* Onion skin opacity blend */
                <>
                  <CanvasImage
                    src={activeUrlA}
                    alt={activeTitleA}
                    className="max-h-[400px] w-auto object-contain block"
                    onError={handleImgError(activeTitleA)}
                  />
                  <CanvasImage
                    src={activeUrlB}
                    alt={activeTitleB}
                    style={{ opacity: onionSkinOpacity / 100 }}
                    className="absolute inset-0 max-h-[400px] w-full h-full object-contain block pointer-events-none transition-opacity"
                    onError={handleImgError(activeTitleB)}
                  />
                  <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-black/80 backdrop-blur-md text-white text-[10px]">
                    洋葱皮叠加: {100 - onionSkinOpacity}% {activeTitleA} + {onionSkinOpacity}%{' '}
                    {activeTitleB}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Prompt Diff & Parameter Inspector Section */}
        <div className="flex-1 overflow-y-auto px-6 py-4 border-t border-white/10 bg-slate-900/60 space-y-3 min-h-0">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-200 flex items-center gap-1.5">
              <BrandMark className="w-3.5 h-3.5 text-neutral-300 shrink-0" />
              <span>提示词差异语义比对 (Prompt Diffing)</span>
            </span>
            <div className="flex items-center gap-3 text-[10px] font-mono">
              <span className="text-emerald-400">+{diffResult.addedInB.length} 新增词组</span>
              <span className="text-rose-400">-{diffResult.removedFromA.length} 替换词组</span>
              <span className="text-slate-400">{diffResult.commonClauses.length} 共有基底</span>
            </div>
          </div>

          {/* Diff Cards Comparison */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Left Prompt A */}
            <div className="p-3 rounded-2xl bg-black/30 border border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[11px] text-slate-300 truncate">
                  {activeTitleA}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleCopyPrompt(promptA, true)}
                    className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                    title="复制提示词 A"
                  >
                    {copiedPromptA ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePickWinner(rawA, activeTitleA)}
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-semibold border transition-all ${
                      rawA?.isWinner
                        ? 'bg-white text-black border-white shadow-sm font-bold'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:text-white hover:border-white/30'
                    }`}
                  >
                    <Trophy className={`w-3 h-3 ${rawA?.isWinner ? 'text-black' : 'text-slate-400'}`} />
                    <span>{rawA?.isWinner ? '已为优胜' : '设为优胜'}</span>
                  </button>
                  {rawA && (
                    <button
                      type="button"
                      onClick={() => handleEvolve(rawA)}
                      className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                      title="从此图拉出演化子节点"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Clause tokens */}
              <div className="flex flex-wrap gap-1 leading-relaxed text-[11px]">
                {diffResult.clausesA.length > 0 ? (
                  diffResult.clausesA.map((clause, idx) => (
                    <span
                      key={idx}
                      className={`px-1.5 py-0.5 rounded-md ${
                        clause.status === 'removed'
                          ? 'bg-rose-500/20 text-rose-300 line-through decoration-rose-400/50'
                          : 'bg-white/5 text-slate-300'
                      }`}
                    >
                      {clause.text}
                    </span>
                  ))
                ) : (
                  <span className="text-slate-500 italic">无提示词记录</span>
                )}
              </div>
            </div>

            {/* Right Prompt B */}
            <div className="p-3 rounded-2xl bg-black/30 border border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[11px] text-white truncate">
                  {activeTitleB}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleCopyPrompt(promptB, false)}
                    className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                    title="复制提示词 B"
                  >
                    {copiedPromptB ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePickWinner(rawB, activeTitleB)}
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-semibold border transition-all ${
                      rawB?.isWinner
                        ? 'bg-white text-black border-white shadow-sm font-bold'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:text-white hover:border-white/30'
                    }`}
                  >
                    <Trophy className={`w-3 h-3 ${rawB?.isWinner ? 'text-black' : 'text-slate-400'}`} />
                    <span>{rawB?.isWinner ? '已为优胜' : '设为优胜'}</span>
                  </button>
                  {rawB && (
                    <button
                      type="button"
                      onClick={() => handleEvolve(rawB)}
                      className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                      title="从此图拉出演化子节点"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Clause tokens */}
              <div className="flex flex-wrap gap-1 leading-relaxed text-[11px]">
                {diffResult.clausesB.length > 0 ? (
                  diffResult.clausesB.map((clause, idx) => (
                    <span
                      key={idx}
                      className={`px-1.5 py-0.5 rounded-md ${
                        clause.status === 'added'
                          ? 'bg-emerald-500/25 text-emerald-300 font-semibold border border-emerald-500/30'
                          : 'bg-white/5 text-slate-300'
                      }`}
                    >
                      {clause.text}
                    </span>
                  ))
                ) : (
                  <span className="text-slate-500 italic">无提示词记录</span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-white/10 bg-white/[0.02] flex items-center justify-between">
          <div className="flex items-center gap-2 text-slate-400 text-[11px]">
            <span>💡 提示：在【左右双路同步】模式下拖拽与滚轮缩放，两图将像素级严格同步。</span>
          </div>

          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-medium text-xs transition-colors"
          >
            完成评测关闭
          </button>
        </div>
      </div>
    </div>
  );
};
