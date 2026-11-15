import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  Server,
  Plus,
  Send,
  Image as ImageIcon,
  X,
  History,
  Trash2,
  ChevronDown,
  Layers,
  Paperclip,
  Zap,
  Users,
} from 'lucide-react';
import { useAgentStore } from '../../store/agentStore';
import { useSettingsStore } from '../../store/settingsStore';
import { ChatMessageList } from './ChatMessageList';
import { MCPConfigPanel } from './MCPConfigPanel';
import { BrainstormPanel } from './BrainstormPanel';
import { AGENT_PERSONAS } from '../../services/agentPersonas';
import { useToast } from '../common/Toast';

export const AgentSidecar: React.FC = () => {
  const isSidecarOpen = useAgentStore((s) => s.isSidecarOpen);
  const setSidecarOpen = useAgentStore((s) => s.setSidecarOpen);
  const sidecarWidth = useAgentStore((s) => s.sidecarWidth);
  const setSidecarWidth = useAgentStore((s) => s.setSidecarWidth);
  const sessions = useAgentStore((s) => s.sessions);
  const activeSession = useAgentStore((s) => s.activeSession);
  const isStreaming = useAgentStore((s) => s.isStreaming);
  const pendingImage = useAgentStore((s) => s.pendingImage);
  const setPendingImage = useAgentStore((s) => s.setPendingImage);
  const loadSessions = useAgentStore((s) => s.loadSessions);
  const createSession = useAgentStore((s) => s.createSession);
  const selectSession = useAgentStore((s) => s.selectSession);
  const deleteSession = useAgentStore((s) => s.deleteSession);
  const sendMessage = useAgentStore((s) => s.sendMessage);
  const activePersonaId = useAgentStore((s) => s.activePersonaId);
  const setActivePersonaId = useAgentStore((s) => s.setActivePersonaId);
  const setBrainstormConcept = useAgentStore((s) => s.setBrainstormConcept);

  const sidecarShortcut = useSettingsStore((s) => s.sidecarShortcut);
  const agentProtocol = useSettingsStore((s) => s.agentProtocol);
  const agentModel = useSettingsStore((s) => s.agentModel);
  const setSettingsOpen = useSettingsStore((s) => s.setSettingsOpen);
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<'chat' | 'brainstorm' | 'mcp'>('chat');
  const [inputText, setInputText] = useState('');
  const [showSessionMenu, setShowSessionMenu] = useState(false);
  const [showPersonaMenu, setShowPersonaMenu] = useState(false);
  const [isResizing, setIsResizing] = useState(false);

  // Load chat sessions on mount
  useEffect(() => {
    loadSessions();
  }, []);

  // Global Shortcut Ctrl + J listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        useAgentStore.getState().toggleSidecar();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [sidecarShortcut]);

  // Handle Resizing
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizing) return;
      const newWidth = window.innerWidth - e.clientX;
      setSidecarWidth(newWidth);
    };

    const handleMouseUp = () => {
      if (isResizing) {
        setIsResizing(false);
      }
    };

    if (isResizing) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizing, setSidecarWidth]);

  // Handle Send message
  const handleSend = () => {
    if ((!inputText.trim() && !pendingImage) || isStreaming) return;
    const textToSend = inputText.trim() || '请分析这张参考图并提供演化提示词。';
    setInputText('');
    sendMessage(textToSend);
  };

  // Handle image upload from computer
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        setPendingImage(ev.target?.result as string);
        toast('🖼️ 参考图片已载入，Agent 现可对其进行多模态视觉反推', 'info');
      };
      reader.readAsDataURL(file);
    }
  };

  if (!isSidecarOpen) return null;

  return (
    <aside
      style={{ width: `${sidecarWidth}px` }}
      className="fixed top-0 right-0 bottom-0 z-40 flex flex-col bg-slate-950/85 backdrop-blur-2xl border-l border-white/10 shadow-2xl transition-all duration-75 select-none"
    >
      {/* Left resize handle */}
      <div
        onMouseDown={() => setIsResizing(true)}
        className="absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-indigo-500/50 transition-colors z-50 group"
      >
        <div className="w-0.5 h-8 bg-slate-600 rounded-full mx-auto my-auto group-hover:bg-indigo-400" />
      </div>

      {/* Sidecar Top Bar */}
      <div className="flex items-center justify-between px-3.5 py-3 border-b border-white/10 bg-white/[0.02]">
        {/* Tabs */}
        <div className="flex items-center gap-1 bg-white/5 p-1 rounded-xl">
          <button
            onClick={() => setActiveTab('chat')}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
              activeTab === 'chat'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>助手</span>
          </button>
          <button
            onClick={() => setActiveTab('brainstorm')}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
              activeTab === 'brainstorm'
                ? 'bg-gradient-to-r from-indigo-600 to-pink-600 text-white shadow-md shadow-indigo-600/30'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>专家风暴</span>
          </button>
          <button
            onClick={() => setActiveTab('mcp')}
            className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium transition-all ${
              activeTab === 'mcp'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Server className="w-3.5 h-3.5" />
            <span>MCP</span>
          </button>
        </div>

        {/* Model Protocol Pill */}
        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-purple-600/15 hover:bg-purple-600/25 border border-purple-500/30 text-purple-300 text-[10px] font-medium transition-all max-w-[120px] truncate"
          title="点击配置 Agent 接口协议与自定义模型凭据"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
          <span className="truncate">
            {agentProtocol === 'anthropic-claude' ? 'Claude' : 'OpenAI'}: {agentModel}
          </span>
        </button>

        {/* Right actions */}
        <div className="flex items-center gap-1">
          {activeTab === 'chat' && (
            <button
              onClick={() => createSession()}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
              title="开启新对话"
            >
              <Plus className="w-4 h-4" />
            </button>
          )}

          <button
            onClick={() => setSidecarOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
            title="关闭侧边栏 (Ctrl+J)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Sessions Bar & Persona Switcher (Only in Chat tab) */}
      {activeTab === 'chat' && (
        <div className="relative px-3.5 py-2 border-b border-white/5 flex items-center justify-between text-xs bg-black/10 gap-2">
          {/* Session selector */}
          <button
            onClick={() => {
              setShowSessionMenu(!showSessionMenu);
              setShowPersonaMenu(false);
            }}
            className="flex items-center gap-1 font-medium text-slate-300 hover:text-white truncate max-w-[150px]"
          >
            <History className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            <span className="truncate">{activeSession?.title || '会话列表'}</span>
            <ChevronDown className="w-3 h-3 text-slate-500 shrink-0" />
          </button>

          {/* Persona selector */}
          <button
            onClick={() => {
              setShowPersonaMenu(!showPersonaMenu);
              setShowSessionMenu(false);
            }}
            className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-[11px] truncate max-w-[160px] transition-all"
            title="切换当前对话的视角导师"
          >
            <span className="shrink-0">
              {activePersonaId === 'all'
                ? '🌐'
                : AGENT_PERSONAS.find((p) => p.id === activePersonaId)?.avatar || '👤'}
            </span>
            <span className="truncate font-medium">
              {activePersonaId === 'all'
                ? '全能架构师'
                : AGENT_PERSONAS.find((p) => p.id === activePersonaId)?.tag || '专业导师'}
            </span>
            <ChevronDown className="w-3 h-3 text-slate-500 shrink-0" />
          </button>

          {/* Session Switcher Popover */}
          {showSessionMenu && (
            <div className="absolute top-10 left-3.5 right-3.5 z-50 bg-slate-900 border border-white/15 rounded-2xl shadow-2xl p-2 space-y-1">
              <div className="text-[11px] text-slate-400 px-2 py-1 font-medium">历史对话记录</div>
              <div className="max-h-52 overflow-y-auto space-y-1">
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    onClick={() => {
                      selectSession(s.id);
                      setShowSessionMenu(false);
                    }}
                    className={`flex items-center justify-between px-2.5 py-1.5 rounded-xl cursor-pointer transition-colors ${
                      s.id === activeSession?.id
                        ? 'bg-indigo-600/30 text-indigo-200 border border-indigo-500/40'
                        : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <span className="truncate text-xs">{s.title}</span>
                    {sessions.length > 1 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteSession(s.id);
                        }}
                        className="text-slate-500 hover:text-rose-400 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Persona Switcher Popover */}
          {showPersonaMenu && (
            <div className="absolute top-10 right-3.5 w-60 z-50 bg-slate-900 border border-white/15 rounded-2xl shadow-2xl p-2 space-y-1">
              <div className="text-[11px] text-slate-400 px-2 py-1 font-medium">
                选择对话主讲导师 (Persona)
              </div>
              <div
                onClick={() => {
                  setActivePersonaId('all');
                  setShowPersonaMenu(false);
                  toast('已切换为【全能视觉创作架构师】视角', 'info');
                }}
                className={`flex items-center gap-2 p-2 rounded-xl cursor-pointer transition-colors ${
                  activePersonaId === 'all'
                    ? 'bg-indigo-600/30 text-indigo-200 border border-indigo-500/40'
                    : 'text-slate-300 hover:bg-white/5'
                }`}
              >
                <span className="text-base">🌐</span>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-xs text-slate-100">全能视觉架构师 (默认)</div>
                  <div className="text-[10px] text-slate-400 truncate">综合推敲光影构图与演化分支</div>
                </div>
              </div>

              {AGENT_PERSONAS.map((p) => (
                <div
                  key={p.id}
                  onClick={() => {
                    setActivePersonaId(p.id);
                    setShowPersonaMenu(false);
                    toast(`已切换为【${p.tag}】视角`, 'info');
                  }}
                  className={`flex items-center gap-2 p-2 rounded-xl cursor-pointer transition-colors ${
                    activePersonaId === p.id
                      ? 'bg-indigo-600/30 text-indigo-200 border border-indigo-500/40'
                      : 'text-slate-300 hover:bg-white/5'
                  }`}
                >
                  <span className="text-base">{p.avatar}</span>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-xs text-slate-100 flex items-center justify-between">
                      <span>{p.name}</span>
                      <span className="text-[9px] px-1 rounded bg-white/10 text-slate-300">
                        {p.tag}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">{p.description}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Tab Content */}
      {activeTab === 'chat' && (
        <>
          {/* Chat Messages */}
          <ChatMessageList
            messages={activeSession?.messages || []}
            isStreaming={isStreaming}
          />

          {/* Pending Image Preview Badge */}
          {pendingImage && (
            <div className="mx-4 mb-2 p-2 rounded-xl bg-indigo-950/40 border border-indigo-500/30 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 truncate">
                <img
                  src={pendingImage}
                  alt="Attachment"
                  className="w-8 h-8 rounded-lg object-cover border border-white/15 shrink-0"
                />
                <span className="text-indigo-300 truncate">已载入参考视觉源图 (多模态看图)</span>
              </div>
              <button
                onClick={() => setPendingImage(null)}
                className="text-slate-400 hover:text-rose-400 p-1"
                title="移除图片"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Quick Brainstorm Meeting Shortcut */}
          <div className="px-4 py-1.5 flex items-center justify-between bg-indigo-950/30 border-t border-white/5">
            <button
              type="button"
              onClick={() => {
                if (inputText.trim()) {
                  setBrainstormConcept(inputText.trim());
                }
                setActiveTab('brainstorm');
              }}
              className="flex items-center gap-1.5 text-[11px] text-indigo-300 hover:text-indigo-200 transition-colors font-medium group"
            >
              <Zap className="w-3.5 h-3.5 text-pink-400 group-hover:scale-110 transition-transform" />
              <span>⚡ 开启 4 大专家协同头脑风暴会议</span>
            </button>
          </div>

          {/* Input Box Area */}
          <div className="p-4 border-t border-white/10 bg-slate-950/70">
            <div className="relative rounded-2xl bg-slate-900 border border-white/10 p-2 focus-within:border-indigo-500 focus-within:ring-1 focus-within:ring-indigo-500 transition-all shadow-inner">
              <textarea
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="向当前视觉导师描述构想，或针对参考图提问..."
                rows={2}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                className="w-full bg-transparent text-xs text-slate-100 placeholder-slate-500 focus:outline-none resize-none font-sans"
              />

              <div className="flex items-center justify-between pt-1 border-t border-white/5">
                {/* Upload Image Button */}
                <label className="flex items-center gap-1 px-2 py-1 rounded-lg text-slate-400 hover:text-indigo-300 hover:bg-white/5 cursor-pointer text-xs transition-colors">
                  <Paperclip className="w-3.5 h-3.5" />
                  <span className="text-[11px]">上传图片</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>

                {/* Send Button */}
                <button
                  onClick={handleSend}
                  disabled={(!inputText.trim() && !pendingImage) || isStreaming}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-medium shadow-md shadow-indigo-600/30 transition-all active:scale-95"
                >
                  <span>发送</span>
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <p className="text-[10px] text-slate-500 mt-2 text-center">
              按 Enter 发送，Shift+Enter 换行 · 支持卡片一键填入画布
            </p>
          </div>
        </>
      )}

      {/* Brainstorm Tab Content */}
      {activeTab === 'brainstorm' && <BrainstormPanel />}

      {/* MCP Tab Content */}
      {activeTab === 'mcp' && (
        <div className="flex-1 overflow-y-auto p-4">
          <MCPConfigPanel />
        </div>
      )}
    </aside>
  );
};
