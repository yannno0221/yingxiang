import React, { useState, useEffect, useRef } from 'react';
import { CanvasImage } from '../common/CanvasImage';
import { WebImageAssetService } from '../../services/webImageAssets';
import { DesktopAdapter } from '../../services/desktopAdapter';
import {
  Plus,
  Send,
  X,
  History,
  Trash2,
  ChevronDown,
  Paperclip,
  Maximize2,
  BookOpen,
  PanelRight,
  Laptop,
  ImageIcon,
  FileText,
  Plug,
  Square,
} from 'lucide-react';
import { useAgentStore } from '../../store/agentStore';
import { MCPHostManager } from '../../services/mcpHost';
import { useSettingsStore } from '../../store/settingsStore';
import { ChatMessageList } from './ChatMessageList';
import { AgentSkillsModal } from './AgentSkillsModal';
import { ContextUsageRing } from './ContextUsageRing';
import { matchAgentSkillCommand } from '../../services/agentSkills';
import { useToast } from '../common/Toast';
import { ModelOptions } from '../canvas/ModelOptions';
import { enabledModelChoices, findModelChoice, formatReasoningEffortLabel, knownReasoningEfforts } from '../../services/modelProviders';
import { isGlobalShortcutBlocked, matchesShortcut, shortcutLabel } from '../../services/shortcuts';
import { useCanvasStore } from '../../store/canvasStore';

