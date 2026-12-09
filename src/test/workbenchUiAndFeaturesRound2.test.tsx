import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, act } from '@testing-library/react';
import { ReactFlowProvider } from '@xyflow/react';
import { ToastProvider } from '../components/common/Toast';
import { AppWindowTopbar } from '../components/common/AppWindowTopbar';
import { SettingsModal } from '../components/settings/SettingsModal';
import { AgentSidecar } from '../components/sidecar/AgentSidecar';
import { TextNode } from '../components/canvas/TextNode';
import { ImageNode } from '../components/canvas/ImageNode';
import { CompareNode } from '../components/canvas/CompareNode';
import { StickyNoteNode } from '../components/canvas/StickyNoteNode';
import { ContextToolbar } from '../components/canvas/ContextToolbar';
import { InfiniteCanvas } from '../components/canvas/InfiniteCanvas';
import { WallpaperField } from '../components/common/WallpaperField';
import { BrandMark, BRAND_MARK_VIEWBOX } from '../components/common/BrandMark';
import { ThemeToggleButton } from '../components/common/ThemeToggleButton';
import { useProjectStore } from '../store/projectStore';
import { useSettingsStore } from '../store/settingsStore';
import { useAgentStore } from '../store/agentStore';
import { useCanvasStore } from '../store/canvasStore';
import { AIService } from '../services/api';
import { resolveAgentConfig } from '../services/modelProviders';
import { NativeBackendBridge } from '../services/nativeBackendBridge';

vi.mock('../db', () => {
  const projects = new Map<string, any>();
  const projectCards = new Map<string, any>();
  return {
    db: {
      projects: {
        toArray: vi.fn(async () => Array.from(projects.values())),
        get: vi.fn(async (id: string) => projects.get(id)),
        add: vi.fn(async (proj: any) => {
          projects.set(proj.id, proj);
          return proj.id;
        }),
        put: vi.fn(async (proj: any) => {
          projects.set(proj.id, proj);
          return proj.id;
        }),
        update: vi.fn(async (id: string, patch: any) => {
          const cur = projects.get(id);
          if (cur) projects.set(id, { ...cur, ...patch });
          return 1;
        }),
        delete: vi.fn(async (id: string) => {
          projects.delete(id);
        }),
        toCollection: vi.fn(() => ({ primaryKeys: async () => Array.from(projects.keys()) })),
      },
      projectCards: {
        toArray: vi.fn(async () => Array.from(projectCards.values())),
        put: vi.fn(async (card: any) => {
          projectCards.set(card.id, card);
          return card.id;
        }),
        update: vi.fn(async (id: string, patch: any) => {
          const cur = projectCards.get(id);
          if (cur) projectCards.set(id, { ...cur, ...patch });
          return 1;
        }),
        delete: vi.fn(async (id: string) => {
          projectCards.delete(id);
        }),
        toCollection: vi.fn(() => ({ primaryKeys: async () => Array.from(projectCards.keys()) })),
      },
      transaction: vi.fn(async (_mode: string, _t1: any, _t2: any, cb: () => Promise<void>) => cb()),
      chatSessions: {
        toArray: vi.fn().mockResolvedValue([]),
        add: vi.fn().mockResolvedValue('sess'),
        put: vi.fn().mockResolvedValue('sess'),
        get: vi.fn().mockResolvedValue(null),
        delete: vi.fn().mockResolvedValue(undefined),
      },
      settings: {
        toArray: vi.fn().mockResolvedValue([]),
        put: vi.fn().mockResolvedValue('key'),
        bulkPut: vi.fn().mockResolvedValue('key'),
      },
      workflowMacros: {
        toArray: vi.fn().mockResolvedValue([]),
      },
    },
  };
});

