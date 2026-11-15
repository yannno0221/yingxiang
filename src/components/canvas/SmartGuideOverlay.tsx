import React from 'react';
import { useViewport } from '@xyflow/react';
import { useCanvasStore } from '../../store/canvasStore';

export const SmartGuideOverlay: React.FC = () => {
  const activeGuideLines = useCanvasStore((s) => s.activeGuideLines);
  const { x, y, zoom } = useViewport();

  if (!activeGuideLines || activeGuideLines.length === 0) {
    return null;
  }

  const strokeWidth = 1.5 / zoom;
  const dashArray = `${4 / zoom} ${4 / zoom}`;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-visible z-50">
      <svg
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
                  stroke="#818cf8"
                  strokeWidth={strokeWidth}
                  strokeDasharray={dashArray}
                  strokeOpacity={0.9}
                />
                {/* Outer soft glow line */}
                <line
                  x1={g.position}
                  y1={g.start}
                  x2={g.position}
                  y2={g.end}
                  stroke="#6366f1"
                  strokeWidth={strokeWidth * 3}
                  strokeOpacity={0.25}
                />
                {/* Alignment Label Pill */}
                <g transform={`translate(${g.position}, ${g.start - 10 / zoom})`}>
                  <rect
                    x={-40 / zoom}
                    y={-10 / zoom}
                    width={80 / zoom}
                    height={16 / zoom}
                    rx={5 / zoom}
                    fill="#1e1b4b"
                    stroke="#818cf8"
                    strokeWidth={1 / zoom}
                    fillOpacity={0.95}
                  />
                  <text
                    x={0}
                    y={-1 / zoom}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#e0e7ff"
                    fontSize={9 / zoom}
                    fontWeight={600}
                    fontFamily="sans-serif"
                  >
                    {g.label}
                  </text>
                </g>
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
                stroke="#818cf8"
                strokeWidth={strokeWidth}
                strokeDasharray={dashArray}
                strokeOpacity={0.9}
              />
              <line
                x1={g.start}
                y1={g.position}
                x2={g.end}
                y2={g.position}
                stroke="#6366f1"
                strokeWidth={strokeWidth * 3}
                strokeOpacity={0.25}
              />
              {/* Alignment Label Pill */}
              <g transform={`translate(${g.start - 45 / zoom}, ${g.position})`}>
                <rect
                  x={-40 / zoom}
                  y={-8 / zoom}
                  width={80 / zoom}
                  height={16 / zoom}
                  rx={5 / zoom}
                  fill="#1e1b4b"
                  stroke="#818cf8"
                  strokeWidth={1 / zoom}
                  fillOpacity={0.95}
                />
                <text
                  x={0}
                  y={0}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#e0e7ff"
                  fontSize={9 / zoom}
                  fontWeight={600}
                  fontFamily="sans-serif"
                >
                  {g.label}
                </text>
              </g>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
