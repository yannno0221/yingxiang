import React, { useState, useRef, useEffect, useLayoutEffect, useMemo } from 'react';
import { CanvasImage } from '../common/CanvasImage';
import { createPortal } from 'react-dom';
import { Handle, Position, useViewport } from '@xyflow/react';
import {
  Trash2,
  AlertTriangle,
  ImageIcon,
  CheckCircle,
  Star,
  ChevronLeft,
  ChevronRight,
  GitBranch,
  Volume2,
  VolumeX,
  LayoutGrid,
  Trophy,
  Maximize2,
  Minimize2,
  X,
  Square,
  Eraser,
  Undo2,
  RotateCcw,
  Languages,
  Send,
  SlidersHorizontal,
} from 'lucide-react';
import { BrandMark } from '../common/BrandMark';
import { GeneratingDotMatrix } from './GeneratingDotMatrix';
import { CanvasNodeData, AspectRatio, Quality, ImageFormat, ImageResolution } from '../../types';
import { enabledModelChoices, findModelChoice } from '../../services/modelProviders';
import { ModelOptions } from './ModelOptions';
import { knownImageModelCapabilities } from '../../services/imageCapabilities';
import { useCanvasStore } from '../../store/canvasStore';
import { useSettingsStore } from '../../store/settingsStore';
import { matchesShortcut } from '../../services/shortcuts';
import { MAX_OUTPAINT_MULTIPLIER, MAX_OUTPAINT_PIXELS, OUTPAINT_PIXEL_PRESETS, outpaintOptions } from '../../services/outpaint';
import { translateImagePrompt, type TranslationLanguage } from '../../services/promptTranslation';
import { AIService } from '../../services/api';
import { PlaceholderGenerator } from '../../services/placeholderGenerator';
import { ImageCacheService } from '../../services/imageCache';
import { BATCH_IMAGE_DRAG_TYPE } from '../../services/historyGallery';
import { MotionModal } from './MotionModal';
import { PromptMatrixService } from '../../services/promptMatrix';
import { computeComposerPosition } from './toolbarPosition';
import { MatrixModal } from './MatrixModal';
import { NodeParamChip, NodeParamOption } from './NodeParamChip';
import { useToast } from '../common/Toast';

const RATIO_NUMERIC: Record<AspectRatio, number> = {
  auto: 1,
  '1:1': 1,
  '16:9': 16 / 9,
  '9:16': 9 / 16,
  '4:3': 4 / 3,
  '3:4': 3 / 4,
  '3:2': 3 / 2,
  '2:3': 2 / 3,
  '21:9': 21 / 9,
};

function computeImageNodeSize(
  aspectRatio: AspectRatio,
  naturalSize?: { width: number; height: number } | null
): { width: number; height: number } {
  const naturalRatio = naturalSize && naturalSize.height > 0 ? naturalSize.width / naturalSize.height : 1;
  const ratio = aspectRatio === 'auto' ? naturalRatio : (RATIO_NUMERIC[aspectRatio] || naturalRatio || 1);
  const targetArea = 144_000;
  let width = Math.round(Math.sqrt(targetArea * ratio));
  let height = Math.round(Math.sqrt(targetArea / ratio));
  if (width > 560) {
    width = 560;
    height = Math.round(width / ratio);
  } else if (width < 240) {
    width = 240;
    height = Math.round(width / ratio);
  }
  if (height > 560) {
    height = 560;
    width = Math.max(aspectRatio === 'auto' && naturalSize ? 160 : 240, Math.round(height * ratio));
  } else if (height < (aspectRatio === 'auto' && naturalSize ? 100 : 200)) {
    height = aspectRatio === 'auto' && naturalSize ? Math.max(100, height) : 200;
  }
  return { width, height };
}

const RATIO_OPTIONS: { label: string; value: AspectRatio; title: string }[] = [
  { label: 'AUTO', value: 'auto', title: '模型自定比例' },
  { label: '1:1', value: '1:1', title: '1:1 方形' },
  { label: '16:9', value: '16:9', title: '16:9 宽屏' },
  { label: '9:16', value: '9:16', title: '9:16 竖屏' },
  { label: '4:3', value: '4:3', title: '4:3 横屏' },
  { label: '3:4', value: '3:4', title: '3:4 经典竖屏' },
  { label: '3:2', value: '3:2', title: '3:2 相机横' },
  { label: '2:3', value: '2:3', title: '2:3 相机竖' },
  { label: '21:9', value: '21:9', title: '21:9 宽画幅' },
];

