import React, { useState } from 'react';
import { Copy, Check, ArrowUpRight } from 'lucide-react';
import { BrandMark } from '../common/BrandMark';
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
    <div className="my-2.5 rounded-2xl studio-prompt-card overflow-hidden shadow-lg transition-colors hover:border-[var(--color-rule-2)]">
      {/* Card Header */}
      <div className="flex items-center justify-between px-3.5 py-2 bg-[var(--color-paper-3)] border-b border-[var(--color-rule)] text-[13px] font-semibold">
        <div className="flex items-center gap-1.5 font-bold text-[var(--color-ink)]">
          <BrandMark className="w-3.5 h-3.5 text-[var(--color-cool)] shrink-0" />
          <span>建议生图提示词卡片</span>
        </div>
        <span className="text-[11.5px] font-mono font-bold px-2 py-0.5 rounded bg-[var(--color-paper-2)] text-[var(--color-ink)] border border-[var(--color-rule)]">
          Ready
        </span>
      </div>

      {/* Card Body */}
      <div className="p-3.5">
        <p className="studio-prompt-card__code text-[13px] font-semibold font-sans leading-relaxed select-text select-all p-2.5 rounded-xl border break-words">
          {prompt}
        </p>

        {/* Buttons */}
        <div className="flex items-center gap-2 mt-3">
          <button
            onClick={handleCopy}
            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl studio-control-muted text-[12.5px] font-semibold border transition-colors active:scale-95"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? '已复制' : '复制词条'}</span>
          </button>

          <button
            onClick={handleFillCanvas}
            className="flex-[1.5] flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl studio-primary-action text-[12.5px] font-bold shadow-sm active:scale-95"
          >
            <ArrowUpRight className="w-4 h-4" />
            <span>填入画布出图</span>
          </button>
        </div>
      </div>
    </div>
  );
};
