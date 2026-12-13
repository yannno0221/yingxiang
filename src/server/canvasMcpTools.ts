export interface CanvasMcpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

/**
 * Full-takeover MCP tool definitions exposed by 应象 (Yingxiang) Workbench.
 * Allows external Agents to freely operate every capability of the software
 * without restriction: projects, infinite canvas, all node types, generation &
 * editing pipelines, frames, prompt matrix, macros, local assets, settings,
 * model providers, built-in assistant, and live UI state.
 */
export const CANVAS_MCP_TOOLS: CanvasMcpToolDefinition[] = [
  // ── 1. Project & Workspace Lifecycle ──────────────────────────────────────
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
    name: 'app_projects',
    description:
      '全权管理应象工程：列出(list)、新建并打开(create)、打开切换(open)、关闭标签(close_tab)、返回大厅(close_to_dashboard)、重命名(rename)、克隆(clone)、删除(delete)、更新元信息(update_meta)、导出工程JSON(export_json)、导入工程JSON(import_json)。',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: [
            'list',
            'create',
            'open',
            'close_tab',
            'close_to_dashboard',
            'rename',
            'clone',
            'delete',
            'update_meta',
            'export_json',
            'import_json',
          ],
          description: '要执行的工程操作',
        },
        projectId: { type: 'string', description: '目标工程 ID（未传时部分操作默认当前工程）' },
        name: { type: 'string', description: '工程名称（create / rename / update_meta 时使用）' },
        description: { type: 'string', description: '工程描述（可选）' },
        jsonData: { type: 'string', description: '工程 JSON 字符串（import_json 时使用）' },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },

  // ── 2. Full Canvas Inspection, Assets, Viewport & History ─────────────────
  {
    name: 'canvas_get_state',
    description:
      '获取应象当前完整工作台状态：包含所处页面（大厅或画布）、打开的工程标签、视口、选中节点、全部节点详细参数/状态/参考图/变体/画框信息以及连线拓扑；若处于大厅则返回全部工程列表。',
    inputSchema: {
      type: 'object',
      properties: {
        includePrompts: { type: 'boolean', description: '是否包含完整提示词与文本正文，默认 true' },
        includeParams: { type: 'boolean', description: '是否包含完整节点生成参数、变体和参考图详情，默认 true' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'canvas_get_image_asset',
    description:
      '读取指定图片节点（或指定变体/批量图）的真实图像内容与元信息，返回 base64 Data URI（或本地路径/URL），使外部多模态 Agent 可以直接查看画布图片。',
    inputSchema: {
      type: 'object',
      properties: {
        nodeId: { type: 'string', description: '图片节点 ID（或草图节点 ID）' },
        variationIndex: { type: 'number', description: '可选：指定读取历史变体索引（从 0 开始）' },
        batchIndex: { type: 'number', description: '可选：指定读取多图并发结果索引（从 0 开始）' },
        includeDataUrl: { type: 'boolean', description: '是否返回完整的 data:image/... base64 数据，默认 true' },
      },
      required: ['nodeId'],
      additionalProperties: false,
    },
  },
  {
    name: 'canvas_control_viewport_and_history',
    description:
      '控制画布视口、节点选中、撤销/重做、连线风格与持久化：set_viewport（设置xy缩放）、select_nodes（设置选中节点）、clear_selection、undo、redo、set_edge_style（切换折线/曲线/直线与流动光效）、align_selected（横/纵等距对齐）、flush_save（立即强制保存）。',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: [
            'set_viewport',
            'select_nodes',
            'clear_selection',
            'undo',
            'redo',
            'set_edge_style',
            'align_selected',
            'flush_save',
          ],
        },
        x: { type: 'number' },
        y: { type: 'number' },
        zoom: { type: 'number' },
        nodeIds: { type: 'array', items: { type: 'string' } },
        edgeType: { type: 'string', enum: ['smoothstep', 'bezier', 'straight'] },
        edgeAnimated: { type: 'boolean' },
        alignDirection: { type: 'string', enum: ['horizontal', 'vertical'] },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },

  // ── 3. Node Creation, Editing, Duplication & Deletion ─────────────────────
  {
    name: 'canvas_create_image_node',
    description:
      '在当前无限画布中创建一个生图节点，支持传入全部生成参数（提示词、反向提示词、画幅、质量、分辨率、模型、供应商、本地/云端算力、ComfyUI步数/CFG/采样器、种子、生成数量 1-4、参考权重、上游父节点自动衍生连线）及是否立即触发生成。',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: '图像生成提示词' },
        negativePrompt: { type: 'string', description: '负向提示词（可选）' },
        title: { type: 'string', description: '节点显示标题' },
        aspectRatio: {
          type: 'string',
          enum: ['auto', '1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '21:9'],
          description: '画幅比例，默认 auto',
        },
        quality: { type: 'string', enum: ['low', 'standard', 'medium', 'high', 'xhigh', 'max', 'auto'] },
        outputFormat: { type: 'string', description: '输出格式：auto / png / webp / jpeg / gif / svg' },
        resolution: { type: 'string', enum: ['auto', '1K', '2K', '4K'] },
        model: { type: 'string', description: '生图模型 ID（可选）' },
        modelProviderId: { type: 'string', description: '供应商 ID（可选）' },
        engineMode: { type: 'string', enum: ['cloud', 'local'], description: '算力引擎：cloud 或 local' },
        comfyuiSteps: { type: 'number' },
        comfyuiCfg: { type: 'number' },
        comfyuiSampler: { type: 'string' },
        seed: { type: 'number' },
        batchSize: { type: 'number', enum: [1, 2, 3, 4], description: '单次并发生成张数 (1~4)' },
        denoisingStrength: { type: 'number', description: '图生图重绘强度 0.1~1.0' },
        x: { type: 'number', description: '画布 X 坐标（可选）' },
        y: { type: 'number', description: '画布 Y 坐标（可选）' },
        parentNodeId: { type: 'string', description: '可选上游节点 ID；传入后自动从该节点拉线衍生并继承参考图' },
        autoGenerate: { type: 'boolean', description: '创建后是否立即触发图像生成，默认 false' },
        waitForCompletion: { type: 'boolean', description: '当 autoGenerate=true 时是否等待生成完成再返回，默认 false' },
      },
      required: ['prompt'],
      additionalProperties: false,
    },
  },
  {
    name: 'canvas_create_text_node',
    description: '在当前画布创建一个文本/视觉反推提示词节点，可选绑定上游图片节点并可选择立即触发视觉反推。',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: '文本节点标题' },
        prompt: { type: 'string', description: '反推或指令文本' },
        content: { type: 'string', description: '预设输出的提示词正文' },
        parentNodeId: { type: 'string', description: '可选上游图片节点 ID' },
        x: { type: 'number', description: '画布 X 坐标（可选）' },
        y: { type: 'number', description: '画布 Y 坐标（可选）' },
        autoGenerate: { type: 'boolean', description: '是否立即触发视觉反推/文本生成，默认 false' },
        waitForCompletion: { type: 'boolean', description: 'autoGenerate=true 时是否等待完成' },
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
    name: 'canvas_create_sketch_node',
    description: '在当前画布中创建一个手绘草图画板节点，可预设尺寸、底色（dark/light）与矢量笔画 strokes。',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        x: { type: 'number' },
        y: { type: 'number' },
        width: { type: 'number' },
        height: { type: 'number' },
        backgroundColor: { type: 'string', enum: ['dark', 'light'] },
        strokes: {
          type: 'array',
          description: '可选初始笔画列表',
          items: { type: 'object' },
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'canvas_create_compare_node',
    description: '在当前画布创建一个双图对比节点，对比任意两个已生成图片节点的结果。',
    inputSchema: {
      type: 'object',
      properties: {
        nodeAId: { type: 'string', description: '左侧对比节点 A 的 ID' },
        nodeBId: { type: 'string', description: '右侧对比节点 B 的 ID' },
      },
      required: ['nodeAId', 'nodeBId'],
      additionalProperties: false,
    },
  },
  {
    name: 'canvas_update_node',
    description:
      '全能更新画布中任意节点的标题、坐标、宽高、提示词、文本内容、生图参数（params 对象）、或管理参考图（更新权重/角色/重排序/移除）。',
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
        },
        x: { type: 'number', description: '新 X 坐标（可选）' },
        y: { type: 'number', description: '新 Y 坐标（可选）' },
        width: { type: 'number', description: '新宽度（可选）' },
        height: { type: 'number', description: '新高度（可选）' },
        params: { type: 'object', description: '任意 ImageGenerationParams 字段补丁（模型、分辨率、质量、种子、batchSize、算力等）' },
        dataPatch: { type: 'object', description: '直接合并到 node.data 的任意自定义字段补丁' },
        reorderReference: {
          type: 'object',
          properties: { fromIndex: { type: 'number' }, toIndex: { type: 'number' } },
          description: '调整参考图顺序',
        },
        removeReferenceId: { type: 'string', description: '移除指定参考图项 ID' },
      },
      required: ['nodeId'],
      additionalProperties: false,
    },
  },
  {
    name: 'canvas_duplicate_nodes',
    description: '复制/克隆画布中指定的一个或多个节点。',
    inputSchema: {
      type: 'object',
      properties: {
        nodeIds: { type: 'array', items: { type: 'string' }, minItems: 1 },
      },
      required: ['nodeIds'],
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

  // ── 4. Edges, Layout, Prompt Matrix & Smart Frames ────────────────────────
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
    name: 'canvas_disconnect_edges',
    description: '断开画布中指定的连线（按 edgeId 列表，或按 sourceId/targetId 匹配删除）。',
    inputSchema: {
      type: 'object',
      properties: {
        edgeIds: { type: 'array', items: { type: 'string' } },
        sourceId: { type: 'string' },
        targetId: { type: 'string' },
      },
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
  {
    name: 'canvas_expand_prompt_matrix',
    description: '将包含 {A | B} 矩阵语法的图片节点按笛卡尔积展开为多子变体节点网格，可选自动编组画框并立即并发生成。',
    inputSchema: {
      type: 'object',
      properties: {
        sourceNodeId: { type: 'string', description: '含矩阵语法的母节点 ID' },
        columns: { type: 'number', description: '网格列数（默认 2）' },
        autoGroupIntoFrame: { type: 'boolean', description: '是否自动编组为智能画框' },
        autoGenerate: { type: 'boolean', description: '是否立即触发并发生成' },
        frameTheme: { type: 'string', enum: ['indigo', 'purple', 'emerald', 'amber', 'rose', 'slate', 'cyan'] },
      },
      required: ['sourceNodeId'],
      additionalProperties: false,
    },
  },
  {
    name: 'canvas_frame_manage',
    description:
      '智能容器画框全权管理：create（将指定节点编组为画框）、ungroup（解散画框）、delete（删除画框及可选子节点）、toggle_collapse（折叠/展开）、update（修改标题/颜色/描述）、auto_layout（画框内排版 free/row/grid/column）、generate_all（框内批量出图）、download_all（框内打包下载）。',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['create', 'ungroup', 'delete', 'toggle_collapse', 'update', 'auto_layout', 'generate_all', 'download_all'],
        },
        frameId: { type: 'string', description: '目标画框 ID（除 create 外必填）' },
        nodeIds: { type: 'array', items: { type: 'string' }, description: 'create 时要编组的节点 ID 列表' },
        title: { type: 'string' },
        color: { type: 'string', enum: ['indigo', 'purple', 'emerald', 'amber', 'rose', 'slate', 'cyan'] },
        description: { type: 'string' },
        deleteChildren: { type: 'boolean', description: 'delete 时是否同时删除框内子节点' },
        layoutMode: { type: 'string', enum: ['free', 'row', 'grid', 'column'] },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },

  // ── 5. Generation, Editing Pipelines, Variations & Batch Ops ──────────────
  {
    name: 'canvas_trigger_generation',
    description: '触发指定图片节点执行图像生成或文本节点视觉反推，可选等待生成结束并返回最终状态与本地保存路径。',
    inputSchema: {
      type: 'object',
      properties: {
        nodeId: { type: 'string', description: '待生成的图片或文本节点 ID' },
        waitForCompletion: { type: 'boolean', description: '是否等待生图完成再返回结果，默认 true' },
        timeoutMs: { type: 'number', description: '等待超时毫秒数（默认 90000）' },
      },
      required: ['nodeId'],
      additionalProperties: false,
    },
  },
  {
    name: 'canvas_image_pipeline',
    description:
      '全能图像处理与演化流水线：batch_generate（对选中或指定节点批量出图）、cancel_generation、batch_cancel、upscale（2x/4x超分）、outpaint（画幅外扩）、cutout（一键抠图透明通道）、batch_upscale、batch_cutout、batch_style_transfer、evolve_from_sketch、generate_motion_video（图生视频运镜）、set_favorite（收藏星标）、set_winner（优胜方案）、switch_variation、branch_variation、toggle_batch_expanded、select_batch_image、extract_batch_image。',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: [
            'batch_generate',
            'cancel_generation',
            'batch_cancel',
            'upscale',
            'outpaint',
            'cutout',
            'batch_upscale',
            'batch_cutout',
            'batch_style_transfer',
            'evolve_from_sketch',
            'generate_motion_video',
            'set_favorite',
            'set_winner',
            'switch_variation',
            'branch_variation',
            'toggle_batch_expanded',
            'select_batch_image',
            'extract_batch_image',
          ],
        },
        nodeId: { type: 'string', description: '单节点操作的目标节点 ID' },
        nodeIds: { type: 'array', items: { type: 'string' }, description: '批量操作的目标节点 ID 列表（可选，不传则用当前选区）' },
        scale: { type: 'number', enum: [2, 4], description: 'upscale 倍率' },
        direction: { type: 'string', enum: ['left', 'right', 'top', 'bottom', 'all'], description: 'outpaint 外扩方向' },
        prompt: { type: 'string', description: '提示词（outpaint / style_transfer / evolve_from_sketch / motion）' },
        styleName: { type: 'string' },
        cameraType: { type: 'string', enum: ['zoom_in', 'zoom_out', 'pan_left', 'pan_right', 'crane_up', 'orbit', 'ambient'] },
        strength: { type: 'number' },
        duration: { type: 'number' },
        value: { type: 'boolean', description: '布尔开关值（set_favorite / set_winner / toggle_batch_expanded）' },
        index: { type: 'number', description: '索引（switch_variation / branch_variation / select_batch_image / extract_batch_image）' },
        x: { type: 'number' },
        y: { type: 'number' },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },

  // ── 6. Workflow Macros & Local Disk Assets ────────────────────────────────
  {
    name: 'canvas_macros_and_assets',
    description:
      '管理工作流宏与本地磁盘图像资产：list_macros、apply_macro、save_macro、delete_macro、batch_download、list_history_images（列出本地物理输出图）、delete_history_images、reveal_in_explorer（在系统资源管理器高亮节点原图）、open_output_folder。',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: [
            'list_macros',
            'apply_macro',
            'save_macro',
            'delete_macro',
            'batch_download',
            'list_history_images',
            'delete_history_images',
            'reveal_in_explorer',
            'open_output_folder',
          ],
        },
        macroId: { type: 'string' },
        name: { type: 'string' },
        description: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
        x: { type: 'number' },
        y: { type: 'number' },
        nodeId: { type: 'string' },
        nodeIds: { type: 'array', items: { type: 'string' } },
        relativePaths: { type: 'array', items: { type: 'string' } },
        limit: { type: 'number' },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },

  // ── 7. Full App Settings, Model Providers, Assistant & UI Takeover ────────
  {
    name: 'app_settings',
    description:
      '全权读取或修改应用系统设置与执行连通性测试：get（读取当前完整设置，敏感 Key 可选脱敏）、update（更新任意 AppSettings 字段如深浅主题 themeMode、壁纸、默认模型/比例/分辨率、ComfyUI/SD-WebUI 本地引擎、吸附阈值、连线样式、保存目录等）、reset、test_connection（探测 local / image / agent / text / desktop-agent 连通性）。',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['get', 'update', 'reset', 'test_connection'],
        },
        includeSecrets: { type: 'boolean', description: 'get 时是否包含完整 apiKey，默认 false（仅返回是否已配置）' },
        settings: { type: 'object', description: 'update 时要修改的 AppSettings 字段键值对' },
        target: {
          type: 'string',
          enum: ['local', 'image', 'agent', 'text', 'desktop-agent'],
          description: 'test_connection 的目标服务',
        },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
  {
    name: 'app_models',
    description:
      '全权管理生图 / 智能助手 / 反推文本三类模型的供应商与激活模型：list（查看全部供应商与可用模型）、upsert_provider（新建或更新供应商）、remove_provider、toggle_provider、fetch_models（从供应商在线拉取模型清单）、set_active_model（切换当前生图/助手/反推默认模型）。',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['list', 'upsert_provider', 'remove_provider', 'toggle_provider', 'fetch_models', 'set_active_model'],
        },
        category: { type: 'string', enum: ['image', 'agent', 'text'] },
        providerId: { type: 'string' },
        provider: {
          type: 'object',
          description: 'upsert_provider 时的供应商配置（name, baseUrl, apiKey, protocol, enabled, models, enabledModelIds）',
        },
        enabled: { type: 'boolean' },
        modelId: { type: 'string' },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
  {
    name: 'app_assistant_and_ui',
    description:
      '全权控制内置智能助手与软件界面弹窗/导航：get_ui_state、set_sidecar（开关/停靠/浮动/尺寸位置）、list_sessions、create_session、select_session、delete_session、send_message（向内置智能助手发消息并获取回复）、fill_prompt（把提示词直接填入画布）、open_settings（打开设置并跳到指定 tab）、close_settings、open_mcp_manager、list_skills、toggle_skill、list_assistant_mcp、toggle_assistant_mcp、show_toast。',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: [
            'get_ui_state',
            'set_sidecar',
            'list_sessions',
            'create_session',
            'select_session',
            'delete_session',
            'send_message',
            'fill_prompt',
            'open_settings',
            'close_settings',
            'open_mcp_manager',
            'list_skills',
            'toggle_skill',
            'list_assistant_mcp',
            'toggle_assistant_mcp',
            'show_toast',
          ],
        },
        open: { type: 'boolean' },
        mode: { type: 'string', enum: ['docked', 'floating'] },
        width: { type: 'number' },
        height: { type: 'number' },
        x: { type: 'number' },
        y: { type: 'number' },
        sessionId: { type: 'string' },
        title: { type: 'string' },
        message: { type: 'string' },
        skillId: { type: 'string' },
        serverId: { type: 'string' },
        enabled: { type: 'boolean' },
        prompt: { type: 'string' },
        settingsTab: { type: 'string', enum: ['appearance', 'api', 'canvas-mcp', 'system', 'updates'] },
        toastType: { type: 'string', enum: ['info', 'success', 'error'] },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
];
