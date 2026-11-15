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
  Check,
  Edit2,
  Sparkles,
  LayoutGrid,
  Rows,
  Columns,
  Grid,
} from 'lucide-react';
import { CanvasFrameData, FrameThemeColor, FrameLayoutMode } from '../../types';
import { useCanvasStore } from '../../store/canvasStore';
import { useToast } from '../common/Toast';

const COLOR_MAP: Record<
  FrameThemeColor,
  {
    border: string;
    borderSelected: string;
    bg: string;
    headerBg: string;
    badgeBg: string;
    badgeText: string;
    accent: string;
  }
> = {
  indigo: {
    border: 'border-indigo-500/35 hover:border-indigo-500/60',
    borderSelected: 'border-indigo-400 ring-2 ring-indigo-500/30',
    bg: 'bg-indigo-950/15',
    headerBg: 'bg-indigo-950/70 border-indigo-500/30',
    badgeBg: 'bg-indigo-500/20',
    badgeText: 'text-indigo-300',
    accent: '#6366f1',
  },
  purple: {
    border: 'border-purple-500/35 hover:border-purple-500/60',
    borderSelected: 'border-purple-400 ring-2 ring-purple-500/30',
    bg: 'bg-purple-950/15',
    headerBg: 'bg-purple-950/70 border-purple-500/30',
    badgeBg: 'bg-purple-500/20',
    badgeText: 'text-purple-300',
    accent: '#a855f7',
  },
  emerald: {
    border: 'border-emerald-500/35 hover:border-emerald-500/60',
    borderSelected: 'border-emerald-400 ring-2 ring-emerald-500/30',
    bg: 'bg-emerald-950/15',
    headerBg: 'bg-emerald-950/70 border-emerald-500/30',
    badgeBg: 'bg-emerald-500/20',
    badgeText: 'text-emerald-300',
    accent: '#10b981',
  },
  amber: {
    border: 'border-amber-500/35 hover:border-amber-500/60',
    borderSelected: 'border-amber-400 ring-2 ring-amber-500/30',
    bg: 'bg-amber-950/15',
    headerBg: 'bg-amber-950/70 border-amber-500/30',
    badgeBg: 'bg-amber-500/20',
    badgeText: 'text-amber-300',
    accent: '#f59e0b',
  },
  rose: {
    border: 'border-rose-500/35 hover:border-rose-500/60',
    borderSelected: 'border-rose-400 ring-2 ring-rose-500/30',
    bg: 'bg-rose-950/15',
    headerBg: 'bg-rose-950/70 border-rose-500/30',
    badgeBg: 'bg-rose-500/20',
    badgeText: 'text-rose-300',
    accent: '#f43f5e',
  },
  cyan: {
    border: 'border-cyan-500/35 hover:border-cyan-500/60',
    borderSelected: 'border-cyan-400 ring-2 ring-cyan-500/30',
    bg: 'bg-cyan-950/15',
    headerBg: 'bg-cyan-950/70 border-cyan-500/30',
    badgeBg: 'bg-cyan-500/20',
    badgeText: 'text-cyan-300',
    accent: '#06b6d4',
  },
  slate: {
    border: 'border-slate-500/35 hover:border-slate-400/60',
    borderSelected: 'border-slate-300 ring-2 ring-slate-400/30',
    bg: 'bg-slate-900/30',
    headerBg: 'bg-slate-900/80 border-slate-600/30',
    badgeBg: 'bg-slate-700/40',
    badgeText: 'text-slate-300',
    accent: '#64748b',
  },
};