describe('Round 2 Workbench UI & Features', () => {
  beforeEach(() => {
    useSettingsStore.getState().resetSettings();
    useCanvasStore.getState().initCanvas([], [], { x: 0, y: 0, zoom: 1 });
    useProjectStore.setState({ projects: [], openProjectIds: [], activeProjectId: null, activeProject: null, isLoading: false });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('supports browser-style multi-project tabs in AppWindowTopbar without topbar version badge', async () => {
    const id1 = await useProjectStore.getState().createProject('工程一');
    const id2 = await useProjectStore.getState().createProject('工程二');

    render(
      <ToastProvider>
        <AppWindowTopbar />
      </ToastProvider>
    );

    const topbar = screen.getByTestId('app-window-topbar');
    expect(topbar.textContent).not.toMatch(/v\d+\.\d+\.\d+/);
    expect(screen.getByTestId('window-tab-dashboard')).toBeInTheDocument();
    expect(screen.getByTestId(`window-tab-${id1}`)).toBeInTheDocument();
    expect(screen.getByTestId(`window-tab-${id2}`)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('window-tab-dashboard'));
    expect(useProjectStore.getState().activeProjectId).toBeNull();
    expect(useProjectStore.getState().openProjectIds).toEqual([id1, id2]);

    fireEvent.click(screen.getByText('工程一'));
    await waitFor(() => expect(useProjectStore.getState().activeProjectId).toBe(id1));

    fireEvent.click(screen.getByTestId(`close-tab-${id1}`));
    await waitFor(() => expect(useProjectStore.getState().openProjectIds).toEqual([id2]));
    expect(useProjectStore.getState().activeProjectId).toBe(id2);
  });

  it('integrates desktop window minimize/maximize/close controls directly into AppWindowTopbar', async () => {
    const minimize = vi.fn().mockResolvedValue(true);
    const toggleMaximize = vi.fn().mockResolvedValue(true);
    const close = vi.fn().mockResolvedValue(true);
    const isMaximized = vi.fn().mockResolvedValue(false);
    (window as any).desktopWindow = {
      setTheme: vi.fn().mockResolvedValue(true),
      minimize,
      toggleMaximize,
      close,
      isMaximized,
      onMaximizeChange: () => () => {},
    };

    try {
      render(
        <ToastProvider>
          <AppWindowTopbar />
        </ToastProvider>
      );

      const controls = screen.getByTestId('desktop-window-controls');
      expect(controls).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: '最小化窗口' }));
      fireEvent.click(screen.getByRole('button', { name: '最大化窗口' }));
      fireEvent.click(screen.getByRole('button', { name: '关闭窗口' }));
      expect(minimize).toHaveBeenCalledTimes(1);
      expect(toggleMaximize).toHaveBeenCalledTimes(1);
      expect(close).toHaveBeenCalledTimes(1);
    } finally {
      delete (window as any).desktopWindow;
    }
  });

  it('allows dragging SettingsModal within viewport via header handle', () => {
    useSettingsStore.setState({ isSettingsOpen: true });
    render(
      <ToastProvider>
        <SettingsModal />
      </ToastProvider>
    );

    const handle = screen.getByTestId('settings-modal-drag-handle');
    const dialog = screen.getByRole('dialog', { name: '系统设置' });
    fireEvent.mouseDown(handle, { clientX: 200, clientY: 120, button: 0 });
    fireEvent.mouseMove(window, { clientX: 280, clientY: 170 });
    fireEvent.mouseUp(window);

    expect(dialog.style.transform).toContain('80px');
    expect(dialog.style.transform).toContain('50px');
  });

  it('parses reasoningEfforts from /models metadata, strips provider suffix in AgentSidecar, and forwards reasoning_effort', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      text: async () =>
        JSON.stringify({
          data: [
            {
              id: 'gpt-6.2-astra',
              context_length: 200_000,
              supported_reasoning_efforts: ['low', 'medium', 'high', 'xhigh'],
            },
          ],
        }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const fetched = await AIService.fetchAvailableModels({
      apiKey: 'secret',
      baseUrl: 'https://api.example.test/v1',
      protocol: 'openai-compatible',
    });
    expect(fetched.reasoningEfforts?.['gpt-6.2-astra']).toEqual(['low', 'medium', 'high', 'xhigh']);

    useSettingsStore.setState({
      agentModel: 'gpt-6.2-astra',
      agentModelProviderId: 'prov-agent',
      agentReasoningEffort: 'high',
      modelProviders: [
        {
          id: 'prov-agent',
          category: 'agent',
          name: 'coco GPT',
          baseUrl: 'https://api.example.test/v1',
          apiKey: 'secret',
          protocol: 'openai-compatible',
          enabled: true,
          models: [{ id: 'gpt-6.2-astra', contextWindow: 200_000, reasoningEfforts: ['low', 'medium', 'high', 'xhigh'] }],
          enabledModelIds: ['gpt-6.2-astra'],
        },
      ],
    });
    useAgentStore.setState({
      isSidecarOpen: true,
      activeSession: {
        id: 's1',
        title: '测试会话',
        messages: [
          { id: 'm1', role: 'assistant', content: '纯文本回复内容', timestamp: 1 },
          { id: 'm2', role: 'user', content: '用户提问', timestamp: 2 },
        ],
        createdAt: 1,
        updatedAt: 2,
      },
      sessions: [],
    });

    render(
      <ToastProvider>
        <AgentSidecar />
      </ToastProvider>
    );

    const modelBtn = screen.getByRole('button', { name: /助手模型：/ });
    expect(modelBtn.textContent).toContain('gpt-6.2-astra');
    expect(modelBtn.textContent).not.toContain('(coco GPT)');
    expect(modelBtn.textContent).toContain('高');

    // User message has gray bubble class; assistant reply is borderless plain text
    expect(screen.getByTestId('chat-msg-user').className).toContain('studio-chat-bubble--user');
    expect(screen.getByTestId('chat-msg-assistant').className).not.toContain('studio-chat-bubble');

    fireEvent.click(modelBtn);
    expect(screen.getByTestId('agent-reasoning-effort-section')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('reasoning-effort-xhigh'));

    await waitFor(() => expect(useSettingsStore.getState().agentReasoningEffort).toBe('xhigh'));
    const resolved = resolveAgentConfig(useSettingsStore.getState());
    expect(resolved.reasoningEffort).toBe('xhigh');

    const chatFetch = vi.fn().mockResolvedValue({
      ok: true,
      text: async () => JSON.stringify({ choices: [{ message: { content: 'ok' } }], usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } }),
    });
    vi.stubGlobal('fetch', chatFetch);
    await AIService.chatWithAgent([{ role: 'user', content: 'hi' }], {
      apiKey: 'secret',
      baseUrl: 'https://api.example.test/v1',
      model: 'gpt-6.2-astra',
      reasoningEffort: resolved.reasoningEffort,
    });
    const payload = JSON.parse(String(chatFetch.mock.calls[0]?.[1]?.body));
    expect(payload.reasoning_effort).toBe('xhigh');
  });

  it('displays both Chinese and English prompts inside TextNode body', () => {
    render(
      <ToastProvider>
        <ReactFlowProvider>
          <TextNode
            id="text-1"
            selected={false}
            data={{
              title: '反推节点',
              extractedPrompt: 'cinematic wide shot of mountains',
              extractedPromptZh: '电影感群山远景镜头',
              hasRun: true,
              status: 'success',
              createdAt: 1,
            }}
          />
        </ReactFlowProvider>
      </ToastProvider>
    );

    const body = screen.getByTestId('text-node-body');
    expect(body.textContent).toContain('电影感群山远景镜头');
    expect(body.textContent).toContain('cinematic wide shot of mountains');
    expect(screen.getByTestId('text-node-zh')).toBeInTheDocument();
    expect(screen.getByTestId('text-node-en')).toBeInTheDocument();
  });

  it('renders API resolution options & expand prompt modal in ImageNode composer', () => {
    useSettingsStore.setState({
      imageModel: 'gpt-image-2',
      modelProviders: [
        {
          id: 'prov-img',
          category: 'image',
          name: 'coco',
          baseUrl: 'https://api.example.test/v1',
          apiKey: 'secret',
          protocol: 'openai-compatible',
          enabled: true,
          models: [
            {
              id: 'gpt-image-2',
              imageCapabilities: {
                formats: ['png', 'webp'],
                resolutions: ['1K', '2K', '4K'],
                qualities: ['medium', 'high'],
                source: 'provider',
              },
            },
          ],
          enabledModelIds: ['gpt-image-2'],
        },
      ],
    });

    const nodeId = useCanvasStore.getState().addNode({
      title: '测试生图',
      prompt: '很长的生图提示词内容',
    });
    useCanvasStore.getState().updateNodeParams(nodeId, {
      model: 'gpt-image-2',
      modelProviderId: 'prov-img',
    });
    const node = useCanvasStore.getState().nodes.find((n) => n.id === nodeId)!;

    render(
      <ToastProvider>
        <ReactFlowProvider>
          <ImageNode id={node.id} data={node.data} selected={true} />
        </ReactFlowProvider>
      </ToastProvider>
    );

    const composer = screen.getByTestId('node-composer');
    expect(composer.textContent).toContain('gpt-image-2');
    expect(composer.textContent).not.toContain('(coco)');
    expect(composer.textContent).toContain('图片参数');

    fireEvent.click(screen.getByTestId('image-params-trigger'));
    expect(screen.getByRole('option', { name: '2K' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: '4K' })).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('expand-prompt-button'));
    expect(screen.getByTestId('expanded-prompt-dialog')).toBeInTheDocument();
  });

  it('morphs blank ImageNode shape with aspectRatio and enforces unified dimensions for equal ratios', () => {
    const id16x9 = useCanvasStore.getState().addNode({ title: '横屏空节点', prompt: '' });
    useCanvasStore.getState().updateNodeParams(id16x9, { aspectRatio: '16:9' });
    const id9x16 = useCanvasStore.getState().addNode({ title: '竖屏空节点', prompt: '' });
    useCanvasStore.getState().updateNodeParams(id9x16, { aspectRatio: '9:16' });

    const nodeWide = useCanvasStore.getState().nodes.find((n) => n.id === id16x9)!;
    const nodeTall = useCanvasStore.getState().nodes.find((n) => n.id === id9x16)!;

    const view = render(
      <ToastProvider>
        <ReactFlowProvider>
          <ImageNode id={nodeWide.id} data={nodeWide.data} selected={false} />
        </ReactFlowProvider>
      </ToastProvider>
    );
    const wideBox = screen.getByTestId('blank-image-node-body');
    const wideHeight = parseInt(wideBox.style.height, 10);
    const wideWidth = parseInt((wideBox.closest('.studio-node--bare') as HTMLElement).style.width, 10);
    expect(wideWidth).toBeGreaterThan(wideHeight);

    view.rerender(
      <ToastProvider>
        <ReactFlowProvider>
          <ImageNode id={nodeTall.id} data={nodeTall.data} selected={false} />
        </ReactFlowProvider>
      </ToastProvider>
    );
    const tallBox = screen.getByTestId('blank-image-node-body');
    const tallHeight = parseInt(tallBox.style.height, 10);
    const tallWidth = parseInt((tallBox.closest('.studio-node--bare') as HTMLElement).style.width, 10);
    expect(tallHeight).toBeGreaterThan(tallWidth);
    expect(wideWidth).toBe(tallHeight);
  });

  it('renders icon-only ThemeToggleButton, @ node citation in AgentSidecar, TextNode toolbar, and unified StickyNoteNode', async () => {
    useSettingsStore.setState({ themeMode: 'light' });
    const toggleView = render(
      <ToastProvider>
        <ThemeToggleButton />
      </ToastProvider>
    );
    const toggleBtn = screen.getByRole('button', { name: '切换到深色模式' });
    expect(toggleBtn.textContent?.trim()).toBe('');
    expect(toggleBtn.querySelector('.lucide-sun')).toBeTruthy();

    act(() => {
      useSettingsStore.setState({ themeMode: 'dark' });
    });
    toggleView.rerender(
      <ToastProvider>
        <ThemeToggleButton />
      </ToastProvider>
    );
    expect(screen.getByRole('button', { name: '切换到浅色模式' }).querySelector('.lucide-moon')).toBeTruthy();
    cleanup();

    // AgentSidecar: @ image node autocomplete & zero usage bubble under assistant messages
    const imgId = useCanvasStore.getState().addNode({ title: '参考画风图', resultImageUrl: 'https://example.com/ref.png' });
    expect(imgId).toBeTruthy();
    useAgentStore.setState({
      isSidecarOpen: true,
      activeSession: {
        id: 's-at',
        title: '测试@引用',
        messages: [
          {
            id: 'msg-assistant',
            role: 'assistant',
            content: '纯粹回复正文',
            timestamp: 1,
            usage: { billingType: 'provider-managed', totalTokens: 500 },
          },
        ],
        createdAt: 1,
        updatedAt: 1,
      },
      sessions: [],
    });
    render(
      <ToastProvider>
        <AgentSidecar />
      </ToastProvider>
    );
    expect(screen.queryByText(/CodeBuddy 账号额度/)).toBeNull();
    const assistantInput = screen.getByPlaceholderText('输入 @ 可引用图片节点');
    fireEvent.change(assistantInput, { target: { value: '@参考' } });
    const picker = screen.getByRole('listbox', { name: '引用画布图片节点' });
    expect(picker).toBeInTheDocument();
    fireEvent.click(screen.getByRole('option', { name: /参考画风图/ }));
    expect(useAgentStore.getState().pendingImage).toBe('https://example.com/ref.png');
    cleanup();

    // TextNode: no top floating ContextToolbar; Agent & 复制 live in bottom composer
    const textId = useCanvasStore.getState().addTextNode({
      title: '反推文本卡',
      extractedPrompt: 'cinematic portrait',
      extractedPromptZh: '电影感人像',
    });
    useCanvasStore.getState().setSelectedNodeId(textId);
    render(
      <ToastProvider>
        <ReactFlowProvider>
          <ContextToolbar />
        </ReactFlowProvider>
      </ToastProvider>
    );
    expect(screen.queryByTestId('text-node-toolbar')).toBeNull();
    cleanup();

    const textNodeObj = useCanvasStore.getState().nodes.find((n) => n.id === textId)!;
    render(
      <ToastProvider>
        <ReactFlowProvider>
          <TextNode {...({ id: textId, data: textNodeObj.data, selected: true, type: 'textNode', zIndex: 1, isConnectable: true, dragging: false, positionAbsoluteX: 0, positionAbsoluteY: 0 } as any)} />
        </ReactFlowProvider>
      </ToastProvider>
    );
    const agentBtn = screen.getByTestId('text-node-agent-button');
    const copyBtn = screen.getByTestId('text-node-copy-button');
    expect(agentBtn.textContent).toContain('Agent');
    expect(copyBtn.textContent).toContain('复制');
    fireEvent.click(agentBtn);
    expect(useAgentStore.getState().pendingTextReference?.text).toContain('电影感人像');
    cleanup();

    // StickyNoteNode: unified sans-serif card without font-mono
    render(
      <ToastProvider>
        <ReactFlowProvider>
          <StickyNoteNode {...({ id: 'sticky-1', data: { title: '批注', content: '细节优化', color: 'amber' }, selected: false, type: 'stickyNoteNode', zIndex: 1, isConnectable: true, dragging: false, positionAbsoluteX: 0, positionAbsoluteY: 0 } as any)} />
        </ReactFlowProvider>
      </ToastProvider>
    );
    const card = screen.getByTestId('sticky-note-card');
    expect(card.className).toContain('font-sans');
    expect(card.innerHTML).not.toContain('font-mono');
  });

  it('spawns CompareNode between two nodes and toggles curtain vs opacity modes', () => {
    const idA = useCanvasStore.getState().addNode({ x: 100, y: 100, title: '原图A', resultImageUrl: 'https://example.com/a.png' });
    const idB = useCanvasStore.getState().addNode({ x: 500, y: 100, title: '演化B', resultImageUrl: 'https://example.com/b.png' });
    const compareId = useCanvasStore.getState().createCompareNode(idA, idB);

    expect(compareId).toBeTruthy();
    const compareNode = useCanvasStore.getState().nodes.find((n) => n.id === compareId)!;
    expect(compareNode.type).toBe('compareNode');
    expect(compareNode.position.x).toBe(300);

    const { rerender } = render(
      <ToastProvider>
        <ReactFlowProvider>
          <CompareNode id={compareNode.id} data={compareNode.data} selected={true} />
        </ReactFlowProvider>
      </ToastProvider>
    );

    expect(screen.getByTestId('compare-curtain-slider')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('compare-mode-opacity'));

    const updated = useCanvasStore.getState().nodes.find((n) => n.id === compareId)!;
    expect(updated.data.mode).toBe('opacity');

    rerender(
      <ToastProvider>
        <ReactFlowProvider>
          <CompareNode id={updated.id} data={updated.data} selected={true} />
        </ReactFlowProvider>
      </ToastProvider>
    );

    expect(screen.getByTestId('compare-opacity-slider')).toBeInTheDocument();
  });

  it('connects multiple image nodes into a single TextNode and displays compact thumbnails in its composer', () => {
    const img1 = useCanvasStore.getState().addNode({ x: 80, y: 80, title: '参考图一', resultImageUrl: 'https://example.com/1.png' });
    const img2 = useCanvasStore.getState().addNode({ x: 80, y: 280, title: '参考图二', resultImageUrl: 'https://example.com/2.png' });
    const textId = useCanvasStore.getState().addTextNode({ x: 420, y: 160, title: '反推提示词' });

    useCanvasStore.getState().onConnect({ source: img1, target: textId, sourceHandle: 'right', targetHandle: 'left' });
    useCanvasStore.getState().onConnect({ source: img2, target: textId, sourceHandle: 'right', targetHandle: 'left' });

    const textNode = useCanvasStore.getState().nodes.find((n) => n.id === textId)!;
    expect(textNode.data.inputImages).toHaveLength(2);
    expect(textNode.data.inputImages?.map((item: any) => item.imageUrl)).toEqual([
      'https://example.com/1.png',
      'https://example.com/2.png',
    ]);

    useCanvasStore.getState().setSelectedNodeId(textId);
    render(
      <ToastProvider>
        <ReactFlowProvider>
          <TextNode {...({ id: textId, data: textNode.data, selected: true, type: 'textNode', zIndex: 1, isConnectable: true, dragging: false, positionAbsoluteX: 420, positionAbsoluteY: 160 } as any)} />
        </ReactFlowProvider>
      </ToastProvider>
    );

    const composer = screen.getByTestId('text-node-composer');
    expect(composer.querySelectorAll('img')).toHaveLength(2);
    expect(composer.textContent).not.toContain('已接入上游图片');
  });

  it('hides ACP adapter options for Claude Code and Codex CLI in SettingsModal', async () => {
    vi.spyOn(NativeBackendBridge, 'checkHealth').mockResolvedValue({
      available: true,
      info: { status: 'ok', version: '1.0.0', dataDir: 'D:\\image agent' } as any,
    });
    useSettingsStore.setState({
      isSettingsOpen: true,
      settingsTab: 'api',
      modelSettingsCategory: 'agent',
      agentExecutionMode: 'desktop-agent',
      desktopAgentType: 'claude-cli',
      desktopAgentBridgeType: 'cli-pipe',
      desktopAgentCliCommand: 'claude',
    });

    render(
      <ToastProvider>
        <SettingsModal />
      </ToastProvider>
    );

    await waitFor(() => expect(screen.getByText('检查 Claude Code CLI')).toBeInTheDocument());
    expect(screen.queryByText('ACP 适配器')).toBeNull();

    fireEvent.click(screen.getByText('Codex CLI'));
    expect(screen.queryByText('ACP 适配器')).toBeNull();
    expect(useSettingsStore.getState().desktopAgentBridgeType).toBe('cli-pipe');
    expect(useSettingsStore.getState().desktopAgentCliCommand).toBe('codex exec');
    expect(screen.getByText('检查 Codex CLI')).toBeInTheDocument();
  });

  it('renders plain studio wallpaper without center logo and Chinese canvas controls with tidy action', () => {
    expect(BRAND_MARK_VIEWBOX).toBe('-24 -24 776 776');
    const { container: bmContainer } = render(<BrandMark variant="outline" />);
    expect(bmContainer.querySelector('svg')).toHaveAttribute('viewBox', '-24 -24 776 776');
    cleanup();

    const { container: wpContainer } = render(<WallpaperField presetId="dot-grid" />);
    expect(wpContainer.querySelector('.studio-wallpaper--dot-grid')).toBeTruthy();
    expect(wpContainer.querySelector('.studio-wallpaper__center-veil')).toBeNull();
    expect(wpContainer.querySelector('.studio-wallpaper__logo')).toBeNull();
    cleanup();

    class ResizeObserverMock {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    vi.stubGlobal('ResizeObserver', ResizeObserverMock);

    render(
      <ToastProvider>
        <InfiniteCanvas />
      </ToastProvider>
    );
    expect(screen.getByRole('button', { name: '放大画布' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '缩小画布' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '适应画布' })).toBeInTheDocument();
    expect(screen.getByTestId('canvas-tidy-control-button')).toHaveAttribute('title', '整理画布');
  });

  it('preserves imported image natural aspect ratio instead of forcing 1:1', () => {
    const nodeId = useCanvasStore.getState().addNode({
      title: '导入宽图',
      prompt: 'Imported: banner',
      resultImageUrl: 'data:image/png;base64,aW1n',
    });
    const node = useCanvasStore.getState().nodes.find((item) => item.id === nodeId)!;
    expect(node.data.params.aspectRatio).toBe('auto');

    render(
      <ToastProvider>
        <ReactFlowProvider>
          <ImageNode id={node.id} data={node.data} selected={false} />
        </ReactFlowProvider>
      </ToastProvider>
    );

    const img = screen.getByRole('img', { name: 'Imported: banner' }) as HTMLImageElement;
    Object.defineProperty(img, 'naturalWidth', { configurable: true, value: 1600 });
    Object.defineProperty(img, 'naturalHeight', { configurable: true, value: 500 });
    fireEvent.load(img);

    const updated = useCanvasStore.getState().nodes.find((item) => item.id === nodeId)!;
    expect(updated.data.width).toBe(560);
    expect((updated.data.height || 0) - 48).toBe(175);
    expect(screen.getByText('1600×500')).toBeInTheDocument();
  });
});
