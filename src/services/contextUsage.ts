import type { ChatMessage } from '../types';

export interface ContextWindowUsage {
  usedTokens: number;
  windowTokens?: number;
  percent?: number;
}

/** Uses the most recent provider-reported input count; estimated tokens are deliberately excluded. */
export function latestContextWindowUsage(messages: ChatMessage[] | undefined): ContextWindowUsage | null {
  if (!messages) return null;
  for (let index = messages.length - 1; index >= 0; index--) {
    const usage = messages[index].usage;
    const usedTokens = usage?.contextTokens;
    if (!Number.isSafeInteger(usedTokens) || usedTokens! < 0) continue;
    const windowTokens = usage?.contextWindow;
    if (!Number.isSafeInteger(windowTokens) || windowTokens! <= 0) return { usedTokens: usedTokens! };
    return { usedTokens: usedTokens!, windowTokens: windowTokens!, percent: Math.min(100, Math.round((usedTokens! / windowTokens!) * 100)) };
  }
  return null;
}
