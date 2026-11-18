/**
 * Agent Client Protocol (ACP) Specification Types
 * 行业收敛标准：基于 JSON-RPC 2.0 跑在 stdio 上的开放协议标准
 * 使得无限画布能够作为 Agent Client 前端宿主，一键兼容 WorkBuddy(CodeBuddy)、Codex、Claude Code、Gemini CLI 等
 */

export interface ACPJsonRpcRequest<T = any> {
  jsonrpc: '2.0';
  id: string | number;
  method: string;
  params?: T;
}

export interface ACPJsonRpcResponse<T = any> {
  jsonrpc: '2.0';
  id: string | number;
  result?: T;
  error?: {
    code: number;
    message: string;
    data?: any;
  };
}

export interface ACPJsonRpcNotification<T = any> {
  jsonrpc: '2.0';
  method: string;
  params?: T;
}

export interface ACPClientInfo {
  name: string;
  version: string;
}

export interface ACPInitializeParams {
  protocolVersion: string;
  clientInfo: ACPClientInfo;
  capabilities: {
    prompts?: boolean;
    streaming?: boolean;
    canvasOperations?: boolean;
    tools?: boolean;
  };
}

export interface ACPServerInfo {
  name: string;
  version: string;
  agentType?: string;
  authenticated?: boolean;
  account?: string;
  models?: string[];
  capabilities?: {
    tools?: boolean;
    streaming?: boolean;
    approval?: boolean;
  };
}

export interface ACPSessionNewParams {
  sessionId?: string;
  agentModel?: string;
  contextMode?: 'code' | 'creative' | 'general';
}

export interface ACPSessionPromptParams {
  sessionId: string;
  prompt: string;
  images?: string[];
  systemPrompt?: string;
}

export interface ACPStreamChunkNotification {
  sessionId: string;
  chunkType: 'thought' | 'content' | 'tool_call' | 'usage';
  text?: string;
  toolCall?: {
    id: string;
    name: string;
    arguments: Record<string, any>;
  };
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
    costUsd?: number;
    pointsCost?: number;
    billingType?: 'points' | 'tokens';
  };
}

export interface ACPToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, any>;
}
