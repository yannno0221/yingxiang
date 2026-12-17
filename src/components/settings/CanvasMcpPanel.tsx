import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  RefreshCw,
} from 'lucide-react';
import { NativeBackendBridge } from '../../services/nativeBackendBridge';
import { useToast } from '../common/Toast';

type CanvasMcpInfo = NonNullable<Awaited<ReturnType<typeof NativeBackendBridge.getCanvasMcpInfo>>>;
type ClientTabId = 'claude-code' | 'codex' | 'json' | 'other' | 'auto-prompt';

const TOOL_EXAMPLES: Record<string, string> = {
  canvas_list_projects: '列出应象里的所有画布工程',
  canvas_open_project: '打开名为“赛博演化树”的工程',
  canvas_get_state: '看看当前画布有哪些节点和状态？',
  canvas_get_image_asset: '查看节点 1 生成的图片效果如何',
  canvas_control_viewport_and_history: '撤销上一步并把连线切换为贝塞尔曲线',
  canvas_create_image_node: '建一个 16:9 的赛博雨夜生图节点并立即出图',
  canvas_create_text_node: '为这张图建一个反推提示词节点',
  canvas_create_sticky_note: '在画布上贴一张配色思路便签',
  canvas_create_sketch_node: '放一个浅底手绘草图板节点',
  canvas_create_compare_node: '把节点 A 和节点 B 做成对比节点',
  canvas_update_node: '把节点 2 的提示词改得更写实一些',
  canvas_duplicate_nodes: '克隆一份选中的节点',
  canvas_delete_nodes: '删掉画布里多余的草稿节点',
  canvas_connect_nodes: '把反推文本节点连到生图节点上',
  canvas_disconnect_edges: '断开这两个节点之间的连线',
  canvas_tidy_layout: '自动整理整个画布的排版',
  canvas_expand_prompt_matrix: '把当前矩阵节点展开并编组生成',
  canvas_frame_manage: '把这几个节点编成智能画框并网格排版',
  canvas_trigger_generation: '触发节点生成并等结果返回给我',
  canvas_image_pipeline: '将节点结果 2x 超分放大并标星收藏',
  canvas_macros_and_assets: '列出本地历史生成的图片文件',
  app_projects: '新建一个工程“新品海报”并打开',
  app_settings: '把应象界面切换为浅色主题并测下连通性',
  app_models: '列出所有生图供应商和可用模型',
  app_assistant_and_ui: '打开右侧智能助手并切换为浮窗模式',
};

