import React, { useEffect, useRef, useState } from 'react';
import {
  BRAND_MARK_DOT,
  BRAND_MARK_RING_INNER,
  BRAND_MARK_RING_OUTER,
} from '../common/BrandMark';

interface GeneratingDotMatrixProps {
  progress?: number;
  className?: string;
}

const DOT_STEP = 11;
const BRAND_VIEWBOX_OFFSET = 24;
const BRAND_VIEWBOX_SPAN = 776;
const HOVER_PULL_RADIUS = 128;
const HOVER_PULL_MAX = 5.5;
const BEAM_PERIOD_MS = 3200;

interface DotSample {
  bx: number;
  by: number;
  isLogo: boolean;
}

function parseRgb(colorValue: string, fallback: [number, number, number]): [number, number, number] {
  const match = colorValue.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
  if (match) {
    return [Number(match[1]), Number(match[2]), Number(match[3])];
  }
  const hex = colorValue.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const raw = hex[1];
    const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
    return [
      parseInt(full.slice(0, 2), 16),
      parseInt(full.slice(2, 4), 16),
      parseInt(full.slice(4, 6), 16),
    ];
  }
  return fallback;
}

function buildDotLattice(width: number, height: number): DotSample[] {
  const dots: DotSample[] = [];
  if (width <= 0 || height <= 0) return dots;

  const cols = Math.max(4, Math.floor((width - 16) / DOT_STEP) + 1);
  const rows = Math.max(4, Math.floor((height - 16) / DOT_STEP) + 1);
  const offsetX = (width - (cols - 1) * DOT_STEP) / 2;
  const offsetY = (height - (rows - 1) * DOT_STEP) / 2;

  const logoTargetSize = Math.min(width, height) * 0.52;
  const maskDim = 96;
  let maskData: Uint8ClampedArray | null = null;

  try {
    if (typeof document !== 'undefined' && typeof Path2D !== 'undefined') {
      const maskCanvas = document.createElement('canvas');
      maskCanvas.width = maskDim;
      maskCanvas.height = maskDim;
      const mctx = maskCanvas.getContext('2d');
      if (mctx) {
        const scale = maskDim / BRAND_VIEWBOX_SPAN;
        mctx.save();
        mctx.scale(scale, scale);
        mctx.translate(BRAND_VIEWBOX_OFFSET, BRAND_VIEWBOX_OFFSET);
        mctx.fillStyle = '#ffffff';
        mctx.fill(new Path2D(BRAND_MARK_RING_OUTER));
        mctx.fill(new Path2D(BRAND_MARK_RING_INNER));
        mctx.beginPath();
        mctx.arc(BRAND_MARK_DOT.cx, BRAND_MARK_DOT.cy, BRAND_MARK_DOT.r, 0, Math.PI * 2);
        mctx.fill();
        mctx.restore();
        maskData = mctx.getImageData(0, 0, maskDim, maskDim).data;
      }
    }
  } catch {
    maskData = null;
  }

  const logoLeft = (width - logoTargetSize) / 2;
  const logoTop = (height - logoTargetSize) / 2;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const bx = offsetX + col * DOT_STEP;
      const by = offsetY + row * DOT_STEP;
      let isLogo = false;
      if (maskData && logoTargetSize > 8) {
        const u = (bx - logoLeft) / logoTargetSize;
        const v = (by - logoTop) / logoTargetSize;
        if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
          const px = Math.min(maskDim - 1, Math.max(0, Math.floor(u * maskDim)));
          const py = Math.min(maskDim - 1, Math.max(0, Math.floor(v * maskDim)));
          isLogo = maskData[(py * maskDim + px) * 4 + 3] > 80;
        }
      }
      dots.push({ bx, by, isLogo });
    }
  }

  return dots;
}

