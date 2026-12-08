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
  ArrowRight,
  Minus,
  Square,
  Circle,
  Triangle,
  Sliders,
} from 'lucide-react';
import {
  CanvasSketchNodeData,
  CanvasSketchStroke,
  SketchToolType,
  SketchFillMode,
} from '../../types';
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

function renderStrokeToContext(
  ctx: CanvasRenderingContext2D,
  stroke: CanvasSketchStroke,
  bgColor: 'dark' | 'light'
) {
  const { type = 'brush', fillMode = 'stroke', points, color, width } = stroke;
  if (!points || points.length === 0) return;

  const isEraser = type === 'eraser';
  const effectiveColor = isEraser ? (bgColor === 'dark' ? '#111114' : '#ffffff') : color;
  const effectiveWidth = isEraser ? width * 2.5 : width;

  ctx.strokeStyle = effectiveColor;
  ctx.fillStyle = effectiveColor;
  ctx.lineWidth = effectiveWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const p0 = points[0];
  const p1 = points[points.length - 1];

  if (type === 'rect') {
    const rx = Math.min(p0.x, p1.x);
    const ry = Math.min(p0.y, p1.y);
    const rw = Math.abs(p1.x - p0.x);
    const rh = Math.abs(p1.y - p0.y);

    if (fillMode === 'fill') {
      ctx.fillRect(rx, ry, rw, rh);
    } else {
      ctx.strokeRect(rx, ry, rw, rh);
    }
  } else if (type === 'circle') {
    const cx = (p0.x + p1.x) / 2;
    const cy = (p0.y + p1.y) / 2;
    const rx = Math.abs(p1.x - p0.x) / 2;
    const ry = Math.abs(p1.y - p0.y) / 2;

    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
    if (fillMode === 'fill') {
      ctx.fill();
    } else {
      ctx.stroke();
    }
  } else if (type === 'triangle') {
    const topX = (p0.x + p1.x) / 2;
    const topY = Math.min(p0.y, p1.y);
    const bottomY = Math.max(p0.y, p1.y);
    const leftX = Math.min(p0.x, p1.x);
    const rightX = Math.max(p0.x, p1.x);

    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.lineTo(rightX, bottomY);
    ctx.lineTo(leftX, bottomY);
    ctx.closePath();

    if (fillMode === 'fill') {
      ctx.fill();
    } else {
      ctx.stroke();
    }
  } else if (type === 'line') {
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
  } else {
    // Freehand brush or eraser
    if (points.length < 2) {
      ctx.beginPath();
      ctx.arc(p0.x, p0.y, effectiveWidth / 2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.stroke();
  }
}

const SketchNodeComponent: React.FC<NodeProps<any>> = ({ id, data, selected }) => {
  const sketchData = data as CanvasSketchNodeData;
  const updateNodeData = useCanvasStore((s) => s.updateNodeData);
  const deleteNode = useCanvasStore((s) => s.deleteNode);
  const evolveFromSketch = useCanvasStore((s) => s.evolveFromSketch);
  const { toast } = useToast();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tool, setTool] = useState<SketchToolType>('brush');
  const [fillMode, setFillMode] = useState<SketchFillMode>('stroke');
  const [strokeWidth, setStrokeWidth] = useState<number>(sketchData.strokeWidth || 4);
  const [strokeColor, setStrokeColor] = useState<string>(sketchData.strokeColor || '#ffffff');
  const [bgColor, setBgColor] = useState<'dark' | 'light'>(sketchData.backgroundColor || 'dark');
  const [isDrawing, setIsDrawing] = useState(false);
  const [strokes, setStrokes] = useState<CanvasSketchStroke[]>(sketchData.strokes || []);
  const [startPoint, setStartPoint] = useState<{ x: number; y: number } | null>(null);
  const [currentStrokePoints, setCurrentStrokePoints] = useState<{ x: number; y: number }[]>([]);

  const nodeWidth = (sketchData.width as number) || 400;
  const nodeHeight = (sketchData.height as number) || 470;
  const canvasHeight = Math.max(200, nodeHeight - 175);

  // Redraw all committed strokes onto the canvas
  const redrawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Fill background
    ctx.fillStyle = bgColor === 'dark' ? '#111114' : '#ffffff';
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

    // Render all saved strokes
    strokes.forEach((stroke) => {
      renderStrokeToContext(ctx, stroke, bgColor);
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

  // Pointer event handlers with coordinate transformation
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

  // Constrain endpoint when Shift is pressed (square, circle, or 45-degree angle lines)
  const getConstrainedPoint = (
    p0: { x: number; y: number },
    p1: { x: number; y: number },
    isShift: boolean
  ) => {
    if (!isShift) return p1;

    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;

    if (tool === 'rect' || tool === 'circle' || tool === 'triangle') {
      const side = Math.max(Math.abs(dx), Math.abs(dy));
      return {
        x: p0.x + (dx >= 0 ? side : -side),
        y: p0.y + (dy >= 0 ? side : -side),
      };
    }

    // For line and brush with Shift: lock to nearest 45 degrees
    const angle = Math.atan2(dy, dx);
    const snapAngle = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
    const dist = Math.hypot(dx, dy);

    return {
      x: p0.x + dist * Math.cos(snapAngle),
      y: p0.y + dist * Math.sin(snapAngle),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.stopPropagation();
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);

    const pt = getCanvasCoords(e);
    setIsDrawing(true);
    setStartPoint(pt);
    setCurrentStrokePoints([pt]);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !startPoint) return;
    e.stopPropagation();
    e.preventDefault();

    const rawPt = getCanvasCoords(e);
    const pt = getConstrainedPoint(startPoint, rawPt, e.shiftKey);

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (tool === 'brush' && !e.shiftKey) {
      // Freehand drawing: append point and stroke incrementally
      setCurrentStrokePoints((prev) => [...prev, pt]);
      ctx.beginPath();
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = strokeWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const prevPt = currentStrokePoints[currentStrokePoints.length - 1] || startPoint;
      ctx.moveTo(prevPt.x, prevPt.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
    } else {
      // Geometric shape or shift-constrained straight line:
      // Redraw canvas clean, then draw the live preview shape
      redrawCanvas();
      const previewStroke: CanvasSketchStroke = {
        type: tool === 'brush' && e.shiftKey ? 'line' : tool,
        fillMode,
        points: [startPoint, pt],
        color: tool === 'eraser' ? (bgColor === 'dark' ? '#111114' : '#ffffff') : strokeColor,
        width: strokeWidth,
      };
      renderStrokeToContext(ctx, previewStroke, bgColor);
      setCurrentStrokePoints([startPoint, pt]);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !startPoint) return;
    e.stopPropagation();
    e.preventDefault();
    setIsDrawing(false);

    const rawPt = getCanvasCoords(e);
    const endPt = getConstrainedPoint(startPoint, rawPt, e.shiftKey);

    let committedStroke: CanvasSketchStroke;

    if (tool === 'brush' && !e.shiftKey) {
      committedStroke = {
        type: 'brush',
        fillMode: 'stroke',
        points: currentStrokePoints.length > 1 ? currentStrokePoints : [startPoint, endPt],
        color: strokeColor,
        width: strokeWidth,
      };
    } else {
      committedStroke = {
        type: tool === 'brush' && e.shiftKey ? 'line' : tool,
        fillMode: tool === 'line' || tool === 'eraser' ? 'stroke' : fillMode,
        points: [startPoint, endPt],
        color: tool === 'eraser' ? (bgColor === 'dark' ? '#111114' : '#ffffff') : strokeColor,
        width: strokeWidth,
      };
    }

    const nextStrokes = [...strokes, committedStroke];
    setStrokes(nextStrokes);
    setStartPoint(null);
    setCurrentStrokePoints([]);

    // Auto update thumbnail
    const canvas = canvasRef.current;
    if (canvas) {
      const dataUrl = canvas.toDataURL('image/png');
      updateNodeData(id, {
        sketchDataUrl: dataUrl,
        strokes: nextStrokes,
      });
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
      ctx.fillStyle = bgColor === 'dark' ? '#111114' : '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/png');
      updateNodeData(id, { sketchDataUrl: dataUrl, strokes: [] });
    }, 50);
    toast('🧹 已清空手绘草图板', 'info');
  };

  const handleToggleBg = () => {
    const nextBg = bgColor === 'dark' ? 'light' : 'dark';
    setBgColor(nextBg);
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

  const isShapeTool = tool === 'rect' || tool === 'circle' || tool === 'triangle';

  return (
    <div
      style={{
        width: nodeWidth,
        height: nodeHeight,
      }}
      className={`relative rounded-[var(--r3)] bg-[var(--color-paper-2)] backdrop-blur-2xl border transition-all flex flex-col overflow-hidden select-none ${
        selected
          ? 'studio-node--selected'
          : 'border-white/10 hover:border-white/20'
      }`}
    >
      <NodeResizer
        isVisible={selected}
        minWidth={320}
        minHeight={380}
        onResize={(_, { width, height }) => {
          updateNodeData(id, { width, height }, false);
        }}
        onResizeEnd={() => useCanvasStore.getState().triggerAutoSave()}
      />

      {/* Upstream Target Handle */}
      <Handle
        type="target"
        position={Position.Left}
        id="target"
        className="!w-4 !h-4 !bg-white !border-2 !border-black -ml-2 transition-transform hover:scale-125"
      />

      {/* Header Bar */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--color-rule)] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-1.5 rounded-lg bg-white/10 text-white border border-white/20">
            <Paintbrush className="w-4 h-4" />
          </div>
          <input
            type="text"
            value={sketchData.title || '手绘草图板'}
            onChange={(e) => updateNodeData(id, { title: e.target.value })}
            onMouseDown={(e) => e.stopPropagation()}
            className="bg-transparent text-xs font-semibold text-white focus:outline-none focus:border-b border-white truncate select-text nodrag nopan"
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
            {bgColor === 'dark' ? <Sun className="w-3.5 h-3.5 text-neutral-300" /> : <Moon className="w-3.5 h-3.5 text-neutral-300" />}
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

      {/* Toolbar: Shapes & Tools */}
      <div className="nodrag nopan flex items-center justify-between px-3 py-1.5 border-b border-[var(--color-rule)] text-xs shrink-0 gap-2">
        {/* Shape / Drawing Tools Group */}
        <div className="flex items-center p-0.5 rounded-[var(--r1)] bg-[var(--color-paper-3)] border border-[var(--color-rule)] gap-0.5">
          <button
            type="button"
            onClick={() => setTool('brush')}
            className={`p-1 rounded-md transition-colors ${
              tool === 'brush' ? 'bg-white text-black font-semibold shadow-sm' : 'text-slate-400 hover:text-white'
            }`}
            title="自由画笔 (按住 Shift 画直线)"
          >
            <Paintbrush className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setTool('line')}
            className={`p-1 rounded-md transition-colors ${
              tool === 'line' ? 'bg-white text-black font-semibold shadow-sm' : 'text-slate-400 hover:text-white'
            }`}
            title="直线工具 (按住 Shift 锁定 45°/水平/垂直)"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setTool('rect')}
            className={`p-1 rounded-md transition-colors ${
              tool === 'rect' ? 'bg-white text-black font-semibold shadow-sm' : 'text-slate-400 hover:text-white'
            }`}
            title="矩形工具 (按住 Shift 画正方形)"
          >
            <Square className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setTool('circle')}
            className={`p-1 rounded-md transition-colors ${
              tool === 'circle' ? 'bg-white text-black font-semibold shadow-sm' : 'text-slate-400 hover:text-white'
            }`}
            title="椭圆工具 (按住 Shift 画正圆)"
          >
            <Circle className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setTool('triangle')}
            className={`p-1 rounded-md transition-colors ${
              tool === 'triangle' ? 'bg-white text-black font-semibold shadow-sm' : 'text-slate-400 hover:text-white'
            }`}
            title="三角形工具 (按住 Shift 画等腰正三角形)"
          >
            <Triangle className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setTool('eraser')}
            className={`p-1 rounded-md transition-colors ${
              tool === 'eraser' ? 'bg-white text-black font-semibold shadow-sm' : 'text-slate-400 hover:text-white'
            }`}
            title="橡皮擦"
          >
            <Eraser className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Fill vs Stroke Mode Switcher */}
        {isShapeTool && (
          <div className="flex items-center p-0.5 rounded-lg bg-slate-900 border border-white/10 gap-0.5">
            <button
              type="button"
              onClick={() => setFillMode('stroke')}
              className={`px-1.5 py-0.5 rounded text-[10px] transition-colors ${
                fillMode === 'stroke'
                  ? 'bg-white text-black font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="空心描边模式"
            >
              描边
            </button>
            <button
              type="button"
              onClick={() => setFillMode('fill')}
              className={`px-1.5 py-0.5 rounded text-[10px] transition-colors ${
                fillMode === 'fill'
                  ? 'bg-white text-black font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="实心填充模式"
            >
              填充
            </button>
          </div>
        )}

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

      {/* Secondary Controls: Continuous Stroke Width Slider & Palette */}
      <div className="nodrag nopan flex items-center justify-between px-3 py-1 bg-slate-950/40 border-b border-white/5 text-xs shrink-0 gap-3">
        {/* Continuous Stroke Width Slider */}
        <div className="flex items-center gap-2 flex-1 min-w-[120px]">
          <Sliders className="w-3 h-3 text-cyan-400 shrink-0" />
          <input
            type="range"
            min={1}
            max={36}
            value={strokeWidth}
            onChange={(e) => setStrokeWidth(Number(e.target.value))}
            onMouseDown={(e) => e.stopPropagation()}
            className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-500 nodrag nopan"
            title={`当前笔触粗细: ${strokeWidth}px`}
          />
          <span className="font-mono text-[10px] text-cyan-300 w-7 shrink-0 text-right">
            {strokeWidth}px
          </span>
        </div>

        {/* Color Palette */}
        <div className="flex items-center gap-1 shrink-0">
          {PRESET_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setStrokeColor(c);
                if (tool === 'eraser') setTool('brush');
              }}
              style={{ backgroundColor: c }}
              className={`w-3.5 h-3.5 rounded-full border border-black/40 transition-transform ${
                strokeColor === c && tool !== 'eraser'
                  ? 'ring-2 ring-cyan-400 scale-125'
                  : 'hover:scale-110 opacity-80 hover:opacity-100'
              }`}
              title={`颜色: ${c}`}
            />
          ))}
        </div>
      </div>

      {/* Drawing Canvas Area (nodrag nopan nowheel to prevent canvas pan) */}
      <div
        className="nodrag nopan nowheel relative flex-1 bg-black/40 overflow-hidden cursor-crosshair"
        onMouseDown={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
      >
        <canvas
          ref={canvasRef}
          width={nodeWidth - 4}
          height={canvasHeight}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          className="nodrag nopan nowheel w-full h-full touch-none block"
        />

        {strokes.length === 0 && !isDrawing && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-slate-500/50 text-xs gap-1 select-none">
            <Paintbrush className="w-6 h-6 stroke-1" />
            <span>在此自由手绘涂鸦 (按住 Shift 锁正形/画直线)...</span>
          </div>
        )}
      </div>

      {/* Bottom Footer: Evolve Action */}
      <div className="px-3.5 py-2 bg-slate-950/80 border-t border-white/10 flex items-center justify-between shrink-0">
        <div className="text-[10px] text-slate-400 font-mono flex items-center gap-1.5">
          <span>{strokes.length} 笔画</span>
          <span>·</span>
          <span className="text-white font-medium">
            {tool === 'brush'
              ? '自由笔'
              : tool === 'line'
              ? '直线'
              : tool === 'rect'
              ? '矩形'
              : tool === 'circle'
              ? '圆'
              : tool === 'triangle'
              ? '三角形'
              : '橡皮擦'}
          </span>
          {isShapeTool && (
            <span className="text-slate-500">({fillMode === 'fill' ? '实心' : '描边'})</span>
          )}
        </div>

        <button
          type="button"
          onClick={handleEvolve}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-neutral-200 active:scale-[0.98] text-black text-xs font-semibold shadow-sm transition-all"
          title="将此手绘线稿作为构图参考，在右侧拉出衍生生图框"
        >
          <Sparkles className="w-3.5 h-3.5 text-black" />
          <span>衍生生图框</span>
          <ArrowRight className="w-3 h-3 text-black" />
        </button>
      </div>

      {/* Downstream Connector (Source Handle) */}
      <Handle
        type="source"
        position={Position.Right}
        id="source"
        title="向右拉线至下游生图框：自动作为构图/线稿参考图"
        className="!w-5 !h-5 !bg-white !border-2 !border-black -mr-2.5 transition-all hover:scale-125 hover:shadow-[0_0_10px_rgba(255,255,255,0.9)] cursor-crosshair flex items-center justify-center shadow-lg pointer-events-auto z-20 before:content-[''] before:absolute before:-inset-2.5 before:rounded-full before:pointer-events-auto"
      >
        <span className="w-1.5 h-1.5 rounded-full bg-black opacity-90 pointer-events-none" />
      </Handle>
    </div>
  );
};

export const SketchNode = React.memo(SketchNodeComponent);
