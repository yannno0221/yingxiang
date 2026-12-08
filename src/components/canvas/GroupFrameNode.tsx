import React, { useState, useRef, useEffect } from 'react';
import { NodeProps, NodeResizer } from '@xyflow/react';
import {
  Folder,
  Layers,
  ChevronDown,
  ChevronRight,
  Play,
  Download,
  Ungroup,
  Trash2,
  Palette,
  Edit2,
  Sparkles,
  LayoutGrid,
  Rows,
  Columns,
  Grid,
} from 'lucide-react';
import { CanvasFrameData, FrameThemeColor, FrameLayoutMode } from '../../types';
import { useCanvasStore } from '../../store/canvasStore';
import { useShallow } from 'zustand/react/shallow';
import { useToast } from '../common/Toast';

const makeNeutralFrameTheme = (accent: string) => ({
  border: 'border-[var(--color-rule-2)] hover:border-[var(--color-ink-2)]',
  borderSelected: 'border-[var(--color-selection)] ring-2 ring-[var(--color-selection-glow)]',
  bg: 'bg-[var(--color-paper-2)]/20',
  headerBg: 'bg-[var(--color-paper-2)]/90 border-[var(--color-rule)]',
  badgeBg: 'bg-[var(--color-paper-3)]',
  badgeText: 'text-[var(--color-ink-2)]',
  accent,
});

const FRAME_THEME_OPTIONS: FrameThemeColor[] = ['slate', 'indigo', 'purple', 'emerald', 'amber', 'rose', 'cyan'];
const COLOR_MAP: Record<FrameThemeColor, ReturnType<typeof makeNeutralFrameTheme>> = {
  slate: makeNeutralFrameTheme('var(--color-paper-3)'),
  indigo: makeNeutralFrameTheme('var(--color-rule)'),
  purple: makeNeutralFrameTheme('var(--color-rule-2)'),
  emerald: makeNeutralFrameTheme('var(--color-muted)'),
  amber: makeNeutralFrameTheme('var(--color-ink-2)'),
  rose: makeNeutralFrameTheme('var(--color-ink)'),
  cyan: makeNeutralFrameTheme('var(--color-accent)'),
};

