import React from 'react';
import { useViewport } from '@xyflow/react';
import { useCanvasStore } from '../../store/canvasStore';

const SmartGuideOverlayComponent: React.FC = () => {
  const activeGuideLines = useCanvasStore((s) => s.activeGuideLines);
  const { x, y, zoom } = useViewport();

  if (!activeGuideLines || activeGuideLines.length === 0) {
    return null;
  }

  const strokeWidth = 0.85 / zoom;
  const dashArray = `${3 / zoom} ${3 / zoom}`;

  return (
    <div className="pointer-events-none absolute inset-0 z-50 overflow-visible">
      <svg
        aria-hidden="true"
        className="w-full h-full overflow-visible"
        style={{
          transform: `translate(${x}px, ${y}px) scale(${zoom})`,
          transformOrigin: '0 0',
        }}
      >
        {activeGuideLines.map((g) => {
          if (g.type === 'vertical') {
            return (
              <g key={g.id}>
                {/* Vertical Magnetic Line */}
                <line
                  x1={g.position}
                  y1={g.start}
                  x2={g.position}
                  y2={g.end}
                  stroke="var(--color-guide)"
                  strokeWidth={strokeWidth}
                  strokeDasharray={dashArray}
                  strokeOpacity={0.88}
                />
                {/* Subtle outer glow line */}
                <line
                  x1={g.position}
                  y1={g.start}
                  x2={g.position}
                  y2={g.end}
                  stroke="var(--color-guide-glow)"
                  strokeWidth={strokeWidth * 1.8}
                  strokeOpacity={0.14}
                />
              </g>
            );
          }

          // Horizontal Magnetic Line
          return (
            <g key={g.id}>
              <line
                x1={g.start}
                y1={g.position}
                x2={g.end}
                y2={g.position}
                stroke="var(--color-guide)"
                strokeWidth={strokeWidth}
                strokeDasharray={dashArray}
                strokeOpacity={0.88}
              />
              <line
                x1={g.start}
                y1={g.position}
                x2={g.end}
                y2={g.position}
                stroke="var(--color-guide-glow)"
                strokeWidth={strokeWidth * 1.8}
                strokeOpacity={0.14}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
};

export const SmartGuideOverlay = React.memo(SmartGuideOverlayComponent);
