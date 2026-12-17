export interface ExtractedThinkingParts {
  thinking: string;
  content: string;
  hasOpenThinkTag: boolean;
}

export function createAbortError(message = '已终止思考'): Error {
  if (typeof DOMException !== 'undefined') {
    return new DOMException(message, 'AbortError');
  }
  const error = new Error(message);
  error.name = 'AbortError';
  return error;
}

export function isAbortError(error: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true;
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { name?: string; code?: string };
  return candidate.name === 'AbortError' || candidate.code === 'ABORT_ERR';
}

/**
 * Extracts `<think>...</think>`, `<thought>...</thought>`, `<thinking>...</thinking>`,
 * and `<reasoning>...</reasoning>` blocks (including unclosed streaming tags) from raw
 * assistant text without mangling inline backtick mentions.
 */
export function extractThinkingFromText(raw: string): ExtractedThinkingParts {
  const source = typeof raw === 'string' ? raw : '';
  if (!source) {
    return { thinking: '', content: '', hasOpenThinkTag: false };
  }

  const thinkingSegments: string[] = [];
  let content = source.replace(
    /(^|[\r\n\s])<(think|thought|thinking|reasoning)>([\s\S]*?)<\/\2>/gi,
    (_match, leading: string, _tag: string, inner: string) => {
      const cleaned = inner.trim();
      if (cleaned) thinkingSegments.push(cleaned);
      return leading && leading.includes('\n') ? '\n' : '';
    }
  );

  let hasOpenThinkTag = false;
  const openTagMatch = content.match(/(^|[\r\n\s])<(think|thought|thinking|reasoning)>([\s\S]*)$/i);
  if (openTagMatch && openTagMatch.index !== undefined) {
    hasOpenThinkTag = true;
    const partialThought = openTagMatch[3].trim();
    if (partialThought) thinkingSegments.push(partialThought);
    content = content.slice(0, openTagMatch.index);
  }

  const normalizedContent = thinkingSegments.length > 0 || hasOpenThinkTag
    ? content.replace(/^\s+/, '')
    : content;

  return {
    thinking: thinkingSegments.join('\n\n'),
    content: normalizedContent,
    hasOpenThinkTag,
  };
}

export function mergeThinkingText(...parts: Array<string | undefined | null>): string {
  const collected: string[] = [];
  for (const part of parts) {
    const trimmed = typeof part === 'string' ? part.trim() : '';
    if (!trimmed) continue;
    if (!collected.includes(trimmed)) {
      collected.push(trimmed);
    }
  }
  return collected.join('\n\n');
}

function readReasoningField(obj: any): string {
  if (!obj || typeof obj !== 'object') return '';
  const direct = obj.reasoning_content ?? obj.reasoning ?? obj.thinking ?? obj.thought;
  if (typeof direct === 'string') return direct;
  if (Array.isArray(obj.reasoning_details)) {
    return obj.reasoning_details
      .map((item: any) => {
        if (typeof item === 'string') return item;
        if (item && typeof item === 'object') return String(item.text || item.summary || item.thinking || '');
        return '';
      })
      .filter(Boolean)
      .join('\n');
  }
  return '';
}

function readContentArrayParts(rawContent: unknown): { thinking: string; text: string } {
  if (typeof rawContent === 'string') return { thinking: '', text: rawContent };
  if (!Array.isArray(rawContent)) return { thinking: '', text: '' };
  const thinkingParts: string[] = [];
  const textParts: string[] = [];
  for (const part of rawContent) {
    if (typeof part === 'string') {
      textParts.push(part);
      continue;
    }
    if (!part || typeof part !== 'object') continue;
    const item = part as Record<string, unknown>;
    const partType = typeof item.type === 'string' ? item.type.toLowerCase() : '';
    if (
      item.thought === true ||
      partType === 'thinking' ||
      partType === 'reasoning' ||
      partType === 'thought' ||
      partType === 'reasoning_content'
    ) {
      const thoughtText = String(item.thinking ?? item.reasoning ?? item.text ?? item.summary ?? '');
      if (thoughtText) thinkingParts.push(thoughtText);
    } else if (partType === 'text' || typeof item.text === 'string') {
      textParts.push(String(item.text ?? ''));
    }
  }
  return {
    thinking: thinkingParts.join('\n\n'),
    text: textParts.join(''),
  };
}

export function extractOpenAiMessageParts(messageObj: any): { thinking: string; content: string } {
  const explicitThinking = readReasoningField(messageObj);
  const arrayParts = readContentArrayParts(messageObj?.content);
  const extracted = extractThinkingFromText(arrayParts.text);
  return {
    thinking: mergeThinkingText(explicitThinking, arrayParts.thinking, extracted.thinking),
    content: extracted.content,
  };
}

export function extractOpenAiDeltaParts(deltaObj: any): { thinkingDelta: string; contentDelta: string } {
  const explicitThinking = readReasoningField(deltaObj);
  const arrayParts = readContentArrayParts(deltaObj?.content);
  return {
    thinkingDelta: [explicitThinking, arrayParts.thinking].filter(Boolean).join(''),
    contentDelta: arrayParts.text,
  };
}

export function extractAnthropicContentParts(contentBlocks: unknown): { thinking: string; content: string } {
  if (typeof contentBlocks === 'string') {
    const extracted = extractThinkingFromText(contentBlocks);
    return { thinking: extracted.thinking, content: extracted.content };
  }
  if (!Array.isArray(contentBlocks)) {
    return { thinking: '', content: '' };
  }

  const thinkingParts: string[] = [];
  const textParts: string[] = [];
  for (const block of contentBlocks) {
    if (!block || typeof block !== 'object') continue;
    const item = block as Record<string, unknown>;
    if (item.type === 'thinking') {
      const thought = String(item.thinking ?? item.text ?? '');
      if (thought) thinkingParts.push(thought);
    } else if (item.type === 'text' || typeof item.text === 'string') {
      textParts.push(String(item.text ?? ''));
    }
  }

  const extracted = extractThinkingFromText(textParts.join(''));
  return {
    thinking: mergeThinkingText(thinkingParts.join('\n\n'), extracted.thinking),
    content: extracted.content,
  };
}
