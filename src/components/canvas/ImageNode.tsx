import React, { useState, useRef, useEffect, useMemo } from 'react';
import { CanvasImage } from '../common/CanvasImage';
import { createPortal } from 'react-dom';
import { Handle, Position } from '@xyflow/react';
import {
  Sparkles,
  RefreshCw,
  Sliders,
  Layers,
  Trash2,
  AlertTriangle,
  ImageIcon,
  CheckCircle,
  Star,
  ChevronLeft,
  ChevronRight,
  GitBranch,
  Film,
  Volume2,
  VolumeX,
  Zap,
  Cloud,
  Cpu,
  LayoutGrid,
  Trophy,
  ChevronDown,
  Check,
  DownloadCloud,
  Maximize2,
  X,
  Square,
  Eraser,
  Undo2,
  RotateCcw,
} from 'lucide-react';
import { CanvasNodeData, AspectRatio, Quality, ImageFormat, ImageResolution } from '../../types';
import { knownImageModelCapabilities } from '../../services/imageCapabilities';
import { useCanvasStore } from '../../store/canvasStore';
import { useSettingsStore } from '../../store/settingsStore';
import { AIService } from '../../services/api';
import { PlaceholderGenerator } from '../../services/placeholderGenerator';
import { ImageCacheService } from '../../services/imageCache';
import { MotionModal } from './MotionModal';
import { PromptMatrixService } from '../../services/promptMatrix';
import { MatrixModal } from './MatrixModal';
import { useToast } from '../common/Toast';

const RATIO_OPTIONS: { label: string; value: AspectRatio }[] = [
  { label: '自定比例', value: 'auto' },
  { label: '1:1 方形', value: '1:1' },
  { label: '16:9 宽屏', value: '16:9' },
  { label: '9:16 竖屏', value: '9:16' },
  { label: '4:3 横屏', value: '4:3' },
  { label: '3:4 经典竖屏', value: '3:4' },
  { label: '3:2 相机横', value: '3:2' },
  { label: '2:3 相机竖', value: '2:3' },
  { label: '21:9 宽画幅', value: '21:9' },
];

const OUTPAINT_DIRECTIONS: { label: string; value: 'all' | 'left' | 'right' | 'up' | 'down' }[] = [
  { label: '全向 ↔️↕️', value: 'all' },
  { label: '向左 ⬅️', value: 'left' },
  { label: '向右 ➡️', value: 'right' },
  { label: '向上 ⬆️', value: 'up' },
  { label: '向下 ⬇️', value: 'down' },
];

const OUTPAINT_SCALES: { label: string; value: '1.25x' | '1.5x' | '2x' | '16:9' | '9:16' }[] = [
  { label: '1.25x (轻微)', value: '1.25x' },
  { label: '1.5x (标准)', value: '1.5x' },
  { label: '2.0x (双倍)', value: '2x' },
  { label: '16:9 (横版)', value: '16:9' },
  { label: '9:16 (竖版)', value: '9:16' },
];

interface AnnotationStroke {
  mode: 'mark' | 'erase';
  color: string;
  size: number;
  points: Array<{ x: number; y: number }>;
}

const ANNOTATION_COLORS = [
  { label: '白色', value: '#ffffff' },
  { label: '冷灰', value: '#aeb8c6' },
  { label: '银灰', value: '#748194' },
  { label: '琥珀', value: '#f59e0b' },
] as const;

