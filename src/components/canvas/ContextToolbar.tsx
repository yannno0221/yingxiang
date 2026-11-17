import React, { useState } from 'react';
import { useReactFlow } from '@xyflow/react';
import {
  FolderOpen,
  Sparkles,
  GitBranch,
  MessageSquare,
  Copy,
  Download,
  Loader2,
  Check,
  Paintbrush,
  SlidersHorizontal,
  ZoomIn,
  Film,
  Palette,
} from 'lucide-react';
import { useCanvasStore } from '../../store/canvasStore';
import { useAgentStore } from '../../store/agentStore';
import { useToast } from '../common/Toast';
import { ImageProcessor } from '../../services/imageProcessor';
import { InpaintModal } from './InpaintModal';
import { CompareModal } from './CompareModal';
import { MotionModal } from './MotionModal';
import { ColorPaletteModal } from './ColorPaletteModal';

export const ContextToolbar: React.FC = () => {
  const selectedNodeId = useCanvasStore((s) => s.selectedNodeId);
  const selectedNodeIds = useCanvasStore((s) => s.selectedNodeIds);
  const nodes = useCanvasStore((s) => s.nodes);
  const evolveFromNode = useCanvasStore((s) => s.evolveFromNode);
  const performCutout = useCanvasStore((s) => s.performCutout);
  const triggerUpscale = useCanvasStore((s) => s.triggerUpscale);
  const revealInExplorer = useCanvasStore((s) => s.revealInExplorer);
  const setPendingImage = useAgentStore((s) => s.setPendingImage);
  const flow = useReactFlow();
  const { toast } = useToast();

  const [isProcessingCutout, setIsProcessingCutout] = useState(false);
  const [isUpscaling, setIsUpscaling] = useState(false);
  const [hasCopied, setHasCopied] = useState(false);
  const [showInpaint, setShowInpaint] = useState(false);
  const [showCompare, setShowCompare] = useState(false);
  const [showMotion, setShowMotion] = useState(false);
  const [showPalette, setShowPalette] = useState(false);

  // If multiple nodes are selected, let BatchActionBar handle the UI instead
  if (selectedNodeIds.length > 1) {
    return null;
  }

  const selectedNode = selectedNodeId ? nodes.find((n) => n.id === selectedNodeId) : null;

  if (!selectedNode || !selectedNode.data?.resultImageUrl) {
    return null;
  }

  // Find upstream reference image for diff comparison
  const compareSourceUrl = selectedNode.data.originalImageUrl || selectedNode.data?.params?.sourceImageUrl;

  // Convert node canvas position to screen viewport coordinates
  const screenPos = flow.flowToScreenPosition({
    x: selectedNode.position.x + (selectedNode.data.width || 420) / 2,
    y: selectedNode.position.y - 12,
  });

  const handleRevealExplorer = async () => {
    const res = await revealInExplorer(selectedNode.id);
    toast(res.message, res.success ? 'success' : 'error');
  };

  const handleCutout = async () => {
    setIsProcessingCutout(true);
    toast('正在智能计算边缘并剔除背景色...', 'info');
    const res = await performCutout(selectedNode.id);
    setIsProcessingCutout(false);
    toast(res.message, res.success ? 'success' : 'error');
  };

  const handleEvolve = () => {
    const childId = evolveFromNode(selectedNode.id);
    if (childId) {
      toast('🌿 已从当前图拉出演化子分支！', 'success');
    }
  };

  const handleUpscale = async (scale: 2 | 4) => {
    setIsUpscaling(true);
    toast(`🔍 正在进行 ${scale}x 超分辨率高清放大...`, 'info');
    const childId = await triggerUpscale(selectedNode.id, scale);
    setIsUpscaling(false);
    if (childId) {
      toast(`🎉 ${scale}x 超清放大已完成并生成演化节点！`, 'success');
    }
  };

  const handleSendToAgent = () => {
    if (selectedNode.data.resultImageUrl) {
      setPendingImage(selectedNode.data.resultImageUrl);
      toast('💬 已将图片载入 Agent 侧边栏，快向助手提问吧', 'info');
    }
  };

  const handleCopyOrDownload = async () => {
    if (!selectedNode.data.resultImageUrl) return;

    const ok = await ImageProcessor.copyImageToClipboard(selectedNode.data.resultImageUrl);
    if (ok) {
      setHasCopied(true);
      setTimeout(() => setHasCopied(false), 2000);
      toast('📋 图像已复制到剪贴板！', 'success');
    } else {
      // Fallback to download
      ImageProcessor.download(selectedNode.data.resultImageUrl, `ai-render-${selectedNode.id}.png`);
      toast('已下载图片到本地', 'info');
    }
  };

  return (
    <>
      <div
        style={{
          position: 'fixed',
          left: `${screenPos.x}px`,
          top: `${screenPos.y}px`,
          transform: 'translate(-50%, -100%)',
        }}
        className="z-50 pointer-events-auto flex items-center gap-1 p-1.5 rounded-2xl bg-slate-900/90 backdrop-blur-2xl border border-white/20 shadow-2xl shadow-black/80 animate-fade-in text-xs"
      >
        {/* 🖌️ 局部重绘 */}
        <button
          onClick={() => setShowInpaint(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl hover:bg-white/10 text-slate-200 transition-colors group"
          title="涂抹蒙版并针对局部进行重绘"
        >
          <Paintbrush className="w-4 h-4 text-neutral-300 group-hover:text-white group-hover:scale-110 transition-transform" />
          <span className="font-medium">局部重绘</span>
        </button>

        <div className="w-[1px] h-4 bg-white/10 my-auto" />

        {/* 🌿 拉出演化节点 */}
        <button
          onClick={handleEvolve}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl hover:bg-white/10 text-slate-200 transition-colors group"
          title="以此图为基础拉出图生图分支"
        >
          <GitBranch className="w-4 h-4 text-neutral-300 group-hover:text-white group-hover:scale-110 transition-transform" />
          <span className="font-medium">拉出演化节点</span>
        </button>

        <div className="w-[1px] h-4 bg-white/10 my-auto" />

        {/* 🔍 超清放大 (2x / 4x) */}
        <div className="relative group/upscale">
          <button
            onClick={() => handleUpscale(2)}
            disabled={isUpscaling}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl hover:bg-white/10 text-slate-200 transition-colors group disabled:opacity-50"
            title="2x/4x 超分辨率细节增强放大"
          >
            {isUpscaling ? (
              <Loader2 className="w-4 h-4 text-neutral-300 animate-spin" />
            ) : (
              <ZoomIn className="w-4 h-4 text-neutral-300 group-hover:text-white group-hover:scale-110 transition-transform" />
            )}
            <span className="font-medium">超清放大</span>
          </button>

          <div className="hidden group-hover/upscale:flex absolute bottom-full left-0 mb-1.5 bg-slate-900 border border-white/15 rounded-xl p-1 shadow-2xl flex-col gap-0.5 min-w-[100px] z-50">
            <button
              onClick={() => handleUpscale(2)}
              className="px-2.5 py-1 text-left rounded-lg hover:bg-white/10 text-xs text-slate-300 hover:text-white"
            >
              2x 细节放大
            </button>
            <button
              onClick={() => handleUpscale(4)}
              className="px-2.5 py-1 text-left rounded-lg hover:bg-white/10 text-xs text-slate-300 hover:text-white"
            >
              4x 极致超清
            </button>
          </div>
        </div>

        <div className="w-[1px] h-4 bg-white/10 my-auto" />

        {/* ✨ 一键抠图/透明 */}
        <button
          onClick={handleCutout}
          disabled={isProcessingCutout}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl hover:bg-white/10 text-slate-200 transition-colors disabled:opacity-50 group"
          title="智能消除背景并保留透明通道"
        >
          {isProcessingCutout ? (
            <Loader2 className="w-4 h-4 text-neutral-300 animate-spin" />
          ) : (
            <Sparkles className="w-4 h-4 text-neutral-300 group-hover:text-white group-hover:scale-110 transition-transform" />
          )}
          <span className="font-medium">一键抠图</span>
        </button>

        <div className="w-[1px] h-4 bg-white/10 my-auto" />

        {/* 🎨 提取色板 (Color Palette) */}
        <button
          onClick={() => setShowPalette(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl hover:bg-white/10 text-slate-200 transition-colors group"
          title="提取画面主导色板与色彩和弦"
        >
          <Palette className="w-4 h-4 text-neutral-300 group-hover:text-white group-hover:scale-110 transition-transform" />
          <span className="font-medium">色板</span>
        </button>

        <div className="w-[1px] h-4 bg-white/10 my-auto" />

        {/* 🎬 运镜视频 (Image-to-Video) */}
        <button
          onClick={() => setShowMotion(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl hover:bg-white/10 text-slate-200 transition-colors group"
          title="生成动态运镜视频 (Image-to-Video)"
        >
          <Film className="w-4 h-4 text-neutral-300 group-hover:text-white group-hover:scale-110 transition-transform" />
          <span className="font-medium">运镜视频</span>
        </button>

        {compareSourceUrl && (
          <>
            <div className="w-[1px] h-4 bg-white/10 my-auto" />
            <button
              onClick={() => setShowCompare(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl hover:bg-white/10 text-slate-200 transition-colors group"
              title="演化前后效果对比滑块"
            >
              <SlidersHorizontal className="w-4 h-4 text-neutral-300 group-hover:text-white group-hover:scale-110 transition-transform" />
              <span className="font-medium">对比</span>
            </button>
          </>
        )}

        <div className="w-[1px] h-4 bg-white/10 my-auto" />

        {/* 📂 在文件夹中显示 */}
        <button
          onClick={handleRevealExplorer}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl hover:bg-white/10 text-slate-200 transition-colors group"
          title="在资源管理器中定位"
        >
          <FolderOpen className="w-4 h-4 text-slate-300 group-hover:scale-110 transition-transform" />
          <span className="font-medium">定位</span>
        </button>

        <div className="w-[1px] h-4 bg-white/10 my-auto" />

        {/* 💬 发送给 Agent */}
        <button
          onClick={handleSendToAgent}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl hover:bg-white/10 text-slate-200 transition-colors group"
          title="发送至右侧 Agent 进行画风分析与提示词反推"
        >
          <MessageSquare className="w-4 h-4 text-neutral-300 group-hover:text-white group-hover:scale-110 transition-transform" />
          <span className="font-medium">Agent</span>
        </button>

        <div className="w-[1px] h-4 bg-white/10 my-auto" />

        {/* 📋 复制/下载 */}
        <button
          onClick={handleCopyOrDownload}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl hover:bg-white/10 text-slate-200 transition-colors group"
          title="复制到剪贴板或另存为"
        >
          {hasCopied ? (
            <Check className="w-4 h-4 text-emerald-400" />
          ) : (
            <Copy className="w-4 h-4 text-slate-300 group-hover:scale-110 transition-transform" />
          )}
          <span className="font-medium">{hasCopied ? '已复制' : '保存'}</span>
        </button>
      </div>

      {/* Inpaint Mask Editor Modal */}
      <InpaintModal
        isOpen={showInpaint}
        onClose={() => setShowInpaint(false)}
        nodeId={selectedNode.id}
        imageUrl={selectedNode.data.resultImageUrl}
        originalPrompt={selectedNode.data.params.prompt}
      />

      {/* Before / After Diff Comparison Modal */}
      {compareSourceUrl && (
        <CompareModal
          isOpen={showCompare}
          onClose={() => setShowCompare(false)}
          nodeA={(selectedNode.data.parentId ? nodes.find((n) => n.id === selectedNode.data.parentId) : null) as any}
          nodeB={selectedNode as any}
          beforeUrl={compareSourceUrl}
          afterUrl={selectedNode.data.resultImageUrl}
          titleBefore={selectedNode.data.originalImageUrl ? '去除背景前' : '上游演化源图'}
          titleAfter={selectedNode.data.originalImageUrl ? '透明通道处理后' : selectedNode.data.title}
        />
      )}

      {/* Motion Video Generation Modal */}
      <MotionModal
        isOpen={showMotion}
        onClose={() => setShowMotion(false)}
        nodeId={selectedNode.id}
        sourceImageUrl={selectedNode.data.resultImageUrl}
        currentPrompt={selectedNode.data.params?.prompt}
      />

      {/* Color Palette & Harmony Modal */}
      <ColorPaletteModal
        isOpen={showPalette}
        onClose={() => setShowPalette(false)}
        sourceNodeId={selectedNode.id}
        imageUrl={selectedNode.data.resultImageUrl}
        nodeTitle={selectedNode.data.title}
        originalPrompt={selectedNode.data.params?.prompt}
      />
    </>
  );
};
