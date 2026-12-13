export interface CanvasMcpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

/**
 * Standard MCP tool definitions exposed by 应象 (Yingxiang) Infinite Canvas
 * so external AI Agents (Claude Desktop, Cursor, CodeBuddy, Codex, etc.)
 * can inspect projects, read canvas topology, create nodes, connect evolution
 * graphs, trigger image generation, and organize layouts.
 */
export const CANVAS_MCP_TOOLS: CanvasMcpToolDefinition[] = [
  {
    name: 'canvas_list_projects',
    description: '列出应象工作台中的所有画布工程（包含 ID、名称、节点数、最近更新时间以及当前是否正在编辑）。',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'canvas_open_project',
    description: '在应象工作台中打开或切换到指定的画布工程。',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string', description: '要打开的工程 ID（可先通过 canvas_list_projects 获取）' },
      },
      required: ['projectId'],
      additionalProperties: false,
    },
  },
  {
    name: 'canvas_get_state',
    description: '获取当前打开画布的完整状态：工程信息、视口位置与缩放比例、所有节点（图片/文本/便签/草图/画框）摘要与连线关系。',
    inputSchema: {
      type: 'object',
      properties: {
        includePrompts: { type: 'boolean', description: '是否包含每个节点的完整提示词与文本内容，默认 true' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'canvas_create_image_node',
    description: '在当前无限画布中创建一个生图节点，可选绑定上游参考节点建立演化连线，并可选择立即触发生成。',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: '图像生成提示词' },
        title: { type: 'string', description: '节点显示标题' },
        aspectRatio: {
          type: 'string',
          enum: ['auto', '1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '21:9'],
          description: '画幅比例，默认 auto',
        },
        x: { type: 'number', description: '画布 X 坐标（可选）' },
        y: { type: 'number', description: '画布 Y 坐标（可选）' },
        parentNodeId: { type: 'string', description: '可选上游节点 ID；传入后自动从该节点拉线衍生并继承参考图/提示词' },
        autoGenerate: { type: 'boolean', description: '创建后是否立即触发图像生成，默认 false' },
      },
      required: ['prompt'],
      additionalProperties: false,
    },
  },
  {
    name: 'canvas_create_text_node',
    description: '在当前画布创建一个文本/视觉反推提示词节点，可选绑定上游图片节点。',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: '文本节点标题' },
        prompt: { type: 'string', description: '反推或指令文本' },
        content: { type: 'string', description: '输出/展示的提示词正文' },
        parentNodeId: { type: 'string', description: '可选上游图片节点 ID' },
        x: { type: 'number', description: '画布 X 坐标（可选）' },
        y: { type: 'number', description: '画布 Y 坐标（可选）' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'canvas_create_sticky_note',
    description: '在当前画布中创建一个灵感便签注释节点。',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: '便签标题' },
        content: { type: 'string', description: '便签正文内容' },
        color: {
          type: 'string',
          enum: ['amber', 'emerald', 'sky', 'purple', 'rose'],
          description: '便签颜色主题',
        },
        x: { type: 'number', description: '画布 X 坐标（可选）' },
        y: { type: 'number', description: '画布 Y 坐标（可选）' },
      },
      required: ['content'],
      additionalProperties: false,
    },
  },
  {
    name: 'canvas_update_node',
    description: '更新画布中已有节点的标题、提示词、文本内容或画幅比例。',
    inputSchema: {
      type: 'object',
      properties: {
        nodeId: { type: 'string', description: '目标节点 ID' },
        title: { type: 'string', description: '新标题（可选）' },
        prompt: { type: 'string', description: '新提示词（可选）' },
        content: { type: 'string', description: '新文本/便签内容（可选）' },
        aspectRatio: {
          type: 'string',
          enum: ['auto', '1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '21:9'],
          description: '新画幅比例（可选）',
        },
      },
      required: ['nodeId'],
      additionalProperties: false,
    },
  },
  {
    name: 'canvas_connect_nodes',
    description: '在画布中的两个节点之间建立演化连线（sourceId -> targetId），自动将上游节点产物作为下游参考输入。',
    inputSchema: {
      type: 'object',
      properties: {
        sourceId: { type: 'string', description: '上游源节点 ID' },
        targetId: { type: 'string', description: '下游目标节点 ID' },
      },
      required: ['sourceId', 'targetId'],
      additionalProperties: false,
    },
  },
  {
    name: 'canvas_trigger_generation',
    description: '触发指定图片节点执行图像生成，可选等待生成结束并返回最终状态与本地保存路径。',
    inputSchema: {
      type: 'object',
      properties: {
        nodeId: { type: 'string', description: '待生成的图片节点 ID' },
        waitForCompletion: { type: 'boolean', description: '是否等待生图完成再返回结果，默认 true' },
        timeoutMs: { type: 'number', description: '等待超时毫秒数（默认 90000）' },
      },
      required: ['nodeId'],
      additionalProperties: false,
    },
  },
  {
    name: 'canvas_delete_nodes',
    description: '从当前画布中删除一个或多个指定节点。',
    inputSchema: {
      type: 'object',
      properties: {
        nodeIds: {
          type: 'array',
          items: { type: 'string' },
          minItems: 1,
          description: '要删除的节点 ID 列表',
        },
      },
      required: ['nodeIds'],
      additionalProperties: false,
    },
  },
  {
    name: 'canvas_tidy_layout',
    description: '自动整理当前画布中的全部节点血统树横向排版。',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
];