export const GroupFrameNode: React.FC<NodeProps> = ({ id, data, selected }) => {
  const frameData = (data || {}) as unknown as CanvasFrameData;
  const nodes = useCanvasStore((s) => s.nodes);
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

  const theme = COLOR_MAP[frameData?.color as FrameThemeColor] || COLOR_MAP.indigo;
  const childIds = new Set(frameData?.childNodeIds || []);
  const childNodes = nodes.filter((n) => childIds.has(n.id));
  const childCount = childNodes.length;
  const readyCount = childNodes.filter((n) => Boolean(n.data?.resultImageUrl)).length;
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
      className={`relative w-full h-full rounded-3xl border-2 border-dashed transition-colors select-none ${
        theme.bg
      } ${selected ? theme.borderSelected : theme.border}`}
      style={{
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
          lineClassName="!border-indigo-400 !border-dashed"
          handleClassName="!h-3 !w-3 !bg-indigo-500 !rounded-full !border-2 !border-white !shadow-lg"
          onResize={(_, { width, height }) => {
            updateFrameData(id, { width, height });
          }}
        />
      )}

      {/* Frame Header Bar */}
      <div
        className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-t-2xl border-b backdrop-blur-md transition-all ${
          theme.headerBg
        } ${isCollapsed ? 'rounded-b-2xl border-b-0' : ''}`}
      >
        {/* Left Section: Collapse button, Title, and Node Count Tag */}
        <div className="flex items-center gap-2 max-w-[65%]">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleFrameCollapse(id);
            }}
            className="p-1 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white transition-colors"
            title={isCollapsed ? '展开画框' : '折叠画框'}
          >
            {isCollapsed ? (
              <ChevronRight className="w-4 h-4 text-indigo-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-indigo-400" />
            )}
          </button>

          <Folder className="w-4 h-4 text-slate-300 shrink-0" style={{ color: theme.accent }} />

          {isEditingTitle ? (
            <input
              ref={titleInputRef}
              type="text"
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              onBlur={handleSaveTitle}
              onKeyDown={handleKeyDown}
              className="bg-slate-900 border border-white/20 rounded-lg px-2 py-0.5 text-xs text-white font-medium outline-none focus:border-indigo-500 w-44"
            />
          ) : (
            <span
              onDoubleClick={() => setIsEditingTitle(true)}
              className="font-semibold text-slate-100 text-xs truncate cursor-pointer hover:text-indigo-300 transition-colors flex items-center gap-1.5"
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
              className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-indigo-300 disabled:opacity-40 transition-colors flex items-center gap-1"
              title="Auto-Layout: 自动排列对齐画框内节点"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>

            {showLayoutMenu && (
              <div
                className="absolute right-0 top-full mt-1.5 p-1.5 bg-slate-900/95 border border-white/15 rounded-2xl shadow-2xl backdrop-blur-xl flex flex-col gap-1 min-w-[140px] z-50 animate-fade-in"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-2 py-1 text-[10px] text-slate-400 font-semibold border-b border-white/10">
                  📐 自动排版模式
                </div>
                <button
                  type="button"
                  onClick={() => {
                    autoLayoutFrame(id, 'row');
                    setShowLayoutMenu(false);
                    toast('➡️ 已将画框内节点按水平流式对齐！', 'success');
                  }}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-xs text-slate-200 hover:text-white transition-colors text-left"
                >
                  <Rows className="w-3.5 h-3.5 text-indigo-400" />
                  <span>水平流式 (Row)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    autoLayoutFrame(id, 'grid');
                    setShowLayoutMenu(false);
                    toast('⊞ 已将画框内节点按双列网格对齐！', 'success');
                  }}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-xs text-slate-200 hover:text-white transition-colors text-left"
                >
                  <Grid className="w-3.5 h-3.5 text-pink-400" />
                  <span>双列网格 (Grid)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    autoLayoutFrame(id, 'column');
                    setShowLayoutMenu(false);
                    toast('⬇️ 已将画框内节点按纵向时间线堆叠！', 'success');
                  }}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-xs text-slate-200 hover:text-white transition-colors text-left"
                >
                  <Columns className="w-3.5 h-3.5 text-emerald-400" />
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
              className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white transition-colors"
              title="更换画框配色"
            >
              <Palette className="w-3.5 h-3.5" />
            </button>

            {showColorPicker && (
              <div
                className="absolute right-0 top-full mt-1.5 p-2 bg-slate-900/95 border border-white/15 rounded-2xl shadow-2xl backdrop-blur-xl flex items-center gap-1.5 z-50 animate-fade-in"
                onClick={(e) => e.stopPropagation()}
              >
                {(
                  ['indigo', 'purple', 'emerald', 'amber', 'rose', 'cyan', 'slate'] as FrameThemeColor[]
                ).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      updateFrameData(id, { color: c });
                      setShowColorPicker(false);
                      toast(`画框主题色已切换为 ${c}`, 'info');
                    }}
                    className="w-5 h-5 rounded-full flex items-center justify-center transition-transform hover:scale-110"
                    style={{ backgroundColor: COLOR_MAP[c].accent }}
                  >
                    {frameData.color === c && <Check className="w-3 h-3 text-white" />}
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
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-indigo-300 disabled:opacity-40 transition-colors"
            title="一键出图：触发画框内所有待出图节点"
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
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-emerald-300 disabled:opacity-40 transition-colors"
            title="一键打包下载画框内全部已生成图像"
          >
            <Download className="w-3.5 h-3.5" />
          </button>

          {/* Ungroup */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              ungroupFrame(id);
              toast('📦 已解散画框编组（保留内部所有节点）', 'info');
            }}
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-amber-300 transition-colors"
            title="解散编组 (Ungroup - 保留节点)"
          >
            <Ungroup className="w-3.5 h-3.5" />
          </button>

          {/* Delete Frame */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              deleteFrame(id, true);
              toast('🗑️ 已删除画框及其内部全部子节点', 'info');
            }}
            className="p-1.5 rounded-lg hover:bg-red-500/20 text-slate-400 hover:text-red-400 transition-colors"
            title="彻底删除画框与内部节点"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Collapsed state prompt */}
      {isCollapsed && (
        <div className="px-4 py-2 text-[11px] text-slate-400 italic flex items-center justify-between">
          <span>画框已折叠，内部节点已暂隐以释放画布空间</span>
          <span className="text-indigo-400 cursor-pointer hover:underline" onClick={() => toggleFrameCollapse(id)}>
            点击展开
          </span>
        </div>
      )}
    </div>
  );
};
