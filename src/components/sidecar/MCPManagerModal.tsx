import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  FileCode,
  Globe,
  Pencil,
  Plug,
  Plus,
  RefreshCw,
  Server,
  Terminal,
  Trash2,
  Unplug,
  Wrench,
  X,
} from 'lucide-react';
import { MCPServerConfig, MCPToolInfo } from '../../types';
import { MCPHostManager } from '../../services/mcpHost';
import { NativeBackendBridge } from '../../services/nativeBackendBridge';
import { db } from '../../db';
import { useToast } from '../common/Toast';
import { useAgentStore } from '../../store/agentStore';

type CanvasMcpInfo = NonNullable<Awaited<ReturnType<typeof NativeBackendBridge.getCanvasMcpInfo>>>;

const EMPTY_FORM = {
  id: '',
  name: '',
  type: 'stdio' as 'stdio' | 'http' | 'sse',
  endpoint: '',
  argsStr: '',
  extraJson: '',
};

function parseKeyValueJson(raw: string): Record<string, string> | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const parsed = JSON.parse(trimmed);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('JSON 必须为键值对对象，例如 {"KEY": "VALUE"}');
  }
  return Object.fromEntries(
    Object.entries(parsed).map(([k, v]) => [String(k).trim(), String(v ?? '')]).filter(([k]) => Boolean(k))
  );
}

