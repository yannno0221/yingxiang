import React, { useRef, useEffect, useState } from 'react';
import { CanvasImage } from '../common/CanvasImage';
import { Brain, ChevronDown, ChevronRight, Loader2, Square, Wrench } from 'lucide-react';
import { ChatMessage } from '../../types';
import { PromptCard } from './PromptCard';

interface ChatMessageListProps {
  messages: ChatMessage[];
  isStreaming: boolean;
  onStopGeneration?: () => void;
}

function formatThinkingDuration(durationMs?: number): string {
  if (typeof durationMs !== 'number' || !Number.isFinite(durationMs) || durationMs < 100) return '';
  const seconds = durationMs / 1000;
  return seconds >= 10 ? `${Math.round(seconds)}s` : `${seconds.toFixed(1)}s`;
}

export const ChatMessageList: React.FC<ChatMessageListProps> = ({
  messages,
  isStreaming,
  onStopGeneration,
}) => {
  const bottomRef = useRef<HTMLDivElement>(null);
  const [expandedToolMsgIds, setExpandedToolMsgIds] = useState<Record<string, boolean>>({});
  const [thinkingExpandOverrides, setThinkingExpandOverrides] = useState<Record<string, boolean>>({});

  useEffect(() => {
    bottomRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  const lastMessage = messages[messages.length - 1];
  const hasVisibleStreamingContent = Boolean(
    isStreaming &&
      lastMessage &&
      lastMessage.role === 'assistant' &&
      (lastMessage.content || lastMessage.thinking || lastMessage.toolCalls?.length)
  );

  return (
    <div className="flex-1 overflow-y-auto px-4 pt-4 pb-8 space-y-5 text-[13.5px] font-normal select-text">
      {messages.map((msg, idx) => {
        const isUser = msg.role === 'user';
        const toolCalls = msg.toolCalls || [];
        const isToolsExpanded = Boolean(expandedToolMsgIds[msg.id]);
        const thinkingText = msg.thinking?.trim() || '';
        const hasThinking = thinkingText.length > 0;
        const isLiveAssistantMsg = isStreaming && idx === messages.length - 1 && !isUser;
        const isActivelyThinking = Boolean(isLiveAssistantMsg && msg.isThinking);
        const isThinkingExpanded =
          msg.id in thinkingExpandOverrides
            ? thinkingExpandOverrides[msg.id]
            : isActivelyThinking;
        const durationLabel = formatThinkingDuration(msg.thinkingDurationMs);

        if (isLiveAssistantMsg && !msg.content && !hasThinking && toolCalls.length === 0) {
          return null;
        }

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

              {/* Collapsible Agent Thinking Process */}
              {!isUser && hasThinking && (
                <div
                  data-testid="chat-msg-thinking"
                  className="rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper-3)]/55 text-[12px]"
                >
                  <button
                    type="button"
                    data-testid="chat-msg-thinking-toggle"
                    aria-expanded={isThinkingExpanded}
                    onClick={() =>
                      setThinkingExpandOverrides((prev) => ({
                        ...prev,
                        [msg.id]: !isThinkingExpanded,
                      }))
                    }
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[var(--color-ink-2)] hover:text-[var(--color-ink)] transition-colors"
                  >
                    <span className="flex min-w-0 items-center gap-1.5 font-medium">
                      {isActivelyThinking ? (
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--ink0)]" />
                      ) : (
                        <Brain className="h-3.5 w-3.5 shrink-0 text-[var(--color-muted)]" />
                      )}
                      <span className="truncate">
                        {isActivelyThinking
                          ? '正在深度思考…'
                          : msg.stopped
                            ? '思考已终止'
                            : '思考过程'}
                      </span>
                      {durationLabel && !isActivelyThinking && (
                        <span className="shrink-0 font-mono text-[11px] text-[var(--color-muted)]">
                          · {durationLabel}
                        </span>
                      )}
                    </span>
                    <span className="flex shrink-0 items-center gap-1 text-[11px] text-[var(--color-muted)]">
                      <span>{isThinkingExpanded ? '收起' : '展开'}</span>
                      {isThinkingExpanded ? (
                        <ChevronDown className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" />
                      )}
                    </span>
                  </button>

                  {isThinkingExpanded && (
                    <div
                      data-testid="chat-msg-thinking-body"
                      className="border-t border-[var(--color-rule)] px-3 py-2.5"
                    >
                      <div className="max-h-64 overflow-y-auto border-l-2 border-[var(--rule1)] pl-2.5 whitespace-pre-wrap break-words text-[12px] leading-[1.6] text-[var(--color-muted)]">
                        {thinkingText}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Executed MCP Tool Calls Trace */}
              {!isUser && toolCalls.length > 0 && (
                <div
                  data-testid="chat-msg-mcp-tools"
                  className="rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper-3)]/60 text-[11.5px]"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedToolMsgIds((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))
                    }
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[var(--color-ink-2)] hover:text-[var(--color-ink)]"
                  >
                    <span className="flex items-center gap-1.5 font-medium">
                      <Wrench className="h-3.5 w-3.5 shrink-0 text-[var(--color-muted)]" />
                      <span>已调用 {toolCalls.length} 个 MCP 工具</span>
                    </span>
                    {isToolsExpanded ? (
                      <ChevronDown className="h-3.5 w-3.5 text-[var(--color-muted)]" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 text-[var(--color-muted)]" />
                    )}
                  </button>

                  {isToolsExpanded && (
                    <div className="space-y-1.5 border-t border-[var(--color-rule)] px-3 py-2">
                      {toolCalls.map((call) => (
                        <div
                          key={call.id}
                          className="rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper)]/70 p-2 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                            <span className="font-semibold text-[var(--color-ink)] truncate">
                              {call.serverName} · {call.toolName}
                            </span>
                            {typeof call.durationMs === 'number' && (
                              <span className="shrink-0 text-[10.5px] text-[var(--color-muted)]">
                                {call.durationMs}ms
                              </span>
                            )}
                          </div>
                          {call.result && (
                            <pre className="max-h-28 overflow-auto whitespace-pre-wrap break-words font-mono text-[10.5px] text-[var(--color-muted)]">
                              {call.result}
                            </pre>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Message text: user uses subtle gray bubble; assistant uses clean borderless text */}
              {(isUser || msg.content || (!isLiveAssistantMsg && !msg.stopped)) && (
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
              )}

              {/* Stopped status indicator */}
              {!isUser && msg.stopped && (
                <div
                  data-testid="chat-msg-stopped"
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-rule)] bg-[var(--color-paper-3)]/50 px-2 py-0.5 text-[11.5px] text-[var(--color-muted)]"
                >
                  <Square className="h-2.5 w-2.5 fill-current" />
                  <span>{msg.content || hasThinking ? '已终止生成' : '已由用户终止思考'}</span>
                </div>
              )}

              {/* Suggested Prompt Cards */}
              {!isUser &&
                msg.suggestedPrompts &&
                msg.suggestedPrompts.length > 0 &&
                msg.suggestedPrompts.map((p, pIdx) => (
                  <PromptCard key={pIdx} prompt={p} />
                ))}
            </div>
          </div>
        );
      })}

      {/* Streaming indicator */}
      {isStreaming && (
        <div className="flex items-center justify-between gap-2 py-1 text-[12.5px] font-normal text-[var(--color-muted)]">
          <div className="flex items-center gap-2 min-w-0">
            <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin text-[var(--ink0)]" />
            <span className="truncate">
              {hasVisibleStreamingContent
                ? (lastMessage?.isThinking ? '智能体正在持续思考…' : '正在生成回答…')
                : '智能体正在深入思考并组织回答…'}
            </span>
          </div>
          {onStopGeneration && (
            <button
              type="button"
              data-testid="chat-inline-stop-btn"
              onClick={onStopGeneration}
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--color-rule)] bg-[var(--color-paper-3)]/70 px-2 py-0.5 text-[11.5px] font-medium text-[var(--color-ink-2)] hover:text-[var(--color-ink)] hover:border-[var(--rule1)] transition-colors"
            >
              <Square className="h-2.5 w-2.5 fill-current" />
              <span>终止思考</span>
            </button>
          )}
        </div>
      )}

      <div ref={bottomRef} />
    </div>
  );
};
