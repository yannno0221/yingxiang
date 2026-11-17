import React, { useState, useEffect } from 'react';
import {
  Server,
  Radio,
  Plus,
  FileCode,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Terminal,
  Globe,
  Trash2,
  ExternalLink,
} from 'lucide-react';
import { MCPServerConfig } from '../../types';
import { MCPHostManager } from '../../services/mcpHost';
import { db } from '../../db';
import { useToast } from '../common/Toast';

export const MCPConfigPanel: React.FC = () => {
  const [servers, setServers] = useState<MCPServerConfig[]>([]);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showJsonImport, setShowJsonImport] = useState(false);
  const [jsonText, setJsonText] = useState('');
  const { toast } = useToast();

  // New server form fields
  const [name, setName] = useState('');
  const [type, setType] = useState<'stdio' | 'sse'>('stdio');
  const [endpoint, setEndpoint] = useState('');
  const [argsStr, setArgsStr] = useState('');

  const loadServers = async () => {
    const list = await MCPHostManager.initPresets();
    setServers(list);
  };

  useEffect(() => {
    loadServers();
  }, []);

  const handleTestConnection = async (server: MCPServerConfig) => {
    setTestingId(server.id);
    const result = await MCPHostManager.testConnection(server);
    setTestingId(null);

    const updated: MCPServerConfig = {
      ...server,
      status: result.success ? 'connected' : 'error',
      lastPing: Date.now(),
    };
    await db.mcpServers.put(updated);
    setServers((prev) => prev.map((s) => (s.id === server.id ? updated : s)));

    toast(result.message, result.success ? 'success' : 'error');
  };

  const handleToggle = async (server: MCPServerConfig) => {
    const updated = { ...server, enabled: !server.enabled };
    await db.mcpServers.put(updated);
    setServers((prev) => prev.map((s) => (s.id === server.id ? updated : s)));
  };

  const handleDelete = async (id: string) => {
    await db.mcpServers.delete(id);
    setServers((prev) => prev.filter((s) => s.id !== id));
    toast('已移除该 MCP 服务节点', 'info');
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !endpoint.trim()) {
      toast('请填写完整的服务名称与启动路径/URL', 'error');
      return;
    }

    const newServer: MCPServerConfig = {
      id: `mcp-${Date.now()}`,
      name: name.trim(),
      type,
      endpoint: endpoint.trim(),
      args: argsStr ? argsStr.split(' ').filter(Boolean) : [],
      enabled: true,
      status: 'disconnected',
    };

    await db.mcpServers.add(newServer);
    setServers((prev) => [...prev, newServer]);
    setShowAddForm(false);
    setName('');
    setEndpoint('');
    setArgsStr('');
    toast('✅ 新增 MCP 服务配置成功', 'success');
  };

  const handleJsonImportSubmit = async () => {
    try {
      const parsedServers = MCPHostManager.parseMCPConfigJson(jsonText);
      for (const item of parsedServers) {
        const newServer: MCPServerConfig = {
          ...item,
          id: `mcp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        };
        await db.mcpServers.add(newServer);
      }
      await loadServers();
      setShowJsonImport(false);
      setJsonText('');
      toast(`✅ 成功导入 ${parsedServers.length} 个 MCP 服务配置！`, 'success');
    } catch (e: any) {
      toast(e.message, 'error');
    }
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Intro Banner */}
      <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/10 text-neutral-200">
        <div className="flex items-center gap-2 font-medium mb-1 text-white">
          <Server className="w-4 h-4 text-white" />
          <span>MCP 宿主协议桥接 (Model Context Protocol)</span>
        </div>
        <p className="text-[11px] text-slate-400 leading-relaxed">
          工作台可作为标准 MCP Client，通过 stdio/SSE 无缝连通外部生态工具（包括本地已运行的
          <strong className="text-white"> 腾讯 WorkBuddy</strong>、Claude Desktop 与 Rust
          图像处理管道）。
        </p>
      </div>

      {/* Action Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          onClick={() => setShowAddForm(true)}
          className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl bg-white hover:bg-neutral-200 text-black font-semibold transition-all shadow-sm active:scale-95"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>添加 MCP 服务</span>
        </button>
        <button
          onClick={() => setShowJsonImport(true)}
          className="flex items-center gap-1.5 py-1.5 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 font-medium transition-colors"
        >
          <FileCode className="w-3.5 h-3.5" />
          <span>粘贴 JSON</span>
        </button>
      </div>

      {/* Server List */}
      <div className="space-y-2">
        {servers.map((srv) => (
          <div
            key={srv.id}
            className="p-3 rounded-2xl bg-slate-900/80 border border-white/10 space-y-2 hover:border-white/20 transition-all"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {srv.type === 'stdio' ? (
                  <Terminal className="w-4 h-4 text-neutral-300 shrink-0" />
                ) : (
                  <Globe className="w-4 h-4 text-neutral-300 shrink-0" />
                )}
                <span className="font-semibold text-slate-200 truncate max-w-[170px]">
                  {srv.name}
                </span>
                <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-white/5 text-slate-400">
                  {srv.type}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => handleTestConnection(srv)}
                  disabled={testingId === srv.id}
                  className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
                  title="握手测试"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${testingId === srv.id ? 'animate-spin text-white' : ''}`}
                  />
                </button>
                <button
                  onClick={() => handleDelete(srv.id)}
                  className="p-1 rounded-md text-slate-500 hover:text-rose-400 hover:bg-white/5 transition-colors"
                  title="删除"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <p className="text-[11px] font-mono text-slate-400 truncate bg-black/30 px-2 py-1 rounded-lg">
              {srv.endpoint} {srv.args?.join(' ')}
            </p>

            <div className="flex items-center justify-between pt-1 border-t border-white/5 text-[11px]">
              <div className="flex items-center gap-1.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    srv.status === 'connected' ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-slate-500'
                  }`}
                />
                <span className={srv.status === 'connected' ? 'text-emerald-400' : 'text-slate-400'}>
                  {srv.status === 'connected' ? '握手正常' : '已就绪 / 待握手'}
                </span>
              </div>

              <label className="flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={srv.enabled}
                  onChange={() => handleToggle(srv)}
                  className="rounded accent-white bg-slate-800"
                />
                <span className="text-slate-400">启用</span>
              </label>
            </div>
          </div>
        ))}
      </div>

      {/* Add Form Modal */}
      {showAddForm && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleAddSubmit}
            className="w-full max-w-sm rounded-2xl bg-slate-900 border border-white/20 p-5 space-y-4 shadow-2xl"
          >
            <h3 className="font-semibold text-sm text-slate-100">配置新 MCP Server</h3>

            <div className="space-y-1">
              <label className="text-[11px] text-slate-400">服务名称</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如: WorkBuddy-Agent"
                className="w-full bg-slate-950 border border-white/10 rounded-xl px-3 py-2 text-slate-200 focus:border-white outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-slate-400">协议通信类型</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setType('stdio')}
                  className={`py-1.5 rounded-xl border text-center transition-all ${
                    type === 'stdio'
                      ? 'bg-white text-black font-semibold shadow-sm'
                      : 'border-white/10 text-slate-400'
                  }`}
                >
                  stdio (本地子进程)
                </button>
                <button
                  type="button"
                  onClick={() => setType('sse')}
                  className={`py-1.5 rounded-xl border text-center transition-all ${
                    type === 'sse'
                      ? 'bg-white text-black font-semibold shadow-sm'
                      : 'border-white/10 text-slate-400'
                  }`}
                >
                  SSE (HTTP端点)
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-slate-400">
                {type === 'stdio' ? '可执行文件命令或绝对路径' : 'SSE 连接 URL'}
              </label>
              <input
                type="text"
                value={endpoint}
                onChange={(e) => setEndpoint(e.target.value)}
                placeholder={type === 'stdio' ? 'D:\\app\\mcp.exe' : 'http://localhost:3000/sse'}
                className="w-full bg-slate-950 border border-white/10 rounded-xl px-3 py-2 text-slate-200 font-mono text-xs focus:border-white/50 outline-none"
              />
            </div>

            {type === 'stdio' && (
              <div className="space-y-1">
                <label className="text-[11px] text-slate-400">运行参数 (空格隔开)</label>
                <input
                  type="text"
                  value={argsStr}
                  onChange={(e) => setArgsStr(e.target.value)}
                  placeholder="--port 8000 --verbose"
                  className="w-full bg-slate-950 border border-white/10 rounded-xl px-3 py-2 text-slate-200 font-mono text-xs focus:border-white/50 outline-none"
                />
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="flex-1 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400"
              >
                取消
              </button>
              <button
                type="submit"
                className="flex-1 py-2 rounded-xl bg-white hover:bg-neutral-200 text-black font-semibold shadow-sm transition-all active:scale-95"
              >
                保存服务
              </button>
            </div>
          </form>
        </div>
      )}

      {/* JSON Import Modal */}
      {showJsonImport && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-white/20 p-5 space-y-4 shadow-2xl">
            <h3 className="font-semibold text-sm text-slate-100">批量导入 mcp.json 配置</h3>
            <textarea
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              placeholder={`{\n  "mcpServers": {\n    "workbuddy": {\n      "command": "D:\\\\workbuddy\\\\mcp.exe",\n      "args": ["--port", "9000"]\n    }\n  }\n}`}
              rows={8}
              className="w-full bg-slate-950 border border-white/10 rounded-xl p-3 text-slate-200 font-mono text-xs focus:border-white/50 outline-none resize-none"
            />
            <div className="flex gap-2">
              <button
                onClick={() => setShowJsonImport(false)}
                className="flex-1 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400"
              >
                取消
              </button>
              <button
                onClick={handleJsonImportSubmit}
                className="flex-1 py-2 rounded-xl bg-white hover:bg-neutral-200 text-black font-semibold shadow-sm transition-all active:scale-95"
              >
                立即导入解析
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