export const MCPManagerModal: React.FC = () => {
  const isOpen = useAgentStore((s) => s.isMcpModalOpen);
  const activeTab = useAgentStore((s) => s.mcpModalTab);
  const openMcpModal = useAgentStore((s) => s.openMcpModal);
  const closeMcpModal = useAgentStore((s) => s.closeMcpModal);

  const [servers, setServers] = useState<MCPServerConfig[]>([]);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [isSyncingAll, setIsSyncingAll] = useState(false);
  const [expandedToolsIds, setExpandedToolsIds] = useState<Record<string, boolean>>({});

  // Add/Edit Form
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  // Batch JSON import
  const [showJsonImport, setShowJsonImport] = useState(false);
  const [jsonText, setJsonText] = useState('');

  // External Agent -> Canvas MCP info
  const [canvasInfo, setCanvasInfo] = useState<CanvasMcpInfo | null>(null);
  const [loadingCanvasInfo, setLoadingCanvasInfo] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [nativeAvailable, setNativeAvailable] = useState<boolean>(true);

  const { toast } = useToast();

  const loadServers = async () => {
    const [list, running] = await Promise.all([
      MCPHostManager.listServers(),
      NativeBackendBridge.getMcpStatus(),
    ]);
    const runningMap = new Map(running.map((item) => [item.id, item]));
    const synced = list.map((srv) => {
      const live = runningMap.get(srv.id);
      if (live) {
        return {
          ...srv,
          status: 'connected' as const,
          tools: live.toolDefinitions || srv.tools,
        };
      }
      return srv.status === 'connected' ? { ...srv, status: 'disconnected' as const } : srv;
    });
    setServers(synced);
  };

  const loadCanvasInfo = async () => {
    setLoadingCanvasInfo(true);
    try {
      const health = await NativeBackendBridge.checkHealth();
      setNativeAvailable(health.available);
      if (health.available) {
        const info = await NativeBackendBridge.getCanvasMcpInfo();
        setCanvasInfo(info);
      } else {
        setCanvasInfo(null);
      }
    } finally {
      setLoadingCanvasInfo(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    void loadServers();
    void loadCanvasInfo();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showForm) setShowForm(false);
        else if (showJsonImport) setShowJsonImport(false);
        else closeMcpModal();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, showForm, showJsonImport, closeMcpModal]);

  if (!isOpen) return null;

  const handleTestConnection = async (server: MCPServerConfig) => {
    setTestingId(server.id);
    const result = await MCPHostManager.testConnection(server);
    setTestingId(null);

    const updated: MCPServerConfig = {
      ...server,
      status: result.success ? 'connected' : 'error',
      lastPing: Date.now(),
      lastError: result.success ? undefined : result.message,
      tools: result.success ? (result.tools || []) : server.tools,
    };
    await db.mcpServers.put(updated);
    setServers((prev) => prev.map((s) => (s.id === server.id ? updated : s)));
    if (result.success && (result.tools?.length || 0) > 0) {
      setExpandedToolsIds((prev) => ({ ...prev, [server.id]: true }));
    }
    toast(result.message, result.success ? 'success' : 'error');
  };

  const handleDisconnect = async (server: MCPServerConfig) => {
    const res = await MCPHostManager.disconnectServer(server);
    setServers((prev) =>
      prev.map((s) => (s.id === server.id ? { ...s, status: 'disconnected', lastError: undefined } : s))
    );
    toast(res.message, 'info');
  };

  const handleToggleEnabled = async (server: MCPServerConfig) => {
    const nextEnabled = !server.enabled;
    const updated: MCPServerConfig = { ...server, enabled: nextEnabled };
    await db.mcpServers.put(updated);
    setServers((prev) => prev.map((s) => (s.id === server.id ? updated : s)));
    if (!nextEnabled && server.status === 'connected') {
      await MCPHostManager.disconnectServer(updated);
      setServers((prev) => prev.map((s) => (s.id === server.id ? { ...s, status: 'disconnected' } : s)));
    }
  };

  const handleDelete = async (server: MCPServerConfig) => {
    if (server.status === 'connected') {
      await NativeBackendBridge.disconnectMcp(server.id).catch(() => {});
    }
    await db.mcpServers.delete(server.id);
    setServers((prev) => prev.filter((s) => s.id !== server.id));
    toast(`已移除 MCP 服务「${server.name}」`, 'info');
  };

  const openCreateForm = () => {
    setForm(EMPTY_FORM);
    setShowForm(true);
  };

  const openEditForm = (server: MCPServerConfig) => {
    const extraObj = server.type === 'stdio' ? server.env : server.headers;
    setForm({
      id: server.id,
      name: server.name,
      type: server.type,
      endpoint: server.endpoint,
      argsStr: (server.args || []).join(' '),
      extraJson: extraObj && Object.keys(extraObj).length > 0 ? JSON.stringify(extraObj, null, 2) : '',
    });
    setShowForm(true);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.endpoint.trim()) {
      toast('请填写服务名称与启动命令/端点 URL', 'error');
      return;
    }

    let extraMap: Record<string, string> | undefined;
    try {
      extraMap = parseKeyValueJson(form.extraJson);
    } catch (err: any) {
      toast(err.message || 'JSON 格式不正确', 'error');
      return;
    }

    const existing = form.id ? servers.find((s) => s.id === form.id) : undefined;
    const serverConfig: MCPServerConfig = {
      id: existing?.id || `mcp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: form.name.trim(),
      type: form.type,
      endpoint: form.endpoint.trim(),
      args: form.type === 'stdio' && form.argsStr.trim() ? form.argsStr.trim().split(/\s+/) : [],
      ...(form.type === 'stdio' && extraMap ? { env: extraMap } : {}),
      ...(form.type !== 'stdio' && extraMap ? { headers: extraMap } : {}),
      enabled: existing ? existing.enabled : true,
      status: 'disconnected',
      tools: existing?.tools,
    };

    if (existing?.status === 'connected') {
      await NativeBackendBridge.disconnectMcp(existing.id).catch(() => {});
    }

    await db.mcpServers.put(serverConfig);
    setServers((prev) =>
      existing ? prev.map((s) => (s.id === existing.id ? serverConfig : s)) : [...prev, serverConfig]
    );
    setShowForm(false);
    setForm(EMPTY_FORM);
    toast(existing ? '已更新 MCP 服务配置' : '已添加 MCP 服务，正在自动测试握手…', 'success');
    if (serverConfig.enabled) {
      void handleTestConnection(serverConfig);
    }
  };

  const handleJsonImportSubmit = async () => {
    try {
      const parsed = MCPHostManager.parseMCPConfigJson(jsonText);
      const added: MCPServerConfig[] = [];
      for (const item of parsed) {
        const record: MCPServerConfig = {
          ...item,
          id: `mcp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        };
        await db.mcpServers.add(record);
        added.push(record);
      }
      await loadServers();
      setShowJsonImport(false);
      setJsonText('');
      toast(`已导入 ${added.length} 个 MCP 服务`, 'success');
    } catch (e: any) {
      toast(e.message || 'JSON 导入失败', 'error');
    }
  };

  const handleSyncAllEnabled = async () => {
    setIsSyncingAll(true);
    try {
      const res = await MCPHostManager.syncAndCollectEnabledTools();
      await loadServers();
      if (res.warnings.length > 0) {
        toast(`已同步 ${res.tools.length} 个工具（${res.warnings.length} 个服务连接异常）`, 'info');
      } else {
        toast(`已全部连通，共就绪 ${res.tools.length} 个 MCP 工具`, 'success');
      }
    } finally {
      setIsSyncingAll(false);
    }
  };

  const handleToggleCanvasMcp = async () => {
    if (!canvasInfo) return;
    const next = !canvasInfo.enabled;
    const ok = await NativeBackendBridge.setCanvasMcpEnabled(next);
    if (ok) {
      await loadCanvasInfo();
      toast(next ? '已启用外部 Agent 画布 MCP 接入' : '已暂停外部 Agent 画布 MCP 接入', 'info');
    } else {
      toast('无法切换画布 MCP 状态，请确认本地服务已运行', 'error');
    }
  };

  const copyValue = async (key: string, value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1800);
      toast(`已复制${label}`, 'success');
    } catch {
      toast('复制失败，请手动复制', 'error');
    }
  };

  const buildStdioMcpJson = () => {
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
  };

  const enabledToolCount = servers
    .filter((s) => s.enabled && s.status === 'connected')
    .reduce((acc, s) => acc + (s.tools?.length || 0), 0);

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 font-sans"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeMcpModal();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label="MCP 服务管理"
        className="flex h-[min(760px,90vh)] w-full max-w-3xl flex-col overflow-hidden rounded-[var(--r3)] border border-[var(--color-rule)] bg-[var(--color-paper-2)] text-[var(--color-ink)]"
      >
        {/* Header */}
        <header className="flex items-center justify-between border-b border-[var(--color-rule)] px-5 py-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper-3)] text-[var(--color-ink)]">
              <Plug className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold tracking-tight text-[var(--color-ink)]">
                MCP 双向协议工作台
              </h2>
              <p className="mt-0.5 text-[11.5px] text-[var(--color-muted)]">
                既可为画布智能助手挂载外部 MCP 工具，也可将当前画布作为 MCP 服务暴露给外部 Agent
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeMcpModal}
            aria-label="关闭 MCP 管理"
            className="rounded-lg p-1.5 text-[var(--color-muted)] hover:bg-[var(--color-paper-3)] hover:text-[var(--color-ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Tabs */}
        <div className="flex items-center gap-2 border-b border-[var(--color-rule)] px-5 py-2.5 shrink-0 bg-[var(--color-paper-3)]/40">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'assistant'}
            onClick={() => openMcpModal('assistant')}
            className={`studio-seg-option flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'assistant' ? 'is-selected' : 'text-[var(--color-muted)]'
            }`}
          >
            <Wrench className="h-3.5 w-3.5" />
            <span>智能助手 MCP 工具</span>
            <span className="rounded px-1.5 py-0.5 font-mono text-[10.5px] opacity-80 border border-current/20">
              {enabledToolCount}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'canvas'}
            onClick={() => openMcpModal('canvas')}
            className={`studio-seg-option flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'canvas' ? 'is-selected' : 'text-[var(--color-muted)]'
            }`}
          >
            <Server className="h-3.5 w-3.5" />
            <span>外部 Agent 接入画布</span>
            {canvasInfo?.canvasConnected && (
              <span className="h-1.5 w-1.5 rounded-full bg-current" title="画布桥接已在线" />
            )}
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {activeTab === 'assistant' ? (
            <div className="space-y-4 text-xs">
              {!nativeAvailable && (
                <div className="rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper-3)] p-3 text-[11.5px] text-[var(--color-muted)]">
                  当前未检测到本地原生网关（可能运行在公网纯静态模式）。添加、启动本地 stdio 或代理连接外部 MCP 需要在桌面端或本机服务环境下使用。
                </div>
              )}

              {/* Action bar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={openCreateForm}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-accent)] px-3 py-2 text-xs font-semibold text-[var(--color-accent-ink)] hover:opacity-90"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>添加 MCP 服务</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowJsonImport(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper-3)] px-3 py-2 text-xs font-medium text-[var(--color-ink-2)] hover:border-[var(--color-rule-2)] hover:text-[var(--color-ink)]"
                  >
                    <FileCode className="h-3.5 w-3.5" />
                    <span>粘贴 mcp.json</span>
                  </button>
                </div>

                {servers.length > 0 && (
                  <button
                    type="button"
                    disabled={isSyncingAll || !nativeAvailable}
                    onClick={() => void handleSyncAllEnabled()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-rule)] px-3 py-2 text-xs font-medium text-[var(--color-ink-2)] hover:bg-[var(--color-paper-3)] disabled:opacity-45"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isSyncingAll ? 'animate-spin' : ''}`} />
                    <span>{isSyncingAll ? '同步连接中…' : '同步全部启用服务'}</span>
                  </button>
                )}
              </div>

              {/* Server list */}
              {servers.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[var(--color-rule)] p-8 text-center space-y-2">
                  <Server className="mx-auto h-7 w-7 text-[var(--color-muted)] opacity-70" />
                  <p className="text-sm font-semibold text-[var(--color-ink)]">尚未添加智能助手 MCP 服务</p>
                  <p className="mx-auto max-w-md text-[11.5px] leading-relaxed text-[var(--color-muted)]">
                    支持添加标准 stdio 本地命令（如 npx / uvx / python / exe）以及 HTTP / SSE 远程 MCP 端点。启用并连接后，智能助手将在对话中自动发现并调用这些工具。
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {servers.map((srv) => {
                    const tools: MCPToolInfo[] = srv.tools || [];
                    const isExpanded = Boolean(expandedToolsIds[srv.id]);
                    const isConnected = srv.status === 'connected';
                    const isError = srv.status === 'error';

                    return (
                      <div
                        key={srv.id}
                        className="rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper-3)]/50 p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            {srv.type === 'stdio' ? (
                              <Terminal className="h-4 w-4 shrink-0 text-[var(--color-ink-2)]" />
                            ) : (
                              <Globe className="h-4 w-4 shrink-0 text-[var(--color-ink-2)]" />
                            )}
                            <span className="truncate text-[13px] font-semibold text-[var(--color-ink)]">
                              {srv.name}
                            </span>
                            <span className="shrink-0 rounded border border-[var(--color-rule)] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[var(--color-muted)]">
                              {srv.type}
                            </span>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleTestConnection(srv)}
                              disabled={testingId === srv.id || !nativeAvailable}
                              title="连接并刷新工具列表"
                              className="rounded-md p-1.5 text-[var(--color-muted)] hover:bg-[var(--color-paper-3)] hover:text-[var(--color-ink)] disabled:opacity-40"
                            >
                              <RefreshCw className={`h-3.5 w-3.5 ${testingId === srv.id ? 'animate-spin' : ''}`} />
                            </button>
                            {isConnected && (
                              <button
                                type="button"
                                onClick={() => void handleDisconnect(srv)}
                                title="断开连接"
                                className="rounded-md p-1.5 text-[var(--color-muted)] hover:bg-[var(--color-paper-3)] hover:text-[var(--color-ink)]"
                              >
                                <Unplug className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditForm(srv)}
                              title="编辑配置"
                              className="rounded-md p-1.5 text-[var(--color-muted)] hover:bg-[var(--color-paper-3)] hover:text-[var(--color-ink)]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDelete(srv)}
                              title="删除"
                              className="rounded-md p-1.5 text-[var(--color-muted)] hover:bg-[var(--color-paper-3)] hover:text-[var(--color-ink)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper)]/60 px-2.5 py-1.5 font-mono text-[11px] text-[var(--color-muted)] truncate">
                          {srv.endpoint} {srv.args?.join(' ')}
                        </div>

                        {isError && srv.lastError && (
                          <p className="rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper)] px-2.5 py-1.5 text-[11px] text-[var(--color-ink-2)] break-words">
                            {srv.lastError}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                          <div className="flex items-center gap-3">
                            <span className="inline-flex items-center gap-1.5 text-[var(--color-ink-2)]">
                              <span
                                className={`h-2 w-2 rounded-full ${
                                  isConnected
                                    ? 'bg-[var(--color-ink)]'
                                    : isError
                                    ? 'border border-[var(--color-ink)] bg-transparent'
                                    : 'bg-[var(--color-muted)]/50'
                                }`}
                              />
                              <span>
                                {isConnected
                                  ? `已连接 · ${tools.length} 个工具`
                                  : isError
                                  ? '连接异常'
                                  : '未连接'}
                              </span>
                            </span>

                            {tools.length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedToolsIds((prev) => ({ ...prev, [srv.id]: !prev[srv.id] }))
                                }
                                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[var(--color-muted)] hover:bg-[var(--color-paper-3)] hover:text-[var(--color-ink)]"
                              >
                                {isExpanded ? (
                                  <ChevronDown className="h-3 w-3" />
                                ) : (
                                  <ChevronRight className="h-3 w-3" />
                                )}
                                <span>查看工具 ({tools.length})</span>
                              </button>
                            )}
                          </div>

                          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[var(--color-ink-2)]">
                            <input
                              type="checkbox"
                              checked={srv.enabled}
                              onChange={() => void handleToggleEnabled(srv)}
                              className="h-3.5 w-3.5 accent-[var(--color-accent)]"
                            />
                            <span>在助手对话中启用</span>
                          </label>
                        </div>

                        {isExpanded && tools.length > 0 && (
                          <div className="mt-2 space-y-1.5 border-t border-[var(--color-rule)] pt-2">
                            {tools.map((tool) => (
                              <div
                                key={tool.name}
                                className="rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper)]/50 px-2.5 py-1.5"
                              >
                                <div className="font-mono text-[11.5px] font-semibold text-[var(--color-ink)]">
                                  {tool.name}
                                </div>
                                {tool.description && (
                                  <div className="mt-0.5 text-[11px] text-[var(--color-muted)]">
                                    {tool.description}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* Tab 2: External Agent -> 应象 Canvas MCP Server */
            <div className="space-y-4 text-xs">
              <div className="rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper-3)]/60 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-[13px] font-bold text-[var(--color-ink)]">
                      应象画布 MCP 服务端 (Canvas MCP Server)
                    </h3>
                    <p className="mt-0.5 text-[11.5px] text-[var(--color-muted)]">
                      让 Claude Desktop、Cursor、CodeBuddy、Codex 等外部 Agent 直接读取当前画布、创建节点、连线并触发出图。
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void loadCanvasInfo()}
                      disabled={loadingCanvasInfo}
                      className="rounded-lg border border-[var(--color-rule)] px-2.5 py-1.5 text-[11px] text-[var(--color-ink-2)] hover:bg-[var(--color-paper-3)]"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${loadingCanvasInfo ? 'animate-spin' : ''}`} />
                    </button>
                    {canvasInfo && (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={canvasInfo.enabled}
                        onClick={() => void handleToggleCanvasMcp()}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                          canvasInfo.enabled
                            ? 'bg-[var(--color-accent)] text-[var(--color-accent-ink)]'
                            : 'border border-[var(--color-rule)] text-[var(--color-muted)]'
                        }`}
                      >
                        {canvasInfo.enabled ? '已开启接入' : '已暂停接入'}
                      </button>
                    )}
                  </div>
                </div>

                {canvasInfo ? (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <div className="rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper)]/60 p-2.5">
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
                    <div className="rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper)]/60 p-2.5">
                      <div className="text-[10.5px] font-mono text-[var(--color-muted)]">当前活动画布</div>
                      <div className="mt-1 truncate font-semibold text-[var(--color-ink)]">
                        {canvasInfo.activeProjectName || '项目大厅（未打开画布）'}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper)]/60 p-2.5">
                      <div className="text-[10.5px] font-mono text-[var(--color-muted)]">暴露工具数量</div>
                      <div className="mt-1 font-mono font-semibold text-[var(--color-ink)]">
                        {canvasInfo.tools.length} 个画布工具
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-[11.5px] text-[var(--color-muted)]">
                    仅在桌面客户端或本机服务模式下提供本地环回 MCP 接入端点。
                  </p>
                )}
              </div>

              {canvasInfo && (
                <>
                  {/* Option 1: mcp.json stdio */}
                  <div className="rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper-3)]/40 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h4 className="text-xs font-bold text-[var(--color-ink)]">
                          方式一：标准 Stdio 配置 (mcp.json)
                        </h4>
                        <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">
                          适用于 Claude Desktop、CodeBuddy、Cursor、Codex CLI 等支持标准 stdio 的 Agent 客户端。
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void copyValue('stdio', buildStdioMcpJson(), ' mcp.json 配置')}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[var(--color-accent)] px-3 py-1.5 text-[11.5px] font-semibold text-[var(--color-accent-ink)]"
                      >
                        {copiedKey === 'stdio' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        <span>{copiedKey === 'stdio' ? '已复制' : '复制配置'}</span>
                      </button>
                    </div>
                    <pre className="overflow-x-auto rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper)] p-3 font-mono text-[11px] leading-relaxed text-[var(--color-ink-2)] select-text">
                      {buildStdioMcpJson()}
                    </pre>
                  </div>

                  {/* Option 2: HTTP / SSE */}
                  <div className="rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper-3)]/40 p-4 space-y-2.5">
                    <h4 className="text-xs font-bold text-[var(--color-ink)]">
                      方式二：本地 HTTP / SSE 端点直连
                    </h4>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper)] px-3 py-2">
                        <div className="min-w-0">
                          <div className="text-[10.5px] font-mono text-[var(--color-muted)]">Streamable HTTP</div>
                          <div className="truncate font-mono text-[11.5px] text-[var(--color-ink)] select-text">
                            {canvasInfo.httpUrl}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void copyValue('http', canvasInfo.httpUrl, ' HTTP 地址')}
                          className="shrink-0 rounded-md p-1.5 text-[var(--color-muted)] hover:bg-[var(--color-paper-3)] hover:text-[var(--color-ink)]"
                          title="复制 Streamable HTTP URL"
                        >
                          {copiedKey === 'http' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper)] px-3 py-2">
                        <div className="min-w-0">
                          <div className="text-[10.5px] font-mono text-[var(--color-muted)]">SSE 端点</div>
                          <div className="truncate font-mono text-[11.5px] text-[var(--color-ink)] select-text">
                            {canvasInfo.sseUrl}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void copyValue('sse', canvasInfo.sseUrl, ' SSE 地址')}
                          className="shrink-0 rounded-md p-1.5 text-[var(--color-muted)] hover:bg-[var(--color-paper-3)] hover:text-[var(--color-ink)]"
                          title="复制 SSE URL"
                        >
                          {copiedKey === 'sse' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Exposed tools */}
                  <div className="rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper-3)]/40 p-4 space-y-2.5">
                    <h4 className="text-xs font-bold text-[var(--color-ink)]">
                      已开放的画布 MCP 工具 ({canvasInfo.tools.length})
                    </h4>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {canvasInfo.tools.map((tool) => (
                        <div
                          key={tool.name}
                          className="rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper)]/60 p-2.5"
                        >
                          <div className="font-mono text-[11.5px] font-semibold text-[var(--color-ink)]">
                            {tool.name}
                          </div>
                          <div className="mt-0.5 text-[11px] leading-relaxed text-[var(--color-muted)]">
                            {tool.description}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Recent call logs */}
                  {canvasInfo.logs.length > 0 && (
                    <div className="rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper-3)]/40 p-4 space-y-2">
                      <h4 className="text-xs font-bold text-[var(--color-ink)]">最近外部调用记录</h4>
                      <div className="max-h-40 space-y-1.5 overflow-y-auto">
                        {canvasInfo.logs.map((log) => (
                          <div
                            key={log.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper)] px-2.5 py-1.5 text-[11px]"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <span
                                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                  log.success ? 'bg-[var(--color-ink)]' : 'border border-[var(--color-ink)]'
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
                </>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Add / Edit MCP Form Sub-Modal */}
      {showForm && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShowForm(false);
          }}
        >
          <form
            onSubmit={handleFormSubmit}
            className="w-full max-w-md rounded-2xl border border-[var(--color-rule)] bg-[var(--color-paper-2)] p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--color-ink)]">
                {form.id ? '编辑 MCP 服务' : '添加 MCP 服务'}
              </h3>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded p-1 text-[var(--color-muted)] hover:text-[var(--color-ink)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-[var(--color-muted)]">服务名称</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="例如：filesystem / fetch / playwright"
                className="w-full rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper-3)] px-3 py-2 text-[var(--color-ink)] outline-none focus:border-[var(--color-ink)]"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-[var(--color-muted)]">传输协议类型</label>
              <div className="grid grid-cols-3 gap-2">
                {(['stdio', 'http', 'sse'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, type: t }))}
                    className={`studio-seg-option rounded-lg py-1.5 text-center font-mono text-[11.5px] uppercase ${
                      form.type === t ? 'is-selected' : ''
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-[var(--color-muted)]">
                {form.type === 'stdio' ? '可执行命令或脚本路径' : 'MCP 服务 URL'}
              </label>
              <input
                type="text"
                value={form.endpoint}
                onChange={(e) => setForm((f) => ({ ...f, endpoint: e.target.value }))}
                placeholder={
                  form.type === 'stdio'
                    ? 'npx 或 D:\\tools\\mcp.exe'
                    : form.type === 'sse'
                    ? 'http://127.0.0.1:3001/sse'
                    : 'https://example.com/mcp'
                }
                className="w-full rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper-3)] px-3 py-2 font-mono text-[var(--color-ink)] outline-none focus:border-[var(--color-ink)]"
              />
            </div>

            {form.type === 'stdio' && (
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-[var(--color-muted)]">
                  启动参数（空格分隔）
                </label>
                <input
                  type="text"
                  value={form.argsStr}
                  onChange={(e) => setForm((f) => ({ ...f, argsStr: e.target.value }))}
                  placeholder="-y @modelcontextprotocol/server-filesystem D:\\assets"
                  className="w-full rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper-3)] px-3 py-2 font-mono text-[var(--color-ink)] outline-none focus:border-[var(--color-ink)]"
                />
              </div>
            )}

            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-[var(--color-muted)]">
                {form.type === 'stdio' ? '环境变量 JSON（可选）' : '自定义请求头 Headers JSON（可选）'}
              </label>
              <textarea
                rows={3}
                value={form.extraJson}
                onChange={(e) => setForm((f) => ({ ...f, extraJson: e.target.value }))}
                placeholder={
                  form.type === 'stdio'
                    ? '{"API_KEY": "..."}'
                    : '{"Authorization": "Bearer ..."}'
                }
                className="w-full rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper-3)] p-2.5 font-mono text-[11px] text-[var(--color-ink)] outline-none focus:border-[var(--color-ink)] resize-none"
              />
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="flex-1 rounded-lg border border-[var(--color-rule)] py-2 text-[var(--color-muted)] hover:text-[var(--color-ink)]"
              >
                取消
              </button>
              <button
                type="submit"
                className="flex-1 rounded-lg bg-[var(--color-accent)] py-2 font-semibold text-[var(--color-accent-ink)]"
              >
                保存并连接
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Batch JSON Import Sub-Modal */}
      {showJsonImport && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShowJsonImport(false);
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--color-rule)] bg-[var(--color-paper-2)] p-5 space-y-4 text-xs">
            <h3 className="text-sm font-bold text-[var(--color-ink)]">批量导入 mcp.json 配置</h3>
            <textarea
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              placeholder={`{\n  "mcpServers": {\n    "filesystem": {\n      "command": "npx",\n      "args": ["-y", "@modelcontextprotocol/server-filesystem", "D:\\\\assets"]\n    },\n    "remote-http": {\n      "url": "http://127.0.0.1:3001/mcp"\n    }\n  }\n}`}
              rows={9}
              className="w-full rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper-3)] p-3 font-mono text-[11px] text-[var(--color-ink)] outline-none focus:border-[var(--color-ink)] resize-none"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowJsonImport(false)}
                className="flex-1 rounded-lg border border-[var(--color-rule)] py-2 text-[var(--color-muted)] hover:text-[var(--color-ink)]"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => void handleJsonImportSubmit()}
                className="flex-1 rounded-lg bg-[var(--color-accent)] py-2 font-semibold text-[var(--color-accent-ink)]"
              >
                立即导入
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
