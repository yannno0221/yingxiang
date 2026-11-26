import React, { useState, useEffect, useRef } from 'react';
import { CanvasImage } from '../common/CanvasImage';
import { WebImageAssetService } from '../../services/webImageAssets';
import { DesktopAdapter } from '../../services/desktopAdapter';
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
import { ThemeToggleButton } from '../common/ThemeToggleButton';
import { matchAgentSkillCommand } from '../../services/agentSkills';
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
  const agentSkills = useSettingsStore((s) => s.agentSkills || []);
  const sidecarShortcut = useSettingsStore((s) => s.sidecarShortcut);
  const agentProtocol = useSettingsStore((s) => s.agentProtocol);
  const agentModel = useSettingsStore((s) => s.agentModel);
  const availableAgentModels = useSettingsStore((s) => s.availableAgentModels);
  const fetchAgentModels = useSettingsStore((s) => s.fetchAgentModels);
  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const setSettingsOpen = useSettingsStore((s) => s.setSettingsOpen);
  const { toast } = useToast();

  const toolbarBottom = typeof document !== 'undefined'
    ? Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--studio-toolbar-bottom')) || 88
    : 88;

  const [inputText, setInputText] = useState('');
  const [showSessionMenu, setShowSessionMenu] = useState(false);
  const [showSkillsManager, setShowSkillsManager] = useState(false);
  const [showSkillPicker, setShowSkillPicker] = useState(false);
  const [skillPickerIndex, setSkillPickerIndex] = useState(0);
  const [pendingSkillId, setPendingSkillId] = useState<string | null>(null);
  const [skillToDelete, setSkillToDelete] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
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
      const toolbarBottom = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--studio-toolbar-bottom')) || 88;
      const maxY = Math.max(toolbarBottom + 8, window.innerHeight - 100);
      const clampedX = Math.max(10, Math.min(maxX, targetX));
      const clampedY = Math.max(toolbarBottom + 8, Math.min(maxY, targetY));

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
      const toolbarBottom = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--studio-toolbar-bottom')) || 88;
      const maxH = Math.max(minH, Math.min(1200, window.innerHeight - toolbarBottom - 24));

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
        newPosY = Math.max(toolbarBottom + 8, initialPosY - actualDeltaH);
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
    const currentPosY = sidecarMode === 'docked'
      ? (Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--studio-toolbar-bottom')) || 88)
      : floatingPosition.y;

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
      setFloatingPosition({ x: initialFloatingX, y: toolbarBottom + 8 });
      setSidecarMode('floating');
      toast('已切换为自由悬浮窗口模式（按住标题栏可随意拖动）', 'info');
    } else {
      setSidecarMode('docked');
      toast('已重新停靠在右侧抽屉栏（位于顶栏下方，不遮挡任何功能）', 'info');
    }
  };

  const slashQuery = inputText.match(/^\/([^\s]*)$/)?.[1] ?? null;
  const enabledSkills = agentSkills.filter((skill) => skill.enabled);
  const skillChoices = !showSkillPicker ? [] : slashQuery === null ? enabledSkills : enabledSkills.filter((skill) =>
    skill.name.toLocaleLowerCase().includes(slashQuery.toLocaleLowerCase()) || skill.description.toLocaleLowerCase().includes(slashQuery.toLocaleLowerCase()));

  const chooseSkill = (skill: (typeof agentSkills)[number]) => {
    setInputText(`/${skill.name} `);
    setPendingSkillId(skill.id);
    setShowSkillPicker(false);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const handleSend = () => {
    if ((!inputText.trim() && !pendingImage) || isStreaming) return;
    const invocation = matchAgentSkillCommand(inputText, agentSkills);
    const textToSend = invocation?.prompt || (invocation ? '请按照此技能处理当前对话任务。' : inputText.trim()) || '请分析这张参考图并提供演化提示词。';
    const skillId = invocation?.skill.id || pendingSkillId || undefined;
    setInputText('');
    setPendingSkillId(null);
    sendMessage(textToSend, skillId);
  };

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (showSkillPicker && skillChoices.length && event.key === 'ArrowDown') {
      event.preventDefault();
      setSkillPickerIndex((index) => (index + 1) % skillChoices.length);
      return;
    }
    if (showSkillPicker && skillChoices.length && event.key === 'ArrowUp') {
      event.preventDefault();
      setSkillPickerIndex((index) => (index - 1 + skillChoices.length) % skillChoices.length);
      return;
    }
    if (showSkillPicker && skillChoices.length && event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      chooseSkill(skillChoices[skillPickerIndex] || skillChoices[0]);
      return;
    }
    if (event.key === 'Escape' && showSkillPicker) {
      setShowSkillPicker(false);
      return;
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  };

  // Handle image upload from computer
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!DesktopAdapter.isDesktop) {
        void WebImageAssetService.store(file).then((assetRef) => {
          setPendingImage(assetRef);
          toast('参考图片已安全保存，Agent 现在可以分析', 'info');
        }).catch((error) => {
          console.warn('Could not store Web Agent reference image:', error);
          toast('浏览器无法保存此图片，请检查网站存储空间或图片格式', 'error');
        });
        e.target.value = '';
        return;
      }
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
        top: `max(calc(var(--studio-toolbar-bottom, 88px) + 8px), ${floatingPosition.y}px)`,
        width: `${floatingSize.width}px`,
        height: `${floatingSize.height}px`,
      }
    : {
        position: 'fixed',
        top: 'var(--studio-toolbar-bottom, 88px)',
        bottom: '14px',
        right: '14px',
        width: `${sidecarWidth}px`,
      };

  return (
    <>
    <aside
      style={containerStyle}
      data-dock={String(!isFloating)}
      className={`z-40 flex flex-col studio-sidecar backdrop-blur-2xl border rounded-2xl transition-shadow select-none text-xs overflow-hidden ${
        isDraggingWindow ? 'ring-2 ring-white/30 shadow-white/5' : ''
      }`}
    >
      {/* Left resize handle (Only active in Docked mode) */}
      {!isFloating && (
        <div
          onMouseDown={() => setIsResizingDocked(true)}
          className="studio-sidecar__dock-resize-hitbox group"
          title="左右拖动调整宽度"
        >
          <div className="studio-sidecar__dock-resize-indicator" />
        </div>
      )}

      {/* Assistant title and window actions */}
      <header
        onMouseDown={handleHeaderMouseDown}
        title={isFloating ? '按住此处拖拽移动自由窗口' : '按住此处可拖拽为自由浮窗'}
        className={`flex shrink-0 items-center justify-between gap-2 border-b border-[var(--color-rule)] bg-white/[0.02] px-3 py-2.5 ${isFloating ? 'cursor-move' : 'cursor-grab active:cursor-grabbing'}`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--color-rule)] bg-white/[0.06] text-[var(--color-ink)]">
            <Bot className="h-4 w-4" />
          </div>
          <div className="min-w-0 leading-tight">
            <h2 className="whitespace-nowrap text-[13px] font-semibold tracking-normal text-[var(--color-ink)]">灵感智能体</h2>
            <p className="mt-0.5 whitespace-nowrap text-[10px] text-[var(--color-muted)]">视觉创作助手</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1" onMouseDown={(event) => event.stopPropagation()}>
          <ThemeToggleButton compact />
          <button type="button" aria-label={isFloating ? '停靠助手' : '浮动助手'} title={isFloating ? '重新停靠' : '脱离为浮窗'} onClick={handleToggleMode} className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--color-rule)] text-[var(--color-muted)] hover:bg-white/[0.08] hover:text-[var(--color-ink)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]">
            {isFloating ? <PanelRight className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
          <button type="button" aria-label="关闭助手" title="关闭助手窗口 (Ctrl + J)" onClick={() => setSidecarOpen(false)} className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--color-rule)] text-[var(--color-muted)] hover:bg-white/[0.08] hover:text-[var(--color-ink)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Current conversation and provider settings */}
      <div className="relative flex shrink-0 items-center justify-between gap-2 studio-sidecar__header border-b px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-[11px] font-medium text-[var(--color-ink-2)]" title={activeSession?.title || '新对话'}>{activeSession?.title || '新对话'}</span>
        </div>
        <div className="flex min-w-0 shrink-0 items-center gap-1.5">
          {/* Model / Local Host Agent Status Pill */}
          {agentExecutionMode === 'desktop-agent' ? (
            <button
              type="button"
              onClick={() => setSettingsOpen(true, 'api')}
              className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white text-[10px] font-mono transition-colors max-w-[140px] truncate shadow-sm group"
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
                className="flex items-center gap-1.5 px-2 py-1 rounded-lg studio-sidecar__model-button border text-[10px] font-mono transition-colors max-w-[130px] truncate shadow-sm group"
                title={`当前助手模型: ${agentModel} (点击切换或在线拉取)`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-ok)] shrink-0 motion-safe:group-hover:animate-ping motion-reduce:group-hover:animate-none" />
                <span className="truncate font-medium">{agentModel}</span>
                <ChevronDown className={`w-3 h-3 text-[var(--color-muted)] shrink-0 transition-transform ${showModelMenu ? 'rotate-180' : ''}`} />
              </button>

              {/* Model Selection Dropdown Popover */}
              {showModelMenu && (
                <div className="absolute right-0 top-full mt-1.5 w-72 z-50 rounded-xl studio-popover border p-2.5 shadow-md text-xs space-y-2.5 animate-in fade-in-0 duration-150">
                  <div className="flex items-center justify-between pb-1.5 border-b border-[var(--color-rule)]">
                    <div className="flex items-center gap-1.5 text-[var(--color-ink-2)] font-medium text-[11px]">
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
                  <div className="flex items-center justify-between px-2 py-1 rounded studio-control-muted border text-[10px]">
                    <span>协议: {agentProtocol === 'anthropic-claude' ? 'Claude API' : 'OpenAI 兼容'}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowModelMenu(false);
                        setSettingsOpen(true, 'api');
                      }}
                      className="text-[var(--color-ink-2)] hover:text-[var(--color-ink)] underline flex items-center gap-0.5"
                    >
                      <Settings className="w-2.5 h-2.5" />
                      <span>设置密钥</span>
                    </button>
                  </div>

                  {/* Online models from user's Key */}
                  {availableAgentModels && availableAgentModels.length > 0 ? (
                    <div>
                      <div className="text-[10px] text-[var(--color-cool)] font-mono font-medium px-1 mb-1">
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
                                  ? 'bg-[var(--color-accent)] text-[var(--color-accent-ink)] font-semibold shadow-sm'
                                  : 'text-[var(--color-ink-2)] hover:bg-[var(--color-toolbar-hover)]'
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
                    <div className="p-2 text-center text-[11px] text-[var(--color-muted)]">
                      暂未拉取在线模型，可点击右上角【在线拉取】或在下方直接输入模型名称
                    </div>
                  )}

                  {/* Custom Model Input */}
                  <div className="pt-1.5 border-t border-[var(--color-rule)]">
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
                        className="flex-1 studio-control-muted rounded px-2 py-1 text-[11px] font-mono placeholder:text-[var(--color-muted)] focus:outline-none focus:border-white/50"
                      />
                      <button
                        type="submit"
                        disabled={!customModelText.trim()}
                        className="px-2 py-1 rounded bg-[var(--color-accent)] text-[var(--color-accent-ink)] font-semibold text-[10px] hover:bg-[var(--color-toolbar-hover)] disabled:opacity-30 shrink-0"
                      >
                        确定
                      </button>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}
          {sessionTotalUsage && <span className="hidden 2xl:inline-block max-w-28 truncate text-[10px] text-[var(--color-muted)]" title="当前对话用量统计">{sessionTotalUsage.totalTokens.toLocaleString()} Tok</span>}
          <button type="button" aria-label="新建对话" title="新建对话" onClick={() => { setPendingSkillId(null); setInputText(''); void createSession(); }} className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--color-rule)] text-[var(--color-muted)] hover:bg-white/[0.08] hover:text-[var(--color-ink)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"><Plus className="h-3.5 w-3.5" /></button>
          <button type="button" aria-label="历史对话" title="选择或删除历史对话" aria-expanded={showSessionMenu} onClick={() => setShowSessionMenu((open) => !open)} className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--color-rule)] text-[var(--color-muted)] hover:bg-white/[0.08] hover:text-[var(--color-ink)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"><History className="h-3.5 w-3.5" /></button>
        </div>
        {showSessionMenu && (
          <div role="dialog" aria-label="历史对话列表" className="absolute left-2 right-2 top-full z-[70] mt-1 max-h-72 overflow-y-auto rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper-2)] p-2 text-[var(--color-ink)] shadow-lg">
            <div className="flex items-center justify-between border-b border-[var(--color-rule)] px-2 pb-2">
              <div><p className="text-xs font-medium">历史对话</p><p className="mt-0.5 text-[10px] text-[var(--color-muted)]">选择继续，或删除不需要的记录</p></div>
              <span className="font-mono text-[10px] text-[var(--color-muted)]">{sessions.length}</span>
            </div>
            {sessions.length ? <div className="mt-1 space-y-0.5">{sessions.map((session) => (
              <div key={session.id} className={`flex items-center gap-1 rounded-md border px-1 ${session.id === activeSession?.id ? 'border-white/20 bg-white/[0.06]' : 'border-transparent hover:bg-white/[0.04]'}`}>
                <button type="button" onClick={() => { void selectSession(session.id); setPendingSkillId(null); setInputText(''); setShowSessionMenu(false); }} className="min-w-0 flex-1 px-2 py-2 text-left focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]">
                  <span className="block truncate text-[11px] text-[var(--color-ink-2)]">{session.title || '新对话'}</span>
                  <span className="mt-0.5 block text-[10px] text-[var(--color-muted)]">{new Date(session.updatedAt).toLocaleString()}</span>
                </button>
                <button type="button" aria-label={`删除对话 ${session.title || '新对话'}`} title="删除此对话" disabled={isStreaming} onClick={() => { if (window.confirm(`确定删除对话“${session.title || '新对话'}”吗？`)) { void deleteSession(session.id); setShowSessionMenu(false); } }} className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-[var(--color-muted)] hover:bg-[var(--color-bad-soft)] hover:text-[var(--color-bad)] disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            ))}</div> : <p className="px-2 py-5 text-center text-[11px] text-[var(--color-muted)]">还没有历史对话</p>}
          </div>
        )}
      </div>

      {/* Conversation and composer */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="min-h-0 flex-1 overflow-y-auto">
          <ChatMessageList messages={activeSession?.messages || []} isStreaming={isStreaming} />
        </div>

        {pendingImage && (
          <div className="mx-3 mb-2 flex shrink-0 items-center justify-between gap-3 rounded-md border border-[var(--color-rule)] bg-white/[0.03] p-2 text-xs">
            <div className="flex min-w-0 items-center gap-2">
              <CanvasImage src={pendingImage} alt="Attachment" className="h-8 w-8 shrink-0 rounded object-cover" />
              <span className="truncate text-[var(--color-ink-2)]">已载入参考图</span>
            </div>
            <button type="button" onClick={() => setPendingImage(null)} aria-label="移除参考图" className="rounded p-1 text-[var(--color-muted)] hover:text-[var(--color-ink)]"><X className="h-3.5 w-3.5" /></button>
          </div>
        )}

        <div className="shrink-0 border-t border-[var(--color-rule)] bg-[var(--color-paper)] p-3">
          <div className="relative">
            {showSkillPicker && (
              <div role="listbox" aria-label="可用 Skills" className="absolute inset-x-0 bottom-[calc(100%+0.5rem)] z-[65] max-h-64 overflow-y-auto rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper-2)] p-2 text-[var(--color-ink)] shadow-lg">
                <div className="mb-1 flex items-center justify-between border-b border-[var(--color-rule)] px-2 pb-2">
                  <div><p className="text-xs font-medium">调用 Skill</p><p className="mt-0.5 text-[10px] text-[var(--color-muted)]">输入 / 搜索，Enter 选择，Esc 关闭</p></div>
                  <button type="button" onClick={() => { setShowSkillPicker(false); setShowSkillsManager(true); }} className="rounded-md border border-[var(--color-rule)] px-2 py-1 text-[10px] text-[var(--color-ink-2)] hover:bg-white/[0.06]">管理 Skills</button>
                </div>
                {skillChoices.length ? skillChoices.map((skill, index) => (
                  <button key={skill.id} type="button" role="option" aria-selected={index === skillPickerIndex} onMouseEnter={() => setSkillPickerIndex(index)} onClick={() => chooseSkill(skill)} className={`mt-1 flex w-full items-start gap-2 rounded-md px-2 py-2 text-left ${index === skillPickerIndex ? 'bg-white/[0.09]' : 'hover:bg-white/[0.05]'}`}>
                    <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-ink-2)]" />
                    <span className="min-w-0"><span className="block truncate text-[11px] font-medium">/{skill.name}</span><span className="mt-0.5 block truncate text-[10px] text-[var(--color-muted)]">{skill.description}</span></span>
                  </button>
                )) : <div className="px-2 py-4 text-center text-[10px] text-[var(--color-muted)]">没有匹配的已启用 Skill。可到管理面板导入或新建。</div>}
              </div>
            )}

            <div className="studio-assistant-composer">
              <textarea
                ref={inputRef}
                value={inputText}
                aria-label="助手消息"
                onChange={(event) => {
                  const value = event.target.value;
                  setInputText(value);
                  if (!value.startsWith('/')) setPendingSkillId(null);
                  if (/^\/[^\s]*$/.test(value)) { setShowSkillPicker(true); setSkillPickerIndex(0); }
                  else setShowSkillPicker(false);
                }}
                placeholder="向助手提问；输入 / 调用 Skill"
                rows={2}
                onKeyDown={handleInputKeyDown}
                className="studio-assistant-composer__textarea w-full resize-none text-xs text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus:outline-none"
              />
              <div className="studio-assistant-composer__actions">
                <div className="flex items-center gap-1">
                  <label className="studio-control-muted inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1.5 text-[10px] focus-within:outline focus-within:outline-2 focus-within:outline-[var(--color-focus)]">
                    <Paperclip className="h-3.5 w-3.5" /><span>参考图</span><input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
                  </label>
                  <button type="button" aria-label="选择 Skill" aria-expanded={showSkillPicker} onClick={() => { setShowSkillPicker((open) => !open); setSkillPickerIndex(0); inputRef.current?.focus(); }} className={`studio-control-muted inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-[10px] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)] ${showSkillPicker || pendingSkillId ? 'studio-toolbar-button--active' : ''}`}>
                    <BookOpen className="h-3.5 w-3.5" /><span>Skills</span>{enabledSkills.length > 0 && <span className="font-mono text-[10px] opacity-70">{enabledSkills.length}</span>}
                  </button>
                  {pendingSkillId && <span className="max-w-24 truncate rounded border border-[var(--color-rule)] px-1.5 py-1 text-[10px] text-[var(--color-muted)]">/{agentSkills.find((skill) => skill.id === pendingSkillId)?.name}</span>}
                </div>
                <button type="button" onClick={handleSend} disabled={(!inputText.trim() && !pendingImage) || isStreaming} className="studio-primary-action inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]">
                  <span>发送</span><Send className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
          <p className="mt-1.5 text-center text-[10px] text-[var(--color-muted)]">Enter 发送 · Shift+Enter 换行</p>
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
            className="absolute bottom-1 right-1 w-6 h-6 cursor-nwse-resize flex items-end justify-end p-1 text-[var(--color-muted)] hover:text-[var(--color-ink)] transition-colors z-50 group"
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
