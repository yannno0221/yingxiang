import React, { useRef, useEffect } from 'react';
import { CanvasImage } from '../common/CanvasImage';
import { Loader2, Zap, Coins, Laptop } from 'lucide-react';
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
    bottomRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  return (
    <div className="flex-1 overflow-y-auto px-4 pt-4 pb-8 space-y-5 text-[13.5px] font-normal select-text">
      {messages.map((msg) => {
        const isUser = msg.role === 'user';

        return (
          <div
            key={msg.id}
            className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
          >
            <div className={`${isUser ? 'max-w-[85%]' : 'w-full'} space-y-2`}>
              {/* Image attachment if any */}
              {msg.imageUrl && (
                <div className="rounded-xl overflow-hidden border border-[var(--color-rule)] max-w-[200px]">
                  <CanvasImage
                    src={msg.imageUrl}
                    alt="Referenced"
                    className="w-full h-auto object-cover"
                  />
                  <div className="px-2.5 py-1 bg-[var(--color-paper-3)] text-[11.5px] font-medium text-[var(--color-muted)]">
                    参考视觉图
                  </div>
                </div>
              )}

              {/* Message text: user uses subtle gray bubble; assistant uses clean borderless text */}
              <div
                data-testid={isUser ? 'chat-msg-user' : 'chat-msg-assistant'}
                className={
                  isUser
                    ? 'studio-chat-bubble studio-chat-bubble--user rounded-2xl px-3.5 py-2.5 text-[13.5px] font-normal leading-relaxed whitespace-pre-wrap'
                    : 'text-[13.5px] font-normal leading-[1.65] text-[var(--ink0)] whitespace-pre-wrap'
                }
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
        <div className="flex items-center gap-2 py-1 text-[13px] font-normal text-[var(--color-muted)]">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--ink0)]" />
          <span>智能体正在深入思考并组织回答…</span>
        </div>
      )}

      <div ref={bottomRef} />
    </div>
  );
};
