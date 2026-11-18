import {
  ACPJsonRpcRequest,
  ACPJsonRpcResponse,
  ACPJsonRpcNotification,
  ACPInitializeParams,
  ACPSessionNewParams,
  ACPSessionPromptParams,
  ACPServerInfo,
  ACPStreamChunkNotification,
  ACPToolDefinition,
} from '../types/acp';
import { useCanvasStore } from '../store/canvasStore';

/**
 * ACPClient: Agent Client Protocol (ACP) 标准客户端核心实现
 * 将无限画布作为 Agent Client (前端宿主/编排器)，与本地运行的 Agent (如 CodeBuddy/WorkBuddy、Codex、Claude Code)
 * 进行双向 JSON-RPC 2.0 stdio / WebSocket 通信，全权复用本地登录态、计费额度与模型参数，并支持反向画布工具注入。
 */
export class ACPClient {
  private requestId = 1;
  private serverInfo: ACPServerInfo | null = null;
  private isInitialized = false;

  /**
   * 画布暴露给本地 Agent 的反向操作工具集 (Reverse Canvas MCP Tools)
   */
  static getCanvasTools(): ACPToolDefinition[] {
    return [
      {
        name: 'canvas_create_image_node',
        description: '在无限画布中生成一个新的生图节点，并注入提示词和推荐构图参数',
        inputSchema: {
          type: 'object',
          properties: {
            prompt: { type: 'string', description: '用于图像生成的精准提示词' },
            title: { type: 'string', description: '节点标题' },
            aspectRatio: { type: 'string', enum: ['1:1', '16:9', '9:16', '3:4', '4:3', '21:9'] },
          },
          required: ['prompt'],
        },
      },
      {
        name: 'canvas_create_sticky_note',
        description: '在无限画布中创建一个灵感便签注释，记录分析结论或创作思路',
        inputSchema: {
          type: 'object',
          properties: {
            title: { type: 'string', description: '便签标题' },
            content: { type: 'string', description: '便签正文' },
            color: { type: 'string', enum: ['amber', 'emerald', 'sky', 'purple', 'rose'] },
          },
          required: ['content'],
        },
      },
      {
        name: 'canvas_tidy_layout',
        description: '自动对齐和美化画布中的全部节点血统树排版',
        inputSchema: {
          type: 'object',
          properties: {},
        },
      },
    ];
  }

  /**
   * 执行 Agent 请求调用的反向画布工具
   */
  static async executeCanvasTool(name: string, args: Record<string, any>): Promise<any> {
    const canvasStore = useCanvasStore.getState();

    switch (name) {
      case 'canvas_create_image_node': {
        const nodeId = canvasStore.addNode({
          prompt: args.prompt,
          title: args.title || 'Agent 构想节点',
        });
        if (args.aspectRatio) {
          canvasStore.updateNodeParams(nodeId, { aspectRatio: args.aspectRatio });
        }
        return { success: true, nodeId, message: `已在画布生成生图节点: ${args.prompt.slice(0, 30)}` };
      }

      case 'canvas_create_sticky_note': {
        const noteId = canvasStore.addStickyNote({
          title: args.title || '💡 智能体注释',
          content: args.content,
          color: args.color || 'amber',
        });
        return { success: true, noteId, message: '已在画布生成便签' };
      }

      case 'canvas_tidy_layout': {
        canvasStore.tidyUpLayout();
        return { success: true, message: '已自动规整画布排版' };
      }

      default:
        throw new Error(`未知画布工具: ${name}`);
    }
  }

  /**
   * 构建 initialize 握手报文
   */
  createInitializeMessage(): ACPJsonRpcRequest<ACPInitializeParams> {
    return {
      jsonrpc: '2.0',
      id: this.requestId++,
      method: 'initialize',
      params: {
        protocolVersion: 1,
        clientInfo: {
          name: 'AI-Infinite-Canvas-Workbench',
          version: '1.3.0',
        },
        clientCapabilities: {},
      },
    };
  }

  /**
   * 构建会话消息报文
   */
  createSessionNewMessage(cwd: string): ACPJsonRpcRequest<ACPSessionNewParams> {
    return {
      jsonrpc: '2.0',
      id: this.requestId++,
      method: 'session/new',
      params: { cwd, mcpServers: [] },
    };
  }

  createSessionPromptMessage(sessionId: string, prompt: string, _images?: string[]): ACPJsonRpcRequest<ACPSessionPromptParams> {
    return {
      jsonrpc: '2.0',
      id: this.requestId++,
      method: 'session/prompt',
      params: { sessionId, prompt: [{ type: 'text', text: prompt }] },
    };
  }

  /**
   * 处理从本地 Agent 接收到的流式数据分片或工具调用
   */
  handleIncomingMessage(
    msg: ACPJsonRpcResponse | ACPJsonRpcNotification,
    callbacks?: {
      onThought?: (thought: string) => void;
      onContent?: (content: string) => void;
      onUsage?: (usage: any) => void;
    }
  ) {
    // 1. 处理 notification
    if ('method' in msg && msg.method === 'session/update') {
      const notification = msg.params as ACPStreamChunkNotification;
      const update = notification.update;
      if (update.sessionUpdate === 'agent_thought_chunk' && update.content?.type === 'text') {
        callbacks?.onThought?.(update.content.text);
      } else if (update.sessionUpdate === 'agent_message_chunk' && update.content?.type === 'text') {
        callbacks?.onContent?.(update.content.text);
      } else if (update.sessionUpdate === 'usage' && update.usage) {
        callbacks?.onUsage?.(update.usage);
      }
      return;
    }

    // 2. 处理 initialize response
    if ('result' in msg) {
      const result = msg.result as { agentInfo?: ACPServerInfo } | undefined;
      if (result?.agentInfo) { this.serverInfo = result.agentInfo; this.isInitialized = true; }
    }
  }

  getServerInfo(): ACPServerInfo | null {
    return this.serverInfo;
  }
}
