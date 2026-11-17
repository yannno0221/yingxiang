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
  Cpu,
  RefreshCw,
  DownloadCloud,
  Check,
  Settings,
  Laptop,
  Cloud,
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

  const agentExecutionMode = useSettingsStore((s) => s.agentExecutionMode || 'direct-api');
  const desktopAgentType = useSettingsStore((s) => s.desktopAgentType || 'workbuddy');
  const sidecarShortcut = useSettingsStore((s) => s.sidecarShortcut);
  const agentProtocol = useSettingsStore((s) => s.agentProtocol);
  const agentModel = useSettingsStore((s) => s.agentModel);
  const availableAgentModels = useSettingsStore((s) => s.availableAgentModels);
  const fetchAgentModels = useSettingsStore((s) => s.fetchAgentModels);
  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const setSettingsOpen = useSettingsStore((s) => s.setSettingsOpen);
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<'chat' | 'brainstorm' | 'mcp'>('chat');
  const [inputText, setInputText] = useState('');
  const [showSessionMenu, setShowSessionMenu] = useState(false);
  const [showPersonaMenu, setShowPersonaMenu] = useState(false);
  const [showModelMenu, setShowModelMenu] = useState(false);
  const [isFetchingModels, setIsFetchingModels] = useState(false);
  const [customModelText, setCustomModelText] = useState('');
  const modelMenuRef = useRef<HTMLDivElement>(null);

  // Close model menu when clicked outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (modelMenuRef.current && !modelMenuRef.current.contains(e.target as Node)) {
        setShowModelMenu(false);
      }
    };
    if (showModelMenu) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showModelMenu]);

  const handleSelectModel = (model: string) => {
    const trimmed = model.trim();
    if (!trimmed) return;
    updateSettings({ agentModel: trimmed });
    setShowModelMenu(false);
    setCustomModelText('');
    toast(`已将灵感助手模型切换为: ${trimmed}`, 'success');
  };

  const handlePullOnlineModels = async (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setIsFetchingModels(true);
    try {
      const res = await fetchAgentModels();
      if (res.ok) {
        toast(res.message, 'success');
      } else {
        toast(res.message, 'error');
      }
    } finally {
      setIsFetchingModels(false);
    }
  };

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
        isDraggingWindow ? 'ring-2 ring-white/30 shadow-white/5' : ''
      }`}
    >
      {/* Left resize handle (Only active in Docked mode) */}
      {!isFloating && (
        <div
          onMouseDown={() => setIsResizingDocked(true)}
          className="absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-white/30 transition-colors z-50 group"
          title="左右拖动调整宽度"
        >
          <div className="w-0.5 h-8 bg-white/20 rounded-full mx-auto my-auto group-hover:bg-white transition-colors" />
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
            className="flex items-center justify-center p-1 rounded-md text-white bg-white/10 border border-white/15 shrink-0"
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
              <Sparkles className="w-3 h-3 text-white" />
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

        {/* Right: Model Selector & Window Actions */}
        {/* Right: Model Selector & Window Actions */}
        <div className="flex items-center gap-1 shrink-0">
          {/* Model / Local Host Agent Status Pill */}
          {agentExecutionMode === 'desktop-agent' ? (
            <button
              type="button"
              onClick={() => setSettingsOpen(true, 'api')}
              className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white text-[10px] font-mono transition-all max-w-[140px] truncate shadow-sm group"
              title="当前助手由本地宿主 Agent (如 WorkBuddy) 代理托管，推理完全由本地电脑承担。点击前往设置调试"
            >
              <Laptop className="w-3 h-3 text-white shrink-0" />
              <span className="truncate font-semibold">
                {desktopAgentType === 'workbuddy' ? 'WorkBuddy 代理' : desktopAgentType === 'claude-cli' ? 'Claude 代理' : '本地 Agent'}
              </span>
            </button>
          ) : (
            <div className="relative" ref={modelMenuRef}>
              <button
                type="button"
                onClick={() => setShowModelMenu(!showModelMenu)}
                className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-black/60 hover:bg-white/10 border border-white/10 text-slate-200 text-[10px] font-mono transition-all max-w-[130px] truncate shadow-sm group"
                title={`当前助手模型: ${agentModel} (点击切换或在线拉取)`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0 group-hover:animate-ping" />
                <span className="truncate font-medium">{agentModel}</span>
                <ChevronDown className={`w-3 h-3 text-slate-400 shrink-0 transition-transform ${showModelMenu ? 'rotate-180' : ''}`} />
              </button>

              {/* Model Selection Dropdown Popover */}
              {showModelMenu && (
                <div className="absolute right-0 top-full mt-1.5 w-72 z-50 rounded-xl bg-[#0e111a]/98 backdrop-blur-2xl border border-white/20 p-2.5 shadow-2xl text-xs space-y-2.5 animate-in fade-in-0 duration-150">
                  <div className="flex items-center justify-between pb-1.5 border-b border-white/10">
                    <div className="flex items-center gap-1.5 text-slate-200 font-medium text-[11px]">
                      <Cpu className="w-3.5 h-3.5 text-white" />
                      <span>选择助手对话模型</span>
                    </div>
                    <button
                      type="button"
                      onClick={handlePullOnlineModels}
                      disabled={isFetchingModels}
                      className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-white text-[10px] transition-colors disabled:opacity-50"
                      title="从已配置的 Key 在线拉取所有可用模型"
                    >
                      <RefreshCw className={`w-2.5 h-2.5 ${isFetchingModels ? 'animate-spin' : ''}`} />
                      <span>{isFetchingModels ? '拉取中...' : '在线拉取'}</span>
                    </button>
                  </div>

                  {/* Protocol summary */}
                  <div className="flex items-center justify-between px-2 py-1 rounded bg-black/40 border border-white/5 text-[10px] text-slate-400">
                    <span>协议: {agentProtocol === 'anthropic-claude' ? 'Claude API' : 'OpenAI 兼容'}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowModelMenu(false);
                        setSettingsOpen(true, 'api');
                      }}
                      className="text-slate-300 hover:text-white underline flex items-center gap-0.5"
                    >
                      <Settings className="w-2.5 h-2.5" />
                      <span>设置密钥</span>
                    </button>
                  </div>

                  {/* Online models from user's Key */}
                  {availableAgentModels && availableAgentModels.length > 0 ? (
                    <div>
                      <div className="text-[10px] text-cyan-400 font-mono font-medium px-1 mb-1">
                        在线检测模型 ({availableAgentModels.length})
                      </div>
                      <div className="max-h-36 overflow-y-auto space-y-0.5 pr-1">
                        {availableAgentModels.map((m) => {
                          const isCur = agentModel === m;
                          return (
                            <button
                              key={m}
                              type="button"
                              onClick={() => handleSelectModel(m)}
                              className={`w-full px-2 py-1.5 rounded text-left font-mono text-[11px] flex items-center justify-between transition-colors ${
                                isCur
                                  ? 'bg-white text-black font-semibold shadow-sm'
                                  : 'text-slate-200 hover:bg-white/10'
                              }`}
                            >
                              <span className="truncate">{m}</span>
                              {isCur && <Check className="w-3 h-3 text-black shrink-0 ml-1" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="p-2 text-center text-[11px] text-slate-400">
                      暂未拉取在线模型，可点击右上角【在线拉取】或在下方直接输入模型名称
                    </div>
                  )}

                  {/* Custom Model Input */}
                  <div className="pt-1.5 border-t border-white/10">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (customModelText.trim()) {
                          handleSelectModel(customModelText.trim());
                        }
                      }}
                      className="flex items-center gap-1"
                    >
                      <input
                        type="text"
                        value={customModelText}
                        onChange={(e) => setCustomModelText(e.target.value)}
                        placeholder="手动填入自定义模型名称..."
                        className="flex-1 bg-black/60 border border-white/15 rounded px-2 py-1 text-[11px] font-mono text-white placeholder-slate-500 focus:outline-none focus:border-white/50"
                      />
                      <button
                        type="submit"
                        disabled={!customModelText.trim()}
                        className="px-2 py-1 rounded bg-white text-black font-semibold text-[10px] hover:bg-slate-200 disabled:opacity-30 shrink-0"
                      >
                        确定
                      </button>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}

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
              <PanelRight className="w-3.5 h-3.5 text-white" />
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
            className="flex items-center gap-1 font-medium text-slate-300 hover:text-white truncate max-w-[130px]"
          >
            <History className="w-3.5 h-3.5 text-white shrink-0" />
            <span className="truncate">{activeSession?.title || '会话列表'}</span>
            <ChevronDown className="w-3 h-3 text-slate-500 shrink-0" />
          </button>

          {/* Quick Model / Desktop Agent Selector in Sessions bar */}
          {agentExecutionMode === 'desktop-agent' ? (
            <button
              onClick={() => setSettingsOpen(true, 'api')}
              className="flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white/5 hover:bg-white/10 border border-white/10 text-white text-[10px] font-mono truncate max-w-[140px] transition-all"
              title="当前由本地宿主 Agent (如 WorkBuddy) 代理托管，点击前往设置"
            >
              <Laptop className="w-3 h-3 text-white shrink-0" />
              <span className="truncate">{desktopAgentType === 'workbuddy' ? 'WorkBuddy' : desktopAgentType}</span>
            </button>
          ) : (
            <button
              onClick={() => setShowModelMenu(!showModelMenu)}
              className="flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-[10px] font-mono truncate max-w-[120px] transition-all"
              title="点击切换助手模型"
            >
              <Cpu className="w-3 h-3 text-emerald-400 shrink-0" />
              <span className="truncate">{agentModel}</span>
              <ChevronDown className="w-2.5 h-2.5 text-slate-500 shrink-0" />
            </button>
          )}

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
                        ? 'bg-white/10 text-white border border-white/20'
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
                    ? 'bg-white/10 text-white border border-white/20'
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
                      ? 'bg-white/10 text-white border border-white/20'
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
              <div className="mx-3.5 mb-2 p-2 rounded-lg bg-white/[0.03] border border-white/20 flex items-center justify-between gap-3 text-xs shrink-0">
                <div className="flex items-center gap-2 truncate">
                  <img
                    src={pendingImage}
                    alt="Attachment"
                    className="w-8 h-8 rounded object-cover border border-white/15 shrink-0"
                  />
                  <span className="text-white truncate">已载入参考视觉源图 (多模态看图)</span>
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
                className="flex items-center gap-1.5 text-[11px] text-slate-300 hover:text-white transition-colors font-medium group"
              >
                <Zap className="w-3.5 h-3.5 text-white group-hover:scale-110 transition-transform" />
                <span>开启 4 大专家协同头脑风暴会议</span>
              </button>
            </div>

            {/* Input Box Area */}
            <div className="p-3 border-t border-white/10 bg-[#07090f]/90 shrink-0">
              <div className="relative rounded-xl bg-black/40 border border-white/10 p-2 focus-within:border-white/40 transition-all">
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
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white hover:bg-neutral-200 disabled:opacity-30 text-black text-xs font-semibold shadow-sm transition-all active:scale-95"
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
          className="absolute bottom-1 right-1 w-4 h-4 cursor-se-resize flex items-end justify-end p-0.5 text-slate-500 hover:text-white transition-colors z-50"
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
