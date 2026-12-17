import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useReactFlow } from '@xyflow/react';
import {
  Plus,
  Copy,
  CopyPlus,
  GitBranch,
  FolderOpen,
  MessageSquare,
  Trash2,
  Maximize2,
  LayoutGrid,
  RefreshCw,
  ClipboardPaste,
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
  FileText,
  Square,
} from 'lucide-react';
import { useCanvasStore } from '../../store/canvasStore';
import { useAgentStore } from '../../store/agentStore';
import { useSettingsStore } from '../../store/settingsStore';
import { shortcutLabel } from '../../services/shortcuts';
import { useToast } from '../common/Toast';
import { ColorPaletteModal } from './ColorPaletteModal';

export interface ContextMenuProps {
  x: number;
  y: number;
  canvasX: number;
  canvasY: number;
  targetNodeId: string | null;
  onClose: () => void;
}

const ITEM_CLASS =
  'studio-list-item w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-[var(--r1)] text-left text-[12.5px] font-medium disabled:opacity-40 disabled:cursor-not-allowed';
const ITEM_WITH_SHORTCUT_CLASS =
  'studio-list-item w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--r1)] text-left text-[12.5px] font-medium disabled:opacity-40 disabled:cursor-not-allowed';
const ICON_CLASS = 'w-3.5 h-3.5 shrink-0 text-[var(--color-muted)]';
const SHORTCUT_CLASS = 'text-[11px] text-[var(--color-muted)] font-mono shrink-0';
const DIVIDER_CLASS = 'my-1 border-t border-[var(--rule0)]';
const DANGER_CLASS =
  'w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--r1)] text-left text-[12.5px] font-medium text-[var(--color-bad)] hover:bg-[var(--color-bad-soft)] transition-colors';