export const AgentSidecar: React.FC = () => {
  const isSidecarOpen = useAgentStore((s) => s.isSidecarOpen);
  const toggleSidecar = useAgentStore((s) => s.toggleSidecar);
  const openMcpModal = useAgentStore((s) => s.openMcpModal);
  const isMcpModalOpen = useAgentStore((s) => s.isMcpModalOpen);
  const [enabledMcpCount, setEnabledMcpCount] = useState(0);

  useEffect(() => {
    if (!isSidecarOpen && isMcpModalOpen) return;
    void MCPHostManager.listServers()
      .then((list) => setEnabledMcpCount(list.filter((item) => item.enabled).length))
      .catch(() => {});
  }, [isSidecarOpen, isMcpModalOpen]);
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
  const pendingImageLabel = useAgentStore((s) => s.pendingImageLabel);
  const setPendingImage = useAgentStore((s) => s.setPendingImage);
  const pendingTextReference = useAgentStore((s) => s.pendingTextReference);
  const setPendingTextReference = useAgentStore((s) => s.setPendingTextReference);
  const loadSessions = useAgentStore((s) => s.loadSessions);
  const createSession = useAgentStore((s) => s.createSession);
  const selectSession = useAgentStore((s) => s.selectSession);
  const deleteSession = useAgentStore((s) => s.deleteSession);
  const sendMessage = useAgentStore((s) => s.sendMessage);
  const stopGeneration = useAgentStore((s) => s.stopGeneration);

  const agentExecutionMode = useSettingsStore((s) => s.agentExecutionMode || 'direct-api');
  const desktopAgentType = useSettingsStore((s) => s.desktopAgentType || 'workbuddy');
  const agentSkills = useSettingsStore((s) => s.agentSkills || []);
  const sidecarShortcut = useSettingsStore((s) => s.sidecarShortcut);
  const shortcuts = useSettingsStore((s) => s.shortcuts);
  const bindings = { shortcuts, sidecarShortcut };
  const agentModel = useSettingsStore((s) => s.agentModel);
  const agentReasoningEffort = useSettingsStore((s) => s.agentReasoningEffort);
  const providerId = useSettingsStore((s) => s.agentModelProviderId);
  const providers = useSettingsStore((s) => s.modelProviders);
  const choices = React.useMemo(() => enabledModelChoices(providers, 'agent'), [providers]);
  const activeModel = findModelChoice(choices, agentModel, providerId);
  const modelDisplayName = activeModel?.model.id || (providerId ? '模型已停用' : '选择模型');
  const reasoningEfforts = React.useMemo(
    () => knownReasoningEfforts(activeModel?.model.id, activeModel?.model.reasoningEfforts) || [],
    [activeModel?.model.id, activeModel?.model.reasoningEfforts],
  );
  const activeEffort = reasoningEfforts.length
    ? (agentReasoningEffort && reasoningEfforts.includes(agentReasoningEffort)
      ? agentReasoningEffort
      : (reasoningEfforts.includes('medium') ? 'medium' : reasoningEfforts[0]))
    : undefined;
  const modelLabel = activeEffort ? `${modelDisplayName} ${formatReasoningEffortLabel(activeEffort)}` : modelDisplayName;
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
  const [showAtPicker, setShowAtPicker] = useState(false);
  const [atPickerIndex, setAtPickerIndex] = useState(0);
  const [showPlusMenu, setShowPlusMenu] = useState(false);
  const canvasNodes = useCanvasStore((s) => s.nodes);
  const [skillPickerIndex, setSkillPickerIndex] = useState(0);
  const [pendingSkillId, setPendingSkillId] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const referenceFileInputRef = useRef<HTMLInputElement>(null);
  const plusMenuRef = useRef<HTMLDivElement>(null);
  const [showModelMenu, setShowModelMenu] = useState(false);
  const modelTriggerRef = useRef<HTMLDivElement>(null);
  const modelListboxRef = useRef<HTMLDivElement>(null);

  // Close model menu or plus menu when clicked outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        showModelMenu &&
        !modelTriggerRef.current?.contains(target) &&
        !modelListboxRef.current?.contains(target)
      ) {
        setShowModelMenu(false);
      }
      if (showPlusMenu && plusMenuRef.current && !plusMenuRef.current.contains(target)) {
        setShowPlusMenu(false);
      }
    };
    if (showModelMenu || showPlusMenu) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showModelMenu, showPlusMenu]);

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

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const settings = useSettingsStore.getState();
      if (settings.isSettingsOpen || useCanvasStore.getState().activeAnnotationNodeId || event.repeat ||
          isGlobalShortcutBlocked(event) || !matchesShortcut(event, settings, 'assistant')) return;
      event.preventDefault();
      useAgentStore.getState().toggleSidecar();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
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

      // Boundary clamping：按浮窗自身尺寸做完整包含，避免拖出屏幕
      const width = floatingSize.width || 420;
      const height = floatingSize.height || 620;
      const maxX = Math.max(10, window.innerWidth - width - 10);
      const toolbarBottom = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--studio-toolbar-bottom')) || 40;
      const maxY = Math.max(toolbarBottom + 8, window.innerHeight - height - 10);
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
  }, [isDraggingWindow, sidecarMode, setSidecarMode, setFloatingPosition, setFloatingSize, floatingSize.width, floatingSize.height, toast]);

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
  const atQuery = inputText.match(/(?:^|\s)@([^\s]*)$/)?.[1] ?? null;
  const atImageChoices = React.useMemo(() => {
    if (!showAtPicker) return [];
    const items = canvasNodes
      .map((node) => {
        const preview =
          (node.data?.resultImageUrl as string) ||
          (node.data?.sketchDataUrl as string) ||
          (node.data?.annotationPreviewUrl as string) ||
          (node.data?.originalImageUrl as string) ||
          '';
        if (!preview) return null;
        const title = String(node.data?.title || '图片节点');
        return { id: node.id, title, imageUrl: preview };
      })
      .filter((item): item is { id: string; title: string; imageUrl: string } => Boolean(item));
    if (!atQuery) return items;
    const q = atQuery.toLowerCase();
    return items.filter((item) => item.title.toLowerCase().includes(q));
  }, [showAtPicker, canvasNodes, atQuery]);

  const chooseAtNode = (item: { id: string; title: string; imageUrl: string }) => {
    setPendingImage(item.imageUrl, item.title);
    setInputText((prev) => prev.replace(/(?:^|\s)@[^\s]*$/, (match) => (match.startsWith(' ') ? ' ' : '')));
    setShowAtPicker(false);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const enabledSkills = agentSkills.filter((skill) => skill.enabled);
  const matchedSlashSkill = React.useMemo(
    () => matchAgentSkillCommand(inputText, enabledSkills)?.skill,
    [inputText, enabledSkills],
  );
  const activeComposerSkill = React.useMemo(
    () => (pendingSkillId ? enabledSkills.find((skill) => skill.id === pendingSkillId) : undefined) || matchedSlashSkill,
    [pendingSkillId, enabledSkills, matchedSlashSkill],
  );
  const skillChoices = !showSkillPicker ? [] : slashQuery === null ? enabledSkills : enabledSkills.filter((skill) =>
    skill.name.toLocaleLowerCase().includes(slashQuery.toLocaleLowerCase()) || skill.description.toLocaleLowerCase().includes(slashQuery.toLocaleLowerCase()));

  const chooseSkill = (skill: (typeof agentSkills)[number]) => {
    setInputText(`/${skill.name} `);
    setPendingSkillId(skill.id);
    setShowSkillPicker(false);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const clearComposerSkill = () => {
    const skillName = activeComposerSkill?.name;
    setPendingSkillId(null);
    if (skillName) {
      setInputText((prev) => prev.replace(new RegExp(`^\\/${skillName.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')}(?:\\s+|$)`), ''));
    }
  };

  const handleSend = () => {
    if ((!inputText.trim() && !pendingImage && !pendingTextReference) || isStreaming) return;
    const invocation = matchAgentSkillCommand(inputText, agentSkills);
    const textToSend = invocation?.prompt || (invocation ? '请按照此技能处理当前对话任务。' : inputText.trim()) || (pendingTextReference ? '' : '请分析这张参考图并提供演化提示词。');
    const skillId = invocation?.skill.id || pendingSkillId || undefined;
    setInputText('');
    setPendingSkillId(null);
    setShowAtPicker(false);
    sendMessage(textToSend, skillId);
  };

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229 || useSettingsStore.getState().isSettingsOpen) return;
    if (showAtPicker && atImageChoices.length) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setAtPickerIndex((index) => (index + 1) % atImageChoices.length);
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setAtPickerIndex((index) => (index - 1 + atImageChoices.length) % atImageChoices.length);
        return;
      }
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        chooseAtNode(atImageChoices[atPickerIndex] || atImageChoices[0]);
        return;
      }
      if (event.key === 'Escape') {
        setShowAtPicker(false);
        return;
      }
    }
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
    if (!event.repeat && matchesShortcut(event, bindings, 'sendMessage')) {
      event.preventDefault();
      event.stopPropagation();
      handleSend();
    }
  };

  // Handle image upload from computer
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!DesktopAdapter.isDesktop) {
        void WebImageAssetService.store(file).then((assetRef) => {
          setPendingImage(assetRef, file.name);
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
        setPendingImage(ev.target?.result as string, file.name);
        toast('参考图片已载入，Agent 现可对其进行多模态视觉分析', 'info');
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

      {/* Single conversation header bar (logo/app title/duplicate theme toggle removed; dock/detach & close retained) */}
      <div
        onMouseDown={handleHeaderMouseDown}
        onDoubleClick={() => { if (isFloating) handleToggleMode(); }}
        title={isFloating ? '按住拖拽移动 · 双击重新停靠' : '按住标题栏拖出为自由浮窗'}
        className={`relative flex h-[44px] shrink-0 items-center justify-between gap-2 studio-sidecar__header border-b px-3 ${isFloating ? 'cursor-move' : 'cursor-grab active:cursor-grabbing'}`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="studio-drag-grip" aria-hidden="true" />
          <span className="truncate text-[13px] font-medium text-[var(--color-ink)]" title={activeSession?.title || '新对话'}>{activeSession?.title || '新对话'}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1" onMouseDown={(event) => event.stopPropagation()}>
          <button type="button" aria-label="新建对话" title="新建对话" onClick={() => { setPendingSkillId(null); setInputText(''); void createSession(); }} className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--rule0)] text-[var(--color-muted)] hover:bg-white/[0.08] hover:text-[var(--color-ink)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"><Plus className="h-3.5 w-3.5" /></button>
          <button type="button" aria-label="历史对话" title="选择或删除历史对话" aria-expanded={showSessionMenu} onClick={() => setShowSessionMenu((open) => !open)} className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--rule0)] text-[var(--color-muted)] hover:bg-white/[0.08] hover:text-[var(--color-ink)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"><History className="h-3.5 w-3.5" /></button>
          <button type="button" aria-label={isFloating ? '停靠助手' : '浮动助手'} title={isFloating ? '重新停靠' : '脱离为浮窗'} onClick={handleToggleMode} className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--rule0)] text-[var(--color-muted)] hover:bg-white/[0.08] hover:text-[var(--color-ink)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]">
            {isFloating ? <PanelRight className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
          <button type="button" aria-label="关闭助手" title={`关闭助手窗口 (${shortcutLabel(bindings, 'assistant')})`} onClick={() => setSidecarOpen(false)} className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--rule0)] text-[var(--color-muted)] hover:bg-white/[0.08] hover:text-[var(--color-ink)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
        {showSessionMenu && (
          <div role="dialog" aria-label="历史对话列表" className="absolute left-2 right-2 top-full z-[70] mt-1 max-h-72 overflow-y-auto rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper-2)] p-2 text-[var(--color-ink)] shadow-lg">
            <div className="flex items-center justify-between border-b border-[var(--color-rule)] px-2 pb-2">
              <div><p className="text-[13px] font-bold">历史对话</p><p className="mt-0.5 text-[11.5px] font-semibold text-[var(--color-muted)]">选择继续，或删除不需要的记录</p></div>
              <span className="font-mono text-[11.5px] font-semibold text-[var(--color-muted)]">{sessions.length}</span>
            </div>
            {sessions.length ? <div className="mt-1 space-y-0.5">{sessions.map((session) => (
              <div key={session.id} className={`studio-list-item flex items-center gap-1 rounded-md px-1 ${session.id === activeSession?.id ? 'is-selected' : ''}`}>
                <button type="button" onClick={() => { void selectSession(session.id); setPendingSkillId(null); setInputText(''); setShowSessionMenu(false); }} className="min-w-0 flex-1 px-2 py-2 text-left focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]">
                  <span className="block truncate text-[12.5px] font-semibold text-[var(--color-ink-2)]">{session.title || '新对话'}</span>
                  <span className="mt-0.5 block text-[11.5px] font-semibold text-[var(--color-muted)]">{new Date(session.updatedAt).toLocaleString()}</span>
                </button>
                <button type="button" aria-label={`删除对话 ${session.title || '新对话'}`} title="删除此对话" disabled={isStreaming} onClick={() => { if (window.confirm(`确定删除对话“${session.title || '新对话'}”吗？`)) { void deleteSession(session.id); setShowSessionMenu(false); } }} className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-[var(--color-muted)] hover:bg-[var(--color-bad-soft)] hover:text-[var(--color-bad)] disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            ))}</div> : <p className="px-2 py-5 text-center text-[12px] font-semibold text-[var(--color-muted)]">还没有历史对话</p>}
          </div>
        )}
      </div>

      {/* Conversation and composer */}
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="relative min-h-0 flex-1 flex flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto">
            <ChatMessageList
              messages={activeSession?.messages || []}
              isStreaming={isStreaming}
              onStopGeneration={() => stopGeneration()}
            />
          </div>
          <div aria-hidden="true" className="studio-sidecar__fade-mask pointer-events-none absolute inset-x-0 bottom-0 h-10" />
        </div>

        <div className="shrink-0 bg-transparent px-3 pb-2.5 pt-1">
          <div className="relative">
            {showSkillPicker && (
              <div role="listbox" aria-label="可用 Skills" className="absolute inset-x-0 bottom-[calc(100%+0.5rem)] z-[65] max-h-64 overflow-y-auto rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper-2)] p-2 text-[var(--color-ink)] shadow-lg">
                <div className="mb-1 flex items-center justify-between border-b border-[var(--color-rule)] px-2 pb-2">
                  <div><p className="text-[13px] font-bold">调用 Skill</p><p className="mt-0.5 text-[11.5px] font-normal text-[var(--color-muted)]">输入 / 搜索，Enter 选择，Esc 关闭</p></div>
                  <button type="button" onClick={() => { setShowSkillPicker(false); setShowSkillsManager(true); }} className="rounded-md border border-[var(--color-rule)] px-2.5 py-1 text-[12px] font-semibold text-[var(--color-ink-2)] hover:bg-white/[0.06]">管理 Skills</button>
                </div>
                {skillChoices.length ? skillChoices.map((skill, index) => (
                  <button key={skill.id} type="button" role="option" aria-selected={index === skillPickerIndex} onMouseEnter={() => setSkillPickerIndex(index)} onClick={() => chooseSkill(skill)} className={`studio-list-item mt-1 flex w-full items-start gap-2 rounded-md px-2 py-2 text-left ${index === skillPickerIndex ? 'is-selected' : ''}`}>
                    <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-ink-2)]" />
                    <span className="min-w-0"><span className="block truncate text-[12.5px] font-semibold">/{skill.name}</span><span className="mt-0.5 block truncate text-[11.5px] font-normal text-[var(--color-muted)]">{skill.description}</span></span>
                  </button>
                )) : <div className="px-2 py-4 text-center text-[12px] font-normal text-[var(--color-muted)]">没有匹配的已启用 Skill。可到管理面板导入或新建。</div>}
              </div>
            )}

            {showModelMenu && agentExecutionMode !== 'desktop-agent' && (
              <div
                ref={modelListboxRef}
                role="listbox"
                aria-label="助手模型"
                className="absolute right-0 bottom-[calc(100%+0.5rem)] z-[70] w-full max-w-[320px] rounded-xl studio-popover border p-2 space-y-2"
                onClick={(event) => {
                  if ((event.target as HTMLElement).closest('[data-close-popover]')) setShowModelMenu(false);
                }}
              >
                <ModelOptions category="agent" choices={choices} current={activeModel} onPick={(choice) => {
                  const nextEfforts = knownReasoningEfforts(choice.model.id, choice.model.reasoningEfforts);
                  const nextEffort = nextEfforts?.length
                    ? (agentReasoningEffort && nextEfforts.includes(agentReasoningEffort)
                      ? agentReasoningEffort
                      : (nextEfforts.includes('medium') ? 'medium' : nextEfforts[0]))
                    : undefined;
                  void updateSettings({
                    agentModel: choice.model.id,
                    agentModelProviderId: choice.providerId,
                    ...(nextEffort ? { agentReasoningEffort: nextEffort } : {}),
                  });
                }} />
                <div className="border-t border-[var(--color-rule)] pt-2" data-testid="agent-reasoning-effort-section">
                  <p className="mb-1.5 px-1 text-[11.5px] font-semibold text-[var(--color-muted)]">思考强度</p>
                  {reasoningEfforts.length > 0 ? (
                    <div className="grid grid-cols-4 gap-1">
                      {reasoningEfforts.map((effort) => {
                        const selected = activeEffort === effort;
                        return (
                          <button
                            key={effort}
                            type="button"
                            data-testid={`reasoning-effort-${effort}`}
                            aria-pressed={selected}
                            onClick={() => {
                              void updateSettings({ agentReasoningEffort: effort });
                            }}
                            className={`node-param-option node-param-option--tile ${selected ? 'is-selected' : ''}`}
                          >
                            {formatReasoningEffortLabel(effort)}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="px-1 text-[11px] font-normal text-[var(--color-muted)]">当前模型未在 API 中声明思考强度挡位</p>
                  )}
                </div>
              </div>
            )}

            {showAtPicker && (
              <div role="listbox" aria-label="引用画布图片节点" className="studio-popover absolute inset-x-0 bottom-[calc(100%+0.5rem)] z-[65] max-h-60 overflow-y-auto rounded-xl border border-[var(--rule0)] p-2 text-[var(--color-ink)]">
                <p className="mb-1 border-b border-[var(--rule0)] px-2 pb-1.5 text-[12px] font-medium text-[var(--color-muted)]">引用图片节点</p>
                {atImageChoices.length > 0 ? atImageChoices.map((item, index) => (
                  <button
                    key={item.id}
                    type="button"
                    role="option"
                    aria-selected={index === atPickerIndex}
                    onMouseEnter={() => setAtPickerIndex(index)}
                    onClick={() => chooseAtNode(item)}
                    className={`studio-list-item mt-1 flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left ${index === atPickerIndex ? 'is-selected' : ''}`}
                  >
                    <CanvasImage src={item.imageUrl} alt={item.title} className="h-7 w-7 shrink-0 rounded object-cover" />
                    <span className="truncate text-[12.5px] font-normal text-[var(--color-ink)]">{item.title}</span>
                  </button>
                )) : (
                  <div className="flex items-center justify-center gap-1.5 px-2 py-4 text-[12px] font-normal text-[var(--color-muted)]">
                    <ImageIcon className="h-3.5 w-3.5" />
                    <span>当前画布暂无可引用的图片节点</span>
                  </div>
                )}
              </div>
            )}

            <div className="studio-assistant-composer">
              {(activeComposerSkill || pendingImage || pendingTextReference) && (
                <div data-testid="composer-attachments-row" className="mb-2 flex flex-wrap items-center gap-1.5">
                  {activeComposerSkill && (
                    <span
                      data-testid="composer-skill-chip"
                      className="inline-flex max-w-[200px] items-center gap-1.5 rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper-3)] px-2 py-1 text-[11.5px] font-medium text-[var(--color-ink)]"
                    >
                      <BookOpen className="h-3.5 w-3.5 shrink-0 text-[var(--color-ink-2)]" />
                      <span className="truncate">{activeComposerSkill.name}</span>
                      <button
                        type="button"
                        onClick={clearComposerSkill}
                        aria-label="移除技能"
                        className="ml-0.5 rounded p-0.5 text-[var(--color-muted)] hover:text-[var(--color-ink)]"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  )}
                  {pendingImage && (
                    <span
                      data-testid="composer-image-chip"
                      className="inline-flex max-w-[200px] items-center gap-1.5 rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper-3)] px-1.5 py-1 text-[11.5px] font-medium text-[var(--color-ink)]"
                    >
                      <CanvasImage src={pendingImage} alt={pendingImageLabel || 'Attachment'} className="h-5 w-5 shrink-0 rounded object-cover" />
                      <span className="truncate">{pendingImageLabel || '画布参考图'}</span>
                      <button
                        type="button"
                        onClick={() => setPendingImage(null)}
                        aria-label="移除参考图"
                        className="ml-0.5 rounded p-0.5 text-[var(--color-muted)] hover:text-[var(--color-ink)]"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  )}
                  {pendingTextReference && (
                    <span
                      data-testid="sidecar-pending-text-ref"
                      className="inline-flex max-w-[220px] items-center gap-1.5 rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper-3)] px-2 py-1 text-[11.5px] font-medium text-[var(--color-ink)]"
                    >
                      <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--color-ink-2)]" />
                      <span className="truncate">
                        {pendingTextReference.title || pendingTextReference.text}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPendingTextReference(null)}
                        aria-label="移除文本引用"
                        className="ml-0.5 rounded p-0.5 text-[var(--color-muted)] hover:text-[var(--color-ink)]"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  )}
                </div>
              )}
              <textarea
                ref={inputRef}
                value={inputText}
                aria-label="助手消息"
                onChange={(event) => {
                  const value = event.target.value;
                  setInputText(value);
                  if (!value.startsWith('/')) setPendingSkillId(null);
                  if (/^\/[^\s]*$/.test(value)) { setShowSkillPicker(true); setSkillPickerIndex(0); setShowAtPicker(false); }
                  else setShowSkillPicker(false);
                  if (/(?:^|\s)@[^\s]*$/.test(value)) { setShowAtPicker(true); setAtPickerIndex(0); }
                  else setShowAtPicker(false);
                }}
                placeholder="输入 @ 可引用图片节点"
                rows={3}
                onKeyDown={handleInputKeyDown}
                className="studio-assistant-composer__textarea w-full resize-none font-sans text-[13.5px] font-normal text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus:outline-none"
              />
              <div className="studio-assistant-composer__actions">
                <div className="flex shrink-0 items-center">
                  <div className="relative shrink-0" ref={plusMenuRef}>
                    <button
                      type="button"
                      aria-label="添加参考图或技能"
                      aria-expanded={showPlusMenu}
                      title="添加参考图或 Skills"
                      onClick={() => {
                        setShowPlusMenu((open) => !open);
                        setShowModelMenu(false);
                      }}
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-md border-0 bg-transparent text-[var(--color-ink-2)] hover:bg-[color-mix(in_oklab,var(--ink0)_12%,var(--surf2))] hover:text-[var(--ink0)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)] ${showPlusMenu ? 'studio-toolbar-button--active' : ''}`}
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                    {showPlusMenu && (
                      <div
                        role="menu"
                        aria-label="附加内容"
                        className="absolute left-0 bottom-[calc(100%+0.5rem)] z-[65] w-44 rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper-2)] p-1.5 text-[13px] font-semibold text-[var(--color-ink)]"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setShowPlusMenu(false);
                            referenceFileInputRef.current?.click();
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-[var(--color-paper-3)]"
                        >
                          <Paperclip className="h-3.5 w-3.5 text-[var(--color-muted)]" />
                          <span>参考图</span>
                        </button>
                        <button
                          type="button"
                          aria-label="选择 Skill"
                          onClick={() => {
                            setShowPlusMenu(false);
                            setShowSkillPicker(true);
                            setSkillPickerIndex(0);
                            inputRef.current?.focus();
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-[var(--color-paper-3)]"
                        >
                          <BookOpen className="h-3.5 w-3.5 text-[var(--color-muted)]" />
                          <span>Skills</span>
                          {enabledSkills.length > 0 && (
                            <span className="ml-auto font-mono text-[11.5px] font-bold text-[var(--color-muted)]">{enabledSkills.length}</span>
                          )}
                        </button>
                        <button
                          type="button"
                          aria-label="管理 MCP 工具"
                          onClick={() => {
                            setShowPlusMenu(false);
                            openMcpModal('assistant');
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-[var(--color-paper-3)]"
                        >
                          <Plug className="h-3.5 w-3.5 text-[var(--color-muted)]" />
                          <span>MCP 工具</span>
                          {enabledMcpCount > 0 && (
                            <span className="ml-auto font-mono text-[11.5px] font-bold text-[var(--color-muted)]">{enabledMcpCount}</span>
                          )}
                        </button>
                      </div>
                    )}
                    <input ref={referenceFileInputRef} type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
                  </div>
                </div>

                <div data-testid="composer-right-controls" className="flex min-w-0 items-center justify-end gap-1.5">
                  {/* Model / Local Host Agent Selector placed immediately left of ContextUsageRing */}
                  {agentExecutionMode === 'desktop-agent' ? (
                    <button
                      type="button"
                      onClick={() => setSettingsOpen(true, 'api', 'agent')}
                      className="flex min-w-0 max-w-[160px] items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-[12px] font-mono font-semibold text-white truncate hover:bg-white/20 transition-colors"
                      title={desktopAgentType === 'codebuddy-cli' ? '由本机 CodeBuddy CLI 中国站账号和 CLI 模型配置处理；点击查看接入设置' : '当前由本地宿主 Agent 代理托管；点击前往设置调试'}
                    >
                      <Laptop className="h-3.5 w-3.5 shrink-0 text-white" />
                      <span className="truncate font-semibold">
                        {desktopAgentType === 'codebuddy-cli' ? 'CodeBuddy CLI' : desktopAgentType === 'workbuddy' ? 'WorkBuddy HTTP' : desktopAgentType === 'claude-cli' ? 'Claude 代理' : '本地 Agent'}
                      </span>
                    </button>
                  ) : (
                    <div className="min-w-0" ref={modelTriggerRef}>
                      <button
                        type="button"
                        onClick={() => {
                          setShowModelMenu((open) => !open);
                          setShowPlusMenu(false);
                        }}
                        className={`flex h-8 min-w-0 max-w-[180px] items-center gap-1 rounded-lg border border-transparent bg-transparent px-2 font-sans text-[12.5px] font-medium text-[var(--color-ink-2)] hover:bg-[color-mix(in_oklab,var(--ink0)_12%,var(--surf2))] hover:text-[var(--ink0)] transition-colors ${showModelMenu ? 'bg-[color-mix(in_oklab,var(--ink0)_10%,var(--surf2))] text-[var(--ink0)] border-[var(--rule0)]' : ''}`}
                        title={activeModel?.label || modelLabel}
                        aria-label={'助手模型：' + modelLabel}
                        aria-haspopup="listbox"
                        aria-expanded={showModelMenu}
                      >
                        <span className="truncate font-medium">{modelLabel}</span>
                        <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-[var(--color-muted)] transition-transform ${showModelMenu ? 'rotate-180' : ''}`} />
                      </button>
                    </div>
                  )}

                  <ContextUsageRing messages={activeSession?.messages} />
                  {isStreaming ? (
                    <button
                      type="button"
                      data-testid="agent-stop-btn"
                      aria-label="终止思考"
                      title="终止思考"
                      onClick={() => stopGeneration()}
                      className="studio-primary-action inline-flex h-8 w-9 items-center justify-center rounded-full border border-[var(--color-accent)] font-sans focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
                    >
                      <Square className="h-3 w-3 fill-current" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      aria-label="发送"
                      title="发送消息"
                      onClick={handleSend}
                      disabled={!inputText.trim() && !pendingImage && !pendingTextReference}
                      className="studio-primary-action inline-flex h-8 w-9 items-center justify-center rounded-full border border-[var(--color-accent)] font-sans disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
                    >
                      <Send className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
          <p className="mt-1.5 text-center font-sans text-[11px] font-normal text-[var(--color-muted)]">{shortcutLabel(bindings, 'sendMessage')} 发送 · Shift+Enter 换行</p>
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
