import React, { useState } from 'react';
import { NodeProps, NodeResizer } from '@xyflow/react';
import { StickyNote, Trash2, Check, Palette } from 'lucide-react';
import { CanvasStickyNoteData, StickyNoteColor } from '../../types';
import { useCanvasStore } from '../../store/canvasStore';
import { useToast } from '../common/Toast';

const NOTE_ACCENTS: Record<StickyNoteColor, { dot: string; label: string }> = {
  amber: { dot: '#d97706', label: '琥珀' },
  emerald: { dot: '#059669', label: '翠绿' },
  rose: { dot: '#e11d48', label: '玫瑰' },
  sky: { dot: '#0284c7', label: '天蓝' },
  purple: { dot: '#7c3aed', label: '暮紫' },
};

const StickyNoteNodeComponent: React.FC<NodeProps<any>> = ({ id, data, selected }) => {
  const noteData = data as CanvasStickyNoteData;
  const updateNodeData = useCanvasStore((s) => s.updateNodeData);
  const deleteNode = useCanvasStore((s) => s.deleteNode);
  const { toast } = useToast();

  const currentColor: StickyNoteColor = (noteData.color as StickyNoteColor) || 'amber';
  const accent = NOTE_ACCENTS[currentColor] || NOTE_ACCENTS.amber;

  const [title, setTitle] = useState(noteData.title || '灵感便签');
  const [content, setContent] = useState(noteData.content || '');
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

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

  const handleCopyHex = async (hex: string) => {
    try {
      await navigator.clipboard.writeText(hex);
      setCopiedHex(hex);
      setTimeout(() => setCopiedHex(null), 1500);
      toast(`已复制色彩代码: ${hex}`, 'success');
    } catch {
      toast('复制失败', 'error');
    }
  };

  return (
    <div
      data-testid="sticky-note-card"
      style={{
        width: noteData.width || 280,
        minHeight: noteData.height || 220,
        backgroundColor: `color-mix(in oklab, var(--surf1) 93%, ${accent.dot} 7%)`,
        borderColor: selected ? 'var(--ink0)' : 'var(--rule0)',
        boxShadow: 'var(--shadow-float-mid)',
      }}
      className={`sticky-note-card relative flex flex-col rounded-2xl border p-3.5 font-sans backdrop-blur-xl transition-colors select-text ${
        selected ? 'studio-node--selected' : ''
      }`}
    >
      <NodeResizer
        isVisible={selected}
        minWidth={200}
        minHeight={150}
        lineClassName="!border-[var(--ink1)]"
        handleClassName="!w-2.5 !h-2.5 !bg-[var(--ink0)] !rounded-full"
        onResize={(_, params) => {
          updateNodeData(id, { width: params.width, height: params.height }, false);
        }}
        onResizeEnd={() => useCanvasStore.getState().triggerAutoSave()}
      />

      {/* Unified Header bar */}
      <div
        style={{ borderColor: 'var(--rule0)' }}
        className="mb-2 flex items-center justify-between gap-2 border-b pb-2"
      >
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <StickyNote className="h-3.5 w-3.5 shrink-0" style={{ color: accent.dot }} />
          <input
            type="text"
            value={title}
            onChange={handleTitleChange}
            onMouseDown={(e) => e.stopPropagation()}
            placeholder="便签标题..."
            style={{ backgroundColor: 'transparent', borderColor: 'transparent', color: 'var(--ink0)' }}
            className="sticky-note-input w-full truncate border-0 bg-transparent font-sans text-[13.5px] font-semibold tracking-normal focus:outline-none select-text nodrag nopan placeholder:text-[var(--ink2)]"
          />
        </div>

        {/* Unified Color Dots & Delete */}
        <div className="flex shrink-0 items-center gap-1">
          {(Object.keys(NOTE_ACCENTS) as StickyNoteColor[]).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => handleColorChange(c)}
              style={{ backgroundColor: NOTE_ACCENTS[c].dot }}
              className={`h-2.5 w-2.5 rounded-full transition-transform ${
                currentColor === c ? 'scale-125 ring-1 ring-[var(--ink0)]' : 'opacity-65 hover:opacity-100'
              }`}
              title={`切换至${NOTE_ACCENTS[c].label}标记`}
              aria-label={`切换至${NOTE_ACCENTS[c].label}标记`}
            />
          ))}

          <button
            type="button"
            onClick={() => deleteNode(id)}
            className="ml-1 rounded-md p-1 text-[var(--ink2)] transition-colors hover:bg-[var(--color-bad-soft)] hover:text-[var(--color-bad)]"
            title="删除便签"
            aria-label="删除便签"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Interactive Palette Swatch Ribbon if palette data is attached */}
      {noteData.palette && noteData.palette.length > 0 && (
        <div
          style={{ borderColor: 'var(--rule0)', backgroundColor: 'var(--surf2)' }}
          className="mb-2 space-y-1.5 rounded-xl border p-1.5"
        >
          <div className="flex items-center justify-between text-[12px] font-medium text-[var(--ink1)]">
            <span className="flex items-center gap-1">
              <Palette className="h-3.5 w-3.5 text-[var(--ink2)]" />
              <span>色彩标尺萃取 ({noteData.palette.length}阶)</span>
            </span>
            <span className="text-[11px] font-normal text-[var(--ink2)]">点击色块复制 HEX</span>
          </div>
          <div className="flex gap-1 overflow-x-auto pb-0.5">
            {noteData.palette.map((c, idx) => (
              <div
                key={idx}
                onClick={() => handleCopyHex(c.hex)}
                style={{ backgroundColor: c.hex, borderColor: 'var(--rule0)' }}
                className="group relative flex h-6 min-w-[28px] flex-1 cursor-pointer items-center justify-center rounded-md border transition-transform hover:scale-110"
                title={`${c.name} (${c.hex}): ${c.percentage}%`}
              >
                {copiedHex === c.hex && (
                  <Check className={`h-3 w-3 ${c.isDark ? 'text-white' : 'text-black'}`} />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Unified Transparent Content Textarea */}
      <textarea
        value={content}
        onChange={handleContentChange}
        onMouseDown={(e) => e.stopPropagation()}
        placeholder="在此快速记录设计思路、色彩指引、待调整的提示词词组或评审批注..."
        style={{ backgroundColor: 'transparent', borderColor: 'transparent', color: 'var(--ink0)' }}
        className="sticky-note-textarea w-full flex-1 resize-none border-0 bg-transparent font-sans text-[13px] font-normal leading-relaxed focus:outline-none select-text nodrag nopan nowheel placeholder:text-[var(--ink2)]"
      />

      {/* Unified Footer */}
      <div
        style={{ borderColor: 'var(--rule0)' }}
        className="mt-auto flex items-center justify-between border-t pt-2 font-sans text-[11.5px] font-normal text-[var(--ink2)]"
      >
        <span>便签 · 独立批注</span>
        <span>{content.length} 字符</span>
      </div>
    </div>
  );
};

export const StickyNoteNode = React.memo(StickyNoteNodeComponent);