export const GeneratingDotMatrix: React.FC<GeneratingDotMatrixProps> = ({
  progress = 30,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointerRef = useRef({
    targetX: 0,
    targetY: 0,
    x: 0,
    y: 0,
    active: false,
    strength: 0,
  });
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = container.clientWidth || 320;
    let height = container.clientHeight || 240;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let dots = buildDotLattice(width, height);
    let rafId = 0;
    const startTime = performance.now();

    const syncSize = () => {
      width = Math.max(80, container.clientWidth || 320);
      height = Math.max(80, container.clientHeight || 240);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      dots = buildDotLattice(width, height);
    };

    syncSize();
    const resizeObserver = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(syncSize)
      : null;
    resizeObserver?.observe(container);

    const drawFrame = (now: number) => {
      const ptr = pointerRef.current;
      ptr.x += (ptr.targetX - ptr.x) * 0.22;
      ptr.y += (ptr.targetY - ptr.y) * 0.22;
      const targetStrength = ptr.active ? 1 : 0;
      ptr.strength += (targetStrength - ptr.strength) * 0.16;

      const styles = getComputedStyle(container);
      const isDark = document.documentElement.dataset.theme === 'dark';
      const inkRgb = parseRgb(
        styles.getPropertyValue('--ink0') || '',
        isDark ? [244, 244, 246] : [24, 24, 27]
      );

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // -45 degree linear sweep: constant line slope x + y = c moving across diagonal
      const diagSpan = (width + height) * Math.SQRT1_2;
      const beamHalfWidth = Math.max(54, diagSpan * 0.14);
      const phase = reducedMotion ? 0.5 : ((now - startTime) % BEAM_PERIOD_MS) / BEAM_PERIOD_MS;
      const beamTravel = -beamHalfWidth * 1.4 + phase * (diagSpan + beamHalfWidth * 2.8);

      const baseAmbientAlpha = isDark ? 0.16 : 0.13;
      const baseLogoAlpha = isDark ? 0.56 : 0.44;

      for (let i = 0; i < dots.length; i++) {
        const dot = dots[i];
        let x = dot.bx;
        let y = dot.by;
        let pointerBoost = 0;

        if (ptr.strength > 0.01) {
          const dx = ptr.x - dot.bx;
          const dy = ptr.y - dot.by;
          const dist = Math.hypot(dx, dy);
          if (dist > 0.5 && dist < HOVER_PULL_RADIUS) {
            const proximity = 1 - dist / HOVER_PULL_RADIUS;
            const eased = Math.pow(proximity, 1.55) * ptr.strength;
            const pull = HOVER_PULL_MAX * eased;
            x += (dx / dist) * pull;
            y += (dy / dist) * pull;
            pointerBoost = eased;
          }
        }

        // Perpendicular distance to -45deg line: (x + y) / sqrt(2)
        const diagCoord = (x + y) * Math.SQRT1_2;
        const beamDist = Math.abs(diagCoord - beamTravel);
        const beamGlow = reducedMotion || beamDist >= beamHalfWidth
          ? 0
          : Math.pow(Math.cos((beamDist / beamHalfWidth) * (Math.PI / 2)), 1.7);

        const alpha = Math.min(
          0.95,
          (dot.isLogo ? baseLogoAlpha : baseAmbientAlpha) +
            beamGlow * (dot.isLogo ? 0.42 : 0.48) +
            pointerBoost * (dot.isLogo ? 0.25 : 0.32)
        );
        const radius =
          (dot.isLogo ? 1.85 : 1.35) +
          beamGlow * (dot.isLogo ? 0.72 : 0.65) +
          pointerBoost * 0.55;

        ctx.fillStyle = `rgba(${inkRgb[0]}, ${inkRgb[1]}, ${inkRgb[2]}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    if (reducedMotion) {
      drawFrame(performance.now());
    } else {
      rafId = requestAnimationFrame(drawFrame);
    }

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const ptr = pointerRef.current;
    if (!ptr.active) {
      ptr.x = x;
      ptr.y = y;
    }
    ptr.targetX = x;
    ptr.targetY = y;
    ptr.active = true;
    if (!hovered) setHovered(true);
  };

  const handlePointerLeave = () => {
    pointerRef.current.active = false;
    setHovered(false);
  };

  return (
    <div
      ref={containerRef}
      data-testid="generating-dot-matrix"
      data-beam-angle="-45"
      data-hovered={hovered ? 'true' : 'false'}
      data-progress={Math.round(progress)}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`generating-dot-matrix absolute inset-0 overflow-hidden select-none ${className}`}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="w-full h-full block pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="generating-dot-sweep pointer-events-none"
      />
    </div>
  );
};
