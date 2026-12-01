import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Move, X } from 'lucide-react';

type CropRect = { x: number; y: number; width: number; height: number };
type ResizeDirection = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

interface WallpaperCropModalProps {
  imageUrl: string;
  onCancel: () => void;
  onConfirm: (croppedImageUrl: string) => void;
}

const MIN_CROP_SIZE = 48;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/**
 * 在当前舞台内取一个符合目标宽高比的最大居中裁切框。
 * 传入窗口宽高比时，裁切结果正好铺满窗口，不再被背景 cover 二次裁切。
 */
export const computeAspectCrop = (
  bounds: { width: number; height: number },
  aspect: number,
): CropRect => {
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : bounds.width / Math.max(1, bounds.height);
  let width = bounds.width;
  let height = width / safeAspect;
  if (height > bounds.height) {
    height = bounds.height;
    width = height * safeAspect;
  }
  width = Math.max(MIN_CROP_SIZE, Math.min(width, bounds.width));
  height = Math.max(MIN_CROP_SIZE, Math.min(height, bounds.height));
  return {
    x: Math.max(0, (bounds.width - width) / 2),
    y: Math.max(0, (bounds.height - height) / 2),
    width,
    height,
  };
};

export const normalizeRect = (rect: CropRect, bounds: { width: number; height: number }): CropRect => {
  const width = clamp(rect.width, MIN_CROP_SIZE, bounds.width);
  const height = clamp(rect.height, MIN_CROP_SIZE, bounds.height);
  return {
    width,
    height,
    x: clamp(rect.x, 0, Math.max(0, bounds.width - width)),
    y: clamp(rect.y, 0, Math.max(0, bounds.height - height)),
  };
};

export const resizeRect = (initial: CropRect, direction: ResizeDirection, dx: number, dy: number, bounds: { width: number; height: number }): CropRect => {  let left = initial.x;
  let top = initial.y;
  let right = initial.x + initial.width;
  let bottom = initial.y + initial.height;

  if (direction.includes('w')) left = clamp(initial.x + dx, 0, right - MIN_CROP_SIZE);
  if (direction.includes('e')) right = clamp(initial.x + initial.width + dx, left + MIN_CROP_SIZE, bounds.width);
  if (direction.includes('n')) top = clamp(initial.y + dy, 0, bottom - MIN_CROP_SIZE);
  if (direction.includes('s')) bottom = clamp(initial.y + initial.height + dy, top + MIN_CROP_SIZE, bounds.height);

  return normalizeRect({ x: left, y: top, width: right - left, height: bottom - top }, bounds);
};

