import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { db } from '../db';
import { AIService } from '../services/api';
import { executeCanvasMcpTool } from '../services/canvasMcpBridge';
import { MCPHostManager } from '../services/mcpHost';
import { NativeBackendBridge } from '../services/nativeBackendBridge';
import { useAgentStore } from '../store/agentStore';
import { useCanvasStore } from '../store/canvasStore';
import { useProjectStore } from '../store/projectStore';
import { useSettingsStore } from '../store/settingsStore';
import { ToastProvider } from '../components/common/Toast';
import { MCPManagerModal } from '../components/sidecar/MCPManagerModal';
import { ChatMessageList } from '../components/sidecar/ChatMessageList';
import { AgentSidecar } from '../components/sidecar/AgentSidecar';
import { SettingsModal } from '../components/settings/SettingsModal';

describe('Bidirectional MCP Frontend (Canvas Executor, Agent Tool Loop & UI)', () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    await db.mcpServers.clear();
    useSettingsStore.getState().resetSettings();
    useCanvasStore.getState().initCanvas([], [], { x: 0, y: 0, zoom: 1 }, 'proj-mcp');
    useProjectStore.setState({
      activeProjectId: 'proj-mcp',
      activeProject: {
        id: 'proj-mcp',
        name: 'MCP 测试画布',
        nodeCount: 0,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        viewport: { x: 0, y: 0, zoom: 1 },
        nodes: [],
        edges: [],
      },
      projects: [
        {
          id: 'proj-mcp',
          name: 'MCP 测试画布',
          nodeCount: 0,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          viewport: { x: 0, y: 0, zoom: 1 },
        },
      ],
    });
  });

  afterEach(() => {
    useAgentStore.getState().closeMcpModal();
    useAgentStore.getState().setSidecarOpen(false);
    useSettingsStore.getState().setSettingsOpen(false);
    vi.restoreAllMocks();
  });

  describe('Canvas MCP Executor (External Agent -> Canvas)', () => {
    it('creates image, evolved child, text, sticky note, connects, updates, deletes, and redacts base64 in canvas_get_state', async () => {
      const parentRes = await executeCanvasMcpTool('canvas_create_image_node', {
        title: '母节点',
        prompt: 'cyberpunk rooftop',
        aspectRatio: '16:9',
        x: 100,
        y: 100,
      });
      expect(parentRes.success).toBe(true);
      const parentId = parentRes.nodeId;

      // Simulate a huge inline data URI on parent node
      useCanvasStore.getState().updateNodeData(parentId, {
        resultImageUrl: 'data:image/png;base64,' + 'A'.repeat(2000),
        localPath: 'D:\\outputs\\rooftop.png',
      });

      const childRes = await executeCanvasMcpTool('canvas_create_image_node', {
        title: '夜景变体',
        prompt: 'rainy neon night version',
        parentNodeId: parentId,
      });
      expect(childRes.success).toBe(true);
      expect(useCanvasStore.getState().edges.some((e) => e.source === parentId && e.target === childRes.nodeId)).toBe(true);

      const textRes = await executeCanvasMcpTool('canvas_create_text_node', {
        title: '反推词',
        content: 'detailed cyberpunk skyline, volumetric fog',
      });
      expect(textRes.success).toBe(true);

      const noteRes = await executeCanvasMcpTool('canvas_create_sticky_note', {
        title: '导演批注',
        content: '加强冷暖对比',
        color: 'sky',
      });
      expect(noteRes.success).toBe(true);

      const connRes = await executeCanvasMcpTool('canvas_connect_nodes', {
        sourceId: textRes.nodeId,
        targetId: childRes.nodeId,
      });
      expect(connRes.success).toBe(true);

      const updRes = await executeCanvasMcpTool('canvas_update_node', {
        nodeId: parentId,
        prompt: 'cyberpunk rooftop updated',
      });
      expect(updRes.node.prompt).toBe('cyberpunk rooftop updated');

      const stateRes = await executeCanvasMcpTool('canvas_get_state', {});
      expect(stateRes.project.id).toBe('proj-mcp');
      expect(stateRes.nodesCount).toBe(4);
      const parentSummary = stateRes.nodes.find((n: any) => n.id === parentId);
      expect(parentSummary.localPath).toBe('D:\\outputs\\rooftop.png');
      expect(parentSummary.resultImage).toContain('[inline-data-uri');
      expect(parentSummary.resultImage.length).toBeLessThan(80);

      const delRes = await executeCanvasMcpTool('canvas_delete_nodes', { nodeIds: [noteRes.nodeId] });
      expect(delRes.deletedIds).toEqual([noteRes.nodeId]);
      expect(useCanvasStore.getState().nodes).toHaveLength(3);
    });

    it('returns dashboard project list in canvas_get_state and creates/opens projects seamlessly', async () => {
      useProjectStore.setState({ activeProjectId: null, activeProject: null });
      const dashState = await executeCanvasMcpTool('canvas_get_state', {});
      expect(dashState.inDashboard).toBe(true);
      expect(dashState.projects).toHaveLength(1);

      const openSpy = vi.spyOn(useProjectStore.getState(), 'openProject').mockImplementation(async (id) => {
        useProjectStore.setState({ activeProjectId: id });
      });
      const createSpy = vi.spyOn(useProjectStore.getState(), 'createProject').mockResolvedValue('proj-created-1');

      const createdRes = await executeCanvasMcpTool('app_projects', { action: 'create', name: 'Agent 全权工程' });
      expect(createSpy).toHaveBeenCalledWith('Agent 全权工程', undefined);
      expect(createdRes.projectId).toBe('proj-created-1');
      expect(openSpy).toHaveBeenCalledWith('proj-created-1');
    });

    it('supports full-control takeover over frames, prompt matrix, image assets, settings, models, and assistant UI', async () => {
      const matrixNode = await executeCanvasMcpTool('canvas_create_image_node', {
        title: '矩阵母节点',
        prompt: 'A {minimalist | cyber} chair in {white | black}',
        x: 50,
        y: 50,
      });
      const nodeId = matrixNode.nodeId;

      const expanded = await executeCanvasMcpTool('canvas_expand_prompt_matrix', {
        sourceNodeId: nodeId,
        columns: 2,
        autoGroupIntoFrame: true,
        autoGenerate: false,
      });
      expect(expanded.success).toBe(true);
      expect(expanded.combinations).toBe(4);
      expect(expanded.createdNodeIds).toHaveLength(4);
      expect(expanded.frameId).toBeTruthy();

      // Update node data + favorite/winner + read image asset
      const firstChildId = expanded.createdNodeIds[0];
      useCanvasStore.getState().updateNodeData(firstChildId, {
        resultImageUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        localPath: 'D:\\outputs\\chair.png',
      });
      await executeCanvasMcpTool('canvas_image_pipeline', { action: 'set_favorite', nodeId: firstChildId, value: true });
      await executeCanvasMcpTool('canvas_image_pipeline', { action: 'set_winner', nodeId: firstChildId, value: true });

      const imgAsset = await executeCanvasMcpTool('canvas_get_image_asset', { nodeId: firstChildId });
      expect(imgAsset.success).toBe(true);
      expect(imgAsset.dataUrl).toContain('data:image/png;base64,');
      expect(imgAsset.localPath).toBe('D:\\outputs\\chair.png');

      // Settings & Models takeover
      await executeCanvasMcpTool('app_settings', {
        action: 'update',
        settings: { themeMode: 'light', defaultRatio: '16:9', snapThreshold: 12 },
      });
      const currentSettings = await executeCanvasMcpTool('app_settings', { action: 'get' });
      expect(currentSettings.themeMode).toBe('light');
      expect(currentSettings.defaultRatio).toBe('16:9');
      expect(currentSettings.snapThreshold).toBe(12);

      await executeCanvasMcpTool('app_models', {
        action: 'upsert_provider',
        providerId: 'prov-mcp',
        provider: {
          category: 'image',
          name: 'MCP Relay',
          baseUrl: 'https://relay.example.com/v1',
          apiKey: 'sk-secret-123',
          protocol: 'openai-compatible',
          enabled: true,
          models: [{ id: 'gpt-image-2' }],
          enabledModelIds: ['gpt-image-2'],
        },
      });
      const modelsList = await executeCanvasMcpTool('app_models', { action: 'list', category: 'image' });
      expect(modelsList.providers.some((p: any) => p.id === 'prov-mcp' && p.apiKey === '***')).toBe(true);

      // UI & Assistant takeover
      await executeCanvasMcpTool('app_assistant_and_ui', { action: 'set_sidecar', open: true, mode: 'floating' });
      const uiState = await executeCanvasMcpTool('app_assistant_and_ui', { action: 'get_ui_state' });
      expect(uiState.isSidecarOpen).toBe(true);
      expect(uiState.sidecarMode).toBe('floating');

      const filled = await executeCanvasMcpTool('app_assistant_and_ui', {
        action: 'fill_prompt',
        prompt: 'architectural concrete pavilion',
      });
      expect(filled.success).toBe(true);
      expect(filled.nodeId).toBeTruthy();
    });
  });

  describe('Assistant MCP Host & Multi-Round Tool Calling Loop', () => {
    it('collects enabled MCP tools and executes OpenAI multi-round function calling', async () => {
      await db.mcpServers.bulkAdd([
        {
          id: 'srv-enabled',
          name: 'Figma MCP',
          type: 'http',
          endpoint: 'http://127.0.0.1:9001/mcp',
          enabled: true,
          status: 'disconnected',
        },
        {
          id: 'srv-disabled',
          name: 'Disabled MCP',
          type: 'stdio',
          endpoint: 'npx',
          args: [],
          enabled: false,
          status: 'disconnected',
        },
      ]);

      vi.spyOn(NativeBackendBridge, 'getMcpStatus').mockResolvedValueOnce([]);
      vi.spyOn(NativeBackendBridge, 'connectMcp').mockResolvedValueOnce({
        success: true,
        message: 'connected',
        tools: [
          {
            name: 'get_design_tokens',
            description: 'Read design tokens from Figma',
            inputSchema: { type: 'object', properties: { fileKey: { type: 'string' } }, required: ['fileKey'] },
          },
        ],
      });

      const sync = await MCPHostManager.syncAndCollectEnabledTools();
      expect(sync.warnings).toEqual([]);
      expect(sync.tools).toHaveLength(1);
      const toolDef = sync.tools[0];
      expect(toolDef.serverId).toBe('srv-enabled');
      expect(toolDef.toolName).toBe('get_design_tokens');

      const callSpy = vi.spyOn(NativeBackendBridge, 'callMcpTool').mockResolvedValueOnce({
        content: [{ type: 'text', text: '{"primary":"#ffffff"}' }],
      });

      const fetchSpy = vi
        .spyOn(AIService, 'robustFetch')
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    role: 'assistant',
                    content: null,
                    tool_calls: [
                      {
                        id: 'call_1',
                        type: 'function',
                        function: {
                          name: toolDef.functionName,
                          arguments: JSON.stringify({ fileKey: 'abc-123' }),
                        },
                      },
                    ],
                  },
                },
              ],
              usage: { prompt_tokens: 100, completion_tokens: 20 },
            }),
            { status: 200 }
          )
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    role: 'assistant',
                    content: '已读取设计令牌，主色为 `#ffffff`。',
                  },
                },
              ],
              usage: { prompt_tokens: 140, completion_tokens: 30 },
            }),
            { status: 200 }
          )
        );

      const reply = await AIService.chatWithAgent(
        [{ role: 'user', content: '读取 abc-123 的设计令牌' }],
        {
          apiKey: 'sk-test',
          baseUrl: 'https://api.openai.com/v1',
          model: 'gpt-4o',
          protocol: 'openai-compatible',
          mcpTools: sync.tools,
        }
      );

      expect(callSpy).toHaveBeenCalledWith('srv-enabled', 'get_design_tokens', { fileKey: 'abc-123' });
      expect(fetchSpy).toHaveBeenCalledTimes(2);
      expect(reply.content).toContain('#ffffff');
      expect(reply.toolCalls).toHaveLength(1);
      expect(reply.toolCalls?.[0].toolName).toBe('get_design_tokens');
      expect(reply.toolCalls?.[0].serverName).toBe('Figma MCP');
      expect(reply.usage?.totalTokens).toBe(290);
    });

    it('executes Anthropic Claude tool_use and tool_result loop', async () => {
      const toolDef = {
        functionName: 'mcp__srv__lookup_palette',
        serverId: 'srv-1',
        serverName: 'Color MCP',
        toolName: 'lookup_palette',
        description: 'Lookup color palette',
        inputSchema: { type: 'object', properties: { mood: { type: 'string' } } },
      };

      const callSpy = vi.spyOn(NativeBackendBridge, 'callMcpTool').mockResolvedValueOnce({
        content: [{ type: 'text', text: '["#0B0D10","#FFFFFF"]' }],
      });

      vi.spyOn(AIService, 'robustFetch')
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              stop_reason: 'tool_use',
              content: [
                { type: 'tool_use', id: 'tu_1', name: toolDef.functionName, input: { mood: 'minimal' } },
              ],
              usage: { input_tokens: 50, output_tokens: 15 },
            }),
            { status: 200 }
          )
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              stop_reason: 'end_turn',
              content: [{ type: 'text', text: '推荐使用纯黑白高对比配色。' }],
              usage: { input_tokens: 80, output_tokens: 25 },
            }),
            { status: 200 }
          )
        );

      const reply = await AIService.chatWithAgent(
        [{ role: 'user', content: '给我一个极简配色' }],
        {
          apiKey: 'sk-ant-test',
          baseUrl: 'https://api.anthropic.com/v1',
          model: 'claude-3-5-sonnet-20241022',
          protocol: 'anthropic-claude',
          mcpTools: [toolDef],
        }
      );

      expect(callSpy).toHaveBeenCalledWith('srv-1', 'lookup_palette', { mood: 'minimal' });
      expect(reply.content).toContain('纯黑白高对比');
      expect(reply.toolCalls).toHaveLength(1);
      expect(reply.usage?.totalTokens).toBe(170);
    });
  });

  describe('MCP UI (AgentSidecar + Menu, MCPManagerModal & Settings Canvas MCP Module)', () => {
    it('launches Assistant MCP Manager strictly from AgentSidecar plus menu and adds a server', async () => {
      vi.spyOn(NativeBackendBridge, 'checkHealth').mockResolvedValue({ available: true } as any);
      vi.spyOn(NativeBackendBridge, 'getMcpStatus').mockResolvedValue([]);
      vi.spyOn(NativeBackendBridge, 'connectMcp').mockResolvedValue({
        success: true,
        message: 'connected',
        tools: [{ name: 'fetch_url', description: 'Fetch web content' }],
      });

      useAgentStore.getState().setSidecarOpen(true);

      render(
        <ToastProvider>
          <AgentSidecar />
          <MCPManagerModal />
        </ToastProvider>
      );

      // No standalone MCP button on bottom bar; must open via '+' menu
      expect(screen.queryByRole('button', { name: 'MCP 工具管理' })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: '添加参考图或技能' }));
      fireEvent.click(screen.getByRole('button', { name: '管理 MCP 工具' }));

      await waitFor(() => expect(screen.getByRole('dialog', { name: '智能助手 MCP 工具' })).toBeInTheDocument());
      expect(screen.queryByRole('tab', { name: /外部 Agent 接入画布/ })).toBeNull();

      // Add a new HTTP MCP server via modal form
      fireEvent.click(screen.getByRole('button', { name: '添加 MCP 服务' }));
      fireEvent.change(screen.getByPlaceholderText(/例如：filesystem/), { target: { value: 'Web Fetcher' } });
      fireEvent.click(screen.getByRole('button', { name: 'http' }));
      fireEvent.change(screen.getByPlaceholderText('https://example.com/mcp'), {
        target: { value: 'https://mcp.example.com/mcp' },
      });
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: '保存并连接' }));
      });

      await waitFor(() => expect(screen.getByText('Web Fetcher')).toBeInTheDocument());
      await waitFor(() => expect(screen.getByText('fetch_url')).toBeInTheDocument());
    });

    it('provides a dedicated Canvas MCP tab in SettingsModal with a customizable copyable Agent prompt', async () => {
      vi.spyOn(NativeBackendBridge, 'checkHealth').mockResolvedValue({ available: true } as any);
      vi.spyOn(NativeBackendBridge, 'getCanvasMcpInfo').mockResolvedValue({
        success: true,
        enabled: true,
        canvasConnected: true,
        connectedClients: 1,
        activeProjectId: 'proj-mcp',
        activeProjectName: 'MCP 测试画布',
        httpUrl: 'http://127.0.0.1:17351/api/mcp',
        sseUrl: 'http://127.0.0.1:17351/api/mcp/sse',
        bridgeUrl: 'http://127.0.0.1:17351',
        stdioScriptPath: 'C:\\Users\\Test\\canvas-mcp-server.cjs',
        desktopExecutablePath: 'D:\\Apps\\Yingxiang.exe',
        tools: [{ name: 'canvas_create_image_node', description: '创建生图节点', inputSchema: {} }],
        logs: [],
      });
      const writeTextSpy = vi.fn().mockResolvedValue(undefined);
      Object.assign(navigator, { clipboard: { writeText: writeTextSpy } });

      useSettingsStore.setState({ isSettingsOpen: true, settingsTab: 'appearance' });

      render(
        <ToastProvider>
          <SettingsModal />
        </ToastProvider>
      );

      fireEvent.click(screen.getByRole('button', { name: '画布 MCP' }));

      await waitFor(() => expect(screen.getByTestId('canvas-mcp-http-url')).toHaveTextContent('http://127.0.0.1:17351/api/mcp'));

      // Step 2: Client tabs (Claude Code / Codex / JSON / WorkBuddy / Auto-Install Prompt)
      expect(screen.getByText(/claude mcp add --transport http yingxiang-canvas/)).toBeInTheDocument();

      fireEvent.click(screen.getByRole('tab', { name: 'Codex' }));
      expect(screen.getByText(/codex mcp add yingxiang-canvas --url/)).toBeInTheDocument();
      expect(screen.getByText(/\[mcp_servers\.yingxiang-canvas\]/)).toBeInTheDocument();

      fireEvent.click(screen.getByRole('tab', { name: 'JSON 配置' }));
      expect(screen.getByText(/"type": "http"/)).toBeInTheDocument();

      fireEvent.click(screen.getByRole('tab', { name: '自动安装提示词' }));
      const promptBox = await screen.findByTestId('canvas-mcp-agent-prompt');
      expect(promptBox.textContent).toContain('codex mcp add');
      expect(promptBox.textContent).toContain('claude mcp add');
      expect(promptBox.textContent).toContain('canvas_get_state');

      // Step 3: Append a custom task to verify & auto prompts
      fireEvent.change(screen.getByPlaceholderText(/填写你想直接下达的画布任务/), {
        target: { value: '帮我新建一个极简建筑生图节点' },
      });
      expect(screen.getByTestId('canvas-mcp-verify-prompt').textContent).toContain('帮我新建一个极简建筑生图节点');

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: '复制提示词' }));
      });
      expect(writeTextSpy).toHaveBeenCalledWith(expect.stringContaining('帮我新建一个极简建筑生图节点'));

      // Tools table accordion
      fireEvent.click(screen.getByRole('button', { name: /全权接管工具对照表/ }));
      expect(screen.getByText('canvas_create_image_node')).toBeInTheDocument();
    });

    it('renders expandable MCP tool call traces inside ChatMessageList', () => {
      render(
        <ToastProvider>
          <ChatMessageList
            isStreaming={false}
            messages={[
              {
                id: 'm1',
                role: 'assistant',
                content: '已完成查询。',
                timestamp: Date.now(),
                toolCalls: [
                  {
                    id: 'tc-1',
                    serverId: 's1',
                    serverName: 'Docs MCP',
                    toolName: 'read_doc',
                    arguments: { slug: 'intro' },
                    result: '{"ok":true}',
                    durationMs: 42,
                  },
                ],
              },
            ]}
          />
        </ToastProvider>
      );

      const toggleBtn = screen.getByRole('button', { name: /已调用 1 个 MCP 工具/ });
      expect(toggleBtn).toBeInTheDocument();
      fireEvent.click(toggleBtn);
      expect(screen.getByText('Docs MCP · read_doc')).toBeInTheDocument();
      expect(screen.getByText('42ms')).toBeInTheDocument();
    });
  });
});
