import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Handle, Position, NodeProps, NodeResizer } from '@xyflow/react';
import {
  Paintbrush,
  Eraser,
  RotateCcw,
  Undo2,
  Trash2,
  Sparkles,
  Sun,
  Moon,
  Layers,
  ArrowRight,
} from 'lucide-react';
import { CanvasSketchNodeData, CanvasSketchStroke } from '../../types';
import { useCanvasStore } from '../../store/canvasStore';
import { useToast } from '../common/Toast';

const PRESET_COLORS = [
  '#ffffff', // White
  '#06b6d4', // Cyan
  '#f43f5e', // Rose
  '#eab308', // Amber
  '#10b981', // Emerald
  '#000000', // Black
];

const PRESET_WIDTHS = [2, 4, 8, 16];

export const SketchNode: React.FC<NodeProps<any>> = ({ id, data, selected }) => {
  const sketchData = data as CanvasSketchNodeData;
  const updateNodeData = useCanvasStore((s) => s.updateNodeData);
  const deleteNode = useCanvasStore((s) => s.deleteNode);
  const evolveFromSketch = useCanvasStore((s) => s.evolveFromSketch);
  const { toast } = useToast();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tool, setTool] = useState<'brush' | 'eraser'>('brush');
  const [strokeWidth, setStrokeWidth] = useState<number>(sketchData.strokeWidth || 4);
  const [strokeColor, setStrokeColor] = useState<string>(sketchData.strokeColor || '#ffffff');
  const [bgColor, setBgColor] = useState<'dark' | 'light'>(sketchData.backgroundColor || 'dark');
  const [isDrawing, setIsDrawing] = useState(false);
  const [strokes, setStrokes] = useState<CanvasSketchStroke[]>(sketchData.strokes || []);
  const [currentStroke, setCurrentStroke] = useState<{ x: number; y: number }[]>([]);

  const nodeWidth = (sketchData.width as number) || 380;
  const nodeHeight = (sketchData.height as number) || 450;
  const canvasHeight = Math.max(200, nodeHeight - 145);

  // Redraw all strokes onto the canvas
  const redrawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Fill background
    ctx.fillStyle = bgColor === 'dark' ? '#090d16' : '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw grid guide pattern
    ctx.strokeStyle = bgColor === 'dark' ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.05)';
    ctx.lineWidth = 1;
    const gridSize = 24;
    for (let x = 0; x < canvas.width; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y < canvas.height; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    // Render strokes
    strokes.forEach((stroke) => {
      if (stroke.points.length < 2) return;
      ctx.beginPath();
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
      for (let i = 1; i < stroke.points.length; i++) {
        ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
      }
      ctx.stroke();
    });
  }, [bgColor, strokes]);

  useEffect(() => {
    redrawCanvas();
  }, [redrawCanvas, nodeWidth, canvasHeight]);

  // Sync sketch dataUrl back to store
  const syncDataUrl = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    updateNodeData(id, {
      sketchDataUrl: dataUrl,
      strokes,
      strokeWidth,
      strokeColor,
      backgroundColor: bgColor,
    });
  }, [id, strokes, strokeWidth, strokeColor, bgColor, updateNodeData]);

  // Pointer event handlers for drawing
  const getCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.stopPropagation();
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);

    const pt = getCanvasCoords(e);
    setIsDrawing(true);
    setCurrentStroke([pt]);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.beginPath();
    ctx.strokeStyle = tool === 'eraser' ? (bgColor === 'dark' ? '#090d16' : '#ffffff') : strokeColor;
    ctx.lineWidth = tool === 'eraser' ? strokeWidth * 2.5 : strokeWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.moveTo(pt.x, pt.y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    e.stopPropagation();
    const pt = getCanvasCoords(e);
    setCurrentStroke((prev) => [...prev, pt]);

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    e.stopPropagation();
    setIsDrawing(false);

    if (currentStroke.length > 0) {
      const newStroke: CanvasSketchStroke = {
        points: currentStroke,
        color: tool === 'eraser' ? (bgColor === 'dark' ? '#090d16' : '#ffffff') : strokeColor,
        width: tool === 'eraser' ? strokeWidth * 2.5 : strokeWidth,
      };
      const nextStrokes = [...strokes, newStroke];
      setStrokes(nextStrokes);
      setCurrentStroke([]);

      // Auto update thumbnail
      const canvas = canvasRef.current;
      if (canvas) {
        const dataUrl = canvas.toDataURL('image/png');
        updateNodeData(id, {
          sketchDataUrl: dataUrl,
          strokes: nextStrokes,
        });
      }
    }
  };

  const handleUndo = () => {
    if (strokes.length === 0) return;
    const nextStrokes = strokes.slice(0, -1);
    setStrokes(nextStrokes);
    setTimeout(syncDataUrl, 50);
  };

  const handleClear = () => {
    setStrokes([]);
    setTimeout(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = bgColor === 'dark' ? '#090d16' : '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/png');
      updateNodeData(id, { sketchDataUrl: dataUrl, strokes: [] });
    }, 50);
    toast('🧹 已清空手绘草图板', 'info');
  };

  const handleToggleBg = () => {
    const nextBg = bgColor === 'dark' ? 'light' : 'dark';
    setBgColor(nextBg);
    // If switching to light bg and strokeColor is white, switch to black for contrast
    if (nextBg === 'light' && strokeColor === '#ffffff') {
      setStrokeColor('#000000');
    } else if (nextBg === 'dark' && strokeColor === '#000000') {
      setStrokeColor('#ffffff');
    }
    updateNodeData(id, { backgroundColor: nextBg });
  };

  const handleEvolve = () => {
    const childId = evolveFromSketch(id);
    if (childId) {
      toast('🚀 已从手绘线稿成功衍生生图框！', 'success');
    }
  };

  return (
    <div
      style={{
        width: nodeWidth,
        height: nodeHeight,
      }}
      className={`relative rounded-3xl bg-slate-900/90 backdrop-blur-2xl border-2 transition-all shadow-2xl flex flex-col overflow-hidden ${
        selected
          ? 'border-cyan-500 shadow-cyan-500/20 ring-2 ring-cyan-500/40'
          : 'border-white/10 hover:border-white/20'
      }`}
    >
      <NodeResizer
        isVisible={selected}
        minWidth={300}
        minHeight={360}
        onResize={(_, { width, height }) => {
          updateNodeData(id, { width, height });
        }}
      />

      {/* Upstream Target Handle */}
      <Handle
        type="target"
        position={Position.Left}
        id="target"
        className="!w-4 !h-4 !bg-cyan-500 !border-2 !border-slate-900 -ml-2 transition-transform hover:scale-125"
      />

      {/* Header Bar */}
      <div className="flex items-center justify-between px-3.5 py-2.5 bg-slate-950/70 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-1.5 rounded-lg bg-cyan-500/20 text-cyan-300">
            <Paintbrush className="w-4 h-4" />
          </div>
          <input
            type="text"
            value={sketchData.title || '手绘草图板'}
            onChange={(e) => updateNodeData(id, { title: e.target.value })}
            className="bg-transparent text-xs font-semibold text-white focus:outline-none focus:border-b border-cyan-500 truncate"
            placeholder="草图名称..."
          />
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleToggleBg}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            title={bgColor === 'dark' ? '切换为亮白底画布 (白描线稿)' : '切换为暗黑底画布 (极客荧光)'}
          >
            {bgColor === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-cyan-300" />}
          </button>
          <button
            type="button"
            onClick={() => deleteNode(id)}
            className="p-1 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-white/10 transition-colors"
            title="删除草图板"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Toolbar: Tools, Palette & Stroke Width */}
      <div className="flex items-center justify-between px-3 py-1.5 bg-slate-950/40 border-b border-white/5 text-xs shrink-0">
        {/* Tool Mode: Brush vs Eraser */}
        <div className="flex items-center p-0.5 rounded-lg bg-slate-900 border border-white/10">
          <button
            type="button"
            onClick={() => setTool('brush')}
            className={`p-1 rounded-md transition-colors ${
              tool === 'brush' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
            title="画笔模式"
          >
            <Paintbrush className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setTool('eraser')}
            className={`p-1 rounded-md transition-colors ${
              tool === 'eraser' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
            title="橡皮擦"
          >
            <Eraser className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Stroke Width Selector */}
        <div className="flex items-center gap-1">
          {PRESET_WIDTHS.map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => setStrokeWidth(w)}
              className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-mono border transition-all ${
                strokeWidth === w
                  ? 'bg-cyan-600/30 border-cyan-500 text-cyan-200 font-bold'
                  : 'bg-white/5 border-white/5 text-slate-400 hover:text-white'
              }`}
              title={`笔刷线宽: ${w}px`}
            >
              {w}
            </button>
          ))}
        </div>

        {/* Color Palette */}
        <div className="flex items-center gap-1">
          {PRESET_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setStrokeColor(c);
                if (tool === 'eraser') setTool('brush');
              }}
              style={{ backgroundColor: c }}
              className={`w-4 h-4 rounded-full border border-black/40 transition-transform ${
                strokeColor === c && tool === 'brush'
                  ? 'ring-2 ring-cyan-400 scale-125'
                  : 'hover:scale-110 opacity-80 hover:opacity-100'
              }`}
              title={`颜色: ${c}`}
            />
          ))}
        </div>

        {/* Action Buttons: Undo & Clear */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={strokes.length === 0}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 disabled:opacity-30 transition-colors"
            title="撤销上一笔"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="p-1 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-white/10 transition-colors"
            title="清空画板"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Drawing Canvas Area */}
      <div className="relative flex-1 bg-black/40 overflow-hidden cursor-crosshair">
        <canvas
          ref={canvasRef}
          width={nodeWidth - 4}
          height={canvasHeight}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          className="w-full h-full touch-none block"
        />

        {strokes.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-slate-500/50 text-xs gap-1 select-none">
            <Paintbrush className="w-6 h-6 stroke-1" />
            <span>在此自由涂鸦手绘构图...</span>
          </div>
        )}
      </div>

      {/* Bottom Footer: Evolve Action */}
      <div className="px-3.5 py-2.5 bg-slate-950/70 border-t border-white/10 flex items-center justify-between shrink-0">
        <span className="text-[10px] text-slate-400 font-mono">
          {strokes.length} 笔画 · {bgColor === 'dark' ? '暗色' : '亮色'}画板
        </span>

        <button
          type="button"
          onClick={handleEvolve}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white text-xs font-semibold shadow-md shadow-cyan-600/30 transition-all active:scale-95"
          title="将此手绘线稿作为构图参考，在右侧拉出衍生生图框"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>衍生生图框</span>
          <ArrowRight className="w-3 h-3" />
        </button>
      </div>

      {/* Downstream Connector (Source Handle) */}
      <Handle
        type="source"
        position={Position.Right}
        id="source"
        title="向右拉线至下游生图框：自动作为构图/线稿参考图"
        className="!w-5 !h-5 !bg-cyan-500 !border-2 !border-slate-900 -mr-2.5 transition-transform hover:scale-125 hover:!bg-cyan-400 cursor-crosshair flex items-center justify-center shadow-lg shadow-cyan-500/40"
      >
        <span className="w-1.5 h-1.5 rounded-full bg-white opacity-90 pointer-events-none" />
      </Handle>
    </div>
  );
};
