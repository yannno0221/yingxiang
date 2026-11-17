import React, { useState } from 'react';
import { Copy, Sparkles, Check, ArrowUpRight } from 'lucide-react';
import { useAgentStore } from '../../store/agentStore';
import { useToast } from '../common/Toast';

interface PromptCardProps {
  prompt: string;
}

export const PromptCard: React.FC<PromptCardProps> = ({ prompt }) => {
  const [copied, setCopied] = useState(false);
  const fillPromptIntoCanvas = useAgentStore((s) => s.fillPromptIntoCanvas);
  const { toast } = useToast();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast('📋 提示词已成功复制到剪贴板！', 'success');
    } catch {
      toast('复制失败，请手动选取文字复制', 'error');
    }
  };

  const handleFillCanvas = () => {
    const { evolved } = fillPromptIntoCanvas(prompt);
    if (evolved) {
      toast('🚀 已从选中图片拉出连线，实例化演化子节点并填入提示词！', 'success');
    } else {
      toast('🚀 已在画布视口正中央生成独立生图框并填入提示词！', 'success');
    }
  };

  return (
    <div className="my-2.5 rounded-2xl bg-white/[0.04] border border-white/15 overflow-hidden shadow-lg transition-all hover:border-white/30">
      {/* Card Header */}
      <div className="flex items-center justify-between px-3.5 py-2 bg-white/[0.04] border-b border-white/10 text-xs">
        <div className="flex items-center gap-1.5 font-medium text-neutral-200">
          <Sparkles className="w-3.5 h-3.5 text-white" />
          <span>建议生图提示词卡片</span>
        </div>
        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-white border border-white/10">
          Ready
        </span>
      </div>

      {/* Card Body */}
      <div className="p-3.5">
        <p className="text-xs text-slate-200 font-sans leading-relaxed select-text select-all bg-black/20 p-2.5 rounded-xl border border-white/5 break-words">
          {prompt}
        </p>

        {/* Buttons */}
        <div className="flex items-center gap-2 mt-3">
          <button
            onClick={handleCopy}
            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white text-xs font-medium border border-white/10 transition-all active:scale-95"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? '已复制' : '复制词条'}</span>
          </button>

          <button
            onClick={handleFillCanvas}
            className="flex-[1.5] flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-semibold shadow-sm transition-all active:scale-95"
          >
            <ArrowUpRight className="w-4 h-4" />
            <span>填入画布出图</span>
          </button>
        </div>
      </div>
    </div>
  );
};
