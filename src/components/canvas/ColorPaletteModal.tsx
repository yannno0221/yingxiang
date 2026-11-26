import React, { useState, useEffect } from 'react';
import { CanvasImage } from '../common/CanvasImage';
import {
  X,
  Palette,
  Sparkles,
  Copy,
  Check,
  StickyNote,
  ArrowUpRight,
  SlidersHorizontal,
} from 'lucide-react';
import { ColorPaletteItem, ColorHarmonyType } from '../../types';
import { ColorPaletteService, ColorHarmonyGroup } from '../../services/colorPalette';
import { useCanvasStore } from '../../store/canvasStore';
import { ImageCacheService } from '../../services/imageCache';
import { useToast } from '../common/Toast';

interface ColorPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  sourceNodeId: string;
  imageUrl: string;
  nodeTitle?: string;
  originalPrompt?: string;
}

export const ColorPaletteModal: React.FC<ColorPaletteModalProps> = ({
  isOpen,
  onClose,
  sourceNodeId,
  imageUrl,
  nodeTitle = '源图像',
  originalPrompt = '',
}) => {
  const createPaletteStickyNote = useCanvasStore((s) => s.createPaletteStickyNote);
  const evolveWithPalette = useCanvasStore((s) => s.evolveWithPalette);
  const { toast } = useToast();

  const [colorCount, setColorCount] = useState<number>(6);
  const [dominantColors, setDominantColors] = useState<ColorPaletteItem[]>([]);
  const [selectedBaseIndex, setSelectedBaseIndex] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<ColorHarmonyType>('dominant');
  const [isExtracting, setIsExtracting] = useState<boolean>(false);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState<boolean>(false);
  const [displayImageUrl, setDisplayImageUrl] = useState<string>(imageUrl);

  useEffect(() => {
    setDisplayImageUrl(imageUrl);
  }, [imageUrl]);

  // Extract colors when modal opens or colorCount changes
  useEffect(() => {
    if (!isOpen || !imageUrl) return;

    let isMounted = true;
    setIsExtracting(true);

    ColorPaletteService.extractDominantColors(imageUrl, colorCount)
      .then((colors) => {
        if (isMounted) {
          setDominantColors(colors);
          setSelectedBaseIndex(0);
          setIsExtracting(false);
        }
      })
      .catch((err) => {
        if (isMounted) {
          console.warn('Palette extraction failed, using fallback:', err);
          const fallback = ColorPaletteService.generateFallbackPalette(imageUrl, colorCount);
          setDominantColors(fallback);
          setSelectedBaseIndex(0);
          setIsExtracting(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, imageUrl, colorCount]);

  if (!isOpen) return null;

  const baseColor = dominantColors[selectedBaseIndex] || dominantColors[0];
  const harmonyGroups: ColorHarmonyGroup[] = baseColor
    ? ColorPaletteService.generateHarmonies(baseColor, dominantColors)
    : [];

  const currentGroup = harmonyGroups.find((g) => g.type === activeTab) || harmonyGroups[0];
  const activeColors = currentGroup?.colors || dominantColors;

  const generatedPrompt = ColorPaletteService.formatPalettePrompt(
    activeColors,
    activeTab,
    originalPrompt
  );

  const handleCopyHex = async (hex: string) => {
    try {
      await navigator.clipboard.writeText(hex);
      setCopiedHex(hex);
      setTimeout(() => setCopiedHex(null), 1800);
      toast(`📋 已复制色值代码: ${hex}`, 'success');
    } catch {
      toast('复制失败', 'error');
    }
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(generatedPrompt);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2000);
      toast('📋 已复制带有色彩和弦约束的提示词！', 'success');
    } catch {
      toast('复制失败', 'error');
    }
  };

  const handleCreateStickyNote = () => {
    const noteId = createPaletteStickyNote(
      sourceNodeId,
      activeColors,
      `🎨 ${currentGroup?.title || '色板'}: ${nodeTitle.slice(0, 12)}`
    );
    if (noteId) {
      toast('📝 已在画布中生成色彩标尺便签节点！', 'success');
      onClose();
    }
  };

  const handleEvolve = () => {
    const childId = evolveWithPalette(sourceNodeId, activeColors, originalPrompt);
    if (childId) {
      toast('🚀 已从源图拉出色调一致演化子节点并注入色彩和弦！', 'success');
      onClose();
    }
  };

  const handleImageError = async () => {
    const recovered = await ImageCacheService.recoverImage(imageUrl, originalPrompt);
    setDisplayImageUrl(recovered);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xl flex items-center justify-center p-4 select-none animate-in fade-in-0 duration-150 text-xs">
      <div className="w-full max-w-4xl max-h-[90vh] rounded-3xl bg-[#090c13]/98 border border-white/15 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-white/[0.02]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-white/10 text-white border border-white/20 shadow-sm">
              <Palette className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-semibold text-sm text-slate-100 flex items-center gap-2">
                <span>视觉调色板与色彩和弦</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-white border border-white/10 font-mono">
                  Color Harmony Studio
                </span>
              </h3>
              <p className="text-[11px] text-slate-400">
                从画面智能量化提取主导基色，推导色彩和弦并一键注入画布生图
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

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-12 gap-6 min-h-0">
          {/* Left Column: Source Image & Palette Ribbon (5 cols) */}
          <div className="md:col-span-5 space-y-4 flex flex-col">
            {/* Image Preview Container */}
            <div className="relative rounded-2xl overflow-hidden border border-white/10 shadow-xl bg-black/60 flex items-center justify-center min-h-[220px]">
              <CanvasImage
                src={displayImageUrl}
                alt={nodeTitle}
                className="max-h-[240px] w-full object-contain"
                onError={handleImageError}
              />
              <div className="absolute top-2 left-2 px-2.5 py-1 rounded-lg bg-black/80 backdrop-blur-md text-[10px] text-slate-200 border border-white/15 truncate max-w-[200px]">
                {nodeTitle}
              </div>
            </div>

            {/* Dominant Color Ribbon */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-slate-300">
                <span className="font-medium">色彩能量分布条 (Spectrum Ribbon)</span>
                <span className="text-slate-500 font-mono">{dominantColors.length} 阶色谱</span>
              </div>
              <div className="h-6 rounded-xl overflow-hidden flex shadow-inner border border-white/15 gap-0.5 bg-black/40 p-0.5">
                {dominantColors.map((color, idx) => (
                  <div
                    key={idx}
                    onClick={() => setSelectedBaseIndex(idx)}
                    style={{
                      backgroundColor: color.hex,
                      flex: Math.max(1, color.percentage),
                    }}
                    className={`h-full rounded-lg cursor-pointer transition-transform hover:scale-105 relative group ${
                      selectedBaseIndex === idx ? 'ring-2 ring-white z-10 scale-105 shadow-md' : 'opacity-90 hover:opacity-100'
                    }`}
                    title={`${color.name} (${color.hex}): ${color.percentage}% - 点击设为基调色`}
                  />
                ))}
              </div>
            </div>

            {/* Extraction Controls */}
            <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-slate-300 font-medium text-[11px] flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-white" />
                  <span>采样色彩深度</span>
                </span>
                <span className="font-mono text-white text-xs font-semibold">
                  {colorCount} 色
                </span>
              </div>
              <input
                type="range"
                min={4}
                max={8}
                step={1}
                value={colorCount}
                onChange={(e) => setColorCount(Number(e.target.value))}
                className="w-full accent-white cursor-pointer h-1.5 bg-slate-800 rounded-lg appearance-none"
              />

              <div className="pt-1 flex items-center justify-between text-[11px] text-slate-400">
                <span>当前和弦基调色：</span>
                {baseColor && (
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-3 h-3 rounded-full border border-white/30 shadow-sm"
                      style={{ backgroundColor: baseColor.hex }}
                    />
                    <span className="font-medium text-slate-200">{baseColor.name}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Column: Harmony Tabs & Interactive Cards (7 cols) */}
          <div className="md:col-span-7 flex flex-col space-y-4">
            {/* Harmony Tabs */}
            <div className="flex items-center gap-1.5 bg-black/40 p-1.5 rounded-2xl border border-white/10 overflow-x-auto">
              {harmonyGroups.map((g) => (
                <button
                  key={g.type}
                  onClick={() => setActiveTab(g.type)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-all ${
                    activeTab === g.type
                      ? 'bg-white text-black font-semibold shadow-md'
                      : 'text-slate-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <span>{g.title}</span>
                </button>
              ))}
            </div>

            {/* Harmony Description Banner */}
            {currentGroup && (
              <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10 text-[11px] text-slate-300 leading-relaxed">
                <span className="font-semibold text-white mr-1.5">[{currentGroup.title}]</span>
                {currentGroup.description}
              </div>
            )}

            {/* Color Cards Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 flex-1 min-h-0 overflow-y-auto pr-1">
              {activeColors.map((color, idx) => (
                <div
                  key={idx}
                  onClick={() => handleCopyHex(color.hex)}
                  className="rounded-2xl border border-white/10 bg-[#0d1017] overflow-hidden shadow-lg hover:border-white/40 transition-all cursor-pointer group flex flex-col"
                >
                  {/* Swatch Header */}
                  <div
                    style={{ backgroundColor: color.hex }}
                    className="h-14 w-full flex items-center justify-center relative transition-transform group-hover:scale-[1.02]"
                  >
                    <div
                      className={`text-[10px] font-mono px-2 py-0.5 rounded-full backdrop-blur-md opacity-0 group-hover:opacity-100 transition-opacity ${
                        color.isDark ? 'bg-white/20 text-white' : 'bg-black/40 text-white'
                      }`}
                    >
                      {copiedHex === color.hex ? '✓ 已复制' : '点击复制'}
                    </div>
                  </div>

                  {/* Swatch Info */}
                  <div className="p-2.5 space-y-1 bg-white/[0.02] border-t border-white/5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-100 text-xs truncate">
                        {color.name}
                      </span>
                      {color.percentage > 0 && (
                        <span className="text-[10px] font-mono text-slate-400">
                          {color.percentage}%
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono font-bold text-white">
                      <span>{color.hex}</span>
                      <Copy className="w-3 h-3 text-slate-400 group-hover:text-white" />
                    </div>
                    <div className="text-[9px] text-slate-500 font-mono">
                      RGB({color.rgb.r}, {color.rgb.g}, {color.rgb.b})
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Prompt Preview Box */}
            <div className="space-y-1.5">
              <div className="text-[11px] text-slate-400 font-medium flex items-center justify-between">
                <span>建议生图调色控制词 (Prompt Spec)：</span>
                <span className="text-[10px] text-slate-400 font-mono">自动注入色系与 Hex 码</span>
              </div>
              <p className="text-[11px] text-slate-200 font-mono leading-relaxed bg-black/40 p-2.5 rounded-xl border border-white/10 break-words select-text select-all">
                {generatedPrompt}
              </p>
            </div>
          </div>
        </div>

        {/* Footer Toolbar */}
        <div className="px-6 py-3.5 border-t border-white/10 bg-white/[0.02] flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleCopyPrompt}
            className="flex items-center gap-1.5 py-2 px-3.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white font-medium text-xs border border-white/10 transition-all active:scale-95"
          >
            {copiedPrompt ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedPrompt ? '已复制提示词' : '复制调色词条'}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCreateStickyNote}
              className="flex items-center gap-1.5 py-2 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs border border-white/15 transition-all active:scale-95 shadow-sm"
            >
              <StickyNote className="w-3.5 h-3.5 text-neutral-300" />
              <span>生成色彩标尺便签</span>
            </button>

            <button
              type="button"
              onClick={handleEvolve}
              className="flex items-center gap-1.5 py-2 px-4 rounded-xl bg-white hover:bg-neutral-200 text-black font-semibold text-xs shadow-sm transition-all active:scale-95"
            >
              <ArrowUpRight className="w-4 h-4" />
              <span>用此色板衍生生图</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