export const CanvasContextMenu: React.FC<ContextMenuProps> = ({
  x,
  y,
  canvasX,
  canvasY,
  targetNodeId,
  onClose,
}) => {
  const shortcuts = useSettingsStore((state) => state.shortcuts);
  const bindings = { shortcuts };
  const menuRef = useRef<HTMLDivElement>(null);
  const nodes = useCanvasStore((s) => s.nodes);
  const addNode = useCanvasStore((s) => s.addNode);
  const addTextNode = useCanvasStore((s) => s.addTextNode);
  const addStickyNote = useCanvasStore((s) => s.addStickyNote);
  const addSketchNode = useCanvasStore((s) => s.addSketchNode);
  const evolveFromNode = useCanvasStore((s) => s.evolveFromNode);
  const copyNode = useCanvasStore((s) => s.copyNode);
  const pasteNode = useCanvasStore((s) => s.pasteNode);
  const duplicateNode = useCanvasStore((s) => s.duplicateNode);
  const deleteNode = useCanvasStore((s) => s.deleteNode);
  const triggerGeneration = useCanvasStore((s) => s.triggerGeneration);
  const cancelGeneration = useCanvasStore((s) => s.cancelGeneration);
  const revealInExplorer = useCanvasStore((s) => s.revealInExplorer);
  const tidyUpLayout = useCanvasStore((s) => s.tidyUpLayout);
  const copiedNodeData = useCanvasStore((s) => s.copiedNodeData);
  const undo = useCanvasStore((s) => s.undo);
  const redo = useCanvasStore((s) => s.redo);
  const canUndo = useCanvasStore((s) => s.canUndo);
  const canRedo = useCanvasStore((s) => s.canRedo);
  const selectedNodeIds = useCanvasStore((s) => s.selectedNodeIds);
  const createCompareNode = useCanvasStore((s) => s.createCompareNode);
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

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu || showPaletteModal) return;
    const edge = 10;
    const width = menu.offsetWidth || 232;
    const height = menu.offsetHeight || 280;
    const clampedX = Math.max(edge, Math.min(x, window.innerWidth - width - edge));
    const clampedY = Math.max(edge, Math.min(y, window.innerHeight - height - edge));
    menu.style.left = `${Math.round(clampedX)}px`;
    menu.style.top = `${Math.round(clampedY)}px`;
  }, [x, y, targetNodeId, selectedNodeIds.length, showPaletteModal]);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (showPaletteModal) return;
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !showPaletteModal) onClose();
    };

    window.addEventListener('mousedown', handleClick);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handleClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose, showPaletteModal]);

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

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={targetNode ? '节点操作菜单' : '画布操作菜单'}
      data-testid="canvas-context-menu"
      onMouseDown={(event) => event.stopPropagation()}
      style={{ left: `${Math.max(10, x)}px`, top: `${Math.max(10, y)}px` }}
      className="studio-popover fixed z-50 w-60 rounded-[var(--r2)] border border-[var(--rule0)] bg-[color-mix(in_oklab,var(--surf1)_96%,transparent)] p-1.5 text-[12.5px] text-[var(--color-ink)] backdrop-blur-xl select-none animate-fade-in"
    >
      {targetNode ? (
        targetNode.type === 'groupFrameNode' ? (
          <div className="space-y-0.5">
            <div className="px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--color-muted)] border-b border-[var(--rule0)] truncate">
              画框：{targetNode.data?.title || '未命名画框'}
            </div>

            <button
              type="button"
              onClick={() => {
                toggleFrameCollapse(targetNode.id);
                onClose();
              }}
              className={ITEM_CLASS}
            >
              {targetNode.data?.isCollapsed ? (
                <ChevronRight className={ICON_CLASS} />
              ) : (
                <ChevronDown className={ICON_CLASS} />
              )}
              <span>{targetNode.data?.isCollapsed ? '展开画框' : '折叠画框'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                generateFrameNodes(targetNode.id);
                toast('已触发画框内所有待出图节点的生成任务', 'success');
                onClose();
              }}
              className={ITEM_CLASS}
            >
              <Play className={`${ICON_CLASS} fill-current`} />
              <span>一键生成画框内节点</span>
            </button>

            <button
              type="button"
              onClick={async () => {
                const res = await downloadFrameImages(targetNode.id);
                toast(`已批量触发 ${res.count} 张图像下载`, 'success');
                onClose();
              }}
              className={ITEM_CLASS}
            >
              <Download className={ICON_CLASS} />
              <span>一键下载画框内图片</span>
            </button>

            <button
              type="button"
              onClick={() => {
                ungroupFrame(targetNode.id);
                toast('已解散画框编组（保留内部所有节点）', 'info');
                onClose();
              }}
              className={ITEM_WITH_SHORTCUT_CLASS}
            >
              <span className="flex items-center gap-2.5">
                <Ungroup className={ICON_CLASS} />
                <span>解散画框编组</span>
              </span>
              <span className={SHORTCUT_CLASS}>{shortcutLabel(bindings, 'ungroup')}</span>
            </button>

            <div className={DIVIDER_CLASS} />

            <button
              type="button"
              onClick={() => {
                deleteFrame(targetNode.id, true);
                toast('已删除画框及其内部全部节点', 'info');
                onClose();
              }}
              className={DANGER_CLASS}
            >
              <span className="flex items-center gap-2.5">
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>删除画框与节点</span>
              </span>
              <span className="text-[11px] font-mono opacity-75">Del</span>
            </button>
          </div>
        ) : (
          <div className="space-y-0.5">
            <div className="px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--color-muted)] border-b border-[var(--rule0)] truncate">
              {targetNode.data.title}
            </div>

            {selectedNodeIds.length === 2 && (
              <button
                type="button"
                onClick={() => {
                  const compareId = createCompareNode(selectedNodeIds[0], selectedNodeIds[1]);
                  if (compareId) {
                    toast('已在两节点间生成对比节点（支持卷帘门 / 不透明度）', 'success');
                  } else {
                    toast('请确保两个节点均包含可对比的图像', 'info');
                  }
                  onClose();
                }}
                className={`${ITEM_CLASS} is-selected`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span>生成对比节点</span>
              </button>
            )}

            {selectedNodeIds.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={async () => {
                    onClose();
                    toast(`正在为选中的 ${selectedNodeIds.length} 个节点打包 ZIP 资产包...`, 'info');
                    const res = await useCanvasStore.getState().batchExportZip();
                    if (res) {
                      toast(`成功导出 ZIP 资产包：${res.filename} (共 ${res.totalAssets} 张)`, 'success');
                    }
                  }}
                  className={ITEM_CLASS}
                >
                  <Archive className={ICON_CLASS} />
                  <span>打包导出为 ZIP 资产包</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    onClose();
                    toast('正在批量 2x 超清放大选中的节点...', 'info');
                    const childIds = await useCanvasStore.getState().batchUpscale(2);
                    toast(`已生成 ${childIds.length} 个 2x 超清放大子节点`, 'success');
                  }}
                  className={ITEM_CLASS}
                >
                  <Zap className={ICON_CLASS} />
                  <span>批量 2x 超清放大</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                evolveFromNode(targetNode.id);
                toast('已拉出演化子分支', 'success');
                onClose();
              }}
              className={ITEM_CLASS}
            >
              <GitBranch className={ICON_CLASS} />
              <span>拉出演化分支</span>
            </button>

            <button
              type="button"
              onClick={() => {
                copyNode(targetNode.id);
                toast('节点数据已复制', 'info');
                onClose();
              }}
              className={ITEM_WITH_SHORTCUT_CLASS}
            >
              <span className="flex items-center gap-2.5">
                <Copy className={ICON_CLASS} />
                <span>复制节点</span>
              </span>
              <span className={SHORTCUT_CLASS}>{shortcutLabel(bindings, 'copy')}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                duplicateNode(targetNode.id);
                toast('已生成节点副本', 'success');
                onClose();
              }}
              className={ITEM_WITH_SHORTCUT_CLASS}
            >
              <span className="flex items-center gap-2.5">
                <CopyPlus className={ICON_CLASS} />
                <span>快速创建副本</span>
              </span>
              <span className={SHORTCUT_CLASS}>{shortcutLabel(bindings, 'duplicate')}</span>
            </button>

            {targetNode.data?.status === 'generating' ? (
              <button
                type="button"
                onClick={() => {
                  cancelGeneration(targetNode.id);
                  toast('已终止该节点生成任务', 'info');
                  onClose();
                }}
                className={ITEM_CLASS}
              >
                <Square className={ICON_CLASS} />
                <span>终止生成</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  triggerGeneration(targetNode.id);
                  onClose();
                }}
                className={ITEM_CLASS}
              >
                <RefreshCw className={ICON_CLASS} />
                <span>重新生成此图</span>
              </button>
            )}

            {targetNode.data.resultImageUrl && (
              <>
                <div className={DIVIDER_CLASS} />

                <button
                  type="button"
                  onClick={async () => {
                    onClose();
                    const res = await revealInExplorer(targetNode.id);
                    toast(res.message, res.success ? 'success' : 'error');
                  }}
                  className={ITEM_CLASS}
                >
                  <FolderOpen className={ICON_CLASS} />
                  <span>在文件夹中显示</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowPaletteModal(true);
                  }}
                  className={ITEM_CLASS}
                >
                  <Palette className={ICON_CLASS} />
                  <span>提取色板与色彩和弦</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPendingImage(targetNode.data.resultImageUrl!, targetNode.data.title || '画布参考图');
                    toast('已将图片送至 Agent 侧边栏', 'info');
                    onClose();
                  }}
                  className={ITEM_CLASS}
                >
                  <MessageSquare className={ICON_CLASS} />
                  <span>发送给 Agent 助手</span>
                </button>
              </>
            )}

            <div className={DIVIDER_CLASS} />

            <button
              type="button"
              onClick={() => {
                deleteNode(targetNode.id);
                toast('已删除节点', 'info');
                onClose();
              }}
              className={DANGER_CLASS}
            >
              <span className="flex items-center gap-2.5">
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>删除节点</span>
              </span>
              <span className="text-[11px] font-mono opacity-75">Del</span>
            </button>
          </div>
        )
      ) : (
        <div className="space-y-0.5">
          <button
            type="button"
            onClick={() => {
              addNode({ x: canvasX - 210, y: canvasY - 100, prompt: '' });
              onClose();
            }}
            className={ITEM_CLASS}
          >
            <Plus className={ICON_CLASS} />
            <span>在此处新建图片节点</span>
          </button>

          <button
            type="button"
            onClick={() => {
              addTextNode({ x: canvasX - 160, y: canvasY - 80 });
              onClose();
            }}
            className={ITEM_CLASS}
          >
            <FileText className={ICON_CLASS} />
            <span>在此处新建文本节点</span>
          </button>

          <button
            type="button"
            onClick={() => {
              addSketchNode({ x: canvasX - 190, y: canvasY - 160 });
              toast('已在此处创建手绘草图板', 'success');
              onClose();
            }}
            className={ITEM_CLASS}
          >
            <Paintbrush className={ICON_CLASS} />
            <span>在此处新建手绘草图板</span>
          </button>

          <button
            type="button"
            onClick={() => {
              addStickyNote({ x: canvasX - 140, y: canvasY - 110 });
              toast('已在此处创建灵感便签', 'success');
              onClose();
            }}
            className={ITEM_CLASS}
          >
            <StickyNote className={ICON_CLASS} />
            <span>在此处新建灵感便签</span>
          </button>

          {selectedNodeIds.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                const fId = createFrameFromSelection();
                if (fId) {
                  toast('已将选中节点编组为画框', 'success');
                }
                onClose();
              }}
              className={ITEM_WITH_SHORTCUT_CLASS}
            >
              <span className="flex items-center gap-2.5">
                <FolderPlus className={ICON_CLASS} />
                <span>编组选中节点为画框</span>
              </span>
              <span className={SHORTCUT_CLASS}>{shortcutLabel(bindings, 'group')}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                const fId = createFrameFromSelection();
                if (fId) {
                  toast('已创建空白画框容器', 'success');
                }
                onClose();
              }}
              className={ITEM_CLASS}
            >
              <FolderPlus className={ICON_CLASS} />
              <span>新建画框容器 (Frame)</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (copiedNodeData) {
                pasteNode({ x: canvasX, y: canvasY });
                toast('已粘贴节点', 'success');
              } else {
                toast('剪贴板中无可用节点数据', 'info');
              }
              onClose();
            }}
            disabled={!copiedNodeData}
            className={ITEM_WITH_SHORTCUT_CLASS}
          >
            <span className="flex items-center gap-2.5">
              <ClipboardPaste className={ICON_CLASS} />
              <span>粘贴节点</span>
            </span>
            <span className={SHORTCUT_CLASS}>{shortcutLabel(bindings, 'paste')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              undo();
              toast('已撤销操作', 'info');
              onClose();
            }}
            disabled={!canUndo}
            className={ITEM_WITH_SHORTCUT_CLASS}
          >
            <span className="flex items-center gap-2.5">
              <Undo2 className={ICON_CLASS} />
              <span>撤销</span>
            </span>
            <span className={SHORTCUT_CLASS}>{shortcutLabel(bindings, 'undo')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              redo();
              toast('已重做操作', 'info');
              onClose();
            }}
            disabled={!canRedo}
            className={ITEM_WITH_SHORTCUT_CLASS}
          >
            <span className="flex items-center gap-2.5">
              <Redo2 className={ICON_CLASS} />
              <span>重做</span>
            </span>
            <span className={SHORTCUT_CLASS}>{shortcutLabel(bindings, 'redo')}</span>
          </button>

          <div className={DIVIDER_CLASS} />

          <button
            type="button"
            onClick={() => {
              tidyUpLayout();
              toast('已自动整理演化拓扑布局', 'success');
              onClose();
            }}
            className={ITEM_CLASS}
          >
            <LayoutGrid className={ICON_CLASS} />
            <span>一键对齐演化拓扑</span>
          </button>

          <button
            type="button"
            onClick={() => {
              fitView({ duration: 400, padding: 0.2 });
              onClose();
            }}
            className={ITEM_CLASS}
          >
            <Maximize2 className={ICON_CLASS} />
            <span>自适应全景视野</span>
          </button>

          <button
            type="button"
            onClick={() => {
              zoomTo(1.0, { duration: 300 });
              onClose();
            }}
            className={ITEM_WITH_SHORTCUT_CLASS}
          >
            <span className="flex items-center gap-2.5">
              <RefreshCw className={ICON_CLASS} />
              <span>重置缩放为 100%</span>
            </span>
            <span className={SHORTCUT_CLASS}>{shortcutLabel(bindings, 'resetZoom')}</span>
          </button>
        </div>
      )}
    </div>
  );
};
