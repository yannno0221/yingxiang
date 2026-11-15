import React, { useEffect, useRef, useState } from 'react';
import { useReactFlow } from '@xyflow/react';
import {
  Plus,
  Copy,
  CopyPlus,
  GitBranch,
  Sparkles,
  FolderOpen,
  MessageSquare,
  Trash2,
  Maximize2,
  LayoutGrid,
  RefreshCw,
  ClipboardPaste,
  ZoomIn,
  Undo2,
  Redo2,
  FolderPlus,
  Ungroup,
  ChevronDown,
  ChevronRight,
  Play,
  Download,
  StickyNote,
  Paintbrush,
  Palette,
  SlidersHorizontal,
  Archive,
  Zap,
} from 'lucide-react';
import { useCanvasStore } from '../../store/canvasStore';
import { useAgentStore } from '../../store/agentStore';
import { useToast } from '../common/Toast';
import { ColorPaletteModal } from './ColorPaletteModal';
import { CompareModal } from './CompareModal';

export interface ContextMenuProps {
  x: number;
  y: number;
  canvasX: number;
  canvasY: number;
  targetNodeId: string | null;
  onClose: () => void;
}

export const CanvasContextMenu: React.FC<ContextMenuProps> = ({
  x,
  y,
  canvasX,
  canvasY,
  targetNodeId,
  onClose,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const nodes = useCanvasStore((s) => s.nodes);
  const addNode = useCanvasStore((s) => s.addNode);
  const addStickyNote = useCanvasStore((s) => s.addStickyNote);
  const addSketchNode = useCanvasStore((s) => s.addSketchNode);
  const evolveFromNode = useCanvasStore((s) => s.evolveFromNode);
  const copyNode = useCanvasStore((s) => s.copyNode);
  const pasteNode = useCanvasStore((s) => s.pasteNode);
  const duplicateNode = useCanvasStore((s) => s.duplicateNode);
  const deleteNode = useCanvasStore((s) => s.deleteNode);
  const triggerGeneration = useCanvasStore((s) => s.triggerGeneration);
  const triggerUpscale = useCanvasStore((s) => s.triggerUpscale);
  const triggerOutpaint = useCanvasStore((s) => s.triggerOutpaint);
  const performCutout = useCanvasStore((s) => s.performCutout);
  const revealInExplorer = useCanvasStore((s) => s.revealInExplorer);
  const tidyUpLayout = useCanvasStore((s) => s.tidyUpLayout);
  const copiedNodeData = useCanvasStore((s) => s.copiedNodeData);
  const undo = useCanvasStore((s) => s.undo);
  const redo = useCanvasStore((s) => s.redo);
  const canUndo = useCanvasStore((s) => s.canUndo);
  const canRedo = useCanvasStore((s) => s.canRedo);
  const selectedNodeIds = useCanvasStore((s) => s.selectedNodeIds);
  const createFrameFromSelection = useCanvasStore((s) => s.createFrameFromSelection);
  const ungroupFrame = useCanvasStore((s) => s.ungroupFrame);
  const deleteFrame = useCanvasStore((s) => s.deleteFrame);
  const toggleFrameCollapse = useCanvasStore((s) => s.toggleFrameCollapse);
  const generateFrameNodes = useCanvasStore((s) => s.generateFrameNodes);
  const downloadFrameImages = useCanvasStore((s) => s.downloadFrameImages);

  const setPendingImage = useAgentStore((s) => s.setPendingImage);
  const { fitView, zoomTo } = useReactFlow();
  const { toast } = useToast();

  const targetNode = targetNodeId ? nodes.find((n) => n.id === targetNodeId) : null;
  const [showPaletteModal, setShowPaletteModal] = useState(false);
  const [showCompareModal, setShowCompareModal] = useState(false);

  // Close when clicking outside
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (showPaletteModal || showCompareModal) return;
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !showPaletteModal && !showCompareModal) onClose();
    };

    window.addEventListener('mousedown', handleClick);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handleClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose, showPaletteModal, showCompareModal]);

  if (showCompareModal && selectedNodeIds.length === 2) {
    const selNodes = nodes.filter((n) => selectedNodeIds.includes(n.id));
    return (
      <CompareModal
        isOpen={true}
        onClose={() => {
          setShowCompareModal(false);
          onClose();
        }}
        nodeA={selNodes[0] as any}
        nodeB={selNodes[1] as any}
      />
    );
  }

  if (showPaletteModal && targetNode?.data?.resultImageUrl) {
    return (
      <ColorPaletteModal
        isOpen={true}
        onClose={() => {
          setShowPaletteModal(false);
          onClose();
        }}
        sourceNodeId={targetNode.id}
        imageUrl={targetNode.data.resultImageUrl}
        nodeTitle={targetNode.data.title}
        originalPrompt={targetNode.data.params?.prompt}
      />
    );
  }

  // Adjust menu coordinates so it doesn't overflow screen
  const menuWidth = 220;
  const menuHeight = targetNode ? 320 : 220;
  const adjustedX = Math.min(x, window.innerWidth - menuWidth - 10);
  const adjustedY = Math.min(y, window.innerHeight - menuHeight - 10);

  return (
    <div
      ref={menuRef}
      style={{ left: `${adjustedX}px`, top: `${adjustedY}px` }}
      className="fixed z-50 w-56 rounded-2xl bg-slate-900/95 backdrop-blur-2xl border border-white/15 p-1.5 shadow-2xl text-xs select-none animate-fade-in text-slate-200"
    >
      {targetNode ? (
        targetNode.type === 'groupFrameNode' ? (
          // Group Frame Context Menu
          <div className="space-y-0.5">
            <div className="px-3 py-1 text-[10px] text-slate-500 font-medium border-b border-white/5 truncate">
              📦 画框容器: {targetNode.data?.title || '未命名画框'}
            </div>

            <button
              onClick={() => {
                toggleFrameCollapse(targetNode.id);
                onClose();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl hover:bg-white/10 text-left transition-colors"
            >
              {targetNode.data?.isCollapsed ? (
                <ChevronRight className="w-4 h-4 text-indigo-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-indigo-400" />
              )}
              <span>{targetNode.data?.isCollapsed ? '展开画框' : '折叠画框'}</span>
            </button>

            <button
              onClick={() => {
                generateFrameNodes(targetNode.id);
                toast('⚡ 已触发画框内所有待出图节点的生成任务！', 'success');
                onClose();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl hover:bg-white/10 text-left transition-colors"
            >
              <Play className="w-4 h-4 text-emerald-400 fill-current" />
              <span>一键生成画框内节点</span>
            </button>

            <button
              onClick={async () => {
                const res = await downloadFrameImages(targetNode.id);
                toast(`📥 已批量触发 ${res.count} 张图像下载`, 'success');
                onClose();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl hover:bg-white/10 text-left transition-colors"
            >
              <Download className="w-4 h-4 text-sky-400" />
              <span>一键下载画框内图片</span>
            </button>

            <button
              onClick={() => {
                ungroupFrame(targetNode.id);
                toast('📦 已解散画框编组（保留内部所有节点）', 'info');
                onClose();
              }}
              className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl hover:bg-white/10 text-left transition-colors"
            >
              <div className="flex items-center gap-2.5">
                <Ungroup className="w-4 h-4 text-amber-400" />
                <span>解散画框编组</span>
              </div>
              <span className="text-[10px] text-slate-500 font-mono">Ctrl+Shift+G</span>
            </button>

            <div className="my-1 border-t border-white/5" />

            <button
              onClick={() => {
                deleteFrame(targetNode.id, true);
                toast('🗑️ 已删除画框及其内部全部节点', 'info');
                onClose();
              }}
              className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl hover:bg-rose-500/10 text-rose-300 hover:text-rose-200 text-left transition-colors"
            >
              <div className="flex items-center gap-2.5">
                <Trash2 className="w-4 h-4 text-rose-400" />
                <span>删除画框与节点</span>
              </div>
              <span className="text-[10px] text-rose-400/60 font-mono">Del</span>
            </button>
          </div>
        ) : (
          // Node Context Menu Options
          <div className="space-y-0.5">
          <div className="px-3 py-1 text-[10px] text-slate-500 font-medium border-b border-white/5 truncate">
            {targetNode.data.title}
          </div>

          {selectedNodeIds.length === 2 && (
            <button
              onClick={() => {
                setShowCompareModal(true);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 text-sky-200 text-left transition-colors font-semibold"
            >
              <SlidersHorizontal className="w-4 h-4 text-sky-400" />
              <span>🔍 A/B 深度对比评测</span>
            </button>
          )}

          {selectedNodeIds.length > 1 && (
            <>
              <button
                onClick={async () => {
                  onClose();
                  toast(`📦 正在为选中的 ${selectedNodeIds.length} 个节点打包 ZIP 资产包...`, 'info');
                  const res = await useCanvasStore.getState().batchExportZip();
                  if (res) {
                    toast(`🎉 成功导出 ZIP 资产包：${res.filename} (共 ${res.totalAssets} 张)`, 'success');
                  }
                }}
                className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 text-left transition-colors font-semibold"
              >
                <Archive className="w-4 h-4 text-emerald-400" />
                <span>📦 打包导出为 ZIP 资产包</span>
              </button>
              <button
                onClick={async () => {
                  onClose();
                  toast(`🔍 正在批量 2x 超清放大选中的节点...`, 'info');
                  const childIds = await useCanvasStore.getState().batchUpscale(2);
                  toast(`✨ 已生成 ${childIds.length} 个 2x 超清放大子节点！`, 'success');
                }}
                className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl hover:bg-white/10 text-left transition-colors"
              >
                <Zap className="w-4 h-4 text-amber-400" />
                <span>⚡ 批量 2x 超清放大</span>
              </button>
            </>
          )}

          <button
            onClick={() => {
              evolveFromNode(targetNode.id);
              toast('🌿 已拉出演化子分支！', 'success');
              onClose();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl hover:bg-white/10 text-left transition-colors"
          >
            <GitBranch className="w-4 h-4 text-indigo-400" />
            <span>拉出演化分支</span>
          </button>

          <button
            onClick={() => {
              copyNode(targetNode.id);
              toast('📋 节点数据已复制', 'info');
              onClose();
            }}
            className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl hover:bg-white/10 text-left transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <Copy className="w-4 h-4 text-slate-300" />
              <span>复制节点</span>
            </div>
            <span className="text-[10px] text-slate-500 font-mono">Ctrl+C</span>
          </button>

          <button
            onClick={() => {
              duplicateNode(targetNode.id);
              toast('📑 已生成节点副本', 'success');
              onClose();
            }}
            className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl hover:bg-white/10 text-left transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <CopyPlus className="w-4 h-4 text-slate-300" />
              <span>快速创建副本</span>
            </div>
            <span className="text-[10px] text-slate-500 font-mono">Ctrl+D</span>
          </button>

          <button
            onClick={() => {
              triggerGeneration(targetNode.id);
              onClose();
            }}
            className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl hover:bg-white/10 text-left transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <RefreshCw className="w-4 h-4 text-amber-400" />
              <span>重新生成此图</span>
            </div>
            <span className="text-[10px] text-slate-500 font-mono">Ctrl+Enter</span>
          </button>

          {targetNode.data.resultImageUrl && (
            <>
              <div className="my-1 border-t border-white/5" />

              <button
                onClick={async () => {
                  onClose();
                  toast('正在计算抠图...', 'info');
                  const res = await performCutout(targetNode.id);
                  toast(res.message, res.success ? 'success' : 'error');
                }}
                className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl hover:bg-white/10 text-left transition-colors"
              >
                <Sparkles className="w-4 h-4 text-emerald-400" />
                <span>一键抠图 / 透明化</span>
              </button>

              <button
                onClick={async () => {
                  onClose();
                  toast('🖼️ 正在画幅向右外扩扩展...', 'info');
                  await triggerOutpaint(targetNode.id, 'right');
                  toast('✨ 画幅外扩演化分支已生成！', 'success');
                }}
                className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl hover:bg-white/10 text-left transition-colors"
              >
                <Maximize2 className="w-4 h-4 text-sky-400" />
                <span>画幅向右外扩 (Outpaint)</span>
              </button>

              <button
                onClick={async () => {
                  toast('🔍 正在进行 2x 超分辨率高清放大...', 'info');
                  onClose();
                  const childId = await triggerUpscale(targetNode.id, 2);
                  if (childId) toast('🎉 2x 超清放大已完成！', 'success');
                }}
                className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl hover:bg-white/10 text-left transition-colors"
              >
                <ZoomIn className="w-4 h-4 text-purple-400" />
                <span>超清放大 (2x)</span>
              </button>

              <button
                onClick={async () => {
                  toast('🔍 正在进行 4x 极致超清放大...', 'info');
                  onClose();
                  const childId = await triggerUpscale(targetNode.id, 4);
                  if (childId) toast('🎉 4x 极致超清已完成！', 'success');
                }}
                className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl hover:bg-white/10 text-left transition-colors"
              >
                <ZoomIn className="w-4 h-4 text-purple-400" />
                <span>极致超清 (4x)</span>
              </button>

              <button
                onClick={async () => {
                  onClose();
                  const res = await revealInExplorer(targetNode.id);
                  toast(res.message, res.success ? 'success' : 'error');
                }}
                className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl hover:bg-white/10 text-left transition-colors"
              >
                <FolderOpen className="w-4 h-4 text-amber-400" />
                <span>在文件夹中显示</span>
              </button>

              <button
                onClick={() => {
                  setShowPaletteModal(true);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl hover:bg-white/10 text-left transition-colors"
              >
                <Palette className="w-4 h-4 text-pink-400" />
                <span>🎨 提取色板与色彩和弦</span>
              </button>

              <button
                onClick={() => {
                  setPendingImage(targetNode.data.resultImageUrl!);
                  toast('💬 已将图片送至 Agent 侧边栏', 'info');
                  onClose();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl hover:bg-white/10 text-left transition-colors"
              >
                <MessageSquare className="w-4 h-4 text-sky-400" />
                <span>发送给 Agent 助手</span>
              </button>
            </>
          )}

          <div className="my-1 border-t border-white/5" />

          <button
            onClick={() => {
              deleteNode(targetNode.id);
              toast('已删除节点', 'info');
              onClose();
            }}
            className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl hover:bg-rose-500/10 text-rose-300 hover:text-rose-200 text-left transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <Trash2 className="w-4 h-4 text-rose-400" />
              <span>删除节点</span>
            </div>
            <span className="text-[10px] text-rose-400/60 font-mono">Del</span>
          </button>
        </div>
        )
      ) : (
        // Canvas Pane Context Menu Options
        <div className="space-y-0.5">
          <button
            onClick={() => {
              addNode({ x: canvasX - 210, y: canvasY - 100, prompt: '', title: '空间生图框' });
              onClose();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl hover:bg-white/10 text-left transition-colors"
          >
            <Plus className="w-4 h-4 text-indigo-400" />
            <span>在此处新建生图框</span>
          </button>

          <button
            onClick={() => {
              addSketchNode({ x: canvasX - 190, y: canvasY - 160 });
              toast('✏️ 已在此处创建手绘草图板！', 'success');
              onClose();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl hover:bg-white/10 text-left transition-colors"
          >
            <Paintbrush className="w-4 h-4 text-cyan-400" />
            <span>在此处新建手绘草图板</span>
          </button>

          <button
            onClick={() => {
              addStickyNote({ x: canvasX - 140, y: canvasY - 110 });
              toast('📝 已在此处创建灵感便签！', 'success');
              onClose();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl hover:bg-white/10 text-left transition-colors"
          >
            <StickyNote className="w-4 h-4 text-amber-400" />
            <span>在此处新建灵感便签</span>
          </button>

          {selectedNodeIds.length > 0 ? (
            <button
              onClick={() => {
                const fId = createFrameFromSelection();
                if (fId) {
                  toast('📦 已将选中节点编组成智能画框容器！', 'success');
                }
                onClose();
              }}
              className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl hover:bg-white/10 text-left transition-colors text-indigo-300"
            >
              <div className="flex items-center gap-2.5">
                <FolderPlus className="w-4 h-4 text-indigo-400" />
                <span>编组选中节点为画框</span>
              </div>
              <span className="text-[10px] text-slate-500 font-mono">Ctrl+G</span>
            </button>
          ) : (
            <button
              onClick={() => {
                const fId = createFrameFromSelection();
                if (fId) {
                  toast('📦 已创建空白画框容器！', 'success');
                }
                onClose();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl hover:bg-white/10 text-left transition-colors"
            >
              <FolderPlus className="w-4 h-4 text-purple-400" />
              <span>新建画框容器 (Frame)</span>
            </button>
          )}

          <button
            onClick={() => {
              if (copiedNodeData) {
                pasteNode({ x: canvasX, y: canvasY });
                toast('📋 已粘贴节点', 'success');
              } else {
                toast('剪贴板中无可用节点数据', 'info');
              }
              onClose();
            }}
            disabled={!copiedNodeData}
            className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl hover:bg-white/10 disabled:opacity-40 text-left transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <ClipboardPaste className="w-4 h-4 text-slate-300" />
              <span>粘贴节点</span>
            </div>
            <span className="text-[10px] text-slate-500 font-mono">Ctrl+V</span>
          </button>

          <button
            onClick={() => {
              undo();
              toast('⏪ 已撤销操作', 'info');
              onClose();
            }}
            disabled={!canUndo}
            className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl hover:bg-white/10 disabled:opacity-40 text-left transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <Undo2 className="w-4 h-4 text-slate-300" />
              <span>撤销</span>
            </div>
            <span className="text-[10px] text-slate-500 font-mono">Ctrl+Z</span>
          </button>

          <button
            onClick={() => {
              redo();
              toast('⏩ 已重做操作', 'info');
              onClose();
            }}
            disabled={!canRedo}
            className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl hover:bg-white/10 disabled:opacity-40 text-left transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <Redo2 className="w-4 h-4 text-slate-300" />
              <span>重做</span>
            </div>
            <span className="text-[10px] text-slate-500 font-mono">Ctrl+Y</span>
          </button>

          <div className="my-1 border-t border-white/5" />

          <button
            onClick={() => {
              tidyUpLayout();
              toast('🪄 已自动梳理演化拓扑布局！', 'success');
              onClose();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl hover:bg-white/10 text-left transition-colors"
          >
            <LayoutGrid className="w-4 h-4 text-sky-400" />
            <span>一键对齐演化拓扑</span>
          </button>

          <button
            onClick={() => {
              fitView({ duration: 400, padding: 0.2 });
              onClose();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl hover:bg-white/10 text-left transition-colors"
          >
            <Maximize2 className="w-4 h-4 text-emerald-400" />
            <span>自适应全景视野</span>
          </button>

          <button
            onClick={() => {
              zoomTo(1.0, { duration: 300 });
              onClose();
            }}
            className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl hover:bg-white/10 text-left transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <RefreshCw className="w-4 h-4 text-slate-400" />
              <span>重置缩放为 100%</span>
            </div>
            <span className="text-[10px] text-slate-500 font-mono">Ctrl+0</span>
          </button>
        </div>
      )}
    </div>
  );
};
