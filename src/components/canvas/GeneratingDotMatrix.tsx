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

const DOT_STEP = 7;
const BRAND_VIEWBOX_OFFSET = 24;
const BRAND_VIEWBOX_SPAN = 776;
const HOVER_PULL_RADIUS = 104;
const HOVER_PULL_MAX = 7.5;
const BEAM_PERIOD_MS = 2800;

interface DotSample {
  bx: number;
  by: number;
  logoWeight: number;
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

  const cols = Math.max(6, Math.floor((width - 14) / DOT_STEP) + 1);
  const rows = Math.max(6, Math.floor((height - 14) / DOT_STEP) + 1);
  const offsetX = (width - (cols - 1) * DOT_STEP) / 2;
  const offsetY = (height - (rows - 1) * DOT_STEP) / 2;

  const reservedBottom = Math.min(44, height * 0.2);
  const logoTargetSize = Math.max(48, Math.min(width * 0.62, (height - reservedBottom) * 0.76));
  const maskDim = 192;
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
  const logoTop = Math.max(8, (height - reservedBottom - logoTargetSize) / 2 + 4);

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const bx = offsetX + col * DOT_STEP;
      const by = offsetY + row * DOT_STEP;
      let logoWeight = 0;
      if (maskData && logoTargetSize > 8) {
        const u = (bx - logoLeft) / logoTargetSize;
        const v = (by - logoTop) / logoTargetSize;
        if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
          const px = Math.min(maskDim - 1, Math.max(0, Math.floor(u * maskDim)));
          const py = Math.min(maskDim - 1, Math.max(0, Math.floor(v * maskDim)));
          let maxSample = maskData[(py * maskDim + px) * 4 + 3];
          // Sample immediate neighbors lightly so thin BrandMark tips remain unbroken.
          for (let oy = -1; oy <= 1; oy++) {
            for (let ox = -1; ox <= 1; ox++) {
              const sx = Math.min(maskDim - 1, Math.max(0, px + ox));
              const sy = Math.min(maskDim - 1, Math.max(0, py + oy));
              const alpha = maskData[(sy * maskDim + sx) * 4 + 3];
              if (alpha > maxSample) maxSample = Math.round(maxSample * 0.45 + alpha * 0.55);
            }
          }
          logoWeight = maxSample > 32 ? Math.min(1, maxSample / 235) : 0;
        }
      }
      dots.push({ bx, by, logoWeight });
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

    const nx = Math.SQRT1_2;
    const ny = -Math.SQRT1_2;

    const drawFrame = (now: number) => {
      const ptr = pointerRef.current;
      ptr.x += (ptr.targetX - ptr.x) * 0.38;
      ptr.y += (ptr.targetY - ptr.y) * 0.38;
      const targetStrength = ptr.active ? 1 : 0;
      ptr.strength += (targetStrength - ptr.strength) * 0.24;

      const styles = getComputedStyle(container);
      const isDark = document.documentElement.dataset.theme === 'dark';
      const inkRgb = parseRgb(
        styles.getPropertyValue('--ink0') || '',
        isDark ? [244, 244, 246] : [24, 24, 27]
      );

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // Flow from bottom-left (0, H) toward top-right (W, 0) along (+1/sqrt(2), -1/sqrt(2)).
      const minProj = -height * Math.SQRT1_2;
      const maxProj = width * Math.SQRT1_2;
      const diagSpan = maxProj - minProj;
      const beamHalfWidth = Math.max(62, diagSpan * 0.19);
      const phase = reducedMotion ? 0.5 : ((now - startTime) % BEAM_PERIOD_MS) / BEAM_PERIOD_MS;
      const beamTravel = minProj - beamHalfWidth * 1.15 + phase * (diagSpan + beamHalfWidth * 2.3);

      const baseAmbientAlpha = isDark ? 0.13 : 0.11;
      const baseLogoAlpha = isDark ? 0.64 : 0.5;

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
            const eased = Math.pow(proximity, 1.45) * ptr.strength;
            const pull = HOVER_PULL_MAX * eased;
            x += (dx / dist) * pull;
            y += (dy / dist) * pull;
            pointerBoost = eased;
          }
        }

        // Wave crest intensity: largest at wave center, tapering cleanly on both wings.
        const proj = dot.bx * nx + dot.by * ny;
        const signedDist = proj - beamTravel;
        const absDist = Math.abs(signedDist);
        let waveCrest = 0;

        if (!reducedMotion && absDist < beamHalfWidth) {
          const u = signedDist / beamHalfWidth;
          waveCrest = Math.pow(0.5 * (1 + Math.cos(Math.PI * u)), 1.5);
          // Kinetic wave ripple displacement (vertical lift + wavefront compression).
          const waveCompress = Math.sin(u * Math.PI) * 3.1;
          x += nx * waveCompress - 1.6 * waveCrest;
          y += ny * waveCompress - 4.8 * waveCrest;
        }

        const lw = dot.logoWeight;
        const baseAlpha = baseAmbientAlpha + (baseLogoAlpha - baseAmbientAlpha) * lw;
        const alpha = Math.min(
          0.98,
          baseAlpha +
            waveCrest * (0.58 - 0.18 * lw) +
            pointerBoost * 0.34
        );
        const baseRadius = 1.0 + 0.78 * lw;
        const radius =
          baseRadius +
          Math.pow(waveCrest, 1.2) * (1.85 - 0.3 * lw) +
          pointerBoost * 0.72;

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
    const container = containerRef.current;
    const rect = container?.getBoundingClientRect();
    if (!container || !rect) return;

    // Normalize screen coords against visual rect so hover stays dead-on under ReactFlow zoom.
    const localWidth = container.clientWidth || rect.width || 320;
    const localHeight = container.clientHeight || rect.height || 240;
    const rectWidth = rect.width > 0 ? rect.width : localWidth;
    const rectHeight = rect.height > 0 ? rect.height : localHeight;
    const x = ((e.clientX - rect.left) / rectWidth) * localWidth;
    const y = ((e.clientY - rect.top) / rectHeight) * localHeight;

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
      data-beam-direction="bottom-left-to-top-right"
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
