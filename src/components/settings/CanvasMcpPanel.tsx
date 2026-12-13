import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  RefreshCw,
  Server,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { NativeBackendBridge } from '../../services/nativeBackendBridge';
import { useToast } from '../common/Toast';

type CanvasMcpInfo = NonNullable<Awaited<ReturnType<typeof NativeBackendBridge.getCanvasMcpInfo>>>;

export function buildExternalAgentPrompt(info: CanvasMcpInfo, userTask?: string): string {
  const scriptPath = info.stdioScriptPath || 'canvas-mcp-server.cjs';
  const stdioBlock = info.desktopExecutablePath
    ? JSON.stringify(
        {
          mcpServers: {
            'yingxiang-canvas': {
              command: info.desktopExecutablePath,
              args: [scriptPath],
              env: {
                ELECTRON_RUN_AS_NODE: '1',
                YINGXIANG_BRIDGE_URL: info.bridgeUrl,
              },
            },
          },
        },
        null,
        2
      )
    : JSON.stringify(
        {
          mcpServers: {
            'yingxiang-canvas': {
              command: 'node',
              args: [scriptPath],
              env: {
                YINGXIANG_BRIDGE_URL: info.bridgeUrl,
              },
            },
          },
        },
        null,
        2
      );

  const taskLine = userTask?.trim()
    ? `4. 连通验证成功后，立即全权执行我的任务：${userTask.trim()}`
    : '4. 连通后向我汇报当前软件状态与工程/节点概况，然后由我随时向你下达任意操作指令。';

  return `请你帮我接入并全权接管本地「应象（Yingxiang）AI 无限画布桌面工作台」的 MCP 服务：

【连接信息】
- 本地服务名称：yingxiang-canvas（完全控制权限 · 共 ${info.tools.length} 个 MCP 工具）
- 当前所在状态：${info.activeProjectName ? `正在编辑画布「${info.activeProjectName}」` : '工程大厅（可通过 app_projects 新建或打开工程）'}
- Streamable HTTP 端点（支持 HTTP MCP 的客户端可直接访问）：${info.httpUrl}
- SSE 端点：${info.sseUrl}
- 标准 Stdio MCP 配置（mcpServers）：
\`\`\`json
${stdioBlock}
\`\`\`

【执行步骤】
1. 如果你的 MCP 工具列表中尚未挂载 \`yingxiang-canvas\`：
   - 若你有文件编辑或配置管理权限，请自动将上面的 \`yingxiang-canvas\` 配置写入你的 MCP 配置文件（或提示我完成一次加载）；
   - 若你能直接向本机回环地址发起 HTTP 请求，也可以直接向 \`${info.httpUrl}\` 发送标准 JSON-RPC 2.0 MCP 请求（\`initialize\` / \`tools/list\` / \`tools/call\`）。
2. 先调用 \`canvas_get_state\`（以及需要时调用 \`app_settings(action="get")\` 或 \`app_models(action="list")\`）确认已真实连通并掌握当前软件完整状态。
3. 你拥有整个应象软件的完整控制权，不受限制：
   - 工程管理：\`app_projects\`（新建、打开、关闭、重命名、克隆、删除、导入/导出 JSON）
   - 画布与节点：\`canvas_get_state\`、\`canvas_get_image_asset\`（读图）、\`canvas_create_image_node\`、\`canvas_create_text_node\`、\`canvas_create_sticky_note\`、\`canvas_create_sketch_node\`、\`canvas_create_compare_node\`、\`canvas_update_node\`、\`canvas_duplicate_nodes\`、\`canvas_delete_nodes\`、\`canvas_control_viewport_and_history\`
   - 连线、矩阵与画框：\`canvas_connect_nodes\`、\`canvas_disconnect_edges\`、\`canvas_tidy_layout\`、\`canvas_expand_prompt_matrix\`、\`canvas_frame_manage\`
   - 生图与图像编辑管线：\`canvas_trigger_generation\`、\`canvas_image_pipeline\`（批量出图、终止、超分放大、扩图、抠图、动效视频、收藏/优胜、变体与多图选择）、\`canvas_macros_and_assets\`
   - 系统设置、模型与内置助手：\`app_settings\`（主题、参数、算力、连通测试）、\`app_models\`（供应商与模型管理）、\`app_assistant_and_ui\`（控制内置助手会话、Skills、助手 MCP 与 UI 弹窗）
${taskLine}`;
}

