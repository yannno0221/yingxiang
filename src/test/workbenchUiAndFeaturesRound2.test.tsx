import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ReactFlowProvider } from '@xyflow/react';
import { ToastProvider } from '../components/common/Toast';
import { AppWindowTopbar } from '../components/common/AppWindowTopbar';
import { SettingsModal } from '../components/settings/SettingsModal';
import { AgentSidecar } from '../components/sidecar/AgentSidecar';
import { TextNode } from '../components/canvas/TextNode';
import { ImageNode } from '../components/canvas/ImageNode';
import { CompareNode } from '../components/canvas/CompareNode';
import { useProjectStore } from '../store/projectStore';
import { useSettingsStore } from '../store/settingsStore';
import { useAgentStore } from '../store/agentStore';
import { useCanvasStore } from '../store/canvasStore';
import { AIService } from '../services/api';
import { resolveAgentConfig } from '../services/modelProviders';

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
    expect(composer.textContent).toContain('分辨率');

    fireEvent.click(screen.getByRole('button', { name: /分辨率：/ }));
    expect(screen.getByRole('option', { name: '2K' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: '4K' })).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('expand-prompt-button'));
    expect(screen.getByTestId('expanded-prompt-dialog')).toBeInTheDocument();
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
});