export function buildStdioMcpJson(info: CanvasMcpInfo): string {
  const scriptPath = info.stdioScriptPath || 'canvas-mcp-server.cjs';
  if (info.desktopExecutablePath) {
    return JSON.stringify(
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
    );
  }
  return JSON.stringify(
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
}

export function buildHttpMcpJson(info: CanvasMcpInfo): string {
  return JSON.stringify(
    {
      mcpServers: {
        'yingxiang-canvas': {
          type: 'http',
          url: info.httpUrl,
        },
      },
    },
    null,
    2
  );
}

export function buildCodexToml(info: CanvasMcpInfo): string {
  return `[mcp_servers.yingxiang-canvas]\nurl = "${info.httpUrl}"`;
}

export function buildExternalAgentPrompt(info: CanvasMcpInfo, userTask?: string): string {
  const stdioBlock = buildStdioMcpJson(info);
  const taskLine = userTask?.trim()
    ? `4. 接入并连通后，立即帮我执行：${userTask.trim()}`
    : '4. 接入后先调用 `canvas_get_state` 向我汇报当前画布状态，然后等待我的下一步指令。';

  return `请你帮我把本地「应象（Yingxiang）无限画布」MCP 服务设为你的常驻 MCP 工具，以便随时全权操控应象软件：

【服务地址（Streamable HTTP，无需 Key）】
${info.httpUrl}

【按你的客户端类型自动安装】
- 如果你是 **Codex**（有终端或文件权限）：请运行 \`codex mcp add yingxiang-canvas --url "${info.httpUrl}"\`，或在 \`~/.codex/config.toml\` 中追加：
\`\`\`toml
${buildCodexToml(info)}
\`\`\`
- 如果你是 **Claude Code**：请运行 \`claude mcp add --transport http yingxiang-canvas "${info.httpUrl}"\`。
- 如果你使用 \`mcpServers\` JSON 配置（Cursor / CodeBuddy / Claude Desktop 等）：请将以下配置写入你的 MCP 配置文件（若不支持 HTTP，可改用下方的 Stdio 配置）：
\`\`\`json
${buildHttpMcpJson(info)}
\`\`\`
Stdio 备用配置：
\`\`\`json
${stdioBlock}
\`\`\`

【验收步骤】
1. 完成配置写入（若需要重启/新开会话才生效，请明确提醒我）。
2. 如当前环境已能访问 \`${info.httpUrl}\` 或已加载工具，请立即调用 \`canvas_get_state\` 核实连通性。
3. 本服务共提供 ${info.tools.length} 个全权接管工具（工程 \`app_projects\`、画布节点与看图、图像管线、画框矩阵、设置 \`app_settings\`、模型 \`app_models\`、内置助手 \`app_assistant_and_ui\`）。
${taskLine}`;
}

export function buildVerifyPrompt(userTask?: string): string {
  if (userTask?.trim()) {
    return `请调用 yingxiang-canvas 的 canvas_get_state 确认连接，然后帮我执行：${userTask.trim()}`;
  }
  return '请调用 canvas_get_state，看看我当前应象画布里有什么工程和节点（若在大厅请先列出工程）。';
}

export const CanvasMcpPanel: React.FC = () => {
  const [canvasInfo, setCanvasInfo] = useState<CanvasMcpInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [clientTab, setClientTab] = useState<ClientTabId>('claude-code');
  const [jsonMode, setJsonMode] = useState<'http' | 'stdio'>('http');
  const [customTask, setCustomTask] = useState('');
  const [showToolsTable, setShowToolsTable] = useState(false);
  const [showTroubleshoot, setShowTroubleshoot] = useState(false);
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
      toast(next ? '已开启画布 MCP 接入' : '已暂停画布 MCP 接入', 'info');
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

  const claudeCommand = useMemo(
    () => (canvasInfo ? `claude mcp add --transport http yingxiang-canvas "${canvasInfo.httpUrl}"` : ''),
    [canvasInfo]
  );
  const codexCommand = useMemo(
    () => (canvasInfo ? `codex mcp add yingxiang-canvas --url "${canvasInfo.httpUrl}"` : ''),
    [canvasInfo]
  );
  const codexToml = useMemo(() => (canvasInfo ? buildCodexToml(canvasInfo) : ''), [canvasInfo]);
  const httpJson = useMemo(() => (canvasInfo ? buildHttpMcpJson(canvasInfo) : ''), [canvasInfo]);
  const stdioJson = useMemo(() => (canvasInfo ? buildStdioMcpJson(canvasInfo) : ''), [canvasInfo]);
  const autoPrompt = useMemo(
    () => (canvasInfo ? buildExternalAgentPrompt(canvasInfo, customTask) : ''),
    [canvasInfo, customTask]
  );
  const verifyPrompt = useMemo(() => buildVerifyPrompt(customTask), [customTask]);

  return (
    <div className="space-y-4 text-xs text-[var(--color-ink-2)]">
      {/* Top Banner */}
      <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-wider text-[var(--color-muted)]">
            <span>MCP · 全权接管</span>
            <span>·</span>
            <span>{canvasInfo ? `${canvasInfo.tools.length} 个工具` : '离线'}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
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

        <div className="space-y-1">
          <h3
            data-testid="canvas-mcp-headline"
            className="text-sm font-bold text-[var(--color-ink)] whitespace-nowrap truncate"
            title={`画布 MCP 服务：填一个地址，外部 Agent 多出 ${canvasInfo?.tools.length || 25} 个全权工具`}
          >
            画布 MCP 服务：填一个地址，外部 Agent 多出 {canvasInfo?.tools.length || 25} 个全权工具
          </h3>
          <p className="text-[11px] leading-relaxed text-[var(--color-muted)]">
            标准 Streamable HTTP 与本地 Stdio，无需登录也不用 API Key。接入后即可成为外部 Agent 的常驻工具，随时读写工程、创作生图、操控设置与内置助手。
          </p>
        </div>

        {canvasInfo ? (
          <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-black/30 px-2.5 py-1 text-[var(--color-ink)]">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  canvasInfo.canvasConnected ? 'bg-white' : 'bg-[var(--color-muted)]/40'
                }`}
              />
              <span>{canvasInfo.canvasConnected ? '画布桥接在线' : '画布未挂载'}</span>
            </span>
            <span className="rounded-full border border-white/10 bg-black/30 px-2.5 py-1 text-[var(--color-ink-2)]">
              当前：{canvasInfo.activeProjectName || '工程大厅'}
            </span>
            <span className="rounded-full border border-white/10 bg-black/30 px-2.5 py-1 text-[var(--color-muted)]">
              无需 Key · 仅本机回环
            </span>
          </div>
        ) : (
          <p className="rounded-lg border border-white/10 bg-black/30 p-3 text-[11px] text-[var(--color-muted)]">
            当前未检测到本地原生网关（可能处于公网只读 Web 模式）。请在桌面客户端或本机启动服务下使用外部 Agent 接入。
          </p>
        )}
      </div>

      {canvasInfo && (
        <>
          {/* 3-Step Timeline */}
          <ol className="space-y-4">
            {/* Step 1: Copy Service URL */}
            <li className="rounded-xl border border-white/10 bg-white/[0.02] p-4 space-y-2.5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white font-mono text-[11px] font-bold text-black">
                  1
                </span>
                <h4 className="text-xs font-bold text-[var(--color-ink)]">复制服务地址</h4>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/45 px-3 py-2">
                <code
                  data-testid="canvas-mcp-http-url"
                  className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-[var(--color-ink)] select-text"
                >
                  {canvasInfo.httpUrl}
                </code>
                <button
                  type="button"
                  onClick={() => void copyText('http-url', canvasInfo.httpUrl, '服务地址')}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-black hover:bg-neutral-200"
                >
                  {copiedKey === 'http-url' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedKey === 'http-url' ? '已复制' : '复制'}</span>
                </button>
              </div>
              <p className="text-[11px] text-[var(--color-muted)]">
                标准 Streamable HTTP 地址（旧版 SSE 客户端备用地址：<span className="font-mono select-text">{canvasInfo.sseUrl}</span>）。
              </p>
            </li>

            {/* Step 2: Add to your client */}
            <li className="rounded-xl border border-white/10 bg-white/[0.02] p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white font-mono text-[11px] font-bold text-black">
                  2
                </span>
                <h4 className="text-xs font-bold text-[var(--color-ink)]">加到你的客户端（成为常驻工具）</h4>
              </div>

              <div role="tablist" aria-label="客户端接入方式" className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'claude-code', label: 'Claude Code' },
                    { id: 'codex', label: 'Codex' },
                    { id: 'json', label: 'JSON 配置' },
                    { id: 'other', label: 'WorkBuddy / 其他客户端' },
                    { id: 'auto-prompt', label: '自动安装提示词' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={clientTab === tab.id}
                    onClick={() => setClientTab(tab.id)}
                    className={`studio-seg-option rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                      clientTab === tab.id ? 'is-selected' : 'text-[var(--color-muted)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {clientTab === 'claude-code' && (
                <div className="rounded-lg border border-white/10 bg-black/45 overflow-hidden">
                  <div className="flex items-center justify-between border-b border-white/10 px-3 py-1.5 text-[10.5px] font-mono text-[var(--color-muted)]">
                    <span>bash · 在终端运行一次即可常驻</span>
                    <button
                      type="button"
                      onClick={() => void copyText('claude-cmd', claudeCommand, ' Claude Code 命令')}
                      className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-[var(--color-ink)] hover:bg-white/10"
                    >
                      {copiedKey === 'claude-cmd' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      <span>{copiedKey === 'claude-cmd' ? '已复制' : '复制'}</span>
                    </button>
                  </div>
                  <pre className="overflow-x-auto p-3 font-mono text-[11px] text-slate-200 select-text">
                    {claudeCommand}
                  </pre>
                </div>
              )}

              {clientTab === 'codex' && (
                <div className="space-y-2.5">
                  <div className="rounded-lg border border-white/10 bg-black/45 overflow-hidden">
                    <div className="flex items-center justify-between border-b border-white/10 px-3 py-1.5 text-[10.5px] font-mono text-[var(--color-muted)]">
                      <span>bash · 命令行一键添加到 Codex MCP 列表</span>
                      <button
                        type="button"
                        onClick={() => void copyText('codex-cmd', codexCommand, ' Codex 命令')}
                        className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-[var(--color-ink)] hover:bg-white/10"
                      >
                        {copiedKey === 'codex-cmd' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        <span>{copiedKey === 'codex-cmd' ? '已复制' : '复制'}</span>
                      </button>
                    </div>
                    <pre className="overflow-x-auto p-3 font-mono text-[11px] text-slate-200 select-text">
                      {codexCommand}
                    </pre>
                  </div>

                  <div className="rounded-lg border border-white/10 bg-black/45 overflow-hidden">
                    <div className="flex items-center justify-between border-b border-white/10 px-3 py-1.5 text-[10.5px] font-mono text-[var(--color-muted)]">
                      <span>或手动写入 ~/.codex/config.toml</span>
                      <button
                        type="button"
                        onClick={() => void copyText('codex-toml', codexToml, ' Codex TOML')}
                        className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-[var(--color-ink)] hover:bg-white/10"
                      >
                        {copiedKey === 'codex-toml' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        <span>{copiedKey === 'codex-toml' ? '已复制' : '复制 TOML'}</span>
                      </button>
                    </div>
                    <pre className="overflow-x-auto p-3 font-mono text-[11px] text-slate-200 select-text">
                      {codexToml}
                    </pre>
                  </div>
                </div>
              )}

              {clientTab === 'json' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[var(--color-muted)]">
                      Cursor、CodeBuddy、Cherry Studio、Claude Desktop 等用 JSON 配置的客户端
                    </span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => setJsonMode('http')}
                        className={`studio-seg-option rounded px-2 py-1 text-[10.5px] font-mono ${
                          jsonMode === 'http' ? 'is-selected' : 'text-[var(--color-muted)]'
                        }`}
                      >
                        HTTP (推荐)
                      </button>
                      <button
                        type="button"
                        onClick={() => setJsonMode('stdio')}
                        className={`studio-seg-option rounded px-2 py-1 text-[10.5px] font-mono ${
                          jsonMode === 'stdio' ? 'is-selected' : 'text-[var(--color-muted)]'
                        }`}
                      >
                        Stdio 备用
                      </button>
                    </div>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-black/45 overflow-hidden">
                    <div className="flex items-center justify-between border-b border-white/10 px-3 py-1.5 text-[10.5px] font-mono text-[var(--color-muted)]">
                      <span>{jsonMode === 'http' ? 'mcp.json · Streamable HTTP' : 'mcp.json · 本地 Stdio'}</span>
                      <button
                        type="button"
                        onClick={() =>
                          void copyText(
                            `json-${jsonMode}`,
                            jsonMode === 'http' ? httpJson : stdioJson,
                            ' JSON 配置'
                          )
                        }
                        className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-[var(--color-ink)] hover:bg-white/10"
                      >
                        {copiedKey === `json-${jsonMode}` ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        <span>{copiedKey === `json-${jsonMode}` ? '已复制' : '复制'}</span>
                      </button>
                    </div>
                    <pre className="overflow-x-auto p-3 font-mono text-[11px] text-slate-200 select-text">
                      {jsonMode === 'http' ? httpJson : stdioJson}
                    </pre>
                  </div>
                </div>
              )}

              {clientTab === 'other' && (
                <div className="rounded-lg border border-white/10 bg-black/45 p-3 space-y-2 text-[11.5px] leading-relaxed text-[var(--color-ink-2)]">
                  <p>
                    在 WorkBuddy 连接器、Cherry Studio 等客户端的 <strong>MCP / 连接器设置</strong> 里新建一项：
                  </p>
                  <ul className="list-disc pl-4 space-y-1 text-[11px] text-[var(--color-muted)]">
                    <li>名称填：<code className="text-[var(--color-ink)]">yingxiang-canvas</code></li>
                    <li>类型选：<strong>Streamable HTTP</strong>（若客户端仅支持旧版 SSE，则选 SSE 并填 <code className="text-[var(--color-ink)]">{canvasInfo.sseUrl}</code>）</li>
                    <li>地址填：<code className="text-[var(--color-ink)]">{canvasInfo.httpUrl}</code></li>
                    <li>认证方式选：<strong>无</strong>，不要填 API Key 或 Token</li>
                  </ul>
                  <p className="text-[11px] text-[var(--color-muted)]">
                    只支持本地命令（Stdio）的客户端，请切换到上方「JSON 配置」→「Stdio 备用」复制命令与环境变量。
                  </p>
                </div>
              )}

              {clientTab === 'auto-prompt' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[var(--color-muted)]">
                      适合直接发给拥有终端或配置文件写入权限的 Agent，让它自己把配置写入对应客户端成为常驻工具
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyText('auto-prompt', autoPrompt, '自动安装提示词')}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-black hover:bg-neutral-200"
                    >
                      {copiedKey === 'auto-prompt' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      <span>{copiedKey === 'auto-prompt' ? '已复制' : '复制提示词'}</span>
                    </button>
                  </div>
                  <pre
                    data-testid="canvas-mcp-agent-prompt"
                    className="max-h-52 overflow-auto rounded-lg border border-white/10 bg-black/50 p-3 font-mono text-[11px] leading-relaxed text-slate-200 whitespace-pre-wrap break-words select-text"
                  >
                    {autoPrompt}
                  </pre>
                </div>
              )}
            </li>

            {/* Step 3: Let Agent Call Once */}
            <li className="rounded-xl border border-white/10 bg-white/[0.02] p-4 space-y-2.5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white font-mono text-[11px] font-bold text-black">
                  3
                </span>
                <h4 className="text-xs font-bold text-[var(--color-ink)]">让 Agent 调一次（验证常驻连接）</h4>
              </div>

              <input
                type="text"
                value={customTask}
                onChange={(e) => setCustomTask(e.target.value)}
                placeholder="可选：填写你想直接下达的画布任务（留空则为通用连通验证）"
                className="w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-xs text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus:border-white focus:outline-none"
              />

              <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/45 px-3 py-2.5">
                <p
                  data-testid="canvas-mcp-verify-prompt"
                  className="min-w-0 flex-1 text-[11.5px] leading-relaxed text-[var(--color-ink)] select-text"
                >
                  {verifyPrompt}
                </p>
                <button
                  type="button"
                  onClick={() => void copyText('verify-prompt', verifyPrompt, '验证提示词')}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-black hover:bg-neutral-200"
                >
                  {copiedKey === 'verify-prompt' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedKey === 'verify-prompt' ? '已复制' : '复制'}</span>
                </button>
              </div>
              <p className="text-[11px] text-[var(--color-muted)]">
                客户端显示调用了 <code className="text-[var(--color-ink-2)]">canvas_get_state</code> 并准确说出你当前的工程或节点，就是常驻连接成功了。
              </p>
            </li>
          </ol>

          {/* Tools Reference Table */}
          <div className="rounded-xl border border-white/10 bg-white/[0.02] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowToolsTable((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-[var(--color-ink)] hover:bg-white/[0.03]"
            >
              <span>{canvasInfo.tools.length} 个全权接管工具对照表 &amp; 最近调用记录</span>
              {showToolsTable ? (
                <ChevronDown className="h-4 w-4 text-[var(--color-muted)]" />
              ) : (
                <ChevronRight className="h-4 w-4 text-[var(--color-muted)]" />
              )}
            </button>

            {showToolsTable && (
              <div className="border-t border-white/10 p-4 space-y-4">
                <div className="overflow-x-auto rounded-lg border border-white/10">
                  <table className="w-full text-left text-[11px]">
                    <thead className="border-b border-white/10 bg-black/40 text-[var(--color-muted)]">
                      <tr>
                        <th className="px-3 py-2 font-semibold">工具</th>
                        <th className="px-3 py-2 font-semibold">能做什么</th>
                        <th className="px-3 py-2 font-semibold">可以这样问</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {canvasInfo.tools.map((tool) => (
                        <tr key={tool.name} className="hover:bg-white/[0.02]">
                          <td className="px-3 py-2 align-top font-mono font-semibold text-[var(--color-ink)] whitespace-nowrap">
                            {tool.name}
                          </td>
                          <td className="px-3 py-2 align-top text-[var(--color-muted)]">{tool.description}</td>
                          <td className="px-3 py-2 align-top text-[var(--color-ink-2)] whitespace-nowrap">
                            {TOOL_EXAMPLES[tool.name] || '请按需调用此工具'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {canvasInfo.logs.length > 0 && (
                  <div className="space-y-1.5">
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

          {/* Troubleshooting Accordion */}
          <div className="rounded-xl border border-white/10 bg-white/[0.02] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowTroubleshoot((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-[var(--color-ink)] hover:bg-white/[0.03]"
            >
              <span>连不上或列表里看不到怎么办？</span>
              {showTroubleshoot ? (
                <ChevronDown className="h-4 w-4 text-[var(--color-muted)]" />
              ) : (
                <ChevronRight className="h-4 w-4 text-[var(--color-muted)]" />
              )}
            </button>
            {showTroubleshoot && (
              <ul className="border-t border-white/10 px-4 py-3 space-y-1.5 text-[11px] leading-relaxed text-[var(--color-muted)] list-disc pl-8">
                <li>确认应象桌面客户端处于运行状态，且上方显示「画布桥接在线」与「已开启接入」。</li>
                <li>用命令行或配置文件添加后，大多数客户端（如 Codex / Claude Code / Cursor）需要<strong>新开会话或重启一次</strong>才会在工具列表加载常驻工具。</li>
                <li>如果客户端弹窗要求 OAuth 或 API Key，请选择“无”或留空；本地 MCP 不需要任何密钥。</li>
                <li>如果默认 17351 端口被占用，应象会自动切换空闲端口并刷新此页面第 1 步中的地址，重新复制即可。</li>
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
};
