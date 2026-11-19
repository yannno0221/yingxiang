import { describe, it, expect, vi, beforeEach } from 'vitest';
import path from 'node:path';
import { ACPClient } from '../services/acpClient';
import { DesktopAgentBridgeService, isTrustedCodeBuddyAuthUrl } from '../server/agentBridgeService';
import { useCanvasStore } from '../store/canvasStore';
import { useSettingsStore } from '../store/settingsStore';

describe('ACP Standard Protocol & Full 8-Directional Window Resizing', () => {
  beforeEach(() => {
    useSettingsStore.getState().resetSettings();
    useCanvasStore.getState().initCanvas([], []);
    vi.restoreAllMocks();
  });

  describe('ACP Client Specification & Reverse Canvas MCP Tools', () => {
    it('creates standard JSON-RPC 2.0 initialize request message', () => {
      const client = new ACPClient();
      const initMsg = client.createInitializeMessage();

      expect(initMsg.jsonrpc).toBe('2.0');
      expect(initMsg.method).toBe('initialize');
      expect(initMsg.params?.protocolVersion).toBe(1);
      expect(initMsg.params?.clientInfo.name).toBe('AI-Infinite-Canvas-Workbench');
      expect(initMsg.params?.clientCapabilities).toEqual({});
    });

    it('creates session/prompt request message correctly', () => {
      const client = new ACPClient();
      const sessionMsg = client.createSessionNewMessage('D:/work');
      const promptMsg = client.createSessionPromptMessage('sess-100', '请在画布生成未来科技城');

      expect(sessionMsg.method).toBe('session/new');
      expect(sessionMsg.params?.cwd).toBe('D:/work');
      expect(sessionMsg.params?.mcpServers).toEqual([]);
      expect(promptMsg.jsonrpc).toBe('2.0');
      expect(promptMsg.method).toBe('session/prompt');
      expect(promptMsg.params?.sessionId).toBe('sess-100');
      expect(promptMsg.params?.prompt).toEqual([{ type: 'text', text: '请在画布生成未来科技城' }]);
    });

    it('provides reverse canvas tools definition for local Agent', () => {
      const tools = ACPClient.getCanvasTools();
      expect(tools.length).toBe(3);
      expect(tools.map((t) => t.name)).toContain('canvas_create_image_node');
      expect(tools.map((t) => t.name)).toContain('canvas_create_sticky_note');
      expect(tools.map((t) => t.name)).toContain('canvas_tidy_layout');
    });

    it('executes canvas_create_image_node to inject node into infinite canvas', async () => {
      const canvasStore = useCanvasStore.getState();
      const initialNodeCount = canvasStore.nodes.length;

      const result = await ACPClient.executeCanvasTool('canvas_create_image_node', {
        prompt: 'Neon cyber warrior in rain, 8k',
        title: 'Agent 出图测试',
        aspectRatio: '16:9',
      });

      expect(result.success).toBe(true);
      expect(result.nodeId).toBeDefined();

      const updatedStore = useCanvasStore.getState();
      expect(updatedStore.nodes.length).toBe(initialNodeCount + 1);
      const createdNode = updatedStore.nodes.find((n) => n.id === result.nodeId);
      expect(createdNode).toBeDefined();
      expect(createdNode?.data.params.prompt).toBe('Neon cyber warrior in rain, 8k');
      expect(createdNode?.data.params.aspectRatio).toBe('16:9');
    });

    it('executes canvas_create_sticky_note to inject sticky notes', async () => {
      const result = await ACPClient.executeCanvasTool('canvas_create_sticky_note', {
        title: '🎨 风格指导',
        content: '建议采用胶片质感与冷色调对比',
        color: 'emerald',
      });

      expect(result.success).toBe(true);
      const updatedStore = useCanvasStore.getState();
      const noteNode = updatedStore.nodes.find((n) => n.id === result.noteId);
      expect(noteNode).toBeDefined();
      expect(noteNode?.data.title).toBe('🎨 风格指导');
      expect(noteNode?.data.color).toBe('emerald');
    });

    it('handles streaming chunk notifications (thought, content, usage)', () => {
      const client = new ACPClient();
      let streamThought = '';
      let streamContent = '';
      let streamUsage: any = null;

      client.handleIncomingMessage(
        {
          jsonrpc: '2.0',
          method: 'session/update',
          params: {
            sessionId: 'sess-1',
            update: { sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text: '正在思考构图与光影参数...' } },
          },
        },
        {
          onThought: (t) => (streamThought += t),
          onContent: (c) => (streamContent += c),
          onUsage: (u) => (streamUsage = u),
        }
      );

      client.handleIncomingMessage(
        {
          jsonrpc: '2.0',
          method: 'session/update',
          params: {
            sessionId: 'sess-1',
            update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: '已为你构建最适合的提示词。' } },
          },
        },
        {
          onThought: (t) => (streamThought += t),
          onContent: (c) => (streamContent += c),
          onUsage: (u) => (streamUsage = u),
        }
      );

      expect(streamThought).toBe('正在思考构图与光影参数...');
      expect(streamContent).toBe('已为你构建最适合的提示词。');
    });
  });

  describe('8-Directional Resizing Geometry & Safety Clamping', () => {
    // Pure calculation model testing identical to AgentSidecar.tsx
    const calculateResize = (
      initialPosX: number,
      initialPosY: number,
      initialW: number,
      initialH: number,
      direction: string,
      deltaX: number,
      deltaY: number,
      viewportWidth = 1920,
      viewportHeight = 1080
    ) => {
      const minW = 360;
      const maxW = Math.max(minW, Math.min(1280, viewportWidth - 30));
      const minH = 460;
      const maxH = Math.max(minH, Math.min(1200, viewportHeight - 30));

      let newWidth = initialW;
      let newHeight = initialH;
      let newPosX = initialPosX;
      let newPosY = initialPosY;

      // Horizontal
      if (direction.includes('e')) {
        newWidth = Math.max(minW, Math.min(maxW, initialW + deltaX));
      } else if (direction.includes('w')) {
        const desiredW = initialW - deltaX;
        newWidth = Math.max(minW, Math.min(maxW, desiredW));
        const actualDeltaW = newWidth - initialW;
        newPosX = Math.max(10, initialPosX - actualDeltaW);
      }

      // Vertical
      if (direction.includes('s')) {
        newHeight = Math.max(minH, Math.min(maxH, initialH + deltaY));
      } else if (direction.includes('n')) {
        const desiredH = initialH - deltaY;
        newHeight = Math.max(minH, Math.min(maxH, desiredH));
        const actualDeltaH = newHeight - initialH;
        newPosY = Math.max(10, initialPosY - actualDeltaH);
      }

      return { newWidth, newHeight, newPosX, newPosY };
    };

    it('stretches east (E) without moving window coordinates', () => {
      const res = calculateResize(500, 200, 400, 600, 'e', 100, 0);
      expect(res.newWidth).toBe(500);
      expect(res.newHeight).toBe(600);
      expect(res.newPosX).toBe(500); // Unchanged
      expect(res.newPosY).toBe(200); // Unchanged
    });

    it('stretches west (W) with accurate X-coordinate compensation', () => {
      const res = calculateResize(500, 200, 400, 600, 'w', -80, 0);
      expect(res.newWidth).toBe(480);
      expect(res.newPosX).toBe(420); // Moved left by 80px
      expect(res.newPosY).toBe(200);
    });

    it('stretches north (N) with accurate Y-coordinate compensation', () => {
      const res = calculateResize(500, 200, 400, 600, 'n', 0, -50);
      expect(res.newHeight).toBe(650);
      expect(res.newPosY).toBe(150); // Moved up by 50px
      expect(res.newPosX).toBe(500);
    });

    it('stretches northwest (NW) with both X and Y compensation', () => {
      const res = calculateResize(500, 200, 400, 600, 'nw', -60, -40);
      expect(res.newWidth).toBe(460);
      expect(res.newHeight).toBe(640);
      expect(res.newPosX).toBe(440);
      expect(res.newPosY).toBe(160);
    });

    it('strictly clamps to min-width 360 and min-height 460', () => {
      const res = calculateResize(500, 200, 400, 500, 'se', -200, -200);
      expect(res.newWidth).toBe(360);
      expect(res.newHeight).toBe(460);
    });

    it('strictly clamps to max-width 1280 and max-height 1200', () => {
      const res = calculateResize(100, 50, 400, 500, 'se', 1500, 1500);
      expect(res.newWidth).toBe(1280);
      expect(res.newHeight).toBe(1050); // Clamped by viewport 1080 - 30
    });
  });

  describe('DesktopAgentBridgeService ACP STDIO Routing', () => {
    it('completes a real initialize, session/new, and session/prompt exchange', async () => {
      const fixture = path.resolve(__dirname, 'fixtures/acpAgentFixture.mjs');
      const cliCommand = JSON.stringify(process.execPath) + ' ' + JSON.stringify(fixture);
      const result = await DesktopAgentBridgeService.callAcpStdio({
        agentType: 'custom-local',
        bridgeType: 'acp-stdio',
        cliCommand,
        messages: [{ role: 'user', content: 'fixture prompt' }],
      });

      expect(result.success).toBe(true);
      expect(result.content).toBe('ACP fixture response');
      expect(result.agentName).toContain('(ACP)');
    });

    it('probes ACP initialize, authentication, and session setup instead of just --version', async () => {
      const fixture = path.resolve(__dirname, 'fixtures/acpAgentFixture.mjs');
      const command = JSON.stringify(process.execPath) + ' ' + JSON.stringify(fixture);
      const ready = await DesktopAgentBridgeService.testConnectivity({ agentType: 'custom-local', bridgeType: 'acp-stdio', cliCommand: command });
      expect(ready.ok).toBe(true);
      expect(ready.message).toContain('ACP 握手与新会话检查均通过');

      const unauthenticated = await DesktopAgentBridgeService.testConnectivity({ agentType: 'custom-local', bridgeType: 'acp-stdio', cliCommand: command + ' --auth-fail' });
      expect(unauthenticated.ok).toBe(false);
      expect(unauthenticated.message).toContain('需要登录认证');
    });

    it('uses domestic CodeBuddy WeChat login instead of staff or international sign-in', async () => {
      const fixture = path.resolve(__dirname, 'fixtures/acpAgentFixture.mjs');
      const command = JSON.stringify(process.execPath) + ' ' + JSON.stringify(fixture) + ' --multi-auth --echo-auth';
      const result = await DesktopAgentBridgeService.callAcpStdio({
        agentType: 'workbuddy',
        bridgeType: 'acp-stdio',
        cliCommand: command,
        authMethodId: 'external',
        messages: [{ role: 'user', content: 'domestic login fixture' }],
      });

      expect(result.success).toBe(true);
      expect(result.content).toBe('ACP fixture response (internal)');
    });

    it('does not fall back to staff or international login when domestic WeChat is unavailable', async () => {
      const fixture = path.resolve(__dirname, 'fixtures/acpAgentFixture.mjs');
      const command = JSON.stringify(process.execPath) + ' ' + JSON.stringify(fixture);
      const result = await DesktopAgentBridgeService.callAcpStdio({
        agentType: 'workbuddy',
        bridgeType: 'acp-stdio',
        cliCommand: command,
        messages: [{ role: 'user', content: 'public login fixture' }],
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('does not advertise its domestic WeChat login method');
    });

    it('uses domestic CodeBuddy WeChat login during ACP connectivity probes', async () => {
      const fixture = path.resolve(__dirname, 'fixtures/acpAgentFixture.mjs');
      const command = JSON.stringify(process.execPath) + ' ' + JSON.stringify(fixture) + ' --multi-auth --expect-auth=internal';
      const result = await DesktopAgentBridgeService.testConnectivity({
        agentType: 'workbuddy',
        bridgeType: 'acp-stdio',
        cliCommand: command,
      });

      expect(result.ok).toBe(true);
    });

    it('trusts only the domestic CodeBuddy auth host and rejects international URLs', () => {
      expect(isTrustedCodeBuddyAuthUrl('https://copilot.tencent.com/login')).toBe(true);
      expect(isTrustedCodeBuddyAuthUrl('https://www.codebuddy.ai/login')).toBe(false);
      expect(isTrustedCodeBuddyAuthUrl('https://codebuddy.ai/login')).toBe(false);
      expect(isTrustedCodeBuddyAuthUrl('http://copilot.tencent.com/login')).toBe(false);
      expect(isTrustedCodeBuddyAuthUrl('https://example.com/login')).toBe(false);
    });

    it('defaults to acp-stdio and codebuddy --acp for workbuddy', async () => {
      const spy = vi.spyOn(DesktopAgentBridgeService, 'callAcpStdio').mockResolvedValueOnce({
        success: true,
        content: '来自本地 ACP WorkBuddy 的纯粹推理结果',
        agentName: '腾讯 WorkBuddy (ACP)',
        suggestedPrompts: [],
      });

      const res = await DesktopAgentBridgeService.callAgent({
        agentType: 'workbuddy',
        bridgeType: 'acp-stdio',
        cliCommand: 'codebuddy --acp',
        messages: [{ role: 'user', content: '测试 ACP 协议' }],
      });

      expect(spy).toHaveBeenCalled();
      expect(res.success).toBe(true);
      expect(res.content).toBe('来自本地 ACP WorkBuddy 的纯粹推理结果');
    });
  });
});