const OUTPAINT_DIRECTIONS: { label: string; value: 'all' | 'left' | 'right' | 'up' | 'down' }[] = [
  { label: '全向', value: 'all' },
  { label: '向左', value: 'left' },
  { label: '向右', value: 'right' },
  { label: '向上', value: 'up' },
  { label: '向下', value: 'down' },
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

    const finalizeWithSource = (drawSource: CanvasImageSource) => {
      const composite = document.createElement('canvas');
      composite.width = preview.width;
      composite.height = preview.height;
      const context = composite.getContext('2d');
      if (!context) throw new Error('canvas unavailable');
      context.drawImage(drawSource, 0, 0, composite.width, composite.height);
      context.globalAlpha = 0.78;
      context.drawImage(preview, 0, 0);
      context.globalAlpha = 1;
      const draft = { maskDataUrl: mask.toDataURL('image/png'), previewImageUrl: composite.toDataURL('image/png') };
      setDraft(nodeId, draft);
      const childId = completeAnnotation(nodeId, draft.previewImageUrl);
      if (childId) toast('区域标注节点已创建。填写提示词后点击生成。', 'success');
    };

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

      try {
        finalizeWithSource(sourceImage);
      } catch {
        // Fallback for cross-origin external images where the DOM <img> tainted the canvas.
        void AIService.imageUrlToBlob(imageUrl)
          .then((blob) => new Promise<HTMLImageElement>((resolve, reject) => {
            const objUrl = URL.createObjectURL(blob);
            const cleanImg = new Image();
            cleanImg.onload = () => { URL.revokeObjectURL(objUrl); resolve(cleanImg); };
            cleanImg.onerror = () => { URL.revokeObjectURL(objUrl); reject(new Error('image decode failed')); };
            cleanImg.src = objUrl;
          }))
          .then((cleanImg) => {
            finalizeWithSource(cleanImg);
          })
          .catch(() => {
            toast('无法导出标注图片；请确认原图已载入并可访问', 'error');
          });
      }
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
};const ImageNodeComponent: React.FC<any> = ({ id, data, selected, dragging }) => {
  const nodeData = data as CanvasNodeData;
  const orderedReferenceImages = useMemo(
    () =>
      (nodeData.params.referenceImages || [])
        .map((reference, index) => ({ reference, index }))
        .sort((left, right) => (left.reference.order ?? left.index + 1) - (right.reference.order ?? right.index + 1))
        .map(({ reference }) => reference),
    [nodeData.params.referenceImages]
  );
  const updateParams = useCanvasStore((s) => s.updateNodeParams);
  const triggerGen = useCanvasStore((s) => s.triggerGeneration);
  const cancelGeneration = useCanvasStore((s) => s.cancelGeneration);
  const activeAnnotationNodeId = useCanvasStore((s) => s.activeAnnotationNodeId);
  const deleteNode = useCanvasStore((s) => s.deleteNode);
  const switchNodeVariation = useCanvasStore((s) => s.switchNodeVariation);
  const toggleBatchExpanded = useCanvasStore((s) => s.toggleBatchExpanded);
  const selectBatchImage = useCanvasStore((s) => s.selectBatchImage);
  const toggleNodeFavorite = useCanvasStore((s) => s.toggleNodeFavorite);
  const branchFromVariation = useCanvasStore((s) => s.branchFromVariation);
  const removeReferenceImage = useCanvasStore((s) => s.removeReferenceImage);
  const reorderReferenceImages = useCanvasStore((s) => s.reorderReferenceImages);
  const isMultiSelected = useCanvasStore((s) => s.selectedNodeIds.length > 1);
  const isNodeDragging = useCanvasStore((s) => s.isNodeDragging);
  const showComposer = Boolean(selected && !isMultiSelected && !isNodeDragging && !dragging);
  const [draggedRefIndex, setDraggedRefIndex] = useState<number | null>(null);
  const [dropTargetRefIndex, setDropTargetRefIndex] = useState<number | null>(null);
  const draggedRefIndexRef = useRef<number | null>(null);

  const finishReferenceReorder = (toIndex: number) => {
    const fromIndex = draggedRefIndexRef.current;
    if (fromIndex !== null && fromIndex !== toIndex) reorderReferenceImages(id, fromIndex, toIndex);
    draggedRefIndexRef.current = null;
    setDraggedRefIndex(null);
    setDropTargetRefIndex(null);
  };

  const activeVarIndex = nodeData.activeVariationIndex ?? (nodeData.variations ? nodeData.variations.length - 1 : 0);

  const shortcuts = useSettingsStore((state) => state.shortcuts);
  const globalImageModel = useSettingsStore((s) => s.imageModel);
  const providers = useSettingsStore((s) => s.modelProviders);
  const defaultEngine = useSettingsStore((s) => s.engineMode);
  const localEngineType = useSettingsStore((s) => s.localEngineType);
  const checkpoint = useSettingsStore((s) => s.comfyuiCheckpoint);
  const legacyCapabilities = useSettingsStore((s) => s.availableImageModelCapabilities);
  const { toast } = useToast();

  const localComfy = (nodeData.params.engineMode || defaultEngine) === 'local' && (localEngineType || 'comfyui') === 'comfyui';
  const choices = useMemo(() => enabledModelChoices(providers, 'image'), [providers]);
  const choice = localComfy ? undefined : findModelChoice(choices, nodeData.params.model || globalImageModel, nodeData.params.modelProviderId);
  const currentModel = choice?.model.id || nodeData.params.model || globalImageModel || 'dall-e-3';
  const modelCapabilities = nodeData.params.modelCapabilitiesOverride || choice?.model.imageCapabilities ||
    (!providers ? legacyCapabilities?.[currentModel] : undefined) || knownImageModelCapabilities(currentModel);
  const detectedFormats = AIService.getSupportedFormatsForModel(currentModel, modelCapabilities).formats;
  const formatOptions = detectedFormats.length > 0 ? detectedFormats : (['png', 'jpeg', 'webp'] as ImageFormat[]);
  const qualityOptions = modelCapabilities?.qualities?.length
    ? modelCapabilities.qualities
    : (['low', 'standard', 'high'] as Quality[]);
  const resolutionOptions = modelCapabilities?.resolutions?.length
    ? modelCapabilities.resolutions
    : ([] as Exclude<ImageResolution, 'auto'>[]);

  const [promptInput, setPromptInput] = useState(nodeData.params.prompt);
  const [isTranslating, setIsTranslating] = useState(false);
  const outpaint = nodeData.params.isOutpaint ? outpaintOptions(nodeData.params) : undefined;
  const translate = async (language: TranslationLanguage) => {
    const canvas = useCanvasStore.getState();
    const sourcePrompt = canvas.nodes.find((node) => node.id === id)?.data.params?.prompt;
    if (!sourcePrompt?.trim() || isTranslating) return;
    setIsTranslating(true);
    try {
      const translated = await translateImagePrompt(sourcePrompt, language, useSettingsStore.getState());
      const live = useCanvasStore.getState().nodes.find((node) => node.id === id && node.type === 'imageNode');
      if (!live) return;
      if (live.data.params.prompt !== sourcePrompt) {
        toast('翻译期间提示词已修改，请重新翻译。', 'info');
        return;
      }
      setPromptInput(translated);
      updateParams(id, { prompt: translated });
    } catch (error) {
      toast(error instanceof Error ? error.message : '提示词翻译失败。', 'error');
    } finally {
      setIsTranslating(false);
    }
  };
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
  const [showPromptModal, setShowPromptModal] = useState(false);
  const [showParamsPopover, setShowParamsPopover] = useState(false);
  const [showTranslateMenu, setShowTranslateMenu] = useState(false);
  const paramsChipRef = useRef<HTMLDivElement>(null);
  const translateChipRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showParamsPopover && !showTranslateMenu) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (showParamsPopover && paramsChipRef.current && !paramsChipRef.current.contains(target)) {
        setShowParamsPopover(false);
      }
      if (showTranslateMenu && translateChipRef.current && !translateChipRef.current.contains(target)) {
        setShowTranslateMenu(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowParamsPopover(false);
        setShowTranslateMenu(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKey);
    };
  }, [showParamsPopover, showTranslateMenu]);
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

  const matrixResult = useMemo(() => PromptMatrixService.parse(promptInput), [promptInput]);

  useEffect(() => {
    setPromptInput(nodeData.params.prompt);
  }, [nodeData.params.prompt]);

  const handlePromptChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setPromptInput(e.target.value);
    updateParams(id, { prompt: e.target.value });
  };

  const handleRatioChange = (ratio: AspectRatio) => updateParams(id, { aspectRatio: ratio });
  const handleQualityChange = (quality: Quality) => updateParams(id, { quality });
  const handleResolutionChange = (resolution: ImageResolution) => updateParams(id, { resolution });
  const handleFormatChange = (format: string) => updateParams(id, { outputFormat: format as ImageFormat | 'auto' });
  const handleBatchSizeChange = (batchSize: 1 | 2 | 3 | 4) => updateParams(id, { batchSize });

  const handleGenerate = (e: React.MouseEvent) => {
    e.stopPropagation();
    triggerGen(id);
  };

  const {
    effectiveRatio,
    effectiveQuality,
    effectiveFormat,
    promptOverrides,
  } = AIService.resolveEffectiveParameters({
    ...nodeData.params,
    model: currentModel,
    modelCapabilities,
  });

  // 画布节点统一尺度规范：同比例图片与空白节点保持完全一致的几何尺寸；导入/AUTO 节点按原图自然宽高比自适应
  const displayRatio: AspectRatio = promptOverrides.ratio
    ? effectiveRatio
    : nodeData.params.aspectRatio === 'auto'
    ? 'auto'
    : effectiveRatio;
  const { width: nodeWidth, height: nodeHeight } = useMemo(
    () => computeImageNodeSize(displayRatio, imageSize),
    [displayRatio, imageSize]
  );

  const batchSize = (nodeData.params.batchSize && [1, 2, 3, 4].includes(nodeData.params.batchSize)
    ? nodeData.params.batchSize
    : 1) as 1 | 2 | 3 | 4;
  const batchImages = Array.isArray(nodeData.batchImages) && nodeData.batchImages.length > 1
    ? nodeData.batchImages
    : null;
  const activeBatchIndex = batchImages
    ? Math.max(0, Math.min(batchImages.length - 1, nodeData.activeBatchIndex ?? 0))
    : 0;
  const isBatchExpanded = Boolean(batchImages && nodeData.isBatchExpanded);
  const expandedColumns = batchImages ? (batchImages.length === 3 ? 3 : 2) : 1;
  const activeNodeWidth = isBatchExpanded && batchImages
    ? (batchImages.length === 3
        ? Math.max(660, Math.min(920, Math.round(nodeWidth * 1.9)))
        : Math.max(520, Math.min(760, Math.round(nodeWidth * 1.45))))
    : nodeWidth;
  const expandedTileHeight = isBatchExpanded && batchImages
    ? Math.max(
        150,
        Math.round(
          ((activeNodeWidth - (expandedColumns - 1) * 10 - 20) / expandedColumns) *
            (nodeHeight / Math.max(1, nodeWidth))
        )
      )
    : nodeHeight;

  const ratioLabel = displayRatio === 'auto'
    ? (imageSize ? `${imageSize.width}×${imageSize.height}` : 'AUTO')
    : displayRatio;
  const qualityLabel = effectiveQuality.toUpperCase();
  const activeResolution: ImageResolution = (nodeData.params.resolution && (nodeData.params.resolution === 'auto' || !resolutionOptions.length || resolutionOptions.includes(nodeData.params.resolution as Exclude<ImageResolution, 'auto'>))
    ? nodeData.params.resolution
    : (resolutionOptions[0] || 'auto')) as ImageResolution;
  const resolutionLabel = activeResolution === 'auto' ? 'AUTO' : activeResolution;
  const formatLabel = nodeData.params.outputFormat === 'auto' ? 'AUTO' : effectiveFormat.toUpperCase();

  // 参数面板贴在节点下沿 +22px（UI-REDESIGN 3），平移/缩放时跟随重算，且严格避开 ContextToolbar。
  const viewport = useViewport();
  const nodeRootRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!showComposer) return;
    const place = () => {
      const node = nodeRootRef.current;
      const panel = composerRef.current;
      if (!node || !panel) return;
      const rect = node.getBoundingClientRect();
      const toolbarEl = document.querySelector<HTMLElement>('[data-testid="context-toolbar"]');
      const toolbarDomRect = toolbarEl?.getBoundingClientRect();
      const hasResultToolbar = Boolean(nodeData.resultImageUrl);
      const toolbarRect =
        toolbarDomRect && toolbarDomRect.height > 0
          ? toolbarDomRect
          : hasResultToolbar
          ? {
              left: rect.left,
              right: rect.right,
              top: Math.max(52, rect.top - 12 - 44),
              bottom: Math.max(52 + 44, rect.top - 12),
            }
          : null;
      const { left, top } = computeComposerPosition({
        nodeRect: rect,
        composerSize: { width: panel.offsetWidth || 600, height: panel.offsetHeight || 280 },
        viewport: { width: window.innerWidth, height: window.innerHeight },
        toolbarRect,
      });
      panel.style.left = `${left}px`;
      panel.style.top = `${top}px`;
      panel.style.visibility = 'visible';
    };
    place();
    const rafId = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(place) : 0;
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(place) : null;
    if (observer && composerRef.current) observer.observe(composerRef.current);
    const toolbarEl = document.querySelector<HTMLElement>('[data-testid="context-toolbar"]');
    if (observer && toolbarEl) observer.observe(toolbarEl);
    window.addEventListener('resize', place);
    return () => {
      if (rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener('resize', place);
    };
  }, [showComposer, viewport.x, viewport.y, viewport.zoom, nodeData.status, nodeData.resultImageUrl, nodeData.params?.outputFormat, nodeData.params?.aspectRatio, isBatchExpanded, batchImages?.length]);

  useEffect(() => {
    if (!batchImages) return;
    if (isBatchExpanded && nodeData.width !== activeNodeWidth) {
      useCanvasStore.getState().updateNodeData(id, { width: activeNodeWidth }, false);
    } else if (!isBatchExpanded && nodeData.width !== nodeWidth) {
      useCanvasStore.getState().updateNodeData(id, { width: nodeWidth }, false);
    }
  }, [id, batchImages, isBatchExpanded, activeNodeWidth, nodeWidth, nodeData.width]);

  return (
    <div
      ref={nodeRootRef}
      className={`group relative select-none overflow-visible font-sans studio-node--bare ${selected ? 'studio-node--selected' : ''}`}
      style={{ width: activeNodeWidth }}
    >
      {/* Upstream Connector (Target Handle) */}
      <Handle
        type="target"
        position={Position.Left}
        id="target"
        className="!w-4 !h-4 !bg-[var(--color-paper-3)] !border-2 !border-white/80 -ml-2 transition-transform hover:scale-125 pointer-events-auto z-20 before:content-[''] before:absolute before:-inset-2 before:rounded-full before:pointer-events-auto"
      />

      {/* 节点标题条：名称与比例放在白底里，任何壁纸下都清晰可辨 */}
      <div className="node-header-pill mb-1.5 flex items-center gap-2 rounded-md px-2 py-1">
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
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
            className="node-header-pill__input min-w-0 flex-1 rounded border px-1.5 py-0.5 text-[13.5px] font-bold outline-none nodrag nopan"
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
            className="min-w-0 flex-1 cursor-text truncate text-[13.5px] font-bold tracking-tight outline-none focus-visible:ring-1 focus-visible:ring-[var(--color-focus)]"
          >
            {nodeData.title}
          </span>
        )}
        <span
          className="node-header-pill__meta shrink-0 font-sans text-[12px] font-medium"
          title={imageSize ? `画幅比例 ${ratioLabel} · ${imageSize.width} × ${imageSize.height}` : '画幅比例'}
        >
          {ratioLabel}
        </span>
        <button
          onClick={() => deleteNode(id)}
          className="node-header-pill__delete shrink-0 rounded p-0.5 opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100"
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
          {(nodeData.status === 'success' && (nodeData.resultImageUrl || nodeData.resultVideoUrl)) ||
          (nodeData.status === 'idle' && nodeData.annotationPreviewUrl) ? (
            batchImages && isBatchExpanded ? (
              <div
                data-testid="batch-expanded-grid"
                className="node-image-body relative rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper-3)] p-2.5"
              >
                <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
                  <span className="truncate text-[11.5px] font-medium text-[var(--color-muted)]">
                    {batchImages.length} 张生成结果 · 点击选中，拖拽可拆出独立节点
                  </span>
                  <button
                    type="button"
                    data-testid="batch-collapse-button"
                    onMouseDown={(event) => event.stopPropagation()}
                    onClick={(event) => {
                      event.stopPropagation();
                      toggleBatchExpanded(id, false);
                    }}
                    aria-label="收起多图"
                    title="叠起为卡片堆"
                    className="nodrag nopan inline-flex h-7 shrink-0 items-center gap-1 rounded-[var(--r1)] border border-[var(--rule1)] bg-[var(--surf2)] px-2 text-[12px] font-semibold text-[var(--ink0)] transition-colors hover:bg-[var(--ink0)] hover:text-[var(--invert-ink)]"
                  >
                    <Minimize2 className="h-3.5 w-3.5" />
                    <span>收起</span>
                  </button>
                </div>

                <div
                  data-columns={expandedColumns}
                  className="grid gap-2.5"
                  style={{ gridTemplateColumns: `repeat(${expandedColumns}, minmax(0, 1fr))` }}
                >
                  {batchImages.map((item, idx) => {
                    const isTileSelected = idx === activeBatchIndex;
                    return (
                      <div
                        key={item.id || idx}
                        data-testid={`batch-grid-item-${idx}`}
                        draggable
                        onMouseDown={(event) => event.stopPropagation()}
                        onClick={(event) => {
                          event.stopPropagation();
                          selectBatchImage(id, idx);
                        }}
                        onDragStart={(event) => {
                          event.stopPropagation();
                          event.dataTransfer.effectAllowed = 'copy';
                          try {
                            event.dataTransfer.setData(
                              BATCH_IMAGE_DRAG_TYPE,
                              JSON.stringify({
                                sourceNodeId: id,
                                batchIndex: idx,
                                imageUrl: item.imageUrl,
                                prompt: item.prompt,
                              })
                            );
                          } catch {}
                        }}
                        title="点击选中为主图，拖拽到画布空白处可生成独立新节点"
                        className={`nodrag group/tile relative overflow-hidden rounded-[var(--r1)] border transition-all cursor-grab active:cursor-grabbing bg-[var(--ph)] ${
                          isTileSelected
                            ? 'border-[var(--ink0)] ring-1 ring-[var(--ink0)]'
                            : 'border-[var(--rule0)] hover:border-[var(--rule1)]'
                        }`}
                      >
                        <CanvasImage
                          src={item.imageUrl}
                          alt={item.prompt || `${nodeData.title} #${idx + 1}`}
                          draggable={false}
                          loading="lazy"
                          decoding="async"
                          style={{ height: expandedTileHeight }}
                          className={`block w-full pointer-events-none select-none ${
                            displayRatio === 'auto' ? 'object-contain' : 'object-cover'
                          }`}
                        />
                        <span
                          className={`pointer-events-none absolute left-1.5 top-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded px-1.5 text-[11px] font-semibold ${
                            isTileSelected
                              ? 'bg-[var(--ink0)] text-[var(--invert-ink)]'
                              : 'bg-black/75 text-white'
                          }`}
                        >
                          #{idx + 1}
                        </span>
                        <span className="pointer-events-none absolute right-1.5 bottom-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[10.5px] font-medium text-white opacity-0 transition-opacity group-hover/tile:opacity-100">
                          拖出新建节点
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
            <div className={`relative ${batchImages ? 'overflow-visible' : ''}`}>
              {batchImages &&
                (() => {
                  const orderedDeckIndices = [
                    activeBatchIndex,
                    ...batchImages.map((_, idx) => idx).filter((idx) => idx !== activeBatchIndex),
                  ];
                  return orderedDeckIndices.slice(1).reverse().map((batchIdx, reverseIdx, arr) => {
                    const stackLevel = arr.length - reverseIdx;
                    const item = batchImages[batchIdx];
                    const rotateDeg = stackLevel * 3;
                    return (
                      <div
                        key={item.id || batchIdx}
                        aria-hidden="true"
                        data-testid={`batch-stack-card-${stackLevel}`}
                        data-stack-angle={rotateDeg}
                        style={{
                          height: nodeHeight,
                          zIndex: 10 - stackLevel,
                          transformOrigin: '18% 88%',
                          transform: `translate(${stackLevel * 5}px, ${stackLevel * 2}px) rotate(${rotateDeg}deg)`,
                        }}
                        className="pointer-events-none absolute inset-0 overflow-hidden rounded-[var(--r2)] border border-[var(--rule1)] bg-[var(--color-paper-3)] shadow-[0_6px_18px_rgba(0,0,0,0.34)]"
                      >
                        <CanvasImage
                          src={item.imageUrl}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          style={{ height: nodeHeight }}
                          className={`block w-full ${displayRatio === 'auto' ? 'object-contain' : 'object-cover'}`}
                        />
                      </div>
                    );
                  });
                })()}
            <div
              data-testid={batchImages ? 'batch-stack-front' : undefined}
              className="node-image-body relative z-10 rounded-lg overflow-hidden border border-[var(--color-rule)] group/img bg-[var(--color-paper-3)]"
            >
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
                <div style={{ height: nodeHeight }} className="w-full flex flex-col items-center justify-center p-6 text-center gap-2.5 bg-neutral-950/90 border border-neutral-700/50 rounded-lg">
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
                  style={{ height: nodeHeight }}
                  className={`block w-full ${displayRatio === 'auto' ? 'object-contain' : 'object-cover'}`}
                  onLoad={(event) => {
                    const img = event.currentTarget as HTMLImageElement;
                    if (img.naturalWidth && img.naturalHeight) {
                      const natural = { width: img.naturalWidth, height: img.naturalHeight };
                      setImageSize(natural);
                      const unified = computeImageNodeSize(displayRatio, natural);
                      const storedHeight = unified.height + 48;
                      if (!isBatchExpanded && (unified.width !== nodeData.width || storedHeight !== nodeData.height)) {
                        useCanvasStore.getState().updateNodeData(id, { width: unified.width, height: storedHeight });
                      }
                    }
                  }}
                  onError={handleImageLoadError}
                />
              )}

              {nodeData.isSimulation && (
                <span
                  data-testid="simulation-result-badge"
                  title="当前为仿真测试图，不是模型推理结果"
                  className="pointer-events-none absolute bottom-2 left-2 z-10 rounded border border-white/20 bg-black/80 px-2 py-1 text-[11px] font-medium text-white"
                >
                  仿真样图
                </span>
              )}

              {/* Top-Right Expand Deck Badge for Multi-Image Results */}
              {batchImages && (
                <button
                  type="button"
                  data-testid="batch-expand-button"
                  onMouseDown={(event) => event.stopPropagation()}
                  onClick={(event) => {
                    event.stopPropagation();
                    toggleBatchExpanded(id, true);
                  }}
                  aria-label={`展开 ${batchImages.length} 张图片`}
                  title={`展开查看全部 ${batchImages.length} 张图片`}
                  className="nodrag nopan absolute right-2.5 top-2.5 z-20 inline-flex h-8 items-center gap-1.5 rounded-[var(--r1)] border border-white/15 bg-black/80 px-2.5 text-[13px] font-semibold text-white backdrop-blur-sm transition-colors hover:bg-black hover:border-white/35 focus-visible:outline-2 focus-visible:outline-white"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span>{batchImages.length}张</span>
                </button>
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
                  className="absolute top-2 left-9 px-2 py-0.5 rounded-md bg-white text-black text-[12px] font-bold shadow-sm flex items-center gap-1 border border-neutral-300 z-10"
                  title="本次演化优胜方案"
                >
                  <Trophy className="w-3.5 h-3.5 fill-current text-black" />
                  <span>优胜方案</span>
                </div>
              )}

              {/* Variations / History Iterations Carousel (hidden in stacked multi-image deck mode) */}
              {!batchImages && nodeData.variations && nodeData.variations.length > 1 && (
                <div className="absolute bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-md bg-[var(--color-paper)]/95 border border-[var(--color-rule)] text-[12px] font-semibold text-[var(--color-ink-2)] flex items-center gap-1.5 shadow-lg">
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
            </div>
            )
              ) : nodeData.status === 'generating' ? (
            <div
              style={{ height: nodeHeight }}
              className="node-image-body relative w-full rounded-lg bg-[var(--color-paper-3)] border border-[var(--rule0)] flex flex-col items-center justify-end p-4 overflow-hidden"
            >
              <GeneratingDotMatrix progress={nodeData.progress || 30} />
              <div className="relative z-10 w-full max-w-[260px] rounded-md px-3 py-2 bg-[var(--surf1)]/90 backdrop-blur-sm border border-[var(--rule0)] space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="min-w-0 flex-1 text-[12px] text-[var(--color-ink-2)] font-medium truncate">
                    {nodeData.statusText || `深度扩散渲染中... ${nodeData.progress || 30}%`}
                  </p>
                  <button
                    type="button"
                    data-testid="node-card-cancel-generation"
                    onMouseDown={(event) => event.stopPropagation()}
                    onClick={(event) => {
                      event.stopPropagation();
                      cancelGeneration(id);
                    }}
                    aria-label="终止生成"
                    title="终止当前生成任务"
                    className="nodrag nopan inline-flex h-5 shrink-0 items-center gap-1 rounded border border-[var(--rule1)] bg-[var(--surf2)] px-1.5 text-[11px] font-medium text-[var(--ink0)] transition-colors hover:bg-[var(--ink0)] hover:text-[var(--invert-ink)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
                  >
                    <Square className="h-2.5 w-2.5 fill-current" />
                    <span>终止</span>
                  </button>
                </div>
                <div className="pointer-events-none w-full h-1 bg-[var(--color-paper-2)] rounded-full overflow-hidden">
                  <div
                    className="h-full w-full origin-left bg-[var(--color-accent)] transition-transform duration-300"
                    style={{ transform: `scaleX(${Math.max(0, Math.min(100, nodeData.progress || 30)) / 100})` }}
                  />
                </div>
              </div>
            </div>
          ) : nodeData.status === 'error' ? (
            <div
              style={{ height: nodeHeight }}
              className="node-image-body p-3.5 rounded-lg bg-[var(--color-bad-soft)] border border-[var(--color-bad)]/30 flex flex-col items-center justify-center text-center gap-1.5"
            >
              <AlertTriangle className="w-5 h-5 text-[var(--color-bad)]" />
              <p className="text-[13px] text-[var(--color-bad)] font-semibold">生成遇到异常</p>
              <p className="text-[12px] font-normal text-[var(--color-muted)] max-w-xs">{nodeData.error}</p>
            </div>
          ) : (
            <div
              style={{ height: nodeHeight }}
              data-testid="blank-image-node-body"
              className="node-image-body flex w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--rule1)] bg-[var(--color-paper-2)] p-6 text-center transition-[height] duration-150"
            >
              <ImageIcon className="h-6 w-6 text-[var(--color-muted)]" />
              <p className="text-[13px] font-medium text-[var(--color-ink-2)]">空白图片节点</p>
            </div>
          )}
        </div>

        {showComposer &&
          createPortal(
            <div
              ref={composerRef}
              data-testid="node-composer"
              style={{ visibility: 'hidden' }}
              className="node-composer fixed z-40"
            >
              {/* 参考图：仅渲染紧凑小图缩略与角标序号，支持拖拽排序 */}
              {orderedReferenceImages.length > 0 && !nodeData.params.isOutpaint ? (
                <div className="mb-2.5 flex flex-wrap items-center gap-2" aria-label="参考图">
                  {orderedReferenceImages.map((ref, idx) => (
                    <div
                      key={ref.id || `ref_${idx}`}
                      draggable={false}
                      data-ref-chip-index={idx}
                      data-testid={`ref-chip-${idx}`}
                      title={
                        orderedReferenceImages.length > 1
                          ? `${ref.title || `参考图 ${idx + 1}`}（拖拽调整顺序）`
                          : ref.title || `参考图 ${idx + 1}`
                      }
                      onMouseDown={(e) => e.stopPropagation()}
                      onPointerDown={(event) => {
                        event.stopPropagation();
                        if (event.button !== 0 || orderedReferenceImages.length < 2) return;
                        // Keep this synchronously in a ref. Native drag/pointer
                        // handlers can run before React has committed state.
                        draggedRefIndexRef.current = idx;
                        setDraggedRefIndex(idx);
                      }}
                      onPointerMove={(event) => {
                        if (draggedRefIndexRef.current === null) return;
                        const hitElement = typeof document.elementFromPoint === 'function'
                          ? document.elementFromPoint(event.clientX, event.clientY)
                          : event.target as Element;
                        const target = hitElement?.closest<HTMLElement>('[data-ref-chip-index]');
                        const targetIndex = Number(target?.dataset.refChipIndex);
                        if (Number.isInteger(targetIndex) && targetIndex >= 0 && targetIndex < orderedReferenceImages.length) {
                          setDropTargetRefIndex(targetIndex);
                        }
                      }}
                      onPointerUp={(event) => {
                        if (draggedRefIndexRef.current === null) return;
                        event.stopPropagation();
                        const hitElement = typeof document.elementFromPoint === 'function'
                          ? document.elementFromPoint(event.clientX, event.clientY)
                          : event.target as Element;
                        const target = hitElement?.closest<HTMLElement>('[data-ref-chip-index]');
                        const targetIndex = Number(target?.dataset.refChipIndex);
                        if (Number.isInteger(targetIndex) && targetIndex >= 0 && targetIndex < orderedReferenceImages.length) {
                          finishReferenceReorder(targetIndex);
                        } else {
                          draggedRefIndexRef.current = null;
                          setDraggedRefIndex(null);
                          setDropTargetRefIndex(null);
                        }
                      }}
                      onPointerCancel={() => {
                        draggedRefIndexRef.current = null;
                        setDraggedRefIndex(null);
                        setDropTargetRefIndex(null);
                      }}
                      className={`group/ref relative h-11 w-11 shrink-0 touch-none select-none overflow-hidden rounded-lg border bg-[var(--color-paper-3)] transition-all ${
                        orderedReferenceImages.length > 1 ? 'cursor-grab active:cursor-grabbing' : ''
                      } ${
                        dropTargetRefIndex === idx && draggedRefIndex !== idx
                          ? 'border-[var(--ink0)] ring-2 ring-[var(--ink0)] scale-105'
                          : 'border-[var(--rule0)]'
                      } ${draggedRefIndex === idx ? 'opacity-50 scale-95' : ''}`}
                    >
                      <CanvasImage
                        src={ref.imageUrl}
                        alt={ref.title || `参考图 ${idx + 1}`}
                        draggable={false}
                        className="h-full w-full object-cover pointer-events-none select-none"
                        loading="lazy"
                        decoding="async"
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-black/75 px-1 text-[10px] font-medium leading-none text-white"
                      >
                        {idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeReferenceImage(id, ref.id)}
                        className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-black/75 text-white opacity-0 transition-opacity group-hover/ref:opacity-100 focus-visible:opacity-100"
                        title="移除参考图"
                        aria-label={`移除参考图 ${idx + 1}`}
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : nodeData.params.sourceImageUrl && !nodeData.params.isOutpaint ? (
                <div className="mb-2.5 flex items-center gap-2" aria-label="参考图">
                  <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-[var(--rule0)] bg-[var(--color-paper-3)]">
                    <CanvasImage
                      src={nodeData.params.sourceImageUrl}
                      alt="上游参考图"
                      className="h-full w-full object-cover"
                      loading="lazy"
                      decoding="async"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-black/75 px-1 text-[10px] font-medium leading-none text-white"
                    >
                      1
                    </span>
                  </div>
                </div>
              ) : null}

              {outpaint && (
                <div className="mb-2 space-y-2 rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper-3)] p-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <Maximize2 className="h-3 w-3" />
                    画幅外扩
                  </div>
                  <div role="group" aria-label="扩图方向" className="node-param-grid node-param-grid--five">
                    {OUTPAINT_DIRECTIONS.map((direction) => (
                      <button
                        key={direction.value}
                        type="button"
                        aria-pressed={outpaint.direction === direction.value}
                        className={`node-param-option node-param-option--tile ${outpaint.direction === direction.value ? 'is-selected' : ''}`}
                        onClick={() => updateParams(id, { outpaintDirection: direction.value })}
                      >
                        {direction.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="flex items-center gap-1.5 text-xs text-[var(--color-ink-2)]">
                      {outpaint.direction === 'all' ? '每边扩展像素' : '扩展像素'}
                      <input
                        type="number" aria-label="扩展像素" min={1} max={MAX_OUTPAINT_PIXELS} step={1}
                        className="w-20 rounded border border-[var(--color-rule)] bg-[var(--color-paper-2)] px-2 py-1 font-mono"
                        value={outpaint.pixels || ''}
                        onChange={(event) => updateParams(id, { outpaintPixels: event.target.valueAsNumber || 0 })}
                      />
                      px
                    </label>
                    <div role="group" aria-label="预设扩展像素" className="flex flex-wrap gap-1">
                      {OUTPAINT_PIXEL_PRESETS.map((pixels) => (
                        <button
                          key={pixels}
                          type="button"
                          aria-pressed={outpaint.pixels === pixels}
                          className={`node-param-option node-param-option--tile ${outpaint.pixels === pixels ? 'is-selected' : ''}`}
                          onClick={() => updateParams(id, { outpaintPixels: pixels })}
                        >
                          {pixels}
                        </button>
                      ))}
                    </div>
                  </div>
                  {outpaint.direction === 'all' && (
                    <label className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--color-ink-2)]">
                      放大倍率
                      <input
                        type="number" aria-label="放大倍率" min={1} max={MAX_OUTPAINT_MULTIPLIER} step="any"
                        className="w-20 rounded border border-[var(--color-rule)] bg-[var(--color-paper-2)] px-2 py-1 font-mono"
                        value={outpaint.multiplier || ''}
                        onChange={(event) => updateParams(id, { outpaintMultiplier: event.target.valueAsNumber || 0 })}
                      />
                      ×
                      <span className="text-[var(--color-muted)]">按倍率放大画布，再向四边扩展像素。</span>
                    </label>
                  )}
                </div>
              )}

              {/* 提示词：无内框、居中宽面板 + 右上角放大查看全量提示词 */}
              <div className="relative">
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    setShowPromptModal(true);
                  }}
                  aria-label="放大查看提示词"
                  data-testid="expand-prompt-button"
                  title="放大编辑完整提示词"
                  className="absolute right-0.5 top-0.5 z-10 flex h-7 w-7 items-center justify-center rounded-md text-[var(--color-muted)] transition-colors hover:bg-[var(--color-toolbar-hover)] hover:text-[var(--color-ink)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>
                <textarea
                  value={promptInput}
                  onChange={handlePromptChange}
                  onMouseDown={(event) => event.stopPropagation()}
                  placeholder="描述你想生成的画面…"
                  rows={3}
                  aria-label="提示词"
                  className="node-composer__prompt w-full resize-none font-sans text-[13.5px] font-normal leading-relaxed text-[var(--color-ink)] placeholder-[var(--color-muted)] transition-colors focus:outline-none select-text nodrag nopan nowheel"
                  onKeyDown={(event) => {
                    if (event.repeat || event.nativeEvent.isComposing || event.keyCode === 229 ||
                        useSettingsStore.getState().isSettingsOpen || !matchesShortcut(event, { shortcuts }, 'runNode')) return;
                    event.preventDefault();
                    event.stopPropagation();
                    if (nodeData.status !== 'generating' && !isTranslating) triggerGen(id);
                  }}
                />
              </div>

              {/* 矩阵语法 */}
              {matrixResult.hasMatrix && matrixResult.totalCombinations > 1 && (
                <div className="mt-2 flex items-center justify-between rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper-3)] px-2.5 py-1.5 text-[12.5px] font-semibold">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <LayoutGrid className="h-3.5 w-3.5 shrink-0 text-[var(--color-muted)]" />
                    <span className="truncate text-[var(--color-ink-2)]">
                      矩阵 {matrixResult.slots.length} 槽位 · {matrixResult.totalCombinations} 组合
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowMatrixModal(true)}
                    className="shrink-0 rounded border border-[var(--color-rule-2)] px-2.5 py-0.5 text-[12px] font-semibold text-[var(--color-ink)] transition-colors hover:bg-[var(--color-toolbar-hover)]"
                  >
                    展开
                  </button>
                </div>
              )}

              {promptOverrides.ratio && (
                <div className="mt-2 flex items-center gap-1.5 rounded border border-[var(--rule0)] bg-[var(--color-paper-3)] px-2.5 py-1 font-sans text-[12px] font-normal text-[var(--color-ink-2)]">
                  <BrandMark className="h-3.5 w-3.5 shrink-0 text-[var(--color-muted)]" />
                  <span className="truncate">词控优先：画幅比例 ({promptOverrides.ratio})</span>
                </div>
              )}

              {/* 单行底部控制条：左侧 [模型] + [图片参数]，右侧 [翻译图标] + [发送图标] */}
              <div className="mt-2 flex items-center justify-between gap-2 pt-1">
                <div className="flex min-w-0 flex-1 items-center gap-1">
                  {localComfy ? (
                    <span className="flex min-h-8 min-w-0 items-center truncate px-2 text-xs font-normal text-[var(--color-ink-2)]" title={checkpoint}>本地 ComfyUI</span>
                  ) : (
                    <NodeParamChip label="模型" hideLabel value={choice?.model.id || (!providers ? currentModel : (nodeData.params.modelProviderId ? '模型已停用' : '选择模型'))} width={280} className="node-param-chip--compact" contentLabel="生图模型">
                      <ModelOptions category="image" choices={choices} current={choice} onPick={(model) => updateParams(id, {
                        model: model.model.id,
                        modelProviderId: model.providerId,
                        modelCapabilitiesOverride: undefined,
                      })} />
                    </NodeParamChip>
                  )}

                  <div className="relative shrink-0" ref={paramsChipRef}>
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      aria-expanded={showParamsPopover}
                      aria-label={`图片参数：${!outpaint ? `${ratioLabel} · ` : ''}${resolutionLabel} · ${qualityLabel}${!outpaint ? ` · ${formatLabel}` : ''}${batchSize > 1 ? ` · ${batchSize}张` : ''}`}
                      data-testid="image-params-trigger"
                      onClick={() => {
                        setShowParamsPopover((open) => !open);
                        setShowTranslateMenu(false);
                      }}
                      className={`inline-flex h-8 max-w-[280px] items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-normal text-[var(--color-ink-2)] transition-colors hover:bg-[var(--color-toolbar-hover)] hover:text-[var(--color-ink)] ${showParamsPopover ? 'bg-[var(--color-toolbar-hover)] text-[var(--color-ink)]' : ''}`}
                      title="调整比例、分辨率、质量、格式与生成数量"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[var(--color-muted)]" />
                      <span className="shrink-0 font-normal text-[var(--color-ink)]">图片参数</span>
                      <span className="truncate text-[11.5px] font-normal text-[var(--color-muted)]">
                        {`${!outpaint ? `${ratioLabel} · ` : ''}${resolutionLabel} · ${qualityLabel}${!outpaint ? ` · ${formatLabel}` : ''}${batchSize > 1 ? ` · ${batchSize}张` : ''}`}
                      </span>
                    </button>

                    {showParamsPopover && (
                      <div
                        role="dialog"
                        aria-label="图片参数设置"
                        data-testid="image-params-popover"
                        className="node-param-popover nowheel nodrag nopan w-[min(400px,calc(100vw-24px))] space-y-3"
                        onWheel={(event) => event.stopPropagation()}
                      >
                        {!outpaint && (
                          <div role="listbox" aria-label="图片比例">
                            <p className="mb-1.5 text-[11.5px] font-medium text-[var(--color-muted)]">比例</p>
                            <div className="node-param-grid node-param-grid--three">
                              {RATIO_OPTIONS.map((option) => (
                                <NodeParamOption
                                  key={option.value}
                                  title={option.title}
                                  selected={nodeData.params.aspectRatio === option.value}
                                  onClick={() => handleRatioChange(option.value)}
                                >
                                  {option.label}
                                </NodeParamOption>
                              ))}
                            </div>
                          </div>
                        )}

                        <div role="listbox" aria-label="生成分辨率">
                          <p className="mb-1.5 text-[11.5px] font-medium text-[var(--color-muted)]">分辨率</p>
                          {resolutionOptions.length > 0 ? (
                            <div
                              className="node-param-grid"
                              style={{ gridTemplateColumns: `repeat(${Math.min(4, resolutionOptions.length + 1)}, minmax(0, 1fr))` }}
                            >
                              <NodeParamOption
                                selected={activeResolution === 'auto'}
                                onClick={() => handleResolutionChange('auto')}
                              >
                                AUTO
                              </NodeParamOption>
                              {resolutionOptions.map((resOption) => (
                                <NodeParamOption
                                  key={resOption}
                                  selected={activeResolution === resOption}
                                  onClick={() => handleResolutionChange(resOption)}
                                >
                                  {resOption}
                                </NodeParamOption>
                              ))}
                            </div>
                          ) : (
                            <p className="px-1 py-0.5 text-[11.5px] font-normal text-[var(--color-muted)]">
                              当前模型未在 API 中声明可选分辨率，默认 AUTO
                            </p>
                          )}
                        </div>

                        <div role="listbox" aria-label="图片质量">
                          <p className="mb-1.5 text-[11.5px] font-medium text-[var(--color-muted)]">质量</p>
                          <div
                            className="node-param-grid"
                            style={{ gridTemplateColumns: `repeat(${Math.min(4, Math.max(1, qualityOptions.length))}, minmax(0, 1fr))` }}
                          >
                            {qualityOptions.map((quality) => (
                              <NodeParamOption
                                key={quality}
                                selected={nodeData.params.quality === quality}
                                onClick={() => handleQualityChange(quality)}
                              >
                                {quality.toUpperCase()}
                              </NodeParamOption>
                            ))}
                          </div>
                        </div>

                        {!outpaint && (
                          <div role="listbox" aria-label="图片格式">
                            <p className="mb-1.5 text-[11.5px] font-medium text-[var(--color-muted)]">格式</p>
                            <div
                              className="node-param-grid"
                              style={{ gridTemplateColumns: `repeat(${formatOptions.length + 1}, minmax(0, 1fr))` }}
                            >
                              <NodeParamOption
                                selected={nodeData.params.outputFormat === 'auto'}
                                onClick={() => handleFormatChange('auto')}
                              >
                                AUTO
                              </NodeParamOption>
                              {formatOptions.map((format) => (
                                <NodeParamOption
                                  key={format}
                                  selected={nodeData.params.outputFormat !== 'auto' && nodeData.params.outputFormat === format}
                                  onClick={() => handleFormatChange(format)}
                                >
                                  {format.toUpperCase()}
                                </NodeParamOption>
                              ))}
                            </div>
                          </div>
                        )}

                        <div role="listbox" aria-label="生成数量">
                          <p className="mb-1.5 text-[11.5px] font-medium text-[var(--color-muted)]">生成数量</p>
                          <div
                            className="node-param-grid"
                            style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}
                          >
                            {([1, 2, 3, 4] as const).map((count) => (
                              <NodeParamOption
                                key={count}
                                selected={batchSize === count}
                                onClick={() => handleBatchSizeChange(count)}
                              >
                                {count}张
                              </NodeParamOption>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <div className="relative shrink-0" ref={translateChipRef}>
                    <button
                      type="button"
                      disabled={!promptInput.trim() || isTranslating || nodeData.status === 'generating'}
                      onClick={() => {
                        setShowTranslateMenu((open) => !open);
                        setShowParamsPopover(false);
                      }}
                      aria-label="翻译提示词"
                      title={isTranslating ? '正在翻译…' : '中英提示词互译'}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-ink-2)] transition-colors hover:bg-[var(--color-toolbar-hover)] hover:text-[var(--color-ink)] disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
                    >
                      <Languages className="h-4 w-4" />
                    </button>
                    {showTranslateMenu && (
                      <div
                        role="menu"
                        aria-label="翻译方向"
                        className="node-param-popover node-param-popover--right w-36 space-y-0.5"
                      >
                        <NodeParamOption variant="row" onClick={() => { setShowTranslateMenu(false); void translate('zh'); }}>英文 → 中文</NodeParamOption>
                        <NodeParamOption variant="row" onClick={() => { setShowTranslateMenu(false); void translate('en'); }}>中文 → 英文</NodeParamOption>
                      </div>
                    )}
                  </div>

                  <button
                    disabled={isTranslating}
                    onClick={nodeData.status === 'generating' ? () => cancelGeneration(id) : handleGenerate}
                    aria-label={nodeData.status === 'generating' ? '中断生成' : nodeData.status === 'success' ? '重新出图' : '立即生成'}
                    title={nodeData.status === 'generating' ? '中断生成' : nodeData.status === 'success' ? '重新生成图像' : '立即生成图像'}
                    className="image-generation-primary-action flex h-8 w-9 items-center justify-center rounded-full bg-[var(--color-accent)] text-[var(--color-accent-ink)] transition-colors hover:opacity-90 focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
                  >
                    {nodeData.status === 'generating' ? (
                      <Square className="h-3.5 w-3.5 fill-current" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )}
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
        <AnnotationCanvas nodeId={id} imageUrl={(nodeData.resultImageUrl || nodeData.annotationSourceImageUrl) as string} />
      )}

      {/* Motion Modal */}
      {showPromptModal && createPortal(
        <div
          className="fixed inset-0 z-50 studio-modal-scrim flex items-center justify-center p-4 font-sans"
          onClick={() => setShowPromptModal(false)}
          onMouseDown={(event) => event.stopPropagation()}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="完整提示词编辑"
            data-testid="expanded-prompt-dialog"
            onClick={(event) => event.stopPropagation()}
            className="studio-modal-panel flex h-[min(560px,80vh)] w-[min(720px,92vw)] flex-col overflow-hidden rounded-[var(--r3)] border border-[var(--rule1)] p-5"
          >
            <div className="mb-3 flex items-center justify-between border-b border-[var(--color-rule)] pb-3">
              <div>
                <h3 className="text-[14px] font-bold text-[var(--ink0)]">{nodeData.title || '完整提示词'}</h3>
                <p className="mt-0.5 text-[11.5px] font-normal text-[var(--color-muted)]">实时同步至当前生图节点 · {promptInput.length} 字符</p>
              </div>
              <button
                type="button"
                aria-label="关闭完整提示词弹窗"
                onClick={() => setShowPromptModal(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-muted)] hover:bg-[var(--color-toolbar-hover)] hover:text-[var(--ink0)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <textarea
              autoFocus
              value={promptInput}
              onChange={handlePromptChange}
              placeholder="输入或编辑完整的生图提示词…"
              aria-label="完整提示词内容"
              className="flex-1 w-full resize-none rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper-3)] p-3.5 font-sans text-[14px] font-normal leading-relaxed text-[var(--ink0)] focus:border-[var(--color-focus)] focus:outline-none select-text"
            />
            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPromptModal(false)}
                className="rounded-lg border border-[var(--color-rule)] px-4 py-1.5 text-[12.5px] font-semibold text-[var(--ink0)] hover:bg-[var(--color-toolbar-hover)]"
              >
                完成
              </button>
            </div>
          </div>
        </div>,
        document.body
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
        <MatrixModal isOpen={showMatrixModal} onClose={() => setShowMatrixModal(false)} nodeId={id} />
      )}
    </div>
  );
};

export const ImageNode = React.memo(ImageNodeComponent);
