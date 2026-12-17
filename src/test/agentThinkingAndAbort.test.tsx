import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AIService } from '../services/api';
import { extractThinkingFromText } from '../services/agentThinking';
import { DesktopAgentBridgeService, parseCodeBuddyStreamJson } from '../server/agentBridgeService';
import { useAgentStore } from '../store/agentStore';
import { useSettingsStore } from '../store/settingsStore';
import { ChatMessageList } from '../components/sidecar/ChatMessageList';
import { AgentSidecar } from '../components/sidecar/AgentSidecar';
import { ToastProvider } from '../components/common/Toast';

vi.mock('../db', () => ({
  db: {
    projects: { update: vi.fn().mockResolvedValue(1) },
    chatSessions: {
      toArray: vi.fn().mockResolvedValue([]),
      add: vi.fn().mockResolvedValue('id'),
      put: vi.fn().mockResolvedValue('id'),
      get: vi.fn().mockResolvedValue(null),
      delete: vi.fn().mockResolvedValue(undefined),
    },
    settings: {
      toArray: vi.fn().mockResolvedValue([]),
      put: vi.fn().mockResolvedValue('key'),
    },
  },
}));

function makeSseResponse(chunks: string[]): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
  });
}

describe('Agent Thinking Process & Stop Generation', () => {
  beforeEach(() => {
    HTMLElement.prototype.scrollIntoView = vi.fn();
    useSettingsStore.getState().resetSettings();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    useAgentStore.setState({
      isSidecarOpen: false,
      sessions: [],
      allSessions: [],
      activeSessionId: null,
      activeSession: null,
      streamingSessionIds: {},
      isStreaming: false,
    });
  });

  describe('Thinking extraction & protocol parsing', () => {
    it('extracts closed and open <think>/<thought> tags while ignoring inline code mentions', () => {
      const closed = extractThinkingFromText('<think>先分析构图比例\n再决定光影</think>\n\n最终回答：使用三分法。');
      expect(closed).toEqual({
        thinking: '先分析构图比例\n再决定光影',
        content: '最终回答：使用三分法。',
        hasOpenThinkTag: false,
      });

      const streamingOpen = extractThinkingFromText('<thought>正在推演第一步');
      expect(streamingOpen).toEqual({
        thinking: '正在推演第一步',
        content: '',
        hasOpenThinkTag: true,
      });

      const inlineCode = extractThinkingFromText('模型会输出 `<think>` 标签来包裹推理。');
      expect(inlineCode.thinking).toBe('');
      expect(inlineCode.content).toContain('`<think>`');
    });

    it('extracts reasoning_content from OpenAI JSON and thinking blocks from Anthropic JSON', async () => {
      const fetchMock = vi.fn()
        .mockResolvedValueOnce({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          text: async () => JSON.stringify({
            choices: [{
              message: {
                reasoning_content: '第一步：识别用户意图。第二步：组织答案。',
                content: '这是正式回答。',
              },
            }],
          }),
        })
        .mockResolvedValueOnce({
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          text: async () => JSON.stringify({
            content: [
              { type: 'thinking', thinking: 'Claude 深度思考链条' },
              { type: 'text', text: 'Claude 正式回答' },
            ],
          }),
        });
      vi.stubGlobal('fetch', fetchMock);

      const openAiRes = await AIService.chatWithAgent([{ role: 'user', content: 'hi' }], {
        apiKey: 'sk-test',
        baseUrl: 'https://api.example.test/v1',
        model: 'deepseek-reasoner',
        protocol: 'openai-compatible',
      });
      expect(openAiRes.thinking).toBe('第一步：识别用户意图。第二步：组织答案。');
      expect(openAiRes.content).toBe('这是正式回答。');

      const claudeRes = await AIService.chatWithAgent([{ role: 'user', content: 'hi' }], {
        apiKey: 'sk-ant-test',
        baseUrl: 'https://api.anthropic.com/v1',
        model: 'claude-3-7-sonnet',
        protocol: 'anthropic-claude',
      });
      expect(claudeRes.thinking).toBe('Claude 深度思考链条');
      expect(claudeRes.content).toBe('Claude 正式回答');
    });

    it('streams OpenAI SSE reasoning_content and content deltas via onProgress', async () => {
      const fetchMock = vi.fn().mockResolvedValueOnce(
        makeSseResponse([
          'data: {"choices":[{"delta":{"reasoning_content":"分析"}}]}\n\n',
          'data: {"choices":[{"delta":{"reasoning_content":"问题中"}}]}\n\n',
          'data: {"choices":[{"delta":{"content":"答案是 42"}}]}\n\n',
          'data: [DONE]\n\n',
        ])
      );
      vi.stubGlobal('fetch', fetchMock);

      const progressEvents: Array<{ thinking?: string; content?: string; isThinking?: boolean }> = [];
      const res = await AIService.chatWithAgent([{ role: 'user', content: 'meaning?' }], {
        apiKey: 'sk-test',
        baseUrl: 'https://api.example.test/v1',
        model: 'deepseek-reasoner',
        stream: true,
        onProgress: (p) => progressEvents.push({ thinking: p.thinking, content: p.content, isThinking: p.isThinking }),
      });

      expect(progressEvents.length).toBeGreaterThanOrEqual(3);
      expect(progressEvents[0]).toMatchObject({ thinking: '分析', isThinking: true });
      expect(progressEvents[1]).toMatchObject({ thinking: '分析问题中', isThinking: true });
      expect(progressEvents[2]).toMatchObject({ thinking: '分析问题中', content: '答案是 42', isThinking: false });
      expect(res.thinking).toBe('分析问题中');
      expect(res.content).toBe('答案是 42');
    });

    it('streams Anthropic SSE thinking_delta and text_delta via onProgress', async () => {
      const fetchMock = vi.fn().mockResolvedValueOnce(
        makeSseResponse([
          'event: content_block_start\ndata: {"type":"content_block_start","index":0,"content_block":{"type":"thinking","thinking":""}}\n\n',
          'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"thinking_delta","thinking":"先思考布局"}}\n\n',
          'event: content_block_start\ndata: {"type":"content_block_start","index":1,"content_block":{"type":"text","text":""}}\n\n',
          'event: content_block_delta\ndata: {"type":"content_block_delta","index":1,"delta":{"type":"text_delta","text":"再输出正文"}}\n\n',
        ])
      );
      vi.stubGlobal('fetch', fetchMock);

      const progressEvents: Array<{ thinking?: string; content?: string; isThinking?: boolean }> = [];
      const res = await AIService.chatWithAgent([{ role: 'user', content: 'layout' }], {
        apiKey: 'sk-ant',
        baseUrl: 'https://api.anthropic.com/v1',
        model: 'claude-3-7-sonnet',
        protocol: 'anthropic-claude',
        stream: true,
        onProgress: (p) => progressEvents.push({ thinking: p.thinking, content: p.content, isThinking: p.isThinking }),
      });

      expect(progressEvents.some((e) => e.thinking === '先思考布局' && e.isThinking)).toBe(true);
      expect(res.thinking).toBe('先思考布局');
      expect(res.content).toBe('再输出正文');
    });

    it('parses thinking blocks in CodeBuddy stream-json and desktop HTTP proxy responses', async () => {
      const streamOutput = [
        JSON.stringify({
          type: 'assistant',
          message: {
            id: 'm1',
            content: [
              { type: 'thinking', thinking: '本地 CLI 思考轨迹' },
              { type: 'text', text: '本地 CLI 回答' },
            ],
          },
        }),
        JSON.stringify({ type: 'result', result: '本地 CLI 回答' }),
      ].join('\n');

      const parsed = parseCodeBuddyStreamJson(streamOutput);
      expect(parsed.thinking).toBe('本地 CLI 思考轨迹');
      expect(parsed.content).toBe('本地 CLI 回答');

      vi.spyOn(DesktopAgentBridgeService as any, 'postJson').mockResolvedValueOnce({
        choices: [{ message: { reasoning_content: '本地代理推理', content: '本地代理正文' } }],
      });
      const proxyRes = await DesktopAgentBridgeService.callAgent({
        agentType: 'workbuddy',
        bridgeType: 'http-proxy',
        endpoint: 'http://127.0.0.1:11434',
        messages: [{ role: 'user', content: 'hi' }],
      });
      expect(proxyRes.success).toBe(true);
      expect(proxyRes.thinking).toBe('本地代理推理');
      expect(proxyRes.content).toBe('本地代理正文');
    });
  });

  describe('Stop Thinking / AbortController in store & API', () => {
    it('aborts in-flight AIService.chatWithAgent immediately with AbortError', async () => {
      const controller = new AbortController();
      const fetchMock = vi.fn((_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        })
      );
      vi.stubGlobal('fetch', fetchMock);

      const promise = AIService.chatWithAgent([{ role: 'user', content: 'think long' }], {
        apiKey: 'sk-test',
        baseUrl: 'https://api.example.test/v1',
        signal: controller.signal,
      });

      controller.abort();
      await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
    });

    it('stopGeneration preserves streamed thinking & content, clears streaming state, and ignores late rejection', async () => {
      const session = {
        id: 'sess-stop-1',
        title: '终止测试',
        messages: [],
        createdAt: 1,
        updatedAt: 1,
      } as any;
      useAgentStore.setState({
        sessions: [session],
        allSessions: [session],
        activeSessionId: session.id,
        activeSession: session,
        streamingSessionIds: {},
        isStreaming: false,
      });

      let rejectRequest!: (err: Error) => void;
      const chatSpy = vi.spyOn(AIService, 'chatWithAgent').mockImplementation((_msgs, cfg) => {
        cfg.onProgress?.({ thinking: '部分思考过程...', content: '部分输出', isThinking: true });
        return new Promise((_resolve, reject) => {
          rejectRequest = reject;
          cfg.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      });

      const sendPromise = useAgentStore.getState().sendMessage('请深入分析这个问题');
      await waitFor(() => expect(chatSpy).toHaveBeenCalled());
      expect(useAgentStore.getState().isStreaming).toBe(true);

      useAgentStore.getState().stopGeneration();

      const afterStop = useAgentStore.getState();
      expect(afterStop.isStreaming).toBe(false);
      expect(afterStop.streamingSessionIds[session.id]).toBeUndefined();
      const stoppedMsg = afterStop.activeSession?.messages.at(-1);
      expect(stoppedMsg?.role).toBe('assistant');
      expect(stoppedMsg?.thinking).toBe('部分思考过程...');
      expect(stoppedMsg?.content).toBe('部分输出');
      expect(stoppedMsg?.stopped).toBe(true);
      expect(stoppedMsg?.isThinking).toBe(false);

      rejectRequest(new Error('late network error should be ignored'));
      await sendPromise;

      const finalMsg = useAgentStore.getState().activeSession?.messages.at(-1);
      expect(finalMsg?.stopped).toBe(true);
      expect(finalMsg?.content).toBe('部分输出');
      expect(finalMsg?.content).not.toContain('智能体调用异常');
    });
  });

  describe('UI: Collapsible thinking block & Stop Thinking button', () => {
    it('expands and collapses assistant thinking process on click', () => {
      render(
        <ChatMessageList
          isStreaming={false}
          messages={[
            { id: 'u1', role: 'user', content: '如何优化构图？', timestamp: 1 },
            {
              id: 'a1',
              role: 'assistant',
              thinking: '1. 分析视觉焦点\n2. 检查前景与背景层次',
              thinkingDurationMs: 2400,
              content: '建议将主体放在右侧三分线交点处。',
              timestamp: 2,
            },
          ]}
        />
      );

      const toggleBtn = screen.getByTestId('chat-msg-thinking-toggle');
      expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
      expect(toggleBtn.textContent).toContain('思考过程');
      expect(toggleBtn.textContent).toContain('2.4s');
      expect(screen.queryByTestId('chat-msg-thinking-body')).toBeNull();

      // Expand
      fireEvent.click(toggleBtn);
      expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByTestId('chat-msg-thinking-body').textContent).toContain('1. 分析视觉焦点');

      // Collapse
      fireEvent.click(toggleBtn);
      expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByTestId('chat-msg-thinking-body')).toBeNull();
    });

    it('auto-expands active streaming thinking and allows collapsing mid-stream', () => {
      render(
        <ChatMessageList
          isStreaming={true}
          onStopGeneration={vi.fn()}
          messages={[
            { id: 'u1', role: 'user', content: '你好', timestamp: 1 },
            {
              id: 'a1',
              role: 'assistant',
              thinking: '正在流式推理第一步...',
              content: '',
              isThinking: true,
              timestamp: 2,
            },
          ]}
        />
      );

      const toggleBtn = screen.getByTestId('chat-msg-thinking-toggle');
      expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
      expect(toggleBtn.textContent).toContain('正在深度思考');
      expect(screen.getByTestId('chat-msg-thinking-body').textContent).toContain('正在流式推理第一步...');

      // User can collapse even while still thinking
      fireEvent.click(toggleBtn);
      expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByTestId('chat-msg-thinking-body')).toBeNull();
    });

    it('shows Stop Thinking buttons in AgentSidecar and ChatMessageList during streaming and calls stopGeneration', () => {
      const stopMock = vi.fn();
      useAgentStore.setState({
        isSidecarOpen: true,
        sidecarMode: 'docked',
        sidecarWidth: 380,
        isStreaming: true,
        streamingSessionIds: { 's-ui': true },
        activeSessionId: 's-ui',
        activeSession: {
          id: 's-ui',
          title: '测试停止',
          messages: [
            { id: 'u1', role: 'user', content: '思考一个复杂问题', timestamp: 1 },
            { id: 'a1', role: 'assistant', content: '', isThinking: true, timestamp: 2 },
          ],
          createdAt: 1,
          updatedAt: 1,
        },
        sessions: [],
        loadSessions: vi.fn().mockResolvedValue(undefined),
        stopGeneration: stopMock,
      });

      render(
        <ToastProvider>
          <AgentSidecar />
        </ToastProvider>
      );

      // Composer shows Stop button instead of Send button
      expect(screen.queryByRole('button', { name: '发送' })).toBeNull();
      const composerStop = screen.getByTestId('agent-stop-btn');
      expect(composerStop).toHaveAttribute('aria-label', '终止思考');
      fireEvent.click(composerStop);
      expect(stopMock).toHaveBeenCalledTimes(1);

      const inlineStop = screen.getByTestId('chat-inline-stop-btn');
      fireEvent.click(inlineStop);
      expect(stopMock).toHaveBeenCalledTimes(2);
    });

    it('renders stopped indicator for interrupted assistant response', () => {
      render(
        <ChatMessageList
          isStreaming={false}
          messages={[
            { id: 'u1', role: 'user', content: '问题', timestamp: 1 },
            { id: 'a1', role: 'assistant', content: '', stopped: true, timestamp: 2 },
          ]}
        />
      );
      expect(screen.getByTestId('chat-msg-stopped').textContent).toContain('已由用户终止思考');
    });
  });
});