export const WallpaperCropModal: React.FC<WallpaperCropModalProps> = ({ imageUrl, onCancel, onConfirm }) => {
  const imageRef = useRef<HTMLImageElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const interactionRef = useRef<{ mode: 'move' | 'resize'; direction?: ResizeDirection; pointerId: number; startX: number; startY: number; initialCrop: CropRect } | null>(null);
  const [imageReady, setImageReady] = useState(false);
  const [crop, setCrop] = useState<CropRect | null>(null);
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const stageSizeRef = useRef({ width: 0, height: 0 });
  const [isInteracting, setIsInteracting] = useState(false);

  const syncStage = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nextSize = { width: rect.width, height: rect.height };
    const previous = stageSizeRef.current;
    stageSizeRef.current = nextSize;
    setStageSize(nextSize);
    setCrop((current) => {
      if (!current) {
        const viewportAspect = typeof window !== 'undefined' && window.innerHeight
          ? window.innerWidth / window.innerHeight
          : rect.width / rect.height;
        return computeAspectCrop({ width: rect.width, height: rect.height }, viewportAspect);
      }
      if (!previous.width || !previous.height || Math.abs(previous.width - rect.width) < 1 || Math.abs(previous.height - rect.height) < 1) return normalizeRect(current, rect);
      return normalizeRect({
        x: current.x * rect.width / previous.width,
        y: current.y * rect.height / previous.height,
        width: current.width * rect.width / previous.width,
        height: current.height * rect.height / previous.height,
      }, rect);
    });
  }, []);

  useEffect(() => {
    if (!imageReady) return;
    syncStage();
    const handleResize = () => syncStage();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [imageReady, syncStage]);

  const handleImageLoad = () => {
    setImageReady(true);
    requestAnimationFrame(syncStage);
  };

  const getPoint = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!crop || !stageSize.width || !stageSize.height) return;
    const target = event.target as HTMLElement;
    const moveTarget = target.closest<HTMLElement>('[data-crop-move]');
    const handle = target.closest<HTMLElement>('[data-crop-handle]')?.dataset.cropHandle as ResizeDirection | undefined;
    if (!moveTarget && !handle) return;
    const point = getPoint(event);
    interactionRef.current = {
      mode: handle ? 'resize' : 'move',
      direction: handle,
      pointerId: event.pointerId,
      startX: point.x,
      startY: point.y,
      initialCrop: crop,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setIsInteracting(true);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const interaction = interactionRef.current;
    if (!interaction || !crop) return;
    const point = getPoint(event);
    const dx = point.x - interaction.startX;
    const dy = point.y - interaction.startY;
    const next = interaction.mode === 'resize' && interaction.direction
      ? resizeRect(interaction.initialCrop, interaction.direction, dx, dy, stageSize)
      : normalizeRect({ x: interaction.initialCrop.x + dx, y: interaction.initialCrop.y + dy, width: interaction.initialCrop.width, height: interaction.initialCrop.height }, stageSize);
    setCrop(next);
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (interactionRef.current?.pointerId === event.pointerId) {
      interactionRef.current = null;
      setIsInteracting(false);
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    }
  };

  const handleConfirm = () => {
    const image = imageRef.current;
    if (!image || !crop || !image.naturalWidth || !image.naturalHeight || !stageSize.width || !stageSize.height) return;
    const scaleX = image.naturalWidth / stageSize.width;
    const scaleY = image.naturalHeight / stageSize.height;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(crop.width * scaleX));
    canvas.height = Math.max(1, Math.round(crop.height * scaleY));
    const context = canvas.getContext('2d');
    if (!context) return;
    context.drawImage(image, Math.round(crop.x * scaleX), Math.round(crop.y * scaleY), canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
    const mimeType = imageUrl.match(/^data:(image\/[^;]+);/)?.[1] || 'image/png';
    onConfirm(canvas.toDataURL(mimeType === 'image/webp' ? 'image/webp' : mimeType, 0.92));
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4" data-testid="wallpaper-crop-modal" onClick={onCancel}>
      <section role="dialog" aria-modal="true" aria-label="裁切自定义壁纸" className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-white/20 bg-[var(--color-paper-2)] text-[var(--color-ink)] shadow-2xl" onClick={(event) => event.stopPropagation()}>
        <header className="flex items-center justify-between gap-3 border-b border-[var(--color-rule)] px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold">裁切自定义壁纸</h2>
            <p className="mt-1 text-[11px] text-[var(--color-ink-2)]">拖动白色裁切框选择要保留的区域，默认按窗口比例取景；确认后才会替换当前壁纸。</p>
          </div>
          <button type="button" onClick={onCancel} aria-label="关闭裁切壁纸" className="studio-control-muted flex h-8 w-8 items-center justify-center rounded-md border"><X className="h-4 w-4" /></button>
        </header>
        <div className="min-h-0 overflow-auto p-5">
          <div ref={stageRef} data-testid="wallpaper-crop-stage" className="relative mx-auto inline-block max-h-[58dvh] max-w-full select-none overflow-hidden bg-black/70 align-top" onPointerDown={handlePointerDown} onPointerMove={handlePointerMove} onPointerUp={handlePointerUp} onPointerCancel={handlePointerUp}>
            <img ref={imageRef} src={imageUrl} alt="待裁切壁纸" onLoad={handleImageLoad} className="block max-h-[58dvh] max-w-full object-contain" draggable={false} />
            {crop && imageReady && (
              <div className="pointer-events-none absolute inset-0" aria-hidden="true">
                <div className="absolute left-0 right-0 top-0 bg-black/55" style={{ height: crop.y }} />
                <div className="absolute left-0 bg-black/55" style={{ top: crop.y, width: crop.x, height: crop.height }} />
                <div className="absolute right-0 bg-black/55" style={{ top: crop.y, width: Math.max(0, stageSize.width - crop.x - crop.width), height: crop.height }} />
                <div className="absolute bottom-0 left-0 right-0 bg-black/55" style={{ top: crop.y + crop.height }} />
                <div className="pointer-events-auto absolute border-2 border-white" style={{ left: crop.x, top: crop.y, width: crop.width, height: crop.height, cursor: isInteracting ? 'grabbing' : 'grab' }}>
                  <div className="absolute inset-0 cursor-grab" data-crop-move="true" />
                  {(['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as ResizeDirection[]).map((direction) => (
                    <span key={direction} data-crop-handle={direction} className={`pointer-events-auto absolute h-3 w-3 rounded-sm border border-black bg-white ${direction.includes('n') ? '-top-1.5' : direction.includes('s') ? '-bottom-1.5' : 'top-1/2 -translate-y-1/2'} ${direction.includes('w') ? '-left-1.5' : direction.includes('e') ? '-right-1.5' : 'left-1/2 -translate-x-1/2'} ${direction === 'n' || direction === 's' ? 'cursor-ns-resize' : direction === 'e' || direction === 'w' ? 'cursor-ew-resize' : 'cursor-nwse-resize'}`} />
                  ))}
                </div>
              </div>
            )}
          </div>
          {!imageReady && <p className="mt-3 text-center text-[11px] text-[var(--color-ink-2)]">正在读取图片…</p>}
        </div>
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-rule)] px-5 py-3">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--color-ink-2)]"><Move className="h-3.5 w-3.5" />拖动框体或四角调整范围</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!stageSize.width || !stageSize.height) return;
                const viewportAspect = typeof window !== 'undefined' && window.innerHeight ? window.innerWidth / window.innerHeight : stageSize.width / stageSize.height;
                setCrop(computeAspectCrop(stageSize, viewportAspect));
              }}
              disabled={!imageReady}
              className="studio-control-muted rounded-md border px-3 py-2 text-[11px] disabled:opacity-50"
            >
              按窗口比例
            </button>
            <button type="button" onClick={onCancel} className="studio-control-muted rounded-md border px-3 py-2 text-[11px]">取消</button>
            <button type="button" onClick={handleConfirm} disabled={!imageReady || !crop} className="studio-primary-action inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-[11px] disabled:cursor-not-allowed disabled:opacity-50"><Check className="h-3.5 w-3.5" />应用裁切</button>
          </div>
        </footer>
      </section>
    </div>
  );
};