export const AnnotationCanvas: React.FC<{ nodeId: string; imageUrl: string }> = ({ nodeId, imageUrl }) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement>(null);
  const sourceImageRef = useRef<HTMLImageElement | null>(null);
  const isDrawingRef = useRef(false);
  const strokesRef = useRef<AnnotationStroke[]>([]);
  const redoStrokesRef = useRef<AnnotationStroke[]>([]);
  const currentStrokeRef = useRef<AnnotationStroke | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [hasMarks, setHasMarks] = useState(false);
  const [brushSize, setBrushSize] = useState(30);
  const [brushMode, setBrushMode] = useState<'mark' | 'erase'>('mark');
  const [brushColor, setBrushColor] = useState<string>(ANNOTATION_COLORS[0].value);
  const [strokeCount, setStrokeCount] = useState(0);
  const [redoCount, setRedoCount] = useState(0);
  const { toast } = useToast();
  const cancelAnnotation = useCanvasStore((state) => state.cancelNodeAnnotation);
  const setDraft = useCanvasStore((state) => state.setAnnotationDraft);
  const clearDraft = useCanvasStore((state) => state.clearAnnotationDraft);
  const completeAnnotation = useCanvasStore((state) => state.completeNodeAnnotation);

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const animationFrame = window.requestAnimationFrame(() => dialogRef.current?.focus());
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        cancelAnnotation();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.cancelAnimationFrame(animationFrame);
      window.removeEventListener('keydown', handleKeyDown, true);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [cancelAnnotation]);

  useEffect(() => {
    strokesRef.current = [];
    redoStrokesRef.current = [];
    currentStrokeRef.current = null;
    isDrawingRef.current = false;
    setRedoCount(0);
    setLoaded(false);
    setHasMarks(false);
    setStrokeCount(0);
  }, [imageUrl]);

  const getPoint = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return null;
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return null;
    return {
      x: (event.clientX - bounds.left) * canvas.width / bounds.width,
      y: (event.clientY - bounds.top) * canvas.height / bounds.height,
    };
  };

  const paintStroke = (context: CanvasRenderingContext2D, stroke: AnnotationStroke, isMask: boolean) => {
    if (!stroke.points.length) return;
    context.save();
    context.globalCompositeOperation = !isMask && stroke.mode === 'erase' ? 'destination-out' : 'source-over';
    context.strokeStyle = isMask ? (stroke.mode === 'erase' ? '#000000' : '#ffffff') : stroke.color;
    context.fillStyle = context.strokeStyle;
    context.lineWidth = stroke.size;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    const first = stroke.points[0];
    context.beginPath();
    context.moveTo(first.x, first.y);
    if (stroke.points.length === 1) {
      context.arc(first.x, first.y, stroke.size / 2, 0, Math.PI * 2);
      context.fill();
    } else {
      stroke.points.slice(1).forEach((point) => context.lineTo(point.x, point.y));
      context.stroke();
    }
    context.restore();
  };

  const drawSegment = (from: { x: number; y: number }, to: { x: number; y: number }, stroke: AnnotationStroke) => {
    const previewContext = previewCanvasRef.current?.getContext('2d');
    const maskContext = maskCanvasRef.current?.getContext('2d');
    if (!previewContext || !maskContext) return;
    const paintSegment = (context: CanvasRenderingContext2D, isMask: boolean) => {
      context.save();
      context.globalCompositeOperation = !isMask && stroke.mode === 'erase' ? 'destination-out' : 'source-over';
      context.strokeStyle = isMask ? (stroke.mode === 'erase' ? '#000000' : '#ffffff') : stroke.color;
      context.fillStyle = context.strokeStyle;
      context.lineWidth = stroke.size;
      context.lineCap = context.lineJoin = 'round';
      context.beginPath();
      context.moveTo(from.x, from.y);
      context.lineTo(to.x, to.y);
      context.stroke();
      if (from.x === to.x && from.y === to.y) {
        context.beginPath();
        context.arc(to.x, to.y, stroke.size / 2, 0, Math.PI * 2);
        context.fill();
      }
      context.restore();
    };
    paintSegment(previewContext, false);
    paintSegment(maskContext, true);
  };

  const repaint = (strokes: AnnotationStroke[] = strokesRef.current) => {
    const preview = previewCanvasRef.current;
    const mask = maskCanvasRef.current;
    const previewContext = preview?.getContext('2d');
    const maskContext = mask?.getContext('2d');
    if (!preview || !mask || !previewContext || !maskContext) return;
    previewContext.clearRect(0, 0, preview.width, preview.height);
    maskContext.clearRect(0, 0, mask.width, mask.height);
    maskContext.fillStyle = '#000000';
    maskContext.fillRect(0, 0, mask.width, mask.height);
    strokes.forEach((stroke) => {
      paintStroke(previewContext, stroke, false);
      paintStroke(maskContext, stroke, true);
    });
    if (!strokes.length) {
      setHasMarks(false);
    } else {
      const pixels = maskContext.getImageData(0, 0, mask.width, mask.height).data;
      let marked = false;
      for (let index = 0; index < pixels.length; index += 4) {
        if (pixels[index] > 200) { marked = true; break; }
      }
      setHasMarks(marked);
    }
    setStrokeCount(strokes.length);
  };

  const handleImageLoad = (event: React.SyntheticEvent<HTMLImageElement>) => {
    const image = event.currentTarget;
    const preview = previewCanvasRef.current;
    const mask = maskCanvasRef.current;
    if (!preview || !mask) return;
    preview.width = mask.width = image.naturalWidth || image.width;
    preview.height = mask.height = image.naturalHeight || image.height;
    strokesRef.current = [];
    redoStrokesRef.current = [];
    repaint([]);
    setRedoCount(0);
    setLoaded(true);
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!loaded || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const point = getPoint(event);
    if (!point) return;
    const stroke: AnnotationStroke = { mode: brushMode, color: brushColor, size: brushSize, points: [point] };
    strokesRef.current = [...strokesRef.current, stroke];
    redoStrokesRef.current = [];
    setRedoCount(0);
    currentStrokeRef.current = stroke;
    isDrawingRef.current = true;
    setStrokeCount(strokesRef.current.length);
    if (stroke.mode === 'mark') setHasMarks(true);
    drawSegment(point, point, stroke);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !currentStrokeRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    const point = getPoint(event);
    if (!point) return;
    const previous = currentStrokeRef.current.points[currentStrokeRef.current.points.length - 1];
    currentStrokeRef.current.points.push(point);
    drawSegment(previous, point, currentStrokeRef.current);
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    event.stopPropagation();
    const completedStroke = currentStrokeRef.current;
    isDrawingRef.current = false;
    currentStrokeRef.current = null;
    if (completedStroke?.mode === 'erase') {
      const mask = maskCanvasRef.current;
      const maskContext = mask?.getContext('2d');
      if (mask && maskContext) {
        const pixels = maskContext.getImageData(0, 0, mask.width, mask.height).data;
        let marked = false;
        for (let index = 0; index < pixels.length; index += 4) {
          if (pixels[index] > 200) { marked = true; break; }
        }
        setHasMarks(marked);
      }
    }
  };

  const handleUndo = () => {
    if (!strokesRef.current.length) return;
    const strokes = [...strokesRef.current];
    const undone = strokes.pop();
    if (undone) redoStrokesRef.current = [...redoStrokesRef.current, undone];
    strokesRef.current = strokes;
    currentStrokeRef.current = null;
    isDrawingRef.current = false;
    repaint(strokes);
    setRedoCount(redoStrokesRef.current.length);
    clearDraft(nodeId);
  };

  const handleRedo = () => {
    if (!redoStrokesRef.current.length) return;
    const redoStrokes = [...redoStrokesRef.current];
    const restored = redoStrokes.pop();
    if (restored) strokesRef.current = [...strokesRef.current, restored];
    redoStrokesRef.current = redoStrokes;
    repaint();
    setRedoCount(redoStrokes.length);
  };

  const handleClear = () => {
    strokesRef.current = [];
    redoStrokesRef.current = [];
    currentStrokeRef.current = null;
    isDrawingRef.current = false;
    setRedoCount(0);
    repaint([]);
    clearDraft(nodeId);
  };

  const handleCreateNode = () => {
    const mask = maskCanvasRef.current;
    const maskContext = mask?.getContext('2d');
    const preview = previewCanvasRef.current;
    const sourceImage = sourceImageRef.current;
    if (!mask || !maskContext || !preview || !sourceImage || !hasMarks) return;
    try {
      const pixels = maskContext.getImageData(0, 0, mask.width, mask.height).data;
      let selected = false;
      for (let index = 0; index < pixels.length; index += 4) {
        if (pixels[index] > 200 && pixels[index + 1] > 200 && pixels[index + 2] > 200) {
          selected = true;
          break;
        }
      }
      if (!selected) {
        toast('请至少保留一处标注区域', 'info');
        return;
      }

      const composite = document.createElement('canvas');
      composite.width = preview.width;
      composite.height = preview.height;
      const context = composite.getContext('2d');
      if (!context) throw new Error('canvas unavailable');
      context.drawImage(sourceImage, 0, 0, composite.width, composite.height);
      context.globalAlpha = 0.78;
      context.drawImage(preview, 0, 0);
      context.globalAlpha = 1;
      const draft = { maskDataUrl: mask.toDataURL('image/png'), previewImageUrl: composite.toDataURL('image/png') };
      setDraft(nodeId, draft);
      const childId = completeAnnotation(nodeId, draft.previewImageUrl);
      if (childId) toast('区域标注节点已创建。填写提示词后点击生成。', 'success');
    } catch {
      toast('无法导出标注图片；请确认原图已载入并可访问', 'error');
    }
  };

  const isolatePointer = (event: React.SyntheticEvent) => event.stopPropagation();
  const isolateWheel = (event: React.WheelEvent) => {
    event.preventDefault();
    event.stopPropagation();
  };
  const isolateKeyboard = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Tab') {
      const focusable = event.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled])');
      const first = focusable.item(0);
      const last = focusable.item(focusable.length - 1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      event.shiftKey ? handleRedo() : handleUndo();
    } else if (event.ctrlKey && event.key.toLowerCase() === 'y') {
      event.preventDefault();
      handleRedo();
    }
    event.stopPropagation();
  };

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-6" onPointerDown={isolatePointer} onPointerMove={isolatePointer} onPointerUp={isolatePointer} onClick={isolatePointer} onWheel={isolateWheel} onKeyDown={isolateKeyboard}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="annotation-dialog-title"
        tabIndex={-1}
        className="flex h-[94dvh] max-h-[1100px] w-[96vw] max-w-[1500px] flex-col overflow-hidden rounded-xl border border-white/15 bg-[var(--color-paper)] shadow-2xl outline-none"
      >
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-white/10 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <h2 id="annotation-dialog-title" className="truncate text-sm font-semibold text-white sm:text-base">标注需要修改的区域</h2>
            <p className="mt-1 text-[10px] text-neutral-400 sm:text-xs">在图上涂画；每一笔都可撤回。确认后会创建节点，不会自动生成。</p>
          </div>
          <button type="button" onClick={cancelAnnotation} aria-label="关闭标注弹窗" title="关闭（Esc）" className="shrink-0 rounded-md border border-white/10 p-2 text-neutral-400 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]">
            <X className="h-4 w-4" />
          </button>
        </header>

        <section aria-label="标注工具" className="flex shrink-0 flex-wrap items-center gap-3 border-b border-white/10 bg-white/[0.025] px-4 py-3 sm:gap-5 sm:px-6">
          <fieldset className="flex items-center gap-2">
            <legend className="sr-only">标注颜色</legend>
            <span className="text-[10px] text-neutral-400">颜色</span>
            <div className="flex items-center gap-1.5">
              {ANNOTATION_COLORS.map((color) => (
                <button
                  key={color.value}
                  type="button"
                  aria-label={'标注颜色：' + color.label}
                  aria-pressed={brushColor === color.value}
                  title={color.label}
                  onClick={() => setBrushColor(color.value)}
                  className={`flex h-7 items-center gap-1.5 rounded-md border px-2 text-[10px] focus-visible:outline-2 focus-visible:outline-white ${brushColor === color.value ? 'border-white/60 bg-white/10 text-white' : 'border-white/10 text-neutral-400 hover:border-white/30 hover:text-white'}`}
                >
                  <span className="h-3 w-3 rounded-full border border-white/30" style={{ backgroundColor: color.value }} />
                  <span className="hidden sm:inline">{color.label}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <div className="h-6 w-px bg-white/10" />

          <label htmlFor="annotation-brush-size" className="flex min-w-[220px] flex-1 items-center gap-3 text-[10px] text-neutral-300 sm:flex-none">
            <span className="shrink-0 text-neutral-400">笔刷大小</span>
            <input
              id="annotation-brush-size"
              aria-label="笔刷大小"
              type="range"
              min={4}
              max={160}
              step={1}
              value={brushSize}
              onChange={(event) => setBrushSize(Number(event.target.value))}
              onPointerDown={isolatePointer}
              onPointerMove={isolatePointer}
              onPointerUp={isolatePointer}
              className="min-w-[100px] flex-1 cursor-ew-resize accent-white sm:w-40 sm:flex-none"
            />
            <output htmlFor="annotation-brush-size" className="w-10 text-right font-mono text-neutral-200">{brushSize} px</output>
          </label>

          <div className="ml-auto flex items-center gap-1.5">
            <button type="button" onClick={handleUndo} disabled={!strokeCount} aria-label="撤回上一笔" title="撤回上一笔" className="flex h-8 items-center gap-1.5 rounded-md border border-white/10 px-2.5 text-[10px] text-neutral-300 hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-white">
              <Undo2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">撤回</span>
            </button>
            <button type="button" onClick={handleRedo} disabled={!redoCount} aria-label="重做已撤回笔画" title="重做已撤回笔画" className="flex h-8 items-center gap-1.5 rounded-md border border-white/10 px-2.5 text-[10px] text-neutral-300 hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-white">
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">重做</span>
            </button>
            <button type="button" onClick={() => setBrushMode((mode) => mode === 'mark' ? 'erase' : 'mark')} aria-pressed={brushMode === 'erase'} className={`flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[10px] focus-visible:outline-2 focus-visible:outline-white ${brushMode === 'erase' ? 'border-white/60 bg-white text-black' : 'border-white/10 text-neutral-300 hover:bg-white/10 hover:text-white'}`}>
              <Eraser className="h-3.5 w-3.5" />
              <span>{brushMode === 'erase' ? '橡皮已启用' : '橡皮擦'}</span>
            </button>
            <button type="button" onClick={handleClear} disabled={!strokeCount} aria-label="清空全部标注" title="清空全部标注" className="flex h-8 items-center gap-1.5 rounded-md border border-white/10 px-2.5 text-[10px] text-neutral-300 hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-white">
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">清空</span>
            </button>
          </div>
        </section>

        <main className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[var(--color-paper-2)] p-3 sm:p-6">
          <div className="relative inline-flex max-h-full max-w-full items-center justify-center">
            <CanvasImage
              ref={sourceImageRef}
              rendition="original"
              src={imageUrl}
              alt="正在标注的原图"
              draggable={false}
              onLoad={handleImageLoad}
              onError={() => toast('原图加载失败，无法进行区域标注', 'error')}
              className={`block h-auto w-auto select-none object-contain ${loaded ? 'opacity-100' : 'opacity-0'}`}
              style={{ maxHeight: 'calc(94dvh - 255px)', maxWidth: 'calc(96vw - 80px)' }}
            />
            <canvas
              ref={previewCanvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="absolute inset-0 h-full w-full touch-none cursor-crosshair"
              aria-label="绘制需要修改的标注区域"
            />
            <canvas ref={maskCanvasRef} className="hidden" aria-hidden="true" />
            {!loaded && <div className="absolute inset-0 flex items-center justify-center text-xs text-neutral-500">正在载入原图…</div>}
          </div>
        </main>

        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-white/10 px-4 py-3 sm:px-6">
          <div aria-live="polite" className="text-[10px] text-neutral-400 sm:text-xs">
            {loaded ? hasMarks ? `已标注 ${strokeCount} 笔；选中颜色以半透明笔迹显示` : '在图片上拖动鼠标或手指以标出修改范围' : '等待图片载入'}
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={cancelAnnotation} className="h-9 rounded-md border border-white/15 px-4 text-xs text-neutral-300 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white">取消</button>
            <button type="button" disabled={!loaded || !hasMarks} onClick={handleCreateNode} className="h-9 rounded-md bg-white px-4 text-xs font-semibold text-black hover:bg-neutral-200 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-white">确认标注并新建节点</button>
          </div>
        </footer>
      </div>
    </div>,
    document.body
  );
};const ImageNodeComponent: React.FC<any> = ({ id, data, selected }) => {
  const nodeData = data as CanvasNodeData;
  const orderedReferenceImages = useMemo(() => (nodeData.params.referenceImages || []).map((reference, index) => ({ reference, index })).sort((left, right) => (left.reference.order ?? left.index + 1) - (right.reference.order ?? right.index + 1)).map(({ reference }) => reference), [nodeData.params.referenceImages]);
  const updateParams = useCanvasStore((s) => s.updateNodeParams);
  const triggerGen = useCanvasStore((s) => s.triggerGeneration);
  const cancelGeneration = useCanvasStore((s) => s.cancelGeneration);
  const activeAnnotationNodeId = useCanvasStore((s) => s.activeAnnotationNodeId);
  const deleteNode = useCanvasStore((s) => s.deleteNode);
  const switchNodeVariation = useCanvasStore((s) => s.switchNodeVariation);
  const toggleNodeFavorite = useCanvasStore((s) => s.toggleNodeFavorite);
  const branchFromVariation = useCanvasStore((s) => s.branchFromVariation);
  const removeReferenceImage = useCanvasStore((s) => s.removeReferenceImage);

  const activeVarIndex = nodeData.activeVariationIndex ?? (nodeData.variations ? nodeData.variations.length - 1 : 0);

  const globalEngineMode = useSettingsStore((s) => s.engineMode);
  const globalImageModel = useSettingsStore((s) => s.imageModel);
  const availableImageModels = useSettingsStore((s) => s.availableImageModels);
  const availableImageModelCapabilities = useSettingsStore((s) => s.availableImageModelCapabilities || {});
  const fetchImageModels = useSettingsStore((s) => s.fetchImageModels);
  const { toast } = useToast();

  const currentModel = nodeData.params.model || globalImageModel || 'dall-e-3';
  const modelCapabilities = nodeData.params.modelCapabilitiesOverride || availableImageModelCapabilities[currentModel] || knownImageModelCapabilities(currentModel);
  const formatOptions = modelCapabilities?.formats || [];
  const qualityOptions = modelCapabilities?.qualities?.length ? modelCapabilities.qualities : ['low', 'standard', 'high'] as Quality[];
  const [providerOptionsDraft, setProviderOptionsDraft] = useState(() => JSON.stringify(nodeData.params.providerOptions || {}, null, 2));
  const [capabilityDraft, setCapabilityDraft] = useState(() => JSON.stringify(nodeData.params.modelCapabilitiesOverride || {}, null, 2));
  useEffect(() => setProviderOptionsDraft(JSON.stringify(nodeData.params.providerOptions || {}, null, 2)), [nodeData.params.providerOptions]);
  useEffect(() => setCapabilityDraft(JSON.stringify(nodeData.params.modelCapabilitiesOverride || {}, null, 2)), [nodeData.params.modelCapabilitiesOverride]);

  const [showModelMenu, setShowModelMenu] = useState(false);
  const [isFetchingModels, setIsFetchingModels] = useState(false);
  const [customModelText, setCustomModelText] = useState('');
  const modelMenuRef = useRef<HTMLDivElement>(null);

  const effectiveEngine = nodeData.params.engineMode || globalEngineMode || 'cloud';

  const [promptInput, setPromptInput] = useState(nodeData.params.prompt);
  const [showAdvanced, setShowAdvanced] = useState(false);
  // 节点在画布上只显示图片与名称；双击名称进入行内改名
  const [isRenamingTitle, setIsRenamingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(nodeData.title);
  useEffect(() => {
    if (!isRenamingTitle) setTitleDraft(nodeData.title);
  }, [nodeData.title, isRenamingTitle]);

  const commitTitle = () => {
    const next = titleDraft.trim();
    setIsRenamingTitle(false);
    if (!next || next === nodeData.title) {
      setTitleDraft(nodeData.title);
      return;
    }
    useCanvasStore.getState().updateNodeData(id, { title: next });
  };
  const [showMotionModal, setShowMotionModal] = useState(false);
  const [showMatrixModal, setShowMatrixModal] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(true);
  const [imageError, setImageError] = useState(false);
  // 画布上展示真实像素尺寸（加载后回填）
  const [imageSize, setImageSize] = useState<{ width: number; height: number } | null>(null);

  const renderedImageUrl = useMemo(() => {
    const raw = (nodeData.resultImageUrl || nodeData.annotationPreviewUrl) as string | undefined;
    if (!raw) return '';
    // If raw string is an SVG XML or markdown block, automatically normalize to safe Base64 data URI
    if (!raw.startsWith('http://') && !raw.startsWith('https://') && !raw.startsWith('data:image/')) {
      if (raw.includes('<svg') || raw.includes('```xml') || raw.includes('```svg')) {
        return AIService.normalizeSvgToDataUri(raw);
      }
    }
    return raw;
  }, [nodeData.resultImageUrl, nodeData.annotationPreviewUrl]);

  useEffect(() => {
    setImageError(false);
  }, [nodeData.resultImageUrl, nodeData.annotationPreviewUrl]);

  const handleImageLoadError = async () => {
    try {
      const currentImageUrl = (nodeData.resultImageUrl || nodeData.annotationPreviewUrl || '') as string;
      const recovered = await ImageCacheService.recoverImage(
        currentImageUrl,
        nodeData.params.prompt,
        effectiveRatio,
        effectiveFormat
      );
      if (recovered && recovered !== currentImageUrl) {
        useCanvasStore.getState().updateNodeData(id, nodeData.resultImageUrl ? { resultImageUrl: recovered } : { annotationPreviewUrl: recovered });
        setImageError(false);
        return;
      }
    } catch (e) {
      console.warn('Image recovery failed:', e);
    }
    setImageError(true);
  };

  // Close model menu when clicked outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const insideMenu = modelMenuRef.current?.contains(target);
      const isModelChip = Boolean(target.closest?.('[data-model-chip]'));
      if (!insideMenu && !isModelChip) {
        setShowModelMenu(false);
      }
    };
    if (showModelMenu) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showModelMenu]);

  const matrixResult = useMemo(() => {
    return PromptMatrixService.parse(promptInput);
  }, [promptInput]);

  useEffect(() => {
    setPromptInput(nodeData.params.prompt);
  }, [nodeData.params.prompt]);

  const handlePromptChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setPromptInput(e.target.value);
    updateParams(id, { prompt: e.target.value });
  };

  const handleModelChange = (newModel: string) => {
    const trimmed = newModel.trim();
    if (!trimmed) return;
    updateParams(id, { model: trimmed });
    setShowModelMenu(false);
    setCustomModelText('');
    toast(`生图模型已设为: ${trimmed}`, 'info');
  };

  const handlePullOnlineModels = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsFetchingModels(true);
    try {
      const res = await fetchImageModels();
      if (res.ok) {
        toast(res.message, 'success');
      } else {
        toast(res.message, 'error');
      }
    } finally {
      setIsFetchingModels(false);
    }
  };

  const handleEngineChange = (engine: 'cloud' | 'local') => {
    updateParams(id, { engineMode: engine });
  };

  const handleRatioChange = (ratio: AspectRatio) => {
    updateParams(id, { aspectRatio: ratio });
  };

  const handleResolutionChange = (resolution: ImageResolution) => updateParams(id, { resolution });
  const handleQualityChange = (quality: Quality) => updateParams(id, { quality });
  const handleFormatChange = (format: string) => updateParams(id, { outputFormat: format as ImageFormat | 'auto' });
  const handleCapabilitiesBlur = () => {
    try {
      const capabilities = JSON.parse(capabilityDraft || '{}');
      if (!capabilities || Array.isArray(capabilities) || typeof capabilities !== 'object') throw new Error('Expected a JSON object');
      if (capabilities.formats && (!Array.isArray(capabilities.formats) || !capabilities.formats.every((item: unknown) => typeof item === 'string'))) throw new Error('Invalid formats');
      if (capabilities.resolutions && (!Array.isArray(capabilities.resolutions) || !capabilities.resolutions.every((item: unknown) => ['1K', '2K', '4K'].includes(String(item))))) throw new Error('Invalid resolutions');
      if (!Object.keys(capabilities).length) updateParams(id, { modelCapabilitiesOverride: undefined });
      else updateParams(id, { modelCapabilitiesOverride: { ...capabilities, source: 'provider' } });
      toast('当前节点的模型能力已应用', 'success');
    } catch { toast('模型能力必须是有效的 JSON；格式/分辨率/参数项需为数组', 'error'); }
  };

  const handleProviderOptionsBlur = () => {
    try {
      const options = JSON.parse(providerOptionsDraft || '{}');
      if (!options || Array.isArray(options) || typeof options !== 'object') throw new Error('Expected a JSON object');
      updateParams(id, { providerOptions: options });
      toast('模型专用参数已应用', 'success');
    } catch { toast('模型参数必须是有效的 JSON 对象', 'error'); }
  };

  const handleGenerate = (e: React.MouseEvent) => {
    e.stopPropagation();
    triggerGen(id);
  };

  const {
    effectiveRatio,
    effectiveQuality,
    effectiveFormat,
    effectiveResolution,
    promptOverrides,
  } = AIService.resolveEffectiveParameters({
    ...nodeData.params,
    model: currentModel,
    modelCapabilities,
  });

  // 节点宽度跟随图片真实比例：以「高 460px」为基准换算，再夹到可读区间
  const nodeWidth = React.useMemo(() => {
    const ratio = imageSize && imageSize.height > 0 ? imageSize.width / imageSize.height : 1;
    const raw = 460 * ratio;
    if (!Number.isFinite(raw) || raw <= 0) return 420;
    return Math.round(Math.min(620, Math.max(240, raw)));
  }, [imageSize]);

  let aspectStyle = 'aspect-square';
  if (effectiveRatio === '16:9') aspectStyle = 'aspect-video';
  if (effectiveRatio === '9:16') aspectStyle = 'aspect-[9/16]';
  if (effectiveRatio === '4:3') aspectStyle = 'aspect-[4/3]';
  if (effectiveRatio === '3:4') aspectStyle = 'aspect-[3/4]';
  if (effectiveRatio === '3:2') aspectStyle = 'aspect-[3/2]';
  if (effectiveRatio === '2:3') aspectStyle = 'aspect-[2/3]';
  if (effectiveRatio === '21:9') aspectStyle = 'aspect-[21/9]';

  return (
    <div
      className={`group relative select-none overflow-visible font-sans ${selected ? 'studio-node--selected' : ''}`}
      style={{ width: nodeWidth }}
    >
      {/* Upstream Connector (Target Handle) */}
      <Handle
        type="target"
        position={Position.Left}
        id="target"
        className="!w-4 !h-4 !bg-[var(--color-paper-3)] !border-2 !border-white/80 -ml-2 transition-transform hover:scale-125 pointer-events-auto z-20 before:content-[''] before:absolute before:-inset-2 before:rounded-full before:pointer-events-auto"
      />

      {/* Node Title Row: 画布上只保留名称，双击可改名 */}
      <div className="flex items-center gap-2 px-0.5 pb-1.5">
        <span
          className={`w-2 h-2 rounded-full shrink-0 ${
            nodeData.status === 'generating'
              ? 'bg-[var(--color-cool)] animate-pulse'
              : nodeData.status === 'success'
              ? 'bg-[var(--color-ok)]'
              : nodeData.status === 'error'
              ? 'bg-[var(--color-bad)]'
              : 'bg-[var(--color-muted)]'
          }`}
          aria-hidden="true"
        />
        {isRenamingTitle ? (
          <input
            autoFocus
            value={titleDraft}
            onChange={(event) => setTitleDraft(event.target.value)}
            onBlur={commitTitle}
            onKeyDown={(event) => {
              if (event.key === 'Enter') commitTitle();
              if (event.key === 'Escape') {
                setTitleDraft(nodeData.title);
                setIsRenamingTitle(false);
              }
            }}
            onMouseDown={(event) => event.stopPropagation()}
            onClick={(event) => event.stopPropagation()}
            className="min-w-0 flex-1 rounded bg-[var(--color-paper)] px-1.5 py-0.5 text-xs font-medium text-[var(--color-ink)] outline-none ring-1 ring-[var(--color-focus)] nodrag nopan"
            aria-label="节点名称"
          />
        ) : (
          <span
            role="textbox"
            tabIndex={0}
            title="双击重命名"
            onDoubleClick={(event) => {
              event.stopPropagation();
              setTitleDraft(nodeData.title);
              setIsRenamingTitle(true);
            }}
            onKeyDown={(event) => {
              if (event.key === 'F2' || event.key === 'Enter') {
                event.stopPropagation();
                setTitleDraft(nodeData.title);
                setIsRenamingTitle(true);
              }
            }}
            className="min-w-0 flex-1 cursor-text truncate text-xs font-medium tracking-tight text-[var(--color-ink)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--color-focus)]"
          >
            {nodeData.title}
          </span>
        )}
                {imageSize && (
          <span className="shrink-0 font-mono text-[10px] text-[var(--color-muted)]" title="实际像素尺寸">
            {imageSize.width} × {imageSize.height}
          </span>
        )}
{nodeData.parentId && (
          <span className="shrink-0 rounded border border-[var(--color-rule)] bg-[var(--color-paper-3)] px-1.5 py-0.2 font-mono text-[10px] text-[var(--color-muted)]">
            衍生
          </span>
        )}
        <button
          onClick={() => deleteNode(id)}
          className="shrink-0 rounded p-1 text-[var(--color-muted)] opacity-0 transition-opacity hover:bg-[var(--color-bad-soft)] hover:text-[var(--color-bad)] focus-visible:opacity-100 group-hover:opacity-100"
          title="删除节点"
          aria-label="删除节点"
        >
          <Trash2 className="w-3 h-3" />
        </button>
      </div>

      {/* Main Content Area */}
      <div className="flex flex-col gap-2">
        {/* Display Image, Video, or Status Placeholder */}
        <div className="order-1">
        {(nodeData.status === 'success' && (nodeData.resultImageUrl || nodeData.resultVideoUrl)) || (nodeData.status === 'idle' && nodeData.annotationPreviewUrl) ? (
          <div className="relative rounded-lg overflow-hidden border border-[var(--color-rule)] group/img bg-[var(--color-paper-3)]">
            {nodeData.mediaType === 'video' && nodeData.resultVideoUrl ? (
              <div className="relative w-full overflow-hidden flex items-center justify-center">
                <video
                  src={nodeData.resultVideoUrl}
                  poster={nodeData.resultImageUrl}
                  autoPlay
                  loop
                  muted={isVideoMuted}
                  playsInline
                  className="block w-full object-contain"
                />
                <div className="absolute bottom-2 right-2 flex items-center gap-1 bg-[var(--color-paper)]/90 px-1.5 py-0.5 rounded border border-[var(--color-rule)] text-white text-[10px]">
                  <button
                    onClick={() => setIsVideoMuted(!isVideoMuted)}
                    className="p-0.5 rounded hover:text-white transition-colors"
                    title={isVideoMuted ? '开声音' : '静音'}
                  >
                    {isVideoMuted ? (
                      <VolumeX className="w-3 h-3 text-[var(--color-muted)]" />
                    ) : (
                      <Volume2 className="w-3 h-3 text-[var(--color-accent)]" />
                    )}
                  </button>
                </div>
              </div>
            ) : imageError ? (
              <div className={`w-full flex flex-col items-center justify-center p-6 text-center gap-2.5 bg-neutral-950/90 border border-neutral-700/50 rounded-lg ${aspectStyle}`}>
                <AlertTriangle className="w-6 h-6 text-amber-400" />
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-neutral-200">图像未能正常显示</p>
                  <p className="text-[10px] text-neutral-400 max-w-[280px]">
                    可能由于外部网络限制或格式异常。可一键重试或替换为离线动图/矢量占位图。
                  </p>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setImageError(false)}
                    className="px-2.5 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-[11px] font-medium border border-neutral-700 transition-colors"
                  >
                    重试加载
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const fallback = PlaceholderGenerator.getFallbackForFormat(
                        effectiveFormat,
                        nodeData.params.prompt,
                        effectiveRatio
                      );
                      useCanvasStore.getState().updateNodeData(id, { resultImageUrl: fallback });
                      setImageError(false);
                    }}
                    className="px-2.5 py-1 rounded bg-white text-black hover:bg-neutral-200 text-[11px] font-semibold transition-colors"
                  >
                    载入离线高清图
                  </button>
                </div>
              </div>
            ) : (
              <CanvasImage
                src={renderedImageUrl}
                alt={nodeData.params.prompt}
                loading="lazy"
                decoding="async"
                className={`w-full object-contain ${aspectStyle}`}
                onLoad={(event) => {
                  const img = event.currentTarget as HTMLImageElement;
                  if (img.naturalWidth && img.naturalHeight) {
                    setImageSize({ width: img.naturalWidth, height: img.naturalHeight });
                    const ratio = img.naturalWidth / img.naturalHeight;
                    const nextWidth = Math.round(Math.min(620, Math.max(240, 460 * ratio)));
                    if (nextWidth !== nodeData.width) useCanvasStore.getState().updateNodeData(id, { width: nextWidth });
                  }
                }}
                onError={handleImageLoadError}
              />
            )}

            {/* Favorite Star Button */}
            <button
              onClick={() => toggleNodeFavorite(id)}
              className={`absolute top-2 left-2 p-1.5 rounded-lg border transition-colors ${
                nodeData.isFavorite
                  ? 'bg-white border-white text-black shadow-sm'
                  : 'bg-[var(--color-paper)]/80 border-[var(--color-rule)] text-[var(--color-muted)] hover:text-white opacity-0 group-hover/img:opacity-100'
              }`}
              title={nodeData.isFavorite ? '已收藏' : '标星收藏'}
            >
              <Star className={`w-3 h-3 ${nodeData.isFavorite ? 'fill-current' : ''}`} />
            </button>

            {/* Winner Trophy Badge */}
            {nodeData.isWinner && (
              <div
                className="absolute top-2 left-9 px-2 py-0.5 rounded-md bg-white text-black text-[10px] font-bold shadow-sm flex items-center gap-1 border border-neutral-300 z-10"
                title="本次演化优胜方案"
              >
                <Trophy className="w-3 h-3 fill-current text-black" />
                <span>优胜方案</span>
              </div>
            )}

            {/* Variations / History Iterations Carousel */}
            {nodeData.variations && nodeData.variations.length > 1 && (
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-md bg-[var(--color-paper)]/95 border border-[var(--color-rule)] text-[10px] text-[var(--color-ink-2)] flex items-center gap-1.5 shadow-lg">
                <button
                  disabled={activeVarIndex <= 0}
                  onClick={() => switchNodeVariation(id, activeVarIndex - 1)}
                  className="p-0.5 rounded hover:text-white disabled:opacity-20 transition-colors"
                  title="上一变体"
                >
                  <ChevronLeft className="w-3 h-3" />
                </button>
                <span className="font-mono text-white font-bold">
                  V{activeVarIndex + 1}/{nodeData.variations.length}
                </span>
                <button
                  disabled={activeVarIndex >= nodeData.variations.length - 1}
                  onClick={() => switchNodeVariation(id, activeVarIndex + 1)}
                  className="p-0.5 rounded hover:text-white disabled:opacity-20 transition-colors"
                  title="下一变体"
                >
                  <ChevronRight className="w-3 h-3" />
                </button>

                <span className="w-px h-2.5 bg-[var(--color-rule)]" />

                <button
                  onClick={() => branchFromVariation(id, activeVarIndex)}
                  className="flex items-center gap-0.5 text-[var(--color-muted)] hover:text-white transition-colors"
                  title="另存为独立分支"
                >
                  <GitBranch className="w-3 h-3 text-[var(--color-cool)]" />
                  <span>分叉</span>
                </button>
              </div>
            )}

            {nodeData.hasCutout && (
              <div className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-[var(--color-ok)] text-black text-[9px] font-semibold flex items-center gap-1">
                <CheckCircle className="w-2.5 h-2.5" />
                透明通道
              </div>
            )}
          </div>
        ) : nodeData.status === 'generating' ? (
          <div
            className={`w-full rounded-lg bg-[var(--color-paper-3)] border border-[var(--color-rule)] flex flex-col items-center justify-center p-6 gap-3 ${aspectStyle}`}
          >
            <div className="w-8 h-8 rounded-full border-2 border-[var(--color-rule)] border-t-white animate-spin" />
            <div className="text-center space-y-1 px-4">
              <p className="text-xs text-[var(--color-ink-2)] font-medium">
                {nodeData.statusText || `深度扩散渲染中... ${nodeData.progress || 30}%`}
              </p>
              <div className="w-40 h-1 bg-[var(--color-paper-2)] rounded-full overflow-hidden mx-auto">
                <div
                  className="h-full w-full origin-left bg-[var(--color-accent)] transition-transform duration-300"
                  style={{ transform: `scaleX(${Math.max(0, Math.min(100, nodeData.progress || 30)) / 100})` }}
                />
              </div>
            </div>
          </div>
        ) : nodeData.status === 'error' ? (
          <div className="p-3.5 rounded-lg bg-[var(--color-bad-soft)] border border-[var(--color-bad)]/30 flex flex-col items-center text-center gap-1.5">
            <AlertTriangle className="w-5 h-5 text-[var(--color-bad)]" />
            <p className="text-xs text-[var(--color-bad)] font-medium">生成遇到异常</p>
            <p className="text-[11px] text-[var(--color-muted)] max-w-xs">{nodeData.error}</p>
          </div>
        ) : (
          <div className="flex min-h-[300px] w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--color-rule)] bg-[var(--color-paper-2)]/60 p-6 text-center">
            <ImageIcon className="h-6 w-6 text-[var(--color-muted)]" />
            <p className="text-xs font-medium text-[var(--color-ink-2)]">空白图片节点</p>
            <p className="max-w-[240px] text-[10px] leading-relaxed text-[var(--color-muted)]">单击节点唤起提示词面板；也可以把图片直接拖进来</p>
          </div>
        )}

        </div>

        {selected && createPortal((
          <div data-testid="node-composer" className="node-composer fixed bottom-6 left-1/2 z-40 w-[min(760px,calc(100vw-32px))] -translate-x-1/2 space-y-3 rounded-2xl border border-[var(--color-rule)] bg-[var(--color-paper-2)]/95 p-3 shadow-2xl backdrop-blur-xl">
        {/* Ordered reference rail: image order is the input contract. */}
        {orderedReferenceImages.length && orderedReferenceImages.length > 0 && !nodeData.params.isOutpaint ? (
          <div className="image-reference-rail space-y-2 rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper-3)] p-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-[var(--color-ink-2)]">
                <Layers className="h-3.5 w-3.5 shrink-0 text-[var(--color-ink-2)]" />
                <span>参考图</span>
                <span className="rounded border border-[var(--color-rule-2)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--color-muted)]">{orderedReferenceImages.length}</span>
              </div>
              <span className="text-[10px] text-[var(--color-muted)]">按顺序发送</span>
            </div>
            <div className="space-y-1.5">
              {orderedReferenceImages.map((ref, idx) => (
                <div key={ref.id || `ref_${idx}`} className="image-reference-card flex items-center gap-2 rounded-md border p-2">
                  <span className="image-reference-order flex h-6 w-8 shrink-0 items-center justify-center rounded-md border text-[10px] font-semibold">{idx === 0 ? "图一" : idx === 1 ? "图二" : `图${idx + 1}`}</span>
                  <CanvasImage src={ref.imageUrl} alt={ref.title || `参考图 ${idx + 1}`} className="h-9 w-9 shrink-0 rounded object-cover border border-[var(--color-rule)] bg-black/40" loading="lazy" decoding="async" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[11px] font-medium text-[var(--color-ink)]">{ref.title || `参考源 ${idx + 1}`}</div>
                    <div className="mt-0.5 text-[10px] text-[var(--color-muted)]">提示词中的图{idx === 0 ? "一" : idx === 1 ? "二" : idx + 1}</div>
                  </div>
                  <button type="button" onClick={() => removeReferenceImage(id, ref.id)} className="studio-control-muted flex h-7 w-7 shrink-0 items-center justify-center rounded border transition-colors hover:text-[var(--color-bad)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]" title="移除参考图" aria-label={`移除参考图 ${idx + 1}`}><Trash2 className="h-3 w-3" /></button>
                </div>
              ))}
            </div>
            <p className="text-[10px] leading-relaxed text-[var(--color-muted)]">从左到右固定为图一、图二……；连接节点的先后决定输入顺序。</p>
          </div>
        ) : nodeData.params.sourceImageUrl && !nodeData.params.isOutpaint ? (
          <div className="image-reference-card flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs text-[var(--color-ink-2)]">
            <span className="image-reference-order flex h-6 w-8 shrink-0 items-center justify-center rounded-md border text-[10px] font-semibold">图一</span>
            <span className="truncate">继承上游参考图</span>
            <CanvasImage src={nodeData.params.sourceImageUrl} alt="图一参考图" className="ml-auto h-7 w-7 shrink-0 rounded border border-[var(--color-rule)] object-cover" loading="lazy" decoding="async" />
          </div>
        ) : null}
        {/* Dedicated Outpainting Configuration Panel */}
        {nodeData.params.isOutpaint && (
          <div className="p-3 rounded-lg bg-[var(--color-paper-3)] border border-white/20 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-semibold text-white">
              <div className="flex items-center gap-1.5">
                <Maximize2 className="w-3.5 h-3.5 text-white" />
                <span>画幅外扩设置 (Outpainting)</span>
              </div>
              {nodeData.params.sourceImageUrl && (
                <div className="flex items-center gap-1.5 text-[10px] text-neutral-400 font-mono">
                  <span>母图</span>
                  <CanvasImage
                    src={nodeData.params.sourceImageUrl}
                    alt="Outpaint Source"
                    className="w-4 h-4 rounded object-cover border border-white/30"
                  />
                </div>
              )}
            </div>

            {/* Outpaint Direction Selection */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-neutral-400">
                <span>扩图方向</span>
                <span className="text-[10px] font-mono text-white">
                  {nodeData.params.outpaintDirection || 'all'}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {OUTPAINT_DIRECTIONS.map((dir) => {
                  const isSel = (nodeData.params.outpaintDirection || 'all') === dir.value;
                  return (
                    <button
                      key={dir.value}
                      type="button"
                      onClick={() => updateParams(id, { outpaintDirection: dir.value })}
                      className={`py-1 px-1 text-[10px] rounded border transition-colors truncate text-center font-medium ${
                        isSel
                          ? 'bg-white text-black font-bold border-white shadow-sm'
                          : 'bg-black/40 text-neutral-400 hover:text-white border-white/10'
                      }`}
                    >
                      {dir.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Outpaint Scale / Ratio Selection */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-neutral-400">
                <span>扩图大小 / 画幅</span>
                <span className="text-[10px] font-mono text-white">
                  {nodeData.params.outpaintScale || '1.5x'}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {OUTPAINT_SCALES.map((sc) => {
                  const isSel = (nodeData.params.outpaintScale || '1.5x') === sc.value;
                  return (
                    <button
                      key={sc.value}
                      type="button"
                      onClick={() => updateParams(id, { outpaintScale: sc.value })}
                      className={`py-1 px-1 text-[10px] rounded border transition-colors truncate text-center font-mono font-medium ${
                        isSel
                          ? 'bg-white text-black font-bold border-white shadow-sm'
                          : 'bg-black/40 text-neutral-400 hover:text-white border-white/10'
                      }`}
                    >
                      {sc.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Prompt Input Area */}
        <div className="flex flex-col gap-2">
          {/* Model Selector Strip */}
          <div className="relative order-3 h-0" ref={modelMenuRef}>
            <div className="hidden">
              <div className="flex items-center gap-2 min-w-0">
                <Cpu className="w-3.5 h-3.5 text-white/80 shrink-0" />
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] text-[var(--color-muted)] leading-none">生图模型:</span>
                    <button
                      type="button"
                      onClick={() => setShowModelMenu(!showModelMenu)}
                      className="text-xs font-mono font-medium text-white hover:text-cyan-300 transition-colors flex items-center gap-1 truncate text-left"
                      title={`当前节点生图模型: ${currentModel} (点击切换)`}
                    >
                      <span className="truncate max-w-[170px]">{currentModel}</span>
                      <ChevronDown className={`w-3 h-3 text-[var(--color-muted)] transition-transform shrink-0 ${showModelMenu ? 'rotate-180' : ''}`} />
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={isFetchingModels}
                  onClick={handlePullOnlineModels}
                  className="p-1 rounded text-[var(--color-muted)] hover:text-white hover:bg-white/10 transition-colors disabled:opacity-50"
                  title="从已填写的 API Key 在线拉取/检测模型"
                >
                  <RefreshCw className={`w-3 h-3 ${isFetchingModels ? 'animate-spin text-white' : ''}`} />
                </button>
              </div>
            </div>

            {/* Model Dropdown Menu */}
            {showModelMenu && (
              <div
                onWheel={(e) => e.stopPropagation()}
                onWheelCapture={(e) => e.stopPropagation()}
                className="nowheel nodrag nopan absolute left-0 right-0 top-full mt-1.5 z-50 rounded-xl bg-[var(--color-paper-2)]/98 backdrop-blur-xl border border-[var(--color-rule)] p-2.5 shadow-2xl text-xs space-y-2 animate-in fade-in-0 duration-150"
              >
                {/* Header */}
                <div className="flex items-center justify-between pb-1.5 border-b border-white/10 text-[11px] text-[var(--color-muted)]">
                  <span>选择生图模型</span>
                  <button
                    type="button"
                    onClick={handlePullOnlineModels}
                    disabled={isFetchingModels}
                    className="text-[10px] text-white/80 hover:text-white flex items-center gap-1 transition-colors"
                  >
                    <DownloadCloud className="w-3 h-3" />
                    <span>{isFetchingModels ? '拉取中...' : '在线拉取'}</span>
                  </button>
                </div>

                {/* Online models from API Key (if any) */}
                {availableImageModels && availableImageModels.length > 0 ? (
                  <div>
                    <div className="text-[10px] text-[var(--color-cool)] font-mono font-medium px-1 mb-1">
                      在线检测模型库 ({availableImageModels.length})
                    </div>
                    <div
                      onWheel={(e) => e.stopPropagation()}
                      onWheelCapture={(e) => e.stopPropagation()}
                      className="nowheel nodrag nopan max-h-48 overflow-y-auto space-y-0.5 pr-1 custom-scrollbar"
                    >
                      {availableImageModels.map((m) => {
                        const isCur = currentModel === m;
                        return (
                          <button
                            key={m}
                            type="button"
                            onClick={() => handleModelChange(m)}
                            className={`w-full px-2 py-1.5 rounded text-left font-mono text-[11px] flex items-center justify-between transition-colors ${
                              isCur
                                ? 'bg-white text-black font-semibold shadow-sm'
                                : 'text-[var(--color-ink)] hover:bg-white/10'
                            }`}
                          >
                            <span className="truncate">{m}</span>
                            {isCur && <Check className="w-3 h-3 text-black shrink-0 ml-1" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="px-2 py-2.5 text-center text-[10px] text-neutral-400 bg-white/5 rounded-lg border border-dashed border-white/10">
                    暂未拉取到在线模型，点击右上角「在线拉取」或在下方直接输入模型名称
                  </div>
                )}

                {/* Custom Model Input */}
                <div className="pt-1.5 border-t border-white/10">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (customModelText.trim()) {
                        handleModelChange(customModelText.trim());
                      }
                    }}
                    className="flex items-center gap-1"
                  >
                    <input
                      type="text"
                      value={customModelText}
                      onChange={(e) => setCustomModelText(e.target.value)}
                      onMouseDown={(e) => e.stopPropagation()}
                      placeholder="手动输入任意自定义模型..."
                      className="flex-1 bg-black/50 border border-white/15 rounded px-2 py-1 text-[11px] font-mono text-white placeholder-slate-500 focus:outline-none focus:border-white/50 select-text nodrag nopan"
                    />
                    <button
                      type="submit"
                      disabled={!customModelText.trim()}
                      className="px-2 py-1 rounded bg-white text-black font-semibold text-[10px] hover:bg-slate-200 disabled:opacity-30 shrink-0"
                    >
                      确定
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>

                    <div className="order-2 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowAdvanced(true)}
              className="flex items-center gap-1 rounded-md border border-[var(--color-rule)] bg-[var(--color-paper-3)] px-2 py-1 text-[10px] text-[var(--color-ink-2)] transition-colors hover:text-white"
              title="选择画幅比例"
            >
            <button
              type="button"
              data-model-chip="true"
              onClick={() => setShowModelMenu(!showModelMenu)}
              className="flex items-center gap-1 rounded-md border border-[var(--color-rule)] bg-[var(--color-paper-3)] px-2 py-1 text-[10px] text-[var(--color-ink-2)] transition-colors hover:text-white"
              title={`生图模型: ${currentModel}（点击切换）`}
            >
              <span className="text-[var(--color-muted)]">模型</span>
              <span className="max-w-[110px] truncate font-mono text-[var(--color-ink)]">{currentModel}</span>
              <ChevronDown className={`h-3 w-3 shrink-0 text-[var(--color-muted)] transition-transform ${showModelMenu ? 'rotate-180' : ''}`} />
            </button>
              <span className="text-[var(--color-muted)]">比例</span>
              <span className="font-mono text-[var(--color-ink)]">{effectiveRatio}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] transition-colors ${showAdvanced ? 'border-white bg-white text-black' : 'border-[var(--color-rule)] bg-[var(--color-paper-3)] text-[var(--color-ink-2)] hover:text-white'}`}
              title="画质、分辨率、输出格式与模型专用参数"
            >
              <Sliders className="h-3 w-3" />
              <span>参数</span>
            </button>
            <span className="ml-auto font-mono text-[10px] text-[var(--color-muted)]">Ctrl + Enter 生成</span>
          </div>

          <textarea
            value={promptInput}
            onChange={handlePromptChange}
            onMouseDown={(e) => e.stopPropagation()}
            placeholder="描述你想生成的画面…（Ctrl + Enter 直接生成）"
            rows={5}
            className="order-1 min-h-[116px] w-full resize-none rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper-3)] p-2.5 text-xs text-[var(--color-ink)] placeholder-[var(--color-muted)] transition-colors focus:border-white/50 focus:outline-none font-sans select-text nodrag nopan nowheel"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                handleGenerate(e as any);
              }
            }}
          />

          {/* Matrix Syntax Pill */}
          {matrixResult.hasMatrix && matrixResult.totalCombinations > 1 && (
            <div className="order-4 flex items-center justify-between rounded-lg border border-[var(--color-cool)]/30 bg-[var(--color-paper-3)] p-2 text-[11px]">
              <div className="flex items-center gap-1.5 truncate">
                <Sparkles className="w-3 h-3 text-[var(--color-cool)] shrink-0" />
                <span className="font-medium text-[var(--color-cool)]">
                  矩阵语法: {matrixResult.slots.length} 槽位 · {matrixResult.totalCombinations} 组合
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowMatrixModal(true)}
                className="flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--color-cool)] text-black font-semibold text-[11px] shrink-0"
              >
                <LayoutGrid className="w-3 h-3" />
                <span>展开</span>
              </button>
            </div>
          )}

          {/* Prompt Priority Active Notice */}
          {promptOverrides.ratio && (
            <div className="order-5 flex items-center gap-1.5 rounded border border-white/20 bg-[var(--color-paper-3)] px-2 py-1 font-mono text-[10px] text-white">
              <Sparkles className="w-3 h-3 shrink-0 text-white/80" />
              <div className="truncate">
                <span>词控优先: </span>
                <span>画幅比例({promptOverrides.ratio})</span>
              </div>
            </div>
          )}
        </div>

        {/* Advanced Parameter Drawer */}
        {showAdvanced && (
          <div className="space-y-3 pt-2.5 border-t border-[var(--color-rule)] text-xs">
            {/* Aspect Ratio Selector */}
            <div>
              <div className="flex items-center justify-between text-[11px] text-[var(--color-muted)] mb-1">
                <span>画幅比例</span>
                {promptOverrides.ratio && (
                  <span className="text-[10px] text-white font-mono font-medium">优先: {effectiveRatio}</span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-1">
                {RATIO_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => handleRatioChange(opt.value)}
                    className={`py-1 px-1 text-[10px] rounded border transition-colors truncate text-center ${
                      nodeData.params.aspectRatio === opt.value
                        ? 'bg-[var(--color-paper-3)] border-white text-white font-semibold shadow-sm'
                        : 'bg-[var(--color-paper-3)]/50 border-[var(--color-rule)] text-[var(--color-muted)] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Resolution and model-native output format */}
            <div className="image-output-controls border-t border-[var(--color-rule)] pt-3">
              <section className="image-output-controls__group">
                <div className="image-output-controls__heading">
                  <span>模型质量档</span>
                  <span className="image-output-controls__value">{effectiveQuality.toUpperCase()}</span>
                </div>
                <div role="group" aria-label="模型质量档" className="image-output-controls__choices image-output-controls__choices--quality">
                  {qualityOptions.map((quality) => (
                    <button
                      key={quality}
                      type="button"
                      aria-pressed={nodeData.params.quality === quality}
                      onClick={() => handleQualityChange(quality)}
                      className={`image-output-control ${nodeData.params.quality === quality ? 'is-selected' : ''}`}
                    >
                      {quality.toUpperCase()}
                    </button>
                  ))}
                </div>
              </section>

              <div className="image-output-controls__split">
                <section className="image-output-controls__group">
                  <div className="image-output-controls__heading">
                    <span>输出分辨率</span>
                    <span className="image-output-controls__value">{effectiveResolution}</span>
                  </div>
                  <div role="group" aria-label="输出分辨率" className="image-output-controls__choices image-output-controls__choices--resolution">
                    {(['1K', '2K', '4K'] as ImageResolution[]).map((resolution) => {
                      const supported = effectiveEngine === 'local' || (modelCapabilities?.resolutions?.length ? modelCapabilities.resolutions.includes(resolution) : modelCapabilities ? resolution === '1K' : true);
                      const selectedResolution = (nodeData.params.resolution || '1K') === resolution;
                      return (
                        <button
                          key={resolution}
                          type="button"
                          aria-pressed={selectedResolution}
                          disabled={!supported}
                          onClick={() => handleResolutionChange(resolution)}
                          className={`image-output-control ${selectedResolution ? 'is-selected' : ''}`}
                          title={supported ? modelCapabilities?.resolutions?.includes(resolution) ? '模型元数据确认支持 ' + resolution : effectiveEngine === 'local' ? '向本地引擎提交对应画布尺寸' : '将向服务提交实际像素尺寸；若模型不支持会显示接口错误' : '当前模型能力未声明此分辨率'}
                        >
                          {resolution}
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section className="image-output-controls__group">
                  <div className="image-output-controls__heading">
                    <span>输出格式</span>
                    <span className="image-output-controls__value">{nodeData.params.outputFormat === 'auto' ? 'AUTO' : effectiveFormat.toUpperCase()}</span>
                  </div>
                  <div role="group" aria-label="输出格式" className="image-output-controls__choices image-output-controls__choices--formats">
                    <button
                      type="button"
                      aria-pressed={nodeData.params.outputFormat === 'auto'}
                      onClick={() => handleFormatChange('auto')}
                      className={`image-output-control ${nodeData.params.outputFormat === 'auto' ? 'is-selected' : ''}`}
                    >
                      AUTO
                    </button>
                    {formatOptions.map((format) => (
                      <button
                        key={format}
                        type="button"
                        aria-pressed={nodeData.params.outputFormat !== 'auto' && nodeData.params.outputFormat === format}
                        onClick={() => handleFormatChange(format)}
                        className={`image-output-control ${nodeData.params.outputFormat !== 'auto' && nodeData.params.outputFormat === format ? 'is-selected' : ''}`}
                      >
                        {format.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </section>
              </div>
            </div>

            <details className="border-t border-[var(--color-rule)] pt-2.5">
              <summary className="cursor-pointer text-[11px] font-medium text-[var(--color-ink-2)]">模型专用参数 {modelCapabilities?.parameters?.length ? `(${modelCapabilities.parameters.join(', ')})` : '(JSON)'}</summary>
              <p className="mt-1 text-[10px] text-[var(--color-muted)]">仅在服务未返回模型能力时，为本节点声明 formats、resolutions、qualities 和参数映射。4K 将作为真实尺寸/模型参数发送，不靠提示词注入。</p>
              <label className="mt-2 block text-[10px] text-[var(--color-ink-2)]">本节点模型能力 (JSON)</label>
              <textarea aria-label="本节点模型能力 JSON" value={capabilityDraft} onChange={(event) => setCapabilityDraft(event.target.value)} onBlur={handleCapabilitiesBlur} onMouseDown={(event) => event.stopPropagation()} rows={4} placeholder={'{\"formats\":[\"png\",\"webp\"],\"resolutions\":[\"1K\",\"2K\",\"4K\"],\"parameters\":[\"size\",\"quality\",\"output_format\"]}'} className="mt-1 w-full rounded-md border border-[var(--color-rule)] bg-[var(--color-paper-3)] p-2 font-mono text-[10px] text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-focus)] nodrag nopan nowheel" spellCheck={false} />
              <textarea aria-label="模型专用参数 JSON" value={providerOptionsDraft} onChange={(event) => setProviderOptionsDraft(event.target.value)} onBlur={handleProviderOptionsBlur} onMouseDown={(event) => event.stopPropagation()} rows={3} className="mt-2 w-full rounded-md border border-[var(--color-rule)] bg-[var(--color-paper-3)] p-2 font-mono text-[10px] text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-focus)] nodrag nopan nowheel" spellCheck={false} />
            </details>

            {/* Compute Engine Selector */}
            <div className="pt-2 border-t border-[var(--color-rule)]">
              <div className="flex items-center justify-between text-[11px] text-[var(--color-muted)] mb-1">
                <span className="flex items-center gap-1">
                  <Cpu className="w-3 h-3 text-[var(--color-muted)]" />
                  算力执行引擎
                </span>
                <span className="text-[10px] text-[var(--color-ink-2)] font-mono">
                  {effectiveEngine === 'local' ? '本地 ComfyUI' : '云端 API'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleEngineChange('cloud')}
                  className={`py-1.5 px-2 text-[10px] rounded border transition-colors flex items-center justify-center gap-1.5 ${
                    effectiveEngine === 'cloud'
                      ? 'bg-[var(--color-paper-3)] border-white text-white font-semibold shadow-sm'
                      : 'bg-[var(--color-paper-3)]/40 border-[var(--color-rule)] text-[var(--color-muted)]'
                  }`}
                >
                  <Cloud className="w-3 h-3" />
                  <span>云端 API</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleEngineChange('local')}
                  className={`py-1.5 px-2 text-[10px] rounded border transition-colors flex items-center justify-center gap-1.5 ${
                    effectiveEngine === 'local'
                      ? 'bg-[var(--color-paper-3)] border-[var(--color-cool)] text-[var(--color-cool)] font-medium'
                      : 'bg-[var(--color-paper-3)]/40 border-[var(--color-rule)] text-[var(--color-muted)]'
                  }`}
                >
                  <Zap className="w-3 h-3" />
                  <span>本地 ComfyUI</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Primary Action Button */}
        <button
          onClick={nodeData.status === 'generating' ? () => cancelGeneration(id) : handleGenerate}
          disabled={false}
          className="image-generation-primary-action w-full py-2.5 px-4 rounded-lg bg-white text-black hover:bg-neutral-200 active:scale-[0.98] disabled:opacity-50 disabled:hover:bg-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors shadow-sm focus-visible:outline-2 focus-visible:outline-white"
        >
          {nodeData.status === 'generating' ? (
            <>
              <Square className="w-3 h-3 fill-current" />
              <span>中断生成</span>
            </>
          ) : nodeData.status === 'success' ? (
            <>
              <RefreshCw className="w-3.5 h-3.5" />
              <span>重新出图</span>
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              <span>立即生成图像 (Ctrl+Enter)</span>
            </>
          )}
        </button>
          </div>
        ), document.body)}

      </div>

      {/* Downstream Connector (Source Handle) */}
      <Handle
        type="source"
        position={Position.Right}
        id="source"
        title="拖拽拉线：派生演化下一代生图节点"
        className="!w-5 !h-5 !bg-[var(--color-paper-3)] !border-2 !border-white -mr-2.5 transition-transform hover:scale-125 cursor-crosshair flex items-center justify-center pointer-events-auto z-20 before:content-[''] before:absolute before:-inset-2.5 before:rounded-full before:pointer-events-auto"
      >
        <span className="w-1.5 h-1.5 rounded-full bg-white pointer-events-none" />
      </Handle>

      {activeAnnotationNodeId === id && nodeData.resultImageUrl && (
        <AnnotationCanvas nodeId={id} imageUrl={(nodeData.annotationSourceImageUrl || nodeData.resultImageUrl) as string} />
      )}

      {/* Motion Modal */}
      {showMotionModal && (
        <MotionModal
          isOpen={showMotionModal}
          onClose={() => setShowMotionModal(false)}
          nodeId={id}
          sourceImageUrl={nodeData.resultImageUrl || ''}
          currentPrompt={nodeData.params?.prompt}
        />
      )}

      {/* Matrix Modal */}
      {showMatrixModal && (
        <MatrixModal
          isOpen={showMatrixModal}
          onClose={() => setShowMatrixModal(false)}
          nodeId={id}
        />
      )}
    </div>
  );
};

export const ImageNode = React.memo(ImageNodeComponent);
