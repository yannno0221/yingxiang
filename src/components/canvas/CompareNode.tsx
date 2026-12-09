import React, { useRef, useState } from 'react';
import { Handle, NodeResizer, Position } from '@xyflow/react';
import { ArrowLeftRight, Columns, Layers, SlidersHorizontal, Trash2 } from 'lucide-react';
import { CanvasCompareNodeData } from '../../types';
import { useCanvasStore } from '../../store/canvasStore';
import { CanvasImage } from '../common/CanvasImage';

const CompareNodeComponent: React.FC<any> = ({ id, data, selected }) => {
  const nodeData = data as CanvasCompareNodeData;
  const updateNodeData = useCanvasStore((s) => s.updateNodeData);
  const deleteNode = useCanvasStore((s) => s.deleteNode);

  const mode = nodeData.mode === 'opacity' ? 'opacity' : 'curtain';
  const sliderPosition = Number.isFinite(nodeData.sliderPosition) ? Math.max(0, Math.min(100, nodeData.sliderPosition)) : 50;
  const opacity = Number.isFinite(nodeData.opacity) ? Math.max(0, Math.min(100, nodeData.opacity)) : 50;
  const swapped = Boolean(nodeData.swapped);

  const width = nodeData.width || 440;
  const height = nodeData.height || 360;

  const imageA = swapped ? nodeData.imageBUrl : nodeData.imageAUrl;
  const imageB = swapped ? nodeData.imageAUrl : nodeData.imageBUrl;
  const labelA = swapped ? (nodeData.labelB || '节点 B') : (nodeData.labelA || '节点 A');
  const labelB = swapped ? (nodeData.labelA || '节点 A') : (nodeData.labelB || '节点 B');

  const stageRef = useRef<HTMLDivElement>(null);
  const [isDraggingCurtain, setIsDraggingCurtain] = useState(false);

  const updateCurtainFromClientX = (clientX: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const pct = Math.max(0, Math.min(100, Math.round(((clientX - rect.left) / rect.width) * 100)));
    updateNodeData(id, { sliderPosition: pct }, false);
  };

  return (
    <div
      data-testid="compare-node"
      style={{ width }}
      className={`group relative select-none overflow-visible font-sans studio-node--bare ${selected ? 'studio-node--selected' : ''}`}
    >
      <NodeResizer
        minWidth={280}
        minHeight={220}
        isVisible={Boolean(selected)}
        lineClassName="!border-[var(--ink0)]"
        handleClassName="!h-2.5 !w-2.5 !border-[var(--ink0)] !bg-[var(--surf1)]"
        onResizeEnd={(_, params) => {
          updateNodeData(id, {
            width: Math.round(params.width),
            height: Math.round(params.height),
          });
        }}
      />

      <Handle
        type="target"
        position={Position.Left}
        id="target"
        title="接入待对比图片"
        className="!w-4 !h-4 !bg-[var(--color-paper-3)] !border-2 !border-[var(--color-rule-2)] -ml-2 z-20"
      />

      {/* Header bar at bottom via .studio-node--bare ordering */}
      <div className="node-header-pill flex items-center justify-between gap-2 px-1 py-0.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[var(--color-muted)]" />
          <span className="truncate text-[13px] font-bold text-[var(--color-ink)]">
            {nodeData.title || '图像对比'}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1" onMouseDown={(e) => e.stopPropagation()}>
          {/* Mode Toggle: Curtain vs Opacity */}
          <div
            role="group"
            aria-label="对比模式"
            className="inline-flex items-center rounded-md border border-[var(--color-rule)] bg-[var(--color-paper-3)] p-0.5 nodrag nopan"
          >
            <button
              type="button"
              data-testid="compare-mode-curtain"
              aria-pressed={mode === 'curtain'}
              onClick={() => updateNodeData(id, { mode: 'curtain' })}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11.5px] transition-colors ${
                mode === 'curtain'
                  ? 'bg-[var(--color-accent)] font-semibold text-[var(--color-accent-ink)]'
                  : 'font-normal text-[var(--color-ink-2)] hover:text-[var(--color-ink)]'
              }`}
              title="卷帘门分屏对比"
            >
              <Columns className="h-3 w-3" />
              <span>卷帘门</span>
            </button>
            <button
              type="button"
              data-testid="compare-mode-opacity"
              aria-pressed={mode === 'opacity'}
              onClick={() => updateNodeData(id, { mode: 'opacity' })}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11.5px] transition-colors ${
                mode === 'opacity'
                  ? 'bg-[var(--color-accent)] font-semibold text-[var(--color-accent-ink)]'
                  : 'font-normal text-[var(--color-ink-2)] hover:text-[var(--color-ink)]'
              }`}
              title="不透明度叠加对比"
            >
              <Layers className="h-3 w-3" />
              <span>不透明度</span>
            </button>
          </div>

          <button
            type="button"
            data-testid="compare-swap-button"
            onClick={() => updateNodeData(id, { swapped: !swapped })}
            title="交换左右对比图层"
            aria-label="交换 A/B 图层"
            className="flex h-6 w-6 items-center justify-center rounded border border-[var(--color-rule)] bg-[var(--color-paper-3)] text-[var(--color-ink-2)] hover:text-[var(--color-ink)] nodrag nopan"
          >
            <ArrowLeftRight className="h-3 w-3" />
          </button>

          <button
            type="button"
            onClick={() => deleteNode(id)}
            title="删除对比节点"
            aria-label="删除对比节点"
            className="node-header-pill__delete flex h-6 w-6 items-center justify-center rounded p-0.5 opacity-60 transition-opacity hover:opacity-100 nodrag nopan"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Main Comparison Stage */}
      <div
        ref={stageRef}
        style={{ height }}
        onPointerDown={(e) => {
          if (mode !== 'curtain') return;
          if ((e.target as HTMLElement).closest('input, button')) return;
          e.stopPropagation();
          e.currentTarget.setPointerCapture?.(e.pointerId);
          setIsDraggingCurtain(true);
          updateCurtainFromClientX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (!isDraggingCurtain || mode !== 'curtain') return;
          e.stopPropagation();
          updateCurtainFromClientX(e.clientX);
        }}
        onPointerUp={() => {
          if (!isDraggingCurtain) return;
          setIsDraggingCurtain(false);
          updateNodeData(id, { sliderPosition });
        }}
        onPointerCancel={() => setIsDraggingCurtain(false)}
        className={`node-image-body relative w-full overflow-hidden rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper-3)] ${
          mode === 'curtain' ? 'cursor-ew-resize nodrag nopan' : ''
        }`}
      >
        {/* Underlying Image B (or base Image A in opacity mode) */}
        <CanvasImage
          src={mode === 'curtain' ? imageB : imageA}
          alt={mode === 'curtain' ? labelB : labelA}
          draggable={false}
          className="h-full w-full select-none object-contain pointer-events-none"
        />

        {/* Overlay Layer */}
        {mode === 'curtain' ? (
          <>
            <div
              data-testid="compare-curtain-overlay"
              className="pointer-events-none absolute inset-0"
              style={{ clipPath: `inset(0 ${100 - sliderPosition}% 0 0)` }}
            >
              <CanvasImage
                src={imageA}
                alt={labelA}
                draggable={false}
                className="h-full w-full select-none object-contain"
              />
            </div>

            {/* Curtain Divider Hairline & Handle */}
            <div
              data-testid="compare-curtain-divider"
              style={{ left: `${sliderPosition}%` }}
              className="pointer-events-none absolute inset-y-0 z-20 -translate-x-1/2 flex flex-col items-center justify-center"
            >
              <div className="h-full w-px bg-[var(--ink0)] opacity-90" />
              <div className="absolute flex h-7 w-7 items-center justify-center rounded-full border border-[var(--rule1)] bg-[var(--surf1)] text-[var(--ink0)]">
                <SlidersHorizontal className="h-3.5 w-3.5" />
              </div>
            </div>
          </>
        ) : (
          <div
            data-testid="compare-opacity-overlay"
            className="pointer-events-none absolute inset-0"
            style={{ opacity: opacity / 100 }}
          >
            <CanvasImage
              src={imageB}
              alt={labelB}
              draggable={false}
              className="h-full w-full select-none object-contain"
            />
          </div>
        )}

        {/* Corner Labels */}
        <span className="pointer-events-none absolute left-2 top-2 z-10 rounded bg-[var(--bg1)]/80 px-2 py-0.5 text-[11px] font-medium text-[var(--ink0)] backdrop-blur-md">
          {labelA}
        </span>
        <span className="pointer-events-none absolute right-2 top-2 z-10 rounded bg-[var(--bg1)]/80 px-2 py-0.5 text-[11px] font-medium text-[var(--ink0)] backdrop-blur-md">
          {labelB}
        </span>

        {/* Bottom Interactive Parameter Slider */}
        <div
          onMouseDown={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          className="nodrag nopan absolute inset-x-2 bottom-2 z-30 flex items-center gap-2.5 rounded-lg border border-[var(--rule1)] bg-[var(--bg1)]/82 px-2.5 py-1.5 backdrop-blur-md"
        >
          <span className="shrink-0 text-[11px] font-semibold text-[var(--ink1)]">
            {mode === 'curtain' ? '卷帘位置' : '叠加不透明度'}
          </span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={mode === 'curtain' ? sliderPosition : opacity}
            aria-label={mode === 'curtain' ? '卷帘位置' : '不透明度'}
            data-testid={mode === 'curtain' ? 'compare-curtain-slider' : 'compare-opacity-slider'}
            onChange={(e) => {
              const next = Number(e.target.value);
              if (mode === 'curtain') updateNodeData(id, { sliderPosition: next });
              else updateNodeData(id, { opacity: next });
            }}
            className="h-1 flex-1 cursor-ew-resize accent-white"
          />
          <span className="w-9 shrink-0 text-right text-[11px] font-medium text-[var(--ink0)]">
            {mode === 'curtain' ? sliderPosition : opacity}%
          </span>
        </div>
      </div>

      <Handle
        type="source"
        position={Position.Right}
        id="source"
        className="!w-4 !h-4 !bg-[var(--color-paper-3)] !border-2 !border-[var(--color-rule-2)] -mr-2 z-20"
      />
    </div>
  );
};

export const CompareNode = React.memo(CompareNodeComponent);
