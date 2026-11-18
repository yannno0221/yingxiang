/** ACP JSON-RPC types used by the stdio client. */
export interface ACPJsonRpcRequest<T = unknown> { jsonrpc: '2.0'; id: string | number; method: string; params?: T; }
export interface ACPJsonRpcResponse<T = unknown> { jsonrpc: '2.0'; id: string | number; result?: T; error?: { code: number; message: string; data?: unknown }; }
export interface ACPJsonRpcNotification<T = unknown> { jsonrpc: '2.0'; method: string; params?: T; }
export interface ACPClientInfo { name: string; version: string; }
export interface ACPInitializeParams { protocolVersion: number; clientInfo: ACPClientInfo; clientCapabilities: Record<string, unknown>; }
export interface ACPServerInfo { name: string; version: string; }
export interface ACPContentBlock { type: 'text'; text: string; }
export interface ACPSessionNewParams { cwd: string; mcpServers: Array<{ name: string; command: string; args: string[]; env?: Array<{ name: string; value: string }> }>; }
export interface ACPSessionPromptParams { sessionId: string; prompt: ACPContentBlock[]; }
export interface ACPStreamChunkNotification { sessionId: string; update: { sessionUpdate: string; content?: ACPContentBlock; [key: string]: unknown }; }
export interface ACPToolDefinition { name: string; description: string; inputSchema: Record<string, unknown>; }
