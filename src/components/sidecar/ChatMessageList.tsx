import React, { useRef, useEffect, useState } from 'react';
import { CanvasImage } from '../common/CanvasImage';
import { ChevronDown, ChevronRight, Loader2, Wrench } from 'lucide-react';
import { ChatMessage } from '../../types';
import { PromptCard } from './PromptCard';

interface ChatMessageListProps {
  messages: ChatMessage[];
  isStreaming: boolean;
}

export const ChatMessageList: React.FC<ChatMessageListProps> = ({ messages, isStreaming }) => {
  const bottomRef = useRef<HTMLDivElement>(null);
  const [expandedToolMsgIds, setExpandedToolMsgIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    bottomRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  return (
    <div className="flex-1 overflow-y-auto px-4 pt-4 pb-8 space-y-5 text-[13.5px] font-normal select-text">
      {messages.map((msg) => {
        const isUser = msg.role === 'user';
        const toolCalls = msg.toolCalls || [];
        const isToolsExpanded = Boolean(expandedToolMsgIds[msg.id]);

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