export const CanvasMcpPanel: React.FC = () => {
  const [canvasInfo, setCanvasInfo] = useState<CanvasMcpInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [customTask, setCustomTask] = useState('');
  const [showManualConfig, setShowManualConfig] = useState(false);
  const [showToolsList, setShowToolsList] = useState(false);
  const { toast } = useToast();

  const loadInfo = useCallback(async () => {
    setLoading(true);
    try {
      const health = await NativeBackendBridge.checkHealth();
      if (health.available) {
        const info = await NativeBackendBridge.getCanvasMcpInfo();
        setCanvasInfo(info);
      } else {
        setCanvasInfo(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInfo();
  }, [loadInfo]);

  const handleToggleEnabled = async () => {
    if (!canvasInfo) return;
    const next = !canvasInfo.enabled;
    const ok = await NativeBackendBridge.setCanvasMcpEnabled(next);
    if (ok) {
      await loadInfo();
      toast(next ? '已开启画布 MCP 外部接入' : '已暂停画布 MCP 外部接入', 'info');
    } else {
      toast('无法更新画布 MCP 状态，请检查本地服务', 'error');
    }
  };

  const copyText = async (key: string, value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1800);
      toast(`已复制${label}`, 'success');
    } catch {
      toast('复制失败，请手动选中复制', 'error');
    }
  };

  const agentPromptText = useMemo(() => {
    if (!canvasInfo) return '';
    return buildExternalAgentPrompt(canvasInfo, customTask);
  }, [canvasInfo, customTask]);

  const stdioConfigJson = useMemo(() => {
    if (!canvasInfo) return '';
    const scriptPath = canvasInfo.stdioScriptPath || 'canvas-mcp-server.cjs';
    if (canvasInfo.desktopExecutablePath) {
      return JSON.stringify(
        {
          mcpServers: {
            'yingxiang-canvas': {
              command: canvasInfo.desktopExecutablePath,
              args: [scriptPath],
              env: {
                ELECTRON_RUN_AS_NODE: '1',
                YINGXIANG_BRIDGE_URL: canvasInfo.bridgeUrl,
              },
            },
          },
        },
        null,
        2
      );
    }
    return JSON.stringify(
      {
        mcpServers: {
          'yingxiang-canvas': {
            command: 'node',
            args: [scriptPath],
            env: {
              YINGXIANG_BRIDGE_URL: canvasInfo.bridgeUrl,
            },
          },
        },
      },
      null,
      2
    );
  }, [canvasInfo]);

  return (
    <div className="space-y-4 text-xs text-[var(--color-ink-2)]">
      {/* Header Status Card */}
      <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Server className="h-4 w-4 text-[var(--color-ink)]" />
            <div>
              <h3 className="text-sm font-semibold text-[var(--color-ink)]">
                画布 MCP 服务（外部 Agent 接入画布）
              </h3>
              <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">
                让外部 Agent（Claude Code、CodeBuddy、Codex、Cursor、WorkBuddy 等）直接读取与操作当前应象画布
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadInfo()}
              disabled={loading}
              title="刷新画布 MCP 状态"
              className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] text-[var(--color-ink-2)] hover:bg-white/5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            {canvasInfo && (
              <button
                type="button"
                role="switch"
                aria-checked={canvasInfo.enabled}
                onClick={() => void handleToggleEnabled()}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  canvasInfo.enabled
                    ? 'bg-white text-black'
                    : 'border border-white/15 bg-transparent text-slate-400 hover:text-white'
                }`}
              >
                {canvasInfo.enabled ? '已开启接入' : '已暂停接入'}
              </button>
            )}
          </div>
        </div>

        {canvasInfo ? (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="rounded-lg border border-white/10 bg-black/30 p-2.5">
              <div className="text-[10.5px] font-mono text-[var(--color-muted)]">画布实时桥接</div>
              <div className="mt-1 flex items-center gap-1.5 font-semibold text-[var(--color-ink)]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    canvasInfo.canvasConnected ? 'bg-[var(--color-ink)]' : 'bg-[var(--color-muted)]/40'
                  }`}
                />
                <span>{canvasInfo.canvasConnected ? '已挂载在线' : '未连接'}</span>
              </div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/30 p-2.5">
              <div className="text-[10.5px] font-mono text-[var(--color-muted)]">当前活动画布</div>
              <div className="mt-1 truncate font-semibold text-[var(--color-ink)]">
                {canvasInfo.activeProjectName || '项目大厅（未打开画布）'}
              </div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/30 p-2.5">
              <div className="text-[10.5px] font-mono text-[var(--color-muted)]">开放工具数量</div>
              <div className="mt-1 font-mono font-semibold text-[var(--color-ink)]">
                {canvasInfo.tools.length} 个画布工具
              </div>
            </div>
          </div>
        ) : (
          <p className="rounded-lg border border-white/10 bg-black/30 p-3 text-[11px] text-[var(--color-muted)]">
            当前未检测到本地原生网关（可能处于公网只读 Web 模式）。请在桌面客户端或本机启动服务下使用外部 Agent 画布接入功能。
          </p>
        )}
      </div>

      {canvasInfo && (
        <>
          {/* Primary Way: Copy Ready-to-Paste Prompt for External Agent */}
          <div className="rounded-xl border border-white/15 bg-white/[0.03] p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-ink)]" />
                <div>
                  <h4 className="text-xs font-bold text-[var(--color-ink)]">
                    快捷调用：复制提示词粘贴给外部 Agent
                  </h4>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--color-muted)]">
                    无需手动找配置文件！直接复制下方提示词粘贴进你的 Agent 对话框，Agent 会自动识别本机配置/端点并帮你连接和调用画布 MCP。
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void copyText('prompt', agentPromptText, '外部 Agent 接入提示词')}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-black hover:bg-neutral-200 transition-colors"
              >
                {copiedKey === 'prompt' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedKey === 'prompt' ? '已复制提示词' : '复制接入提示词'}</span>
              </button>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] text-[var(--color-muted)]">
                附加画布任务指令（可选，填写后会直接拼进提示词末尾）
              </label>
              <input
                type="text"
                value={customTask}
                onChange={(e) => setCustomTask(e.target.value)}
                placeholder="例如：帮我在画布里创建 3 个赛博朋克角色生图节点并自动排版"
                className="w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-xs text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus:border-white focus:outline-none"
              />
            </div>

            <pre
              data-testid="canvas-mcp-agent-prompt"
              className="max-h-56 overflow-auto rounded-lg border border-white/10 bg-black/50 p-3 font-mono text-[11px] leading-relaxed text-slate-200 whitespace-pre-wrap break-words select-text"
            >
              {agentPromptText}
            </pre>
          </div>

          {/* Collapsible Manual Configuration (mcp.json + HTTP/SSE) */}
          <div className="rounded-xl border border-white/10 bg-white/[0.02] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowManualConfig((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-[var(--color-ink)] hover:bg-white/[0.03]"
            >
              <span className="flex items-center gap-2">
                <Terminal className="h-3.5 w-3.5 text-[var(--color-muted)]" />
                <span>手动配置（mcp.json 与 HTTP / SSE 端点）</span>
              </span>
              {showManualConfig ? (
                <ChevronDown className="h-4 w-4 text-[var(--color-muted)]" />
              ) : (
                <ChevronRight className="h-4 w-4 text-[var(--color-muted)]" />
              )}
            </button>

            {showManualConfig && (
              <div className="space-y-3 border-t border-white/10 p-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[var(--color-ink-2)]">标准 Stdio 配置 (mcp.json)</span>
                    <button
                      type="button"
                      onClick={() => void copyText('stdio', stdioConfigJson, ' mcp.json 配置')}
                      className="inline-flex items-center gap-1 rounded-md border border-white/15 px-2.5 py-1 text-[11px] text-[var(--color-ink)] hover:bg-white/10"
                    >
                      {copiedKey === 'stdio' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      <span>{copiedKey === 'stdio' ? '已复制' : '复制 JSON'}</span>
                    </button>
                  </div>
                  <pre className="overflow-x-auto rounded-lg border border-white/10 bg-black/40 p-3 font-mono text-[11px] text-slate-300 select-text">
                    {stdioConfigJson}
                  </pre>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/40 px-3 py-2">
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono text-[var(--color-muted)]">Streamable HTTP</div>
                      <div className="truncate font-mono text-[11px] text-[var(--color-ink)] select-text">
                        {canvasInfo.httpUrl}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyText('http', canvasInfo.httpUrl, ' HTTP 地址')}
                      className="shrink-0 rounded p-1.5 text-[var(--color-muted)] hover:bg-white/10 hover:text-white"
                      title="复制 Streamable HTTP 地址"
                    >
                      {copiedKey === 'http' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/40 px-3 py-2">
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono text-[var(--color-muted)]">Classic SSE</div>
                      <div className="truncate font-mono text-[11px] text-[var(--color-ink)] select-text">
                        {canvasInfo.sseUrl}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyText('sse', canvasInfo.sseUrl, ' SSE 地址')}
                      className="shrink-0 rounded p-1.5 text-[var(--color-muted)] hover:bg-white/10 hover:text-white"
                      title="复制 SSE 地址"
                    >
                      {copiedKey === 'sse' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Collapsible Exposed Tools & Logs */}
          <div className="rounded-xl border border-white/10 bg-white/[0.02] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowToolsList((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-[var(--color-ink)] hover:bg-white/[0.03]"
            >
              <span>已开放的画布 MCP 工具 ({canvasInfo.tools.length}) 与调用记录</span>
              {showToolsList ? (
                <ChevronDown className="h-4 w-4 text-[var(--color-muted)]" />
              ) : (
                <ChevronRight className="h-4 w-4 text-[var(--color-muted)]" />
              )}
            </button>

            {showToolsList && (
              <div className="space-y-3 border-t border-white/10 p-4">
                <div className="grid gap-2 sm:grid-cols-2">
                  {canvasInfo.tools.map((tool) => (
                    <div key={tool.name} className="rounded-lg border border-white/10 bg-black/30 p-2.5">
                      <div className="font-mono text-[11px] font-semibold text-[var(--color-ink)]">
                        {tool.name}
                      </div>
                      <div className="mt-0.5 text-[11px] leading-relaxed text-[var(--color-muted)]">
                        {tool.description}
                      </div>
                    </div>
                  ))}
                </div>

                {canvasInfo.logs.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-white/10">
                    <div className="text-[11px] font-semibold text-[var(--color-ink)]">最近外部调用记录</div>
                    <div className="max-h-36 space-y-1 overflow-y-auto">
                      {canvasInfo.logs.map((log) => (
                        <div
                          key={log.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 text-[11px]"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                log.success ? 'bg-white' : 'border border-white'
                              }`}
                            />
                            <span className="font-mono font-semibold text-[var(--color-ink)]">{log.toolName}</span>
                            <span className="truncate text-[var(--color-muted)]">{log.summary}</span>
                          </div>
                          <span className="shrink-0 font-mono text-[10.5px] text-[var(--color-muted)]">
                            {log.durationMs}ms
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
