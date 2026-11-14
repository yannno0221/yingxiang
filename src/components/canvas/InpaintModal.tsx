import React, { useRef, useState, useEffect } from 'react';
import {
  Paintbrush,
  Eraser,
  RotateCcw,
  Sparkles,
  X,
  Sliders,
  Layers,
  CheckCircle,
} from 'lucide-react';
import { useCanvasStore } from '../../store/canvasStore';
import { useToast } from '../common/Toast';

interface InpaintModalProps {
  nodeId: string;
  imageUrl: string;
  originalPrompt: string;
  isOpen: boolean;
  onClose: () => void;
}

export const InpaintModal: React.FC<InpaintModalProps> = ({
  nodeId,
  imageUrl,
  originalPrompt,
  isOpen,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [brushSize, setBrushSize] = useState(30);
  const [brushMode, setBrushMode] = useState<'brush' | 'eraser'>('brush');
  const [prompt, setPrompt] = useState(originalPrompt);
  const [inpaintPrompt, setInpaintPrompt] = useState('');
  const [strength, setStrength] = useState(0.75);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasPainted, setHasPainted] = useState(false);

  const triggerInpaint = useCanvasStore((s) => s.triggerInpaint);
  const { toast } = useToast();

  // Load and render background image onto canvas
  useEffect(() => {
    if (!isOpen) return;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const maxDim = 520;
      let w = img.naturalWidth || img.width;
      let h = img.naturalHeight || img.height;

      if (w > maxDim || h > maxDim) {
        if (w > h) {
          h = Math.round((h * maxDim) / w);
          w = maxDim;
        } else {
          w = Math.round((w * maxDim) / h);
          h = maxDim;
        }
      }

      canvas.width = w;
      canvas.height = h;

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, w, h);
      }
    };
    img.src = imageUrl;
  }, [isOpen, imageUrl]);

  if (!isOpen) return null;

  const getCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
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

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    setIsDrawing(true);
    setHasPainted(true);
    draw(e);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    draw(e);
  };

  const handleMouseUp = () => {
    setIsDrawing(false);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { x, y } = getCanvasCoords(e);

    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (brushMode === 'brush') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = 'rgba(236, 72, 153, 0.75)'; // Bright magenta mask
      ctx.fillStyle = 'rgba(236, 72, 153, 0.75)';
    } else {
      ctx.globalCompositeOperation = 'destination-out';
    }

    ctx.beginPath();
    ctx.arc(x, y, brushSize / 2, 0, Math.PI * 2);
    ctx.fill();
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setHasPainted(false);
  };

  const handleStartInpaint = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const maskDataUrl = canvas.toDataURL('image/png');
    const finalPrompt = inpaintPrompt.trim()
      ? `${inpaintPrompt.trim()} (Inpainting focused on masked region), ${prompt}`
      : `${prompt}, refined and re-imagined details in masked area`;

    toast('🖌️ 正在根据涂抹蒙版生成局部重绘子节点...', 'info');
    onClose();

    if (triggerInpaint) {
      await triggerInpaint(nodeId, maskDataUrl, finalPrompt, strength);
      toast('✨ 局部重绘节点已生成！', 'success');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 select-none animate-fade-in">
      <div className="w-full max-w-4xl max-h-[92vh] rounded-3xl bg-slate-900 border border-white/15 shadow-2xl flex flex-col overflow-hidden text-xs">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-white/[0.02]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-pink-500/20 text-pink-400 border border-pink-500/30">
              <Paintbrush className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-semibold text-sm text-slate-100">
                局部重绘与涂抹蒙版编辑器 (Inpainting Editor)
              </h3>
              <p className="text-[11px] text-slate-400">
                在需要替换或重构的区域涂抹蒙版，输入修改提示词生成重绘分支
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
          {/* Canvas Painting Area */}
          <div
            ref={containerRef}
            className="flex-1 bg-slate-950 flex items-center justify-center p-6 relative overflow-hidden"
          >
            <div className="relative rounded-2xl overflow-hidden shadow-2xl border border-white/10 inline-block bg-[radial-gradient(#334155_1px,transparent_1px)] [background-size:12px_12px]">
              {/* Underlying Image */}
              <img
                src={imageUrl}
                alt="Original"
                className="max-h-[460px] max-w-full object-contain pointer-events-none select-none block"
              />

              {/* Painting Mask Overlay Canvas */}
              <canvas
                ref={canvasRef}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
                className="absolute inset-0 w-full h-full cursor-crosshair touch-none"
              />
            </div>

            {!hasPainted && (
              <div className="absolute bottom-8 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full bg-slate-900/90 backdrop-blur-md border border-white/10 text-[11px] text-pink-300 pointer-events-none animate-pulse">
                🖌️ 请按住鼠标在画面上涂抹需要重绘的区域
              </div>
            )}
          </div>

          {/* Tools & Parameter Sidebar */}
          <div className="w-full md:w-80 border-t md:border-t-0 md:border-l border-white/10 p-5 space-y-4 bg-slate-900/60 overflow-y-auto">
            {/* Tool Selection */}
            <div className="space-y-2">
              <label className="text-slate-300 font-medium block">画笔模式</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setBrushMode('brush')}
                  className={`flex items-center justify-center gap-2 py-2 rounded-xl border transition-all ${
                    brushMode === 'brush'
                      ? 'bg-pink-600/30 border-pink-500 text-pink-200'
                      : 'border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  <Paintbrush className="w-3.5 h-3.5" />
                  <span>涂抹画笔</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBrushMode('eraser')}
                  className={`flex items-center justify-center gap-2 py-2 rounded-xl border transition-all ${
                    brushMode === 'eraser'
                      ? 'bg-pink-600/30 border-pink-500 text-pink-200'
                      : 'border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span>橡皮擦除</span>
                </button>
              </div>
            </div>

            {/* Brush Size Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">画笔粗细 (Size)</span>
                <span className="font-mono text-pink-400">{brushSize} px</span>
              </div>
              <input
                type="range"
                min={8}
                max={90}
                value={brushSize}
                onChange={(e) => setBrushSize(Number(e.target.value))}
                className="w-full accent-pink-500 bg-slate-800 rounded-lg cursor-pointer"
              />
            </div>

            {/* Reset Button */}
            <button
              onClick={handleClear}
              className="w-full py-1.5 rounded-xl border border-white/10 text-slate-400 hover:text-white hover:bg-white/5 flex items-center justify-center gap-1.5 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>清空涂抹蒙版</span>
            </button>

            <div className="border-t border-white/10 pt-3 space-y-2">
              <label className="text-slate-300 font-medium block">
                局部重绘新构想 (Inpaint Prompt)
              </label>
              <textarea
                value={inpaintPrompt}
                onChange={(e) => setInpaintPrompt(e.target.value)}
                placeholder="例如: 佩戴发光的金色机械护目镜、将背景替换为赛博雨夜霓虹..."
                rows={3}
                className="w-full bg-slate-950 border border-white/10 rounded-xl p-2.5 text-xs text-slate-200 placeholder-slate-500 focus:border-pink-500 outline-none resize-none font-sans"
              />
            </div>

            {/* Denoising Strength */}
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">重绘偏离强度 (Denoise)</span>
                <span className="font-mono text-pink-400">{Math.round(strength * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.2}
                max={1.0}
                step={0.05}
                value={strength}
                onChange={(e) => setStrength(Number(e.target.value))}
                className="w-full accent-pink-500 bg-slate-800 rounded-lg cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-white/10 bg-white/[0.02] flex items-center justify-between">
          <div className="text-[11px] text-slate-500">
            {hasPainted ? '已涂抹蒙版区域' : '未检测到蒙版 (将基于全图重绘)'}
          </div>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 transition-colors"
            >
              取消
            </button>
            <button
              onClick={handleStartInpaint}
              className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-pink-600 to-indigo-600 hover:from-pink-500 hover:to-indigo-500 text-white font-semibold shadow-lg shadow-pink-600/30 transition-all active:scale-95"
            >
              <Sparkles className="w-4 h-4" />
              <span>生成重绘子节点</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
