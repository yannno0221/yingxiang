import React, { useState } from 'react';
import { useReactFlow } from '@xyflow/react';
import {
  FolderOpen,
  GitBranch,
  MessageSquare,
  Copy,
  Check,
  Paintbrush,
  SlidersHorizontal,
  Maximize2,
  Palette,
} from 'lucide-react';
import { useCanvasStore } from '../../store/canvasStore';
import { useAgentStore } from '../../store/agentStore';
import { useToast } from '../common/Toast';
import { ImageProcessor } from '../../services/imageProcessor';
import { CompareModal } from './CompareModal';
import { ColorPaletteModal } from './ColorPaletteModal';

export const ContextToolbar: React.FC = () => {
  const selectedNodeId = useCanvasStore((s) => s.selectedNodeId);
  const selectedNodeIds = useCanvasStore((s) => s.selectedNodeIds);
  const nodes = useCanvasStore((s) => s.nodes);
  const evolveFromNode = useCanvasStore((s) => s.evolveFromNode);
  const outpaintFromNode = useCanvasStore((s) => s.outpaintFromNode);
  const revealInExplorer = useCanvasStore((s) => s.revealInExplorer);
  const startNodeAnnotation = useCanvasStore((s) => s.startNodeAnnotation);
  const cancelNodeAnnotation = useCanvasStore((s) => s.cancelNodeAnnotation);
  const activeAnnotationNodeId = useCanvasStore((s) => s.activeAnnotationNodeId);
  const setPendingImage = useAgentStore((s) => s.setPendingImage);
  const flow = useReactFlow();
  const { toast } = useToast();

  const [hasCopied, setHasCopied] = useState(false);
  const [showCompare, setShowCompare] = useState(false);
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

  const handleOutpaint = () => {
    const childId = outpaintFromNode(selectedNode.id);
    if (childId) {
      toast('↔️ 已延伸扩图节点，可配置扩图方向与比例', 'success');
    }
  };

  const handleEvolve = () => {
    const childId = evolveFromNode(selectedNode.id);
    if (childId) {
      toast('🌿 已从当前图拉出演化子分支！', 'success');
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
        className="z-50 pointer-events-auto flex items-center gap-1 p-1.5 rounded-xl bg-neutral-950/95 backdrop-blur-xl border border-white/20 shadow-2xl shadow-black/90 animate-in fade-in zoom-in-95 duration-150 text-xs font-sans text-neutral-200 select-none"
      >
        {/* ↔️ 画幅外扩 (Outpaint) - 首要高能操作 */}
        <button
          onClick={handleOutpaint}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-black hover:bg-neutral-200 active:scale-[0.97] font-semibold transition-all shadow-sm group"
          title="向右延伸生成扩图节点，可自定延展方向与画幅尺寸"
        >
          <Maximize2 className="w-3.5 h-3.5 text-black group-hover:scale-110 transition-transform" />
          <span>扩图</span>
        </button>

        <div className="w-[1px] h-4 bg-white/15 mx-0.5" />

        {/* 区域标注 */}
        <button
          onClick={() => {
            if (activeAnnotationNodeId === selectedNode.id) {
              cancelNodeAnnotation();
              return;
            }
            const ok = startNodeAnnotation(selectedNode.id);
            if (ok) toast('直接在节点图片上涂画需要修改的区域', 'info');
          }}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg active:scale-[0.97] transition-all group ${activeAnnotationNodeId === selectedNode.id ? 'bg-white text-black' : 'hover:bg-white/10 text-neutral-300 hover:text-white'}`}
          title="在所选节点中直接标注要修改的区域；确认后只建立节点，不自动生成"
        >
          <Paintbrush className={`w-3.5 h-3.5 ${activeAnnotationNodeId === selectedNode.id ? 'text-black' : 'text-neutral-400 group-hover:text-white'}`} />
          <span>{activeAnnotationNodeId === selectedNode.id ? '退出标注' : '标注'}</span>
        </button>

        {/* 🌿 拉出演化节点 */}
        <button
          onClick={handleEvolve}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-white/10 text-neutral-300 hover:text-white active:scale-[0.97] transition-all group"
          title="以此图为基础拉出图生图分支"
        >
          <GitBranch className="w-3.5 h-3.5 text-neutral-400 group-hover:text-white transition-colors" />
          <span>衍生</span>
        </button>

        {/* 🎨 提取色板 (Color Palette) */}
        <button
          onClick={() => setShowPalette(true)}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-white/10 text-neutral-300 hover:text-white active:scale-[0.97] transition-all group"
          title="提取画面主导色板与色彩和弦"
        >
          <Palette className="w-3.5 h-3.5 text-neutral-400 group-hover:text-white transition-colors" />
          <span>色板</span>
        </button>

        {compareSourceUrl && (
          <button
            onClick={() => setShowCompare(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-white/10 text-neutral-300 hover:text-white active:scale-[0.97] transition-all group"
            title="演化前后效果对比滑块"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-neutral-400 group-hover:text-white transition-colors" />
            <span>对比</span>
          </button>
        )}

        <div className="w-[1px] h-4 bg-white/15 mx-0.5" />

        {/* 📂 在文件夹中定位 */}
        <button
          onClick={handleRevealExplorer}
          className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg hover:bg-white/10 text-neutral-300 hover:text-white active:scale-[0.97] transition-all group"
          title="在物理磁盘资源管理器中定位高亮选中"
        >
          <FolderOpen className="w-3.5 h-3.5 text-neutral-400 group-hover:text-white transition-colors" />
          <span>定位</span>
        </button>

        {/* 💬 发送给 Agent */}
        <button
          onClick={handleSendToAgent}
          className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg hover:bg-white/10 text-neutral-300 hover:text-white active:scale-[0.97] transition-all group"
          title="发送至右侧 Agent 进行画风分析与提示词反推"
        >
          <MessageSquare className="w-3.5 h-3.5 text-neutral-400 group-hover:text-white transition-colors" />
          <span>Agent</span>
        </button>

        {/* 📋 复制/保存 */}
        <button
          onClick={handleCopyOrDownload}
          className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg hover:bg-white/10 text-neutral-300 hover:text-white active:scale-[0.97] transition-all group"
          title="复制到剪贴板或另存为"
        >
          {hasCopied ? (
            <Check className="w-3.5 h-3.5 text-white" />
          ) : (
            <Copy className="w-3.5 h-3.5 text-neutral-400 group-hover:text-white transition-colors" />
          )}
          <span>{hasCopied ? '已复制' : '保存'}</span>
        </button>
      </div>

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
