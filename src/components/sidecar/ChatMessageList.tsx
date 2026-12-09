import React, { useRef, useEffect } from 'react';
import { CanvasImage } from '../common/CanvasImage';
import { User, Loader2, Zap, Coins, Laptop } from 'lucide-react';
import { BrandMark } from '../common/BrandMark';
import { ChatMessage } from '../../types';
import { PromptCard } from './PromptCard';
import { UsageCalculator } from '../../services/usageCalculator';

interface ChatMessageListProps {
  messages: ChatMessage[];
  isStreaming: boolean;
}

export const ChatMessageList: React.FC<ChatMessageListProps> = ({ messages, isStreaming }) => {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-4 text-[13.5px] font-semibold select-text">
      {messages.map((msg) => {
        const isUser = msg.role === 'user';

        return (
          <div
            key={msg.id}
            className={`flex gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
          >
            {/* Avatar */}
            <div
              className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 shadow-md ${
                isUser
                  ? 'bg-[var(--color-accent)] text-[var(--color-accent-ink)] font-semibold'
                  : 'bg-[var(--color-paper-3)] text-[var(--color-ink)] border border-[var(--color-rule)]'
              }`}
            >
              {isUser ? <User className="w-4 h-4" /> : <BrandMark className="w-4 h-4" />}
            </div>

            {/* Bubble */}
            <div className={`max-w-[85%] space-y-2`}>
              {/* Image attachment if any */}
              {msg.imageUrl && (
                <div className="rounded-xl overflow-hidden border border-[var(--color-rule)] shadow-lg max-w-[200px]">
                  <CanvasImage
                    src={msg.imageUrl}
                    alt="Referenced"
                    className="w-full h-auto object-cover"
                  />
                  <div className="px-2.5 py-1 bg-[var(--color-paper-3)] text-[12px] font-semibold text-[var(--color-muted)] backdrop-blur-sm">
                    参考视觉图
                  </div>
                </div>
              )}

              {/* Message text */}
              <div
                className={`p-3.5 rounded-2xl leading-relaxed whitespace-pre-wrap ${
                  isUser
                    ? 'studio-chat-bubble studio-chat-bubble--user font-medium shadow-md'
                    : 'studio-chat-bubble studio-chat-bubble--assistant backdrop-blur-xl shadow-xl'
                }`}
              >
                {msg.content}
              </div>

              {/* Real Usage Metadata Badge (Points or Token/USD) */}
              {!isUser && msg.usage && (
                <div className="flex items-center gap-1.5 pt-0.5 px-0.5 select-none">
                  {msg.usage.billingType === 'points' ? (
                    <div
                      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[var(--color-cool-soft)] border border-[var(--color-rule)] text-[var(--color-ink-2)] text-[10px] font-mono tracking-tight shadow-sm hover:bg-[var(--color-paper-3)] transition-colors cursor-help"
                      title={`腾讯 WorkBuddy 算力扣减 · 本次消耗: ${msg.usage.pointsCost ?? 1} 算力点 / 积分${msg.usage.totalTokens ? ` · 对应 Token 消耗: ${msg.usage.totalTokens.toLocaleString()}` : ''}`}
                    >
                      <Zap className="w-2.5 h-2.5 text-[var(--color-cool)] fill-[var(--color-cool)]/20 shrink-0" />
                      <span>
                        消耗积分: <strong className="font-semibold text-[var(--color-ink)]">{msg.usage.pointsCost ?? 1}</strong> 算力点
                      </span>
                      {Boolean(msg.usage.totalTokens) && (
                        <span className="text-[var(--color-muted)] font-sans text-[9px]">
                          ({msg.usage.totalTokens?.toLocaleString()} Tok)
                        </span>
                      )}
                    </div>
                  ) : msg.usage.billingType === 'provider-managed' ? (
                    <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[var(--color-paper-3)] border border-[var(--color-rule)] text-[var(--color-ink-2)] text-[10px] font-mono tracking-tight" title="实际扣费与模型由 CodeBuddy 中国站账号和 CLI 配置决定，画布不估算积分或美元">
                      <Laptop className="w-2.5 h-2.5 text-[var(--color-ink)] shrink-0" />
                      <span>CodeBuddy 账号额度</span>
                      {Boolean(msg.usage.totalTokens) && <span className="text-[var(--color-muted)]">({msg.usage.totalTokens?.toLocaleString()} Tok)</span>}
                      {Number.isFinite(msg.usage.providerCredits) && <span className="text-[var(--color-ink)]">· CLI 报告 {msg.usage.providerCredits} Credits</span>}
                    </div>
                  ) : (
                    <div
                      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[var(--color-paper-3)] border border-[var(--color-rule)] text-[var(--color-ink-2)] text-[10px] font-mono tracking-tight shadow-sm hover:border-[var(--color-rule-2)] hover:bg-[var(--color-toolbar-hover)] transition-colors cursor-help"
                      title={`模型: ${msg.usage.model || '通用'} · 输入: ${msg.usage.promptTokens?.toLocaleString() || 0} Tok · 输出: ${msg.usage.completionTokens?.toLocaleString() || 0} Tok · 总计: ${msg.usage.totalTokens?.toLocaleString() || 0} Tok`}
                    >
                      <Coins className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                      <span>
                        <strong className="font-semibold text-white">{msg.usage.totalTokens?.toLocaleString() || 0}</strong> Tokens
                      </span>
                      <span className="text-slate-600">·</span>
                      <span className="text-emerald-400 font-semibold font-mono">
                        {UsageCalculator.formatCost(msg.usage.costUsd)}
                      </span>
                      {msg.usage.model && (
                        <span className="text-slate-400 text-[9px] font-sans truncate max-w-[90px]">
                          ({msg.usage.model})
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Suggested Prompt Cards */}
              {!isUser &&
                msg.suggestedPrompts &&
                msg.suggestedPrompts.length > 0 &&
                msg.suggestedPrompts.map((p, idx) => (
                  <PromptCard key={idx} prompt={p} />
                ))}
            </div>
          </div>
        );
      })}

      {/* Streaming indicator */}
      {isStreaming && (
        <div className="flex gap-3">
          <div className="w-7 h-7 rounded-xl bg-white/10 text-white border border-white/15 flex items-center justify-center shrink-0">
            <BrandMark className="w-4 h-4" />
          </div>
          <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-white/10 text-slate-400 flex items-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
            <span>智能体正在深入思考并组织回答…</span>
          </div>
        </div>
      )}

      <div ref={bottomRef} />
    </div>
  );
};
