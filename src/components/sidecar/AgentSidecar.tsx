import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  Server,
  Plus,
  Send,
  X,
  History,
  Trash2,
  ChevronDown,
  Paperclip,
  Zap,
  Maximize2,
  Minimize2,
  GripHorizontal,
  Bot,
  PanelRightClose,
  PanelRight,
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
  const sidecarMode = useAgentStore((s) => s.sidecarMode || 'docked');
  const setSidecarMode = useAgentStore((s) => s.setSidecarMode);
  const floatingPosition = useAgentStore((s) => s.floatingPosition);
  const setFloatingPosition = useAgentStore((s) => s.setFloatingPosition);
  const floatingSize = useAgentStore((s) => s.floatingSize);
  const setFloatingSize = useAgentStore((s) => s.setFloatingSize);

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

  // Dragging and resizing states
  const [isDraggingWindow, setIsDraggingWindow] = useState(false);
  const [isResizingDocked, setIsResizingDocked] = useState(false);
  const [isResizingFloating, setIsResizingFloating] = useState(false);

  const dragRef = useRef<{
    startX: number;
    startY: number;
    initialPosX: number;
    initialPosY: number;
    hasDetached: boolean;
  }>({
    startX: 0,
    startY: 0,
    initialPosX: 0,
    initialPosY: 0,
    hasDetached: false,
  });

  const resizeFloatingRef = useRef<{
    startX: number;
    startY: number;
    initialW: number;
    initialH: number;
  }>({
    startX: 0,
    startY: 0,
    initialW: 0,
    initialH: 0,
  });

  // Load chat sessions on mount
  useEffect(() => {
    loadSessions();
  }, []);

  // Global Shortcut Ctrl + J listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') {
        const target = e.target as HTMLElement;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
          return;
        }
        e.preventDefault();
        useAgentStore.getState().toggleSidecar();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [sidecarShortcut]);

  // Handle Docked Width Resizing (Left border drag)
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizingDocked) return;
      const newWidth = window.innerWidth - e.clientX - 14;
      setSidecarWidth(newWidth);
    };

    const handleMouseUp = () => {
      if (isResizingDocked) {
        setIsResizingDocked(false);
      }
    };

    if (isResizingDocked) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizingDocked, setSidecarWidth]);

  // Handle Floating Window Dragging (Title bar drag to detach & move)
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDraggingWindow) return;

      const deltaX = e.clientX - dragRef.current.startX;
      const deltaY = e.clientY - dragRef.current.startY;

      // If in docked mode and dragged more than 5px, detach into floating window
      if (sidecarMode === 'docked' && !dragRef.current.hasDetached) {
        if (Math.hypot(deltaX, deltaY) > 5) {
          dragRef.current.hasDetached = true;
          setSidecarMode('floating');
          toast('已将灵感助手拖出为自由浮动窗口', 'info');
        }
      }

      const targetX = dragRef.current.initialPosX + deltaX;
      const targetY = dragRef.current.initialPosY + deltaY;

      // Boundary clamping
      const maxX = Math.max(10, window.innerWidth - 180);
      const maxY = Math.max(10, window.innerHeight - 100);
      const clampedX = Math.max(10, Math.min(maxX, targetX));
      const clampedY = Math.max(10, Math.min(maxY, targetY));

      setFloatingPosition({ x: clampedX, y: clampedY });
    };

    const handleMouseUp = () => {
      if (isDraggingWindow) {
        setIsDraggingWindow(false);
      }
    };

    if (isDraggingWindow) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDraggingWindow, sidecarMode, setSidecarMode, setFloatingPosition, toast]);

  // Handle Floating Window Size Resizing (Bottom-Right corner drag)
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizingFloating) return;

      const deltaW = e.clientX - resizeFloatingRef.current.startX;
      const deltaH = e.clientY - resizeFloatingRef.current.startY;

      const newWidth = Math.max(320, Math.min(960, resizeFloatingRef.current.initialW + deltaW));
      const newHeight = Math.max(400, Math.min(1000, resizeFloatingRef.current.initialH + deltaH));

      setFloatingSize({ width: newWidth, height: newHeight });
    };

    const handleMouseUp = () => {
      if (isResizingFloating) {
        setIsResizingFloating(false);
      }
    };

    if (isResizingFloating) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizingFloating, setFloatingSize]);

  // Start window drag from header
  const handleHeaderMouseDown = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    // Don't drag if clicking buttons, inputs, tabs or dropdowns
    if (
      target.closest('button') ||
      target.closest('input') ||
      target.closest('textarea') ||
      target.closest('select') ||
      target.closest('label')
    ) {
      return;
    }

    e.preventDefault();

    const currentPosX =
      sidecarMode === 'docked'
        ? window.innerWidth - sidecarWidth - 14
        : floatingPosition.x;
    const currentPosY = sidecarMode === 'docked' ? 64 : floatingPosition.y;

    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      initialPosX: currentPosX,
      initialPosY: currentPosY,
      hasDetached: false,
    };

    setIsDraggingWindow(true);
  };

  // Toggle between Docked and Floating mode
  const handleToggleMode = () => {
    if (sidecarMode === 'docked') {
      const initialFloatingX = Math.max(20, window.innerWidth - sidecarWidth - 24);
      setFloatingPosition({ x: initialFloatingX, y: 72 });
      setSidecarMode('floating');
      toast('已切换为自由悬浮窗口模式（按住标题栏可随意拖动）', 'info');
    } else {
      setSidecarMode('docked');
      toast('已重新停靠在右侧抽屉栏（位于顶栏下方，不遮挡任何功能）', 'info');
    }
  };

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

  // Layout styles depending on Docked vs Floating mode
  const isFloating = sidecarMode === 'floating';

  const containerStyle: React.CSSProperties = isFloating
    ? {
        position: 'fixed',
        left: `${floatingPosition.x}px`,
        top: `${floatingPosition.y}px`,
        width: `${floatingSize.width}px`,
        height: `${floatingSize.height}px`,
      }
    : {
        position: 'fixed',
        top: '64px', // Never overlap topbar! Leaves 64px from top
        bottom: '14px',
        right: '14px',
        width: `${sidecarWidth}px`,
      };

  return (
    <aside
      style={containerStyle}
      className={`z-40 flex flex-col bg-[#0b0e16]/95 backdrop-blur-2xl border border-white/10 rounded-2xl shadow-2xl transition-shadow select-none text-xs text-slate-200 overflow-hidden ${
        isDraggingWindow ? 'ring-2 ring-amber-400/50 shadow-amber-400/10' : ''
      }`}
    >
      {/* Left resize handle (Only active in Docked mode) */}
      {!isFloating && (
        <div
          onMouseDown={() => setIsResizingDocked(true)}
          className="absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-amber-400/40 transition-colors z-50 group"
          title="左右拖动调整宽度"
        >
          <div className="w-0.5 h-8 bg-white/20 rounded-full mx-auto my-auto group-hover:bg-amber-400 transition-colors" />
        </div>
      )}

      {/* Sidecar Top Bar / Drag Handle */}
      <div
        onMouseDown={handleHeaderMouseDown}
        className={`flex items-center justify-between px-3.5 py-2.5 border-b border-white/10 bg-white/[0.02] shrink-0 ${
          isFloating ? 'cursor-move' : 'cursor-grab active:cursor-grabbing'
        }`}
        title={isFloating ? '按住此处拖拽移动自由窗口' : '按住此处可直接拖拽出来成为自由窗口'}
      >
        {/* Left: Mode Icon & Tabs */}
        <div className="flex items-center gap-1.5">
          <div
            className="flex items-center justify-center p-1 rounded-md text-amber-400 bg-amber-400/10 border border-amber-400/20 shrink-0"
            title={isFloating ? '自由悬浮模式' : '停靠模式 (按住拖出)'}
          >
            <Bot className="w-3.5 h-3.5" />
          </div>

          {/* Navigation Tabs */}
          <div className="flex items-center gap-1 bg-black/40 p-0.5 rounded-lg border border-white/5">
            <button
              onClick={() => setActiveTab('chat')}
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-all ${
                activeTab === 'chat'
                  ? 'bg-white/15 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Sparkles className="w-3 h-3 text-amber-400" />
              <span>助手</span>
            </button>
            <button
              onClick={() => setActiveTab('brainstorm')}
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-all ${
                activeTab === 'brainstorm'
                  ? 'bg-white/15 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Zap className="w-3 h-3 text-cyan-400" />
              <span>风暴</span>
            </button>
            <button
              onClick={() => setActiveTab('mcp')}
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-all ${
                activeTab === 'mcp'
                  ? 'bg-white/15 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Server className="w-3 h-3 text-slate-400" />
              <span>MCP</span>
            </button>
          </div>
        </div>

        {/* Center: Subtle Drag Handle Indicator */}
        <div className="hidden sm:flex items-center justify-center px-2 py-1 text-slate-500 hover:text-slate-300 transition-colors">
          <GripHorizontal className="w-4 h-4 opacity-50" />
        </div>

        {/* Right: Protocol pill + Window Actions */}
        <div className="flex items-center gap-1 shrink-0">
          {/* Model Protocol Badge */}
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-black/40 hover:bg-white/10 border border-white/10 text-slate-300 text-[10px] font-mono transition-all max-w-[110px] truncate"
            title="点击前往首选项配置 Agent 接口模型与鉴权"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
            <span className="truncate">
              {agentProtocol === 'anthropic-claude' ? 'Claude' : 'OpenAI'}: {agentModel}
            </span>
          </button>

          {/* New Chat Session Button */}
          {activeTab === 'chat' && (
            <button
              onClick={() => createSession()}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
              title="开启新对话"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Detach / Dock Mode Switcher */}
          <button
            onClick={handleToggleMode}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            title={isFloating ? '重新停靠至右侧 (Dock)' : '脱离为自由浮动窗口 (Detach)'}
          >
            {isFloating ? (
              <PanelRight className="w-3.5 h-3.5 text-amber-400" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>

          {/* Close / Minimize Button */}
          <button
            onClick={() => setSidecarOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-white/10 transition-colors"
            title="关闭助手窗口 (Ctrl + J)"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Sessions Bar & Persona Switcher (Chat tab only) */}
      {activeTab === 'chat' && (
        <div className="relative px-3.5 py-1.5 border-b border-white/5 flex items-center justify-between text-xs bg-black/20 gap-2 shrink-0">
          {/* Session Selector */}
          <button
            onClick={() => {
              setShowSessionMenu(!showSessionMenu);
              setShowPersonaMenu(false);
            }}
            className="flex items-center gap-1 font-medium text-slate-300 hover:text-white truncate max-w-[150px]"
          >
            <History className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">{activeSession?.title || '会话列表'}</span>
            <ChevronDown className="w-3 h-3 text-slate-500 shrink-0" />
          </button>

          {/* Persona Selector */}
          <button
            onClick={() => {
              setShowPersonaMenu(!showPersonaMenu);
              setShowSessionMenu(false);
            }}
            className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-[11px] truncate max-w-[160px] transition-all"
            title="切换当前对话导师视角"
          >
            <span className="shrink-0">
              {activePersonaId === 'all'
                ? '🌐'
                : AGENT_PERSONAS.find((p) => p.id === activePersonaId)?.avatar || '👤'}
            </span>
            <span className="truncate font-medium">
              {activePersonaId === 'all'
                ? '全能架构师'
                : AGENT_PERSONAS.find((p) => p.id === activePersonaId)?.tag || '导师'}
            </span>
            <ChevronDown className="w-3 h-3 text-slate-500 shrink-0" />
          </button>

          {/* Session Switcher Popover */}
          {showSessionMenu && (
            <div className="absolute top-9 left-3.5 right-3.5 z-50 bg-[#121622] border border-white/15 rounded-xl shadow-2xl p-2 space-y-1">
              <div className="text-[11px] text-slate-400 px-2 py-1 font-mono">HISTORY SESSIONS</div>
              <div className="max-h-52 overflow-y-auto space-y-1">
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    onClick={() => {
                      selectSession(s.id);
                      setShowSessionMenu(false);
                    }}
                    className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors ${
                      s.id === activeSession?.id
                        ? 'bg-amber-400/15 text-amber-300 border border-amber-400/30'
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
            <div className="absolute top-9 right-3.5 w-60 z-50 bg-[#121622] border border-white/15 rounded-xl shadow-2xl p-2 space-y-1">
              <div className="text-[11px] text-slate-400 px-2 py-1 font-mono">
                SELECT AGENT PERSONA
              </div>
              <div
                onClick={() => {
                  setActivePersonaId('all');
                  setShowPersonaMenu(false);
                  toast('已切换为【全能视觉创作架构师】视角', 'info');
                }}
                className={`flex items-center gap-2 p-2 rounded-lg cursor-pointer transition-colors ${
                  activePersonaId === 'all'
                    ? 'bg-amber-400/15 text-amber-300 border border-amber-400/30'
                    : 'text-slate-300 hover:bg-white/5'
                }`}
              >
                <span className="text-base">🌐</span>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-xs text-white">全能视觉架构师 (默认)</div>
                  <div className="text-[10px] text-slate-400 truncate">综合推敲光影构图与分支</div>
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
                  className={`flex items-center gap-2 p-2 rounded-lg cursor-pointer transition-colors ${
                    activePersonaId === p.id
                      ? 'bg-amber-400/15 text-amber-300 border border-amber-400/30'
                      : 'text-slate-300 hover:bg-white/5'
                  }`}
                >
                  <span className="text-base">{p.avatar}</span>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-xs text-white flex items-center justify-between">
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
      <div className="flex-1 flex flex-col overflow-hidden min-h-0">
        {activeTab === 'chat' && (
          <>
            {/* Chat Messages */}
            <div className="flex-1 overflow-y-auto min-h-0">
              <ChatMessageList
                messages={activeSession?.messages || []}
                isStreaming={isStreaming}
              />
            </div>

            {/* Pending Image Preview Badge */}
            {pendingImage && (
              <div className="mx-3.5 mb-2 p-2 rounded-lg bg-white/[0.03] border border-amber-400/30 flex items-center justify-between gap-3 text-xs shrink-0">
                <div className="flex items-center gap-2 truncate">
                  <img
                    src={pendingImage}
                    alt="Attachment"
                    className="w-8 h-8 rounded object-cover border border-white/15 shrink-0"
                  />
                  <span className="text-amber-300 truncate">已载入参考视觉源图 (多模态看图)</span>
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
            <div className="px-3.5 py-1 flex items-center justify-between bg-black/30 border-t border-white/5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (inputText.trim()) {
                    setBrainstormConcept(inputText.trim());
                  }
                  setActiveTab('brainstorm');
                }}
                className="flex items-center gap-1.5 text-[11px] text-amber-300 hover:text-amber-200 transition-colors font-medium group"
              >
                <Zap className="w-3.5 h-3.5 text-amber-400 group-hover:scale-110 transition-transform" />
                <span>开启 4 大专家协同头脑风暴会议</span>
              </button>
            </div>

            {/* Input Box Area */}
            <div className="p-3 border-t border-white/10 bg-[#07090f]/90 shrink-0">
              <div className="relative rounded-xl bg-black/40 border border-white/10 p-2 focus-within:border-amber-400 transition-all">
                <textarea
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="向导师描述构想，或针对参考图提问..."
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
                  <label className="flex items-center gap-1 px-2 py-1 rounded-md text-slate-400 hover:text-white hover:bg-white/5 cursor-pointer text-xs transition-colors">
                    <Paperclip className="w-3.5 h-3.5" />
                    <span className="text-[11px]">参考图</span>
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
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-black text-xs font-semibold shadow-sm transition-all active:scale-95"
                  >
                    <span>发送</span>
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <p className="text-[10px] text-slate-500 mt-1 text-center font-mono">
                ENTER 发送 · SHIFT+ENTER 换行 · 卡片支持一键填入画布
              </p>
            </div>
          </>
        )}

        {/* Brainstorm Tab Content */}
        {activeTab === 'brainstorm' && (
          <div className="flex-1 overflow-y-auto min-h-0">
            <BrainstormPanel />
          </div>
        )}

        {/* MCP Tab Content */}
        {activeTab === 'mcp' && (
          <div className="flex-1 overflow-y-auto p-4 min-h-0">
            <MCPConfigPanel />
          </div>
        )}
      </div>

      {/* Floating Mode Bottom-Right Resize Handle */}
      {isFloating && (
        <div
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            resizeFloatingRef.current = {
              startX: e.clientX,
              startY: e.clientY,
              initialW: floatingSize.width,
              initialH: floatingSize.height,
            };
            setIsResizingFloating(true);
          }}
          className="absolute bottom-1 right-1 w-4 h-4 cursor-se-resize flex items-end justify-end p-0.5 text-slate-500 hover:text-amber-400 transition-colors z-50"
          title="拖动调整窗口高宽"
        >
          <svg className="w-2.5 h-2.5" viewBox="0 0 6 6" fill="currentColor">
            <circle cx="5" cy="5" r="0.75" />
            <circle cx="5" cy="2.5" r="0.75" />
            <circle cx="2.5" cy="5" r="0.75" />
          </svg>
        </div>
      )}
    </aside>
  );
};
