import React, { useState } from 'react';
import { NodeProps, NodeResizer } from '@xyflow/react';
import { StickyNote, Trash2, Pin } from 'lucide-react';
import { CanvasStickyNoteData, StickyNoteColor } from '../../types';
import { useCanvasStore } from '../../store/canvasStore';

const COLOR_THEMES: Record<
  StickyNoteColor,
  {
    bg: string;
    border: string;
    text: string;
    placeholder: string;
    pill: string;
    accent: string;
  }
> = {
  amber: {
    bg: 'bg-amber-950/80',
    border: 'border-amber-500/50',
    text: 'text-amber-100',
    placeholder: 'placeholder-amber-400/40',
    pill: 'bg-amber-500',
    accent: 'text-amber-400',
  },
  emerald: {
    bg: 'bg-emerald-950/80',
    border: 'border-emerald-500/50',
    text: 'text-emerald-100',
    placeholder: 'placeholder-emerald-400/40',
    pill: 'bg-emerald-500',
    accent: 'text-emerald-400',
  },
  rose: {
    bg: 'bg-rose-950/80',
    border: 'border-rose-500/50',
    text: 'text-rose-100',
    placeholder: 'placeholder-rose-400/40',
    pill: 'bg-rose-500',
    accent: 'text-rose-400',
  },
  sky: {
    bg: 'bg-sky-950/80',
    border: 'border-sky-500/50',
    text: 'text-sky-100',
    placeholder: 'placeholder-sky-400/40',
    pill: 'bg-sky-500',
    accent: 'text-sky-400',
  },
  purple: {
    bg: 'bg-purple-950/80',
    border: 'border-purple-500/50',
    text: 'text-purple-100',
    placeholder: 'placeholder-purple-400/40',
    pill: 'bg-purple-500',
    accent: 'text-purple-400',
  },
};

export const StickyNoteNode: React.FC<NodeProps<any>> = ({ id, data, selected }) => {
  const noteData = data as CanvasStickyNoteData;
  const updateNodeData = useCanvasStore((s) => s.updateNodeData);
  const deleteNode = useCanvasStore((s) => s.deleteNode);

  const currentColor: StickyNoteColor = (noteData.color as StickyNoteColor) || 'amber';
  const theme = COLOR_THEMES[currentColor] || COLOR_THEMES.amber;

  const [title, setTitle] = useState(noteData.title || '灵感便签');
  const [content, setContent] = useState(noteData.content || '');

  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setTitle(val);
    updateNodeData(id, { title: val });
  };

  const handleContentChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setContent(val);
    updateNodeData(id, { content: val });
  };

  const handleColorChange = (newColor: StickyNoteColor) => {
    updateNodeData(id, { color: newColor });
  };

  return (
    <div
      style={{
        width: noteData.width || 280,
        minHeight: noteData.height || 220,
      }}
      className={`relative rounded-2xl backdrop-blur-xl border-2 transition-all shadow-2xl flex flex-col p-3.5 select-text ${
        theme.bg
      } ${theme.border} ${
        selected ? 'ring-2 ring-white/60 shadow-black/80' : 'hover:border-white/30'
      }`}
    >
      <NodeResizer
        isVisible={selected}
        minWidth={200}
        minHeight={150}
        lineClassName="!border-white/40"
        handleClassName="!w-2.5 !h-2.5 !bg-white !rounded-full"
        onResize={(_, params) => {
          updateNodeData(id, {
            width: params.width,
            height: params.height,
          });
        }}
      />

      {/* Header bar */}
      <div className="flex items-center justify-between pb-2 border-b border-white/10 mb-2 gap-2">
        <div className="flex items-center gap-1.5 flex-1 min-w-0">
          <StickyNote className={`w-3.5 h-3.5 shrink-0 ${theme.accent}`} />
          <input
            type="text"
            value={title}
            onChange={handleTitleChange}
            placeholder="便签标题..."
            className={`w-full bg-transparent font-semibold text-xs tracking-wide focus:outline-none truncate ${theme.text} ${theme.placeholder}`}
          />
        </div>

        {/* Color picker pills */}
        <div className="flex items-center gap-1 shrink-0">
          {(Object.keys(COLOR_THEMES) as StickyNoteColor[]).map((c) => (
            <button
              key={c}
              onClick={() => handleColorChange(c)}
              className={`w-2.5 h-2.5 rounded-full transition-transform ${COLOR_THEMES[c].pill} ${
                currentColor === c ? 'scale-125 ring-1 ring-white' : 'opacity-60 hover:opacity-100'
              }`}
              title={`切换至 ${c} 颜色`}
            />
          ))}

          <button
            onClick={() => deleteNode(id)}
            className="p-1 rounded-md text-white/40 hover:text-rose-300 hover:bg-rose-500/20 transition-colors ml-1"
            title="删除便签"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Content Textarea */}
      <textarea
        value={content}
        onChange={handleContentChange}
        placeholder="在此快速记录设计思路、色彩指引、待调整的提示词词组或评审批注..."
        className={`w-full flex-1 bg-transparent resize-none focus:outline-none text-xs leading-relaxed ${theme.text} ${theme.placeholder}`}
      />

      {/* Footer subtle tag */}
      <div className="flex items-center justify-between pt-1.5 mt-auto border-t border-white/5 text-[9px] text-white/30 font-mono">
        <span>STICKY NOTE</span>
        <span>{content.length} 字符</span>
      </div>
    </div>
  );
};
