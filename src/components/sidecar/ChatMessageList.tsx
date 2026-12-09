import React, { useRef, useEffect } from 'react';
import { CanvasImage } from '../common/CanvasImage';
import { Loader2 } from 'lucide-react';
import { ChatMessage } from '../../types';
import { PromptCard } from './PromptCard';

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
