import React, { useState, useEffect, useRef } from 'react';
import {
  Server,
  Plus,
  Send,
  X,
  History,
  Trash2,
  ChevronDown,
  Paperclip,
  Maximize2,
  Minimize2,
  GripHorizontal,
  Bot,
  BookOpen,
  PanelRightClose,
  PanelRight,
  Cpu,
  RefreshCw,
  DownloadCloud,
  Check,
  Settings,
  Laptop,
  Cloud,
  Zap,
  Coins,
} from 'lucide-react';
import { useAgentStore } from '../../store/agentStore';
import { useSettingsStore } from '../../store/settingsStore';
import { ChatMessageList } from './ChatMessageList';
import { AgentSkillsModal } from './AgentSkillsModal';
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

  const [inputText, setInputText] = useState('');
  const [showSessionMenu, setShowSessionMenu] = useState(false);
  const [showSkillsManager, setShowSkillsManager] = useState(false);
  const [showModelMenu, setShowModelMenu] = useState(false);
  const [isFetchingModels, setIsFetchingModels] = useState(false);
  const [customModelText, setCustomModelText] = useState('');
  const modelMenuRef = useRef<HTMLDivElement>(null);

  const sessionTotalUsage = React.useMemo(() => {
    if (!activeSession?.messages) return null;
    let totalTokens = 0;
    let totalCostUsd = 0;
    let totalPoints = 0;
    let hasPoints = false;
    let hasTokens = false;
    let hasProviderManaged = false;
    let totalProviderCredits = 0;
    let hasProviderCredits = false;

    for (const m of activeSession.messages) {
      if (m.usage) {
        if (m.usage.billingType === 'points') {
          hasPoints = true;
          totalPoints += m.usage.pointsCost ?? 1;
        } else if (m.usage.billingType === 'provider-managed') {
          hasProviderManaged = true;
          totalTokens += m.usage.totalTokens ?? 0;
          if (Number.isFinite(m.usage.providerCredits)) { totalProviderCredits += m.usage.providerCredits!; hasProviderCredits = true; }
        } else {
          hasTokens = true;
          totalTokens += m.usage.totalTokens ?? 0;
          totalCostUsd += m.usage.costUsd ?? 0;
        }
      }
    }

    if (!hasPoints && !hasTokens && !hasProviderManaged) return null;
    return { totalTokens, totalCostUsd, totalPoints, hasPoints, hasTokens, hasProviderManaged, totalProviderCredits, hasProviderCredits };
  }, [activeSession?.messages]);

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

  type ResizeDirection = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

  const resizeFloatingRef = useRef<{
    startX: number;
    startY: number;
    initialPosX: number;
    initialPosY: number;
    initialW: number;
    initialH: number;
    direction: ResizeDirection;
  }>({
    startX: 0,
    startY: 0,
    initialPosX: 0,
    initialPosY: 0,
    initialW: 0,
    initialH: 0,
    direction: 'se',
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

  // Handle Floating Window Size Resizing (Full 8-Directional Resizing with Position Compensation & Safety Bounds)
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizingFloating) return;

      const deltaX = e.clientX - resizeFloatingRef.current.startX;
      const deltaY = e.clientY - resizeFloatingRef.current.startY;
      const { initialPosX, initialPosY, initialW, initialH, direction } = resizeFloatingRef.current;

      const minW = 360;
      const maxW = Math.max(minW, Math.min(1280, window.innerWidth - 30));
      const minH = 460;
      const maxH = Math.max(minH, Math.min(1200, window.innerHeight - 30));

      let newWidth = initialW;
      let newHeight = initialH;
      let newPosX = initialPosX;
      let newPosY = initialPosY;

      // 1. 水平方向计算 (E: 右侧向外延伸; W: 左侧向外延伸并位移 X)
      if (direction.includes('e')) {
        newWidth = Math.max(minW, Math.min(maxW, initialW + deltaX));
      } else if (direction.includes('w')) {
        const desiredW = initialW - deltaX;
        newWidth = Math.max(minW, Math.min(maxW, desiredW));
        const actualDeltaW = newWidth - initialW;
        newPosX = Math.max(10, initialPosX - actualDeltaW);
      }

      // 2. 垂直方向计算 (S: 底侧向外延伸; N: 顶侧向外延伸并位移 Y)
      if (direction.includes('s')) {
        newHeight = Math.max(minH, Math.min(maxH, initialH + deltaY));
      } else if (direction.includes('n')) {
        const desiredH = initialH - deltaY;
        newHeight = Math.max(minH, Math.min(maxH, desiredH));
        const actualDeltaH = newHeight - initialH;
        newPosY = Math.max(10, initialPosY - actualDeltaH);
      }

      setFloatingSize({ width: newWidth, height: newHeight });
      if (newPosX !== initialPosX || newPosY !== initialPosY) {
        setFloatingPosition({ x: newPosX, y: newPosY });
      }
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
  }, [isResizingFloating, setFloatingSize, setFloatingPosition]);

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
    <>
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
        {/* Left: Mode Icon & Pure Title */}
        <div className="flex items-center gap-2">
          <div
            className="flex items-center justify-center p-1 rounded-md text-white bg-white/10 border border-white/15 shrink-0 shadow-sm"
            title={isFloating ? '自由悬浮模式 (可拖拽移动)' : '停靠模式 (按住此处可拖拽为自由浮窗)'}
          >
            <Bot className="w-3.5 h-3.5" />
          </div>
          <span className="font-semibold text-xs text-slate-100 tracking-tight">灵感智能体</span>
          <button
            type="button"
            aria-label="管理助手技能"
            title="管理助手技能"
            onMouseDown={(event) => event.stopPropagation()}
            onClick={(event) => { event.stopPropagation(); setShowSkillsManager(true); }}
            className="inline-flex items-center gap-1 rounded-md border border-white/10 px-1.5 py-1 text-[9px] text-neutral-400 hover:border-white/25 hover:bg-white/[0.06] hover:text-white"
          >
            <BookOpen className="h-3 w-3" />Skills
          </button>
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
              title={desktopAgentType === 'codebuddy-cli' ? '由本机 CodeBuddy CLI 中国站账号和 CLI 模型配置处理；点击查看接入设置' : '当前由本地宿主 Agent 代理托管；点击前往设置调试'}
            >
              <Laptop className="w-3 h-3 text-white shrink-0" />
              <span className="truncate font-semibold">
                {desktopAgentType === 'codebuddy-cli' ? 'CodeBuddy CLI' : desktopAgentType === 'workbuddy' ? 'WorkBuddy HTTP' : desktopAgentType === 'claude-cli' ? 'Claude 代理' : '本地 Agent'}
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
          <button
            onClick={() => createSession()}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            title="开启新对话"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>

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

      {/* Sessions Bar & Quick Selector */}
      <div className="relative px-3.5 py-1.5 border-b border-white/5 flex items-center justify-between text-xs bg-black/20 gap-2 shrink-0">
          {/* Session Selector */}
          <button
            onClick={() => setShowSessionMenu(!showSessionMenu)}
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
              title={desktopAgentType === 'codebuddy-cli' ? 'CodeBuddy CLI 使用其中国站账号、模型配置与额度；点击查看连接状态' : '当前由所选本地 Agent 处理；点击前往连接设置'}
            >
              <Laptop className="w-3 h-3 text-white shrink-0" />
              <span className="truncate">{desktopAgentType === 'codebuddy-cli' ? 'CodeBuddy CLI' : desktopAgentType === 'workbuddy' ? 'WorkBuddy' : desktopAgentType}</span>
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

          {/* Session Cumulative Consumption Badge */}
          {sessionTotalUsage && (
            <div
              className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/10 text-[10px] font-mono select-none"
              title="当前会话累计消耗统计"
            >
              {sessionTotalUsage.hasProviderManaged && <span className="text-slate-300">CodeBuddy 账号额度{sessionTotalUsage.totalTokens ? ` · ${sessionTotalUsage.totalTokens.toLocaleString()} Tok` : ''}</span>}
              {sessionTotalUsage.hasProviderManaged && sessionTotalUsage.hasTokens && <span className="text-slate-600">·</span>}
              {sessionTotalUsage.hasPoints && (
                <span className="text-amber-400 flex items-center gap-1">
                  <Zap className="w-2.5 h-2.5 fill-amber-400/20" />
                  <span>累计 {sessionTotalUsage.totalPoints} 算力点</span>
                </span>
              )}
              {sessionTotalUsage.hasPoints && sessionTotalUsage.hasTokens && (
                <span className="text-slate-600">·</span>
              )}
              {sessionTotalUsage.hasTokens && (
                <span className="text-emerald-400 flex items-center gap-1">
                  <Coins className="w-2.5 h-2.5" />
                  <span>{sessionTotalUsage.totalTokens.toLocaleString()} Tok (${sessionTotalUsage.totalCostUsd.toFixed(4)})</span>
                </span>
              )}
            </div>
          )}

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
        </div>

      {/* Main Chat Workspace */}
      <div className="flex-1 flex flex-col overflow-hidden min-h-0">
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

            {/* Input Box Area */}
            <div className="p-3 border-t border-white/10 bg-[#07090f]/90 shrink-0">
              <div className="relative rounded-xl bg-black/40 border border-white/10 p-2 focus-within:border-white/40 transition-all">
                <textarea
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="向智能体提问任何问题，逻辑推理、代码编写或探讨画面构想..."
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
                ENTER 发送 · SHIFT+ENTER 换行
              </p>
            </div>
          </div>

      {/* Floating Mode Full 8-Directional Resize Handles */}
      {isFloating && (
        <>
          {/* Top Edge Handle (N) */}
          <div
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              resizeFloatingRef.current = {
                startX: e.clientX,
                startY: e.clientY,
                initialPosX: floatingPosition.x,
                initialPosY: floatingPosition.y,
                initialW: floatingSize.width,
                initialH: floatingSize.height,
                direction: 'n',
              };
              setIsResizingFloating(true);
            }}
            className="absolute -top-1.5 left-4 right-4 h-3 cursor-ns-resize hover:bg-white/20 transition-colors z-40"
            title="上下拖拽向上调节高度"
          />

          {/* Bottom Edge Handle (S) */}
          <div
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              resizeFloatingRef.current = {
                startX: e.clientX,
                startY: e.clientY,
                initialPosX: floatingPosition.x,
                initialPosY: floatingPosition.y,
                initialW: floatingSize.width,
                initialH: floatingSize.height,
                direction: 's',
              };
              setIsResizingFloating(true);
            }}
            className="absolute -bottom-1.5 left-4 right-4 h-3 cursor-ns-resize hover:bg-white/20 transition-colors z-40"
            title="上下拖拽向下调节高度"
          />

          {/* Left Edge Handle (W) */}
          <div
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              resizeFloatingRef.current = {
                startX: e.clientX,
                startY: e.clientY,
                initialPosX: floatingPosition.x,
                initialPosY: floatingPosition.y,
                initialW: floatingSize.width,
                initialH: floatingSize.height,
                direction: 'w',
              };
              setIsResizingFloating(true);
            }}
            className="absolute top-4 -left-1.5 bottom-4 w-3 cursor-ew-resize hover:bg-white/20 transition-colors z-40"
            title="左右拖拽向左调节宽度"
          />

          {/* Right Edge Handle (E) */}
          <div
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              resizeFloatingRef.current = {
                startX: e.clientX,
                startY: e.clientY,
                initialPosX: floatingPosition.x,
                initialPosY: floatingPosition.y,
                initialW: floatingSize.width,
                initialH: floatingSize.height,
                direction: 'e',
              };
              setIsResizingFloating(true);
            }}
            className="absolute top-4 -right-1.5 bottom-4 w-3 cursor-ew-resize hover:bg-white/20 transition-colors z-40"
            title="左右拖拽向右调节宽度"
          />

          {/* Top-Left Corner Handle (NW) */}
          <div
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              resizeFloatingRef.current = {
                startX: e.clientX,
                startY: e.clientY,
                initialPosX: floatingPosition.x,
                initialPosY: floatingPosition.y,
                initialW: floatingSize.width,
                initialH: floatingSize.height,
                direction: 'nw',
              };
              setIsResizingFloating(true);
            }}
            className="absolute -top-2 -left-2 w-5 h-5 cursor-nwse-resize z-50 hover:bg-white/30 rounded-full transition-colors"
            title="左上角自由缩放高宽"
          />

          {/* Top-Right Corner Handle (NE) */}
          <div
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              resizeFloatingRef.current = {
                startX: e.clientX,
                startY: e.clientY,
                initialPosX: floatingPosition.x,
                initialPosY: floatingPosition.y,
                initialW: floatingSize.width,
                initialH: floatingSize.height,
                direction: 'ne',
              };
              setIsResizingFloating(true);
            }}
            className="absolute -top-2 -right-2 w-5 h-5 cursor-nesw-resize z-50 hover:bg-white/30 rounded-full transition-colors"
            title="右上角自由缩放高宽"
          />

          {/* Bottom-Left Corner Handle (SW) */}
          <div
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              resizeFloatingRef.current = {
                startX: e.clientX,
                startY: e.clientY,
                initialPosX: floatingPosition.x,
                initialPosY: floatingPosition.y,
                initialW: floatingSize.width,
                initialH: floatingSize.height,
                direction: 'sw',
              };
              setIsResizingFloating(true);
            }}
            className="absolute -bottom-2 -left-2 w-5 h-5 cursor-nesw-resize z-50 hover:bg-white/30 rounded-full transition-colors"
            title="左下角自由缩放高宽"
          />

          {/* Bottom-Right Corner Handle (SE) with Hallmark subtle tactile dots */}
          <div
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              resizeFloatingRef.current = {
                startX: e.clientX,
                startY: e.clientY,
                initialPosX: floatingPosition.x,
                initialPosY: floatingPosition.y,
                initialW: floatingSize.width,
                initialH: floatingSize.height,
                direction: 'se',
              };
              setIsResizingFloating(true);
            }}
            className="absolute bottom-1 right-1 w-6 h-6 cursor-nwse-resize flex items-end justify-end p-1 text-slate-500 hover:text-white transition-colors z-50 group"
            title="右下角自由缩放高宽 (支持最小 360x460 至最大自适应尺寸)"
          >
            <div className="flex flex-col items-end gap-0.5 opacity-60 group-hover:opacity-100 transition-opacity">
              <span className="w-1 h-1 rounded-full bg-current" />
              <div className="flex items-center gap-0.5">
                <span className="w-1 h-1 rounded-full bg-current" />
                <span className="w-1 h-1 rounded-full bg-current" />
              </div>
            </div>
          </div>
        </>
      )}
    </aside>
    {showSkillsManager && <AgentSkillsModal onClose={() => setShowSkillsManager(false)} />}
    </>
  );
};