const GroupFrameNodeComponent: React.FC<NodeProps> = ({ id, data, selected }) => {
  const frameData = (data || {}) as unknown as CanvasFrameData;
  const childNodes = useCanvasStore(useShallow((s) => s.nodes.filter((node) => ((data as any)?.childNodeIds || []).includes(node.id))));
  const updateFrameData = useCanvasStore((s) => s.updateFrameData);
  const ungroupFrame = useCanvasStore((s) => s.ungroupFrame);
  const deleteFrame = useCanvasStore((s) => s.deleteFrame);
  const toggleFrameCollapse = useCanvasStore((s) => s.toggleFrameCollapse);
  const generateFrameNodes = useCanvasStore((s) => s.generateFrameNodes);
  const downloadFrameImages = useCanvasStore((s) => s.downloadFrameImages);
  const autoLayoutFrame = useCanvasStore((s) => s.autoLayoutFrame);
  const { toast } = useToast();

  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleInput, setTitleInput] = useState(frameData?.title || '画框容器');
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [showLayoutMenu, setShowLayoutMenu] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const titleInputRef = useRef<HTMLInputElement>(null);

  const theme = COLOR_MAP[frameData?.color as FrameThemeColor] || COLOR_MAP.slate;
  const visibleChildNodes = childNodes;
  const childCount = visibleChildNodes.length;
  const readyCount = visibleChildNodes.filter((n) => Boolean(n.data?.resultImageUrl)).length;
  const isCollapsed = Boolean(frameData?.isCollapsed);

  useEffect(() => {
    setTitleInput(frameData.title || '画框容器');
  }, [frameData.title]);

  useEffect(() => {
    if (isEditingTitle && titleInputRef.current) {
      titleInputRef.current.focus();
      titleInputRef.current.select();
    }
  }, [isEditingTitle]);

  const handleSaveTitle = () => {
    const trimmed = titleInput.trim();
    if (trimmed && trimmed !== frameData?.title) {
      updateFrameData(id, { title: trimmed });
      toast(`已重命名画框为「${trimmed}」`, 'info');
    }
    setIsEditingTitle(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSaveTitle();
    } else if (e.key === 'Escape') {
      setTitleInput(frameData?.title || '画框容器');
      setIsEditingTitle(false);
    }
  };

  const handleBatchGenerate = async () => {
    setIsGenerating(true);
    toast(`⚡ 正在并发触发画框「${frameData.title}」内待渲染任务...`, 'info');
    await generateFrameNodes(id);
    setIsGenerating(false);
  };

  const handleBatchDownload = async () => {
    if (readyCount === 0) {
      toast('画框中暂无可下载的已渲染图像', 'error');
      return;
    }
    const res = await downloadFrameImages(id);
    toast(`📥 已成功触发画框内 ${res.count} 张高清图像的本地下载！`, 'success');
  };

  return (
    <div
      className={`group-frame-node relative w-full h-full rounded-[var(--r3)] border border-[var(--color-rule)] transition-colors select-none ${
        theme.bg
      } ${selected ? `${theme.borderSelected} studio-node-frame--selected` : theme.border}`}
      style={{
        borderColor: theme.accent,
        minWidth: 280,
        minHeight: isCollapsed ? 64 : 160,
      }}
    >
      {/* Node Resizer for custom width and height (Visible when selected & not collapsed) */}
      {!isCollapsed && (
        <NodeResizer
          minWidth={280}
          minHeight={160}
          isVisible={selected}
          lineClassName="!border-[var(--color-rule-2)] !border-dashed"
          handleClassName="!h-3 !w-3 !bg-[var(--color-paper-2)] !rounded-full !border-2 !border-[var(--color-ink-2)] !shadow-lg"
          onResize={(_, { width, height }) => {
            updateFrameData(id, { width, height }, false);
          }}
          onResizeEnd={() => useCanvasStore.getState().triggerAutoSave()}
        />
      )}

      {/* Frame Header Bar */}
      <div
        className={`w-full flex items-center justify-between px-3 py-2 rounded-t-[var(--r3)] border-b transition-colors ${
          theme.headerBg
        } ${isCollapsed ? 'rounded-b-[var(--r3)] border-b-0' : ''}`}
      >
        {/* Left Section: Collapse button, Title, and Node Count Tag */}
        <div className="flex items-center gap-2 max-w-[65%]">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleFrameCollapse(id);
            }}
            className="p-1 rounded-lg hover:bg-[var(--color-toolbar-hover)] text-[var(--color-ink-2)] hover:text-[var(--color-ink)] transition-colors"
            title={isCollapsed ? '展开画框' : '折叠画框'} aria-label={isCollapsed ? '展开画框' : '折叠画框'}
          >
            {isCollapsed ? (
              <ChevronRight className="w-4 h-4 text-[var(--color-ink-2)]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[var(--color-ink-2)]" />
            )}
          </button>

          <Folder className="w-4 h-4 text-[var(--color-ink-2)] shrink-0" style={{ color: theme.accent }} />

          {isEditingTitle ? (
            <input
              ref={titleInputRef}
              type="text"
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              onMouseDown={(e) => e.stopPropagation()}
              onBlur={handleSaveTitle}
              onKeyDown={handleKeyDown}
              className="bg-[var(--color-paper-3)] border border-[var(--color-rule-2)] rounded-lg px-2 py-0.5 text-xs text-[var(--color-ink)] font-medium outline-none focus:border-[var(--color-focus)] w-44 select-text nodrag nopan"
            />
          ) : (
            <span
              onDoubleClick={() => setIsEditingTitle(true)}
              className="font-semibold text-[var(--color-ink)] text-xs truncate cursor-pointer hover:text-[var(--color-ink-2)] transition-colors flex items-center gap-1.5"
              title="双击重命名画框"
            >
              {frameData.title || '画框容器'}
              <Edit2 className="w-2.5 h-2.5 opacity-40 hover:opacity-100" />
            </span>
          )}

          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-medium shrink-0 flex items-center gap-1 ${theme.badgeBg} ${theme.badgeText}`}
          >
            <Layers className="w-2.5 h-2.5" />
            {childCount} 个节点 {readyCount > 0 && `(${readyCount} 张就绪)`}
          </span>
        </div>

        {/* Right Section: Action Controls */}
        <div className="flex items-center gap-1">
          {/* Auto Layout Menu (Row / Grid / Column) */}
          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowLayoutMenu(!showLayoutMenu);
              }}
              disabled={childCount === 0}
              className="p-1.5 rounded-lg hover:bg-[var(--color-toolbar-hover)] text-[var(--color-ink-2)] hover:text-[var(--color-ink)] disabled:opacity-55 transition-colors flex items-center gap-1"
              title="自动排列画框内节点" aria-label="自动排列画框内节点"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>

            {showLayoutMenu && (
              <div
                className="absolute right-0 top-full mt-1.5 p-1.5 bg-[var(--color-paper-2)] border border-[var(--color-rule-2)] rounded-2xl shadow-lg flex flex-col gap-1 min-w-[140px] z-50 animate-fade-in"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-2 py-1 text-[10px] text-[var(--color-muted)] font-semibold border-b border-[var(--color-rule)]">
                  自动排版模式
                </div>
                <button
                  type="button"
                  onClick={() => {
                    autoLayoutFrame(id, 'row');
                    setShowLayoutMenu(false);
                    toast('已将画框内节点按水平流式对齐', 'success');
                  }}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-[var(--color-toolbar-hover)] text-xs text-[var(--color-ink-2)] hover:text-[var(--color-ink)] transition-colors text-left"
                >
                  <Rows className="w-3.5 h-3.5 text-[var(--color-ink-2)]" />
                  <span>水平流式 (Row)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    autoLayoutFrame(id, 'grid');
                    setShowLayoutMenu(false);
                    toast('已将画框内节点按双列网格对齐', 'success');
                  }}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-[var(--color-toolbar-hover)] text-xs text-[var(--color-ink-2)] hover:text-[var(--color-ink)] transition-colors text-left"
                >
                  <Grid className="w-3.5 h-3.5 text-[var(--color-ink-2)]" />
                  <span>双列网格 (Grid)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    autoLayoutFrame(id, 'column');
                    setShowLayoutMenu(false);
                    toast('已将画框内节点按纵向堆叠对齐', 'success');
                  }}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-[var(--color-toolbar-hover)] text-xs text-[var(--color-ink-2)] hover:text-[var(--color-ink)] transition-colors text-left"
                >
                  <Columns className="w-3.5 h-3.5 text-[var(--color-ink-2)]" />
                  <span>垂直列排 (Column)</span>
                </button>
              </div>
            )}
          </div>

          {/* Theme Palette Picker */}
          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowColorPicker(!showColorPicker);
              }}
              className="p-1.5 rounded-lg hover:bg-[var(--color-toolbar-hover)] text-[var(--color-ink-2)] hover:text-[var(--color-ink)] transition-colors"
              title="更换画框灰阶" aria-label="更换画框灰阶"
            >
              <Palette className="w-3.5 h-3.5" />
            </button>

            {showColorPicker && (
              <div
                className="absolute right-0 top-full mt-1.5 p-2 bg-[var(--color-paper-2)] border border-[var(--color-rule-2)] rounded-2xl shadow-lg flex items-center gap-1.5 z-50 animate-fade-in"
                onClick={(e) => e.stopPropagation()}
              >
                {(
                  FRAME_THEME_OPTIONS
                ).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      updateFrameData(id, { color: c });
                      setShowColorPicker(false);
                      toast('画框灰阶已更新', 'info');
                    }}
                    className="h-9 w-9 rounded-full border border-[var(--color-rule-2)] flex items-center justify-center transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]" aria-pressed={frameData.color === c} aria-label={`选择画框灰阶 ${FRAME_THEME_OPTIONS.indexOf(c) + 1}`}
                    style={{ backgroundColor: COLOR_MAP[c].accent }}
                  >

                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Batch Generate for frame children */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleBatchGenerate();
            }}
            disabled={isGenerating || childCount === 0}
            className="p-1.5 rounded-lg hover:bg-[var(--color-toolbar-hover)] text-[var(--color-ink-2)] hover:text-[var(--color-ink)] disabled:opacity-55 transition-colors"
            title="一键出图：触发画框内所有待出图节点" aria-label="一键出图"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
          </button>

          {/* Batch Download */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleBatchDownload();
            }}
            disabled={readyCount === 0}
            className="p-1.5 rounded-lg hover:bg-[var(--color-toolbar-hover)] text-[var(--color-ink-2)] hover:text-[var(--color-ink)] disabled:opacity-55 transition-colors"
            title="一键打包下载画框内全部已生成图像" aria-label="打包下载画框图片"
          >
            <Download className="w-3.5 h-3.5" />
          </button>

          {/* Ungroup */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              ungroupFrame(id);
              toast('已解散画框编组（保留内部所有节点）', 'info');
            }}
            className="p-1.5 rounded-lg hover:bg-[var(--color-toolbar-hover)] text-[var(--color-ink-2)] hover:text-[var(--color-ink)] transition-colors"
            title="解散编组 (Ungroup - 保留节点)" aria-label="解散画框编组"
          >
            <Ungroup className="w-3.5 h-3.5" />
          </button>

          {/* Delete Frame */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              deleteFrame(id, true);
              toast('已删除画框及其内部全部子节点', 'info');
            }}
            className="p-1.5 rounded-lg hover:bg-[var(--color-bad-soft)] text-[var(--color-ink-2)] hover:text-[var(--color-bad)] transition-colors"
            title="彻底删除画框与内部节点" aria-label="删除画框及内部节点"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Collapsed state prompt */}
      {isCollapsed && (
        <div className="px-4 py-2 text-[11px] text-[var(--color-muted)] flex items-center justify-between">
          <span>画框已折叠，内部节点已暂隐以释放画布空间</span>
          <span className="text-[var(--color-ink)] font-medium cursor-pointer hover:underline" onClick={() => toggleFrameCollapse(id)}>
            点击展开
          </span>
        </div>
      )}
    </div>
  );
};

export const GroupFrameNode = React.memo(GroupFrameNodeComponent);
