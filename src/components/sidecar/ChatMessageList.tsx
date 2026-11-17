import React, { useRef, useEffect } from 'react';
import { Bot, User, Loader2 } from 'lucide-react';
import { ChatMessage } from '../../types';
import { PromptCard } from './PromptCard';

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
    <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs select-text">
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
                  ? 'bg-white text-black font-semibold'
                  : 'bg-white/10 text-white border border-white/15'
              }`}
            >
              {isUser ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
            </div>

            {/* Bubble */}
            <div className={`max-w-[85%] space-y-2`}>
              {/* Image attachment if any */}
              {msg.imageUrl && (
                <div className="rounded-xl overflow-hidden border border-white/10 shadow-lg max-w-[200px]">
                  <img
                    src={msg.imageUrl}
                    alt="Referenced"
                    className="w-full h-auto object-cover"
                  />
                  <div className="px-2 py-1 bg-black/40 text-[10px] text-slate-400 backdrop-blur-sm">
                    参考视觉图
                  </div>
                </div>
              )}

              {/* Message text */}
              <div
                className={`p-3.5 rounded-2xl leading-relaxed whitespace-pre-wrap ${
                  isUser
                    ? 'bg-white text-black font-medium shadow-md'
                    : 'bg-slate-900/90 backdrop-blur-xl border border-white/10 text-slate-200 shadow-xl'
                }`}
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
        <div className="flex gap-3">
          <div className="w-7 h-7 rounded-xl bg-white/10 text-white border border-white/15 flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4" />
          </div>
          <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-white/10 text-slate-400 flex items-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
            <span>架构师正在构思视觉光影与提炼词条...</span>
          </div>
        </div>
      )}

      <div ref={bottomRef} />
    </div>
  );
};
