import React, { useState } from 'react';
import { X, SlidersHorizontal, Sparkles } from 'lucide-react';

interface CompareModalProps {
  isOpen: boolean;
  onClose: () => void;
  beforeUrl: string;
  afterUrl: string;
  titleBefore?: string;
  titleAfter?: string;
}

export const CompareModal: React.FC<CompareModalProps> = ({
  isOpen,
  onClose,
  beforeUrl,
  afterUrl,
  titleBefore = '上游源图 (Before)',
  titleAfter = '演化重绘后 (After)',
}) => {
  const [sliderPosition, setSliderPosition] = useState(50); // percentage 0 to 100

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 select-none animate-fade-in text-xs">
      <div className="w-full max-w-3xl rounded-3xl bg-slate-900 border border-white/15 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-white/[0.02]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-600/20 text-indigo-400 border border-indigo-500/30">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-semibold text-sm text-slate-100">演化版本前后对比 (Diff Compare)</h3>
              <p className="text-[11px] text-slate-400">左右拖拽中线滑块，直观对比图生图与抠图演变效果</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Comparison Viewer Area */}
        <div className="relative p-6 flex items-center justify-center bg-slate-950 overflow-hidden min-h-[420px]">
          <div className="relative max-h-[480px] max-w-full rounded-2xl overflow-hidden shadow-2xl border border-white/10 select-none">
            {/* After Image (Full background) */}
            <img
              src={afterUrl}
              alt="After"
              className="max-h-[460px] w-auto object-contain block pointer-events-none"
            />

            {/* Before Image (Clipped on top) */}
            <div
              className="absolute inset-0 overflow-hidden pointer-events-none"
              style={{ clipPath: `inset(0 ${100 - sliderPosition}% 0 0)` }}
            >
              <img
                src={beforeUrl}
                alt="Before"
                className="max-h-[460px] w-auto object-contain block"
              />
            </div>

            {/* Divider Line */}
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_12px_rgba(255,255,255,0.8)] pointer-events-none"
              style={{ left: `${sliderPosition}%` }}
            >
              <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-slate-900 border-2 border-white shadow-xl flex items-center justify-center text-white">
                <SlidersHorizontal className="w-3.5 h-3.5 rotate-90" />
              </div>
            </div>

            {/* Badges */}
            <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-md text-white text-[10px] font-medium border border-white/15 pointer-events-none">
              {titleBefore}
            </div>
            <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-indigo-600/80 backdrop-blur-md text-white text-[10px] font-medium border border-indigo-400/30 pointer-events-none">
              {titleAfter}
            </div>

            {/* Range input for sliding */}
            <input
              type="range"
              min={0}
              max={100}
              value={sliderPosition}
              onChange={(e) => setSliderPosition(Number(e.target.value))}
              className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize z-20"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-white/10 bg-white/[0.02] flex items-center justify-between">
          <span className="text-[11px] text-slate-500">左右拖动画面任意位置即可无级对比</span>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium"
          >
            完成
          </button>
        </div>
      </div>
    </div>
  );
};
