import React, { useLayoutEffect, useRef, useState } from 'react';
import { useReactFlow, useViewport } from '@xyflow/react';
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
import { useShallow } from 'zustand/react/shallow';
import { useAgentStore } from '../../store/agentStore';
import { useToast } from '../common/Toast';
import { ImageProcessor } from '../../services/imageProcessor';
import { CompareModal } from './CompareModal';
import { ColorPaletteModal } from './ColorPaletteModal';
import { clampToolbarPosition } from './toolbarPosition';

const ContextToolbarComponent: React.FC = () => {
  const selectedNodeIds = useCanvasStore((s) => s.selectedNodeIds);
  const isNodeDragging = useCanvasStore((s) => s.isNodeDragging);
  const selectedContext = useCanvasStore(useShallow((s) => {
    const selected = s.nodes.find((node) => node.id === s.selectedNodeId) || null;
    const connectedEdge = selected ? s.edges.find((edge) => edge.target === selected.id) : null;
    const parentId = selected?.data?.parentId || connectedEdge?.source;
    const parent = parentId ? s.nodes.find((node) => node.id === parentId) || null : null;
    return [selected, parent] as const;
  }));
  const [selectedNode, parentNode] = selectedContext;
  const evolveFromNode = useCanvasStore((s) => s.evolveFromNode);
  const outpaintFromNode = useCanvasStore((s) => s.outpaintFromNode);
  const createCompareNode = useCanvasStore((s) => s.createCompareNode);
  const revealInExplorer = useCanvasStore((s) => s.revealInExplorer);
  const startNodeAnnotation = useCanvasStore((s) => s.startNodeAnnotation);
  const cancelNodeAnnotation = useCanvasStore((s) => s.cancelNodeAnnotation);
  const activeAnnotationNodeId = useCanvasStore((s) => s.activeAnnotationNodeId);
  const setPendingImage = useAgentStore((s) => s.setPendingImage);
  const flow = useReactFlow();
  const canvasViewport = useViewport();
  const { toast } = useToast();

  const [hasCopied, setHasCopied] = useState(false);
  const [showCompare, setShowCompare] = useState(false);
  const [showPalette, setShowPalette] = useState(false);
  // 工具栏实际尺寸：用于把浮层夹在视口内，避免靠近右/上边缘时被压缩或越界
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [toolbarSize, setToolbarSize] = useState({ width: 0, height: 0 });

  useLayoutEffect(() => {
    const element = toolbarRef.current;
    if (!element) {
      setToolbarSize((current) => (current.width === 0 && current.height === 0 ? current : { width: 0, height: 0 }));
      return;
    }
    const measure = () => {
      const next = { width: element.offsetWidth, height: element.offsetHeight };
      setToolbarSize((current) => (current.width === next.width && current.height === next.height ? current : next));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [selectedNode?.id, activeAnnotationNodeId, hasCopied, isNodeDragging, canvasViewport.x, canvasViewport.y, canvasViewport.zoom]);

  // 拖拽节点或框选多节点时不展示单节点浮动功能框，仅在点击单节点时展示
  if (isNodeDragging || selectedNode?.dragging || selectedNodeIds.length > 1) {
    return null;
  }

  if (!selectedNode || !selectedNode.data?.resultImageUrl) {
    return null;
  }

  // Find upstream reference image for diff comparison
  const compareSourceUrl = selectedNode.data.originalImageUrl || selectedNode.data?.params?.sourceImageUrl;

  // 优先读取真实 DOM 节点矩形，保证缩放/自适应宽度后中心点与顶部距离精确（像素级 -12px）
  const domNode = typeof document !== 'undefined'
    ? document.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS?.escape ? CSS.escape(selectedNode.id) : selectedNode.id}"]`)
    : null;
  const domRect = domNode?.getBoundingClientRect();
  const screenPos = domRect && domRect.width > 0 && domRect.height > 0
    ? { x: domRect.left + domRect.width / 2, y: domRect.top - 12 }
    : (() => {
        const pt = flow.flowToScreenPosition({
          x: selectedNode.position.x + (selectedNode.data.width || 420) / 2,
          y: selectedNode.position.y,
        });
        return { x: pt.x, y: pt.y - 12 };
      })();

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
      setPendingImage(selectedNode.data.resultImageUrl, selectedNode.data.title || '画布参考图');
      toast('💬 已将图片载入 Agent 侧边栏，快向助手提问吧', 'info');
    }
  };

  const handleCopyOrDownload = async () => {    if (!selectedNode.data.resultImageUrl) return;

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

  // 浮层用 translate(-50%, -100%) 对齐节点顶部中心，必须夹在视口内：
  // 否则节点靠近右侧时光标位置换算出的 left 会把可用宽度压到几像素，
  // 按钮文字被逐字换行（历史上就是这里导致「扩图/标注」竖排错乱）。
  const viewport = {
    width: typeof window !== 'undefined' ? window.innerWidth : 1440,
    height: typeof window !== 'undefined' ? window.innerHeight : 900,
  };
  const { x: toolbarLeft, y: clampedY } = clampToolbarPosition(screenPos, toolbarSize, viewport);
  const toolbarTop = toolbarSize.height > 0
    ? Math.max(clampedY, Math.min(toolbarSize.height + 52, viewport.height - 12))
    : clampedY;

  return (
    <>
      <div
        ref={toolbarRef}
        data-testid="context-toolbar"
        style={{
          position: 'fixed',
          left: `${toolbarLeft}px`,
          top: `${toolbarTop}px`,
          transform: 'translate(-50%, -100%)',
        }}
        className="z-50 pointer-events-auto flex w-max max-w-[calc(100vw-24px)] flex-wrap items-center justify-center gap-1 p-1.5 rounded-xl studio-node-toolbar animate-in fade-in zoom-in-95 duration-150 text-[13px] font-normal font-sans select-none"
      >
        {/* ↔️ 画幅外扩 (Outpaint)：与其余操作统一按钮风格，无独立气泡或分隔线 */}
        <button
          onClick={handleOutpaint}
          className="inline-flex h-7 items-center gap-1.5 px-2.5 rounded-lg studio-toolbar-button group leading-none"
          title="向右延伸生成扩图节点，可自定延展方向与画幅尺寸"
        >
          <Maximize2 className="w-3.5 h-3.5 text-[var(--color-muted)] group-hover:text-[var(--color-ink)] transition-colors" />
          <span>扩图</span>
        </button>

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
          className={`inline-flex h-7 items-center gap-1.5 px-2.5 rounded-lg active:scale-[0.97] transition-colors group leading-none ${activeAnnotationNodeId === selectedNode.id ? 'studio-toolbar-button--active' : 'studio-toolbar-button'}`}
          title="在所选节点中直接标注要修改的区域；确认后只建立节点，不自动生成"
        >
          <Paintbrush className={`w-3.5 h-3.5 ${activeAnnotationNodeId === selectedNode.id ? 'text-[var(--color-accent-ink)]' : 'text-[var(--color-muted)] group-hover:text-[var(--color-ink)]'}`} />
          <span>{activeAnnotationNodeId === selectedNode.id ? '退出标注' : '标注'}</span>
        </button>

        {/* 🌿 拉出演化节点 */}
        <button
          onClick={handleEvolve}
          className="inline-flex h-7 items-center gap-1.5 px-2.5 rounded-lg studio-toolbar-button group leading-none"
          title="以此图为基础拉出图生图分支"
        >
          <GitBranch className="w-3.5 h-3.5 text-[var(--color-muted)] group-hover:text-[var(--color-ink)] transition-colors" />
          <span>衍生</span>
        </button>

        {/* 🎨 提取色板 (Color Palette) */}
        <button
          onClick={() => setShowPalette(true)}
          className="inline-flex h-7 items-center gap-1.5 px-2.5 rounded-lg studio-toolbar-button group leading-none"
          title="提取画面主导色板与色彩和弦"
        >
          <Palette className="w-3.5 h-3.5 text-neutral-400 group-hover:text-white transition-colors" />
          <span>色板</span>
        </button>

        {compareSourceUrl && (
          <button
            onClick={() => {
              if (parentNode && parentNode.id !== selectedNode.id && (parentNode.data?.resultImageUrl || parentNode.data?.sketchDataUrl)) {
                const compareId = createCompareNode(parentNode.id, selectedNode.id);
                if (compareId) toast('已拉出图像对比节点（支持卷帘门 / 不透明度对比）', 'success');
                return;
              }
              setShowCompare(true);
            }}
            className="inline-flex h-7 items-center gap-1.5 px-2.5 rounded-lg studio-toolbar-button group leading-none"
            title="拉出对比节点（卷帘门 / 不透明度切换）"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-neutral-400 group-hover:text-white transition-colors" />
            <span>对比</span>
          </button>
        )}

        <div className="w-px h-4 studio-divider mx-0.5" />

        {/* 📂 在文件夹中定位 */}
        <button
          onClick={handleRevealExplorer}
          className="inline-flex h-7 items-center gap-1.5 px-2.5 rounded-lg studio-toolbar-button group leading-none"
          title="在物理磁盘资源管理器中定位高亮选中"
        >
          <FolderOpen className="w-3.5 h-3.5 text-neutral-400 group-hover:text-white transition-colors" />
          <span>定位</span>
        </button>

        {/* 💬 发送给 Agent */}
        <button
          onClick={handleSendToAgent}
          className="inline-flex h-7 items-center gap-1.5 px-2.5 rounded-lg studio-toolbar-button group leading-none"
          title="发送至右侧 Agent 进行画风分析与提示词反推"
        >
          <MessageSquare className="w-3.5 h-3.5 text-neutral-400 group-hover:text-white transition-colors" />
          <span>Agent</span>
        </button>

        {/* 📋 复制图片 */}
        <button
          onClick={handleCopyOrDownload}
          className="inline-flex h-7 items-center gap-1.5 px-2.5 rounded-lg studio-toolbar-button group leading-none"
          title="复制到剪贴板或另存为"
        >
          {hasCopied ? (
            <Check className="w-3.5 h-3.5 text-[var(--color-accent-ink)]" />
          ) : (
            <Copy className="w-3.5 h-3.5 text-neutral-400 group-hover:text-white transition-colors" />
          )}
          <span>{hasCopied ? '已复制' : '复制'}</span>
        </button>
      </div>

      {/* Before / After Diff Comparison Modal */}
      {compareSourceUrl && (
        <CompareModal
          isOpen={showCompare}
          onClose={() => setShowCompare(false)}
          nodeA={parentNode as any}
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

export const ContextToolbar = React.memo(ContextToolbarComponent);
