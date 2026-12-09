import React, { useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Handle, Position, useViewport } from '@xyflow/react';
import {
  Trash2,
  AlertTriangle,
  ArrowRight,
  Square,
  Copy,
  Check,
  Send,
  MessageSquare,
  X,
} from 'lucide-react';
import { CanvasTextNodeData } from '../../types';
import { useCanvasStore, TEXT_REVERSE_DEFAULT_PROMPT } from '../../store/canvasStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useAgentStore } from '../../store/agentStore';
import { matchesShortcut, shortcutLabel } from '../../services/shortcuts';
import { AIService } from '../../services/api';
import { CanvasImage } from '../common/CanvasImage';
import { useToast } from '../common/Toast';
import { NodeParamChip } from './NodeParamChip';
import { ModelOptions } from './ModelOptions';
import { enabledModelChoices, findModelChoice, resolveModelRoute } from '../../services/modelProviders';

/**
 * 文本节点：画布上就是一个空白的框。
 * 点击后浮出输入面板——左下角选模型，右下角运行。
 * 运行一次之后，框里显示这次的提示词内容。
 */
const TextNodeComponent: React.FC<any> = ({ id, data, selected }) => {
  const nodeData = data as CanvasTextNodeData;
  const updateNodeData = useCanvasStore((s) => s.updateNodeData);
  const deleteNode = useCanvasStore((s) => s.deleteNode);
  const removeTextInputImage = useCanvasStore((s) => s.removeTextInputImage);
  const isMultiSelected = useCanvasStore((s) => s.selectedNodeIds.length > 1);
  const setPendingTextReference = useAgentStore((s) => s.setPendingTextReference);

  const shortcuts = useSettingsStore((state) => state.shortcuts);
  const globalTextModel = useSettingsStore((s) => s.textModel);
  const providers = useSettingsStore((s) => s.modelProviders);
  const choices = useMemo(() => enabledModelChoices(providers, 'text'), [providers]);
  const choice = findModelChoice(choices, nodeData.model || globalTextModel, nodeData.modelProviderId);
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const [isRenamingTitle, setIsRenamingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(nodeData.title);

  useEffect(() => {
    if (!isRenamingTitle) setTitleDraft(nodeData.title);
  }, [nodeData.title, isRenamingTitle]);

  const promptValue = nodeData.prompt || '';
  const resultText = (nodeData.extractedPrompt || '').trim();
  const resultZh = (nodeData.extractedPromptZh || '').trim();
  const hasRun = Boolean(nodeData.hasRun);
  // 运行过一次才在框里显示内容：反推结果优先，纯文本节点则显示用户写下的提示词。
  const displayText = resultText || (hasRun ? promptValue.trim() : '');
  const copyText = resultZh && resultText ? `${resultZh}\n\n${resultText}` : (displayText || resultZh);
  const isGenerating = nodeData.status === 'generating';
  const orderedInputImages = useMemo(() => {
    if (Array.isArray(nodeData.inputImages) && nodeData.inputImages.length > 0) {
      return nodeData.inputImages;
    }
    if (nodeData.inputImageUrl) {
      return [{ id: `ref_${nodeData.parentId || 'upstream'}`, sourceNodeId: nodeData.parentId || '', imageUrl: nodeData.inputImageUrl, title: '上游图片' }];
    }
    return [];
  }, [nodeData.inputImages, nodeData.inputImageUrl, nodeData.parentId]);
  const hasInputImage = orderedInputImages.length > 0;

  const commitTitle = () => {
    const next = titleDraft.trim();
    setIsRenamingTitle(false);
    if (!next || next === nodeData.title) {
      setTitleDraft(nodeData.title);
      return;
    }
    updateNodeData(id, { title: next });
  };

  const runNode = async () => {
    if (isGenerating) {
      updateNodeData(id, { status: 'idle', statusText: undefined });
      return;
    }

    // 以 store 里的最新数据为准：输入框刚改完就点运行时，props 可能还是上一帧的。
    const liveData = (useCanvasStore.getState().nodes.find((node) => node.id === id)?.data || nodeData) as CanvasTextNodeData;
    const instruction = String(liveData.prompt || '').trim();

    const liveInputs = Array.isArray(liveData.inputImages) && liveData.inputImages.length > 0
      ? liveData.inputImages.map((item) => item.imageUrl).filter(Boolean)
      : (liveData.inputImageUrl ? [liveData.inputImageUrl] : []);

    // 没有上游图片：这就是一段纯文本，运行即把提示词落到框里。
    if (!liveInputs.length) {
      if (!instruction) {
        toast('先写下要放进文本节点的内容', 'info');
        return;
      }
      updateNodeData(id, {
        status: 'success',
        statusText: undefined,
        error: undefined,
        extractedPrompt: instruction,
        hasRun: true,
      });
      return;
    }

    updateNodeData(id, {
      status: 'generating',
      statusText: '正在根据参考图反推提示词…',
      error: undefined,
    });

    try {
      const settings = useSettingsStore.getState();
      const route = resolveModelRoute(settings, 'text', liveData.model || settings.textModel, liveData.modelProviderId);
      const imageInputArg = liveInputs.length === 1 ? liveInputs[0] : liveInputs;
      const result = await AIService.reversePromptFromImage(imageInputArg, {
        apiKey: route.apiKey,
        baseUrl: route.baseUrl,
        model: route.model,
        protocol: route.protocol,
        instruction: instruction || TEXT_REVERSE_DEFAULT_PROMPT,
      });

      updateNodeData(id, {
        status: 'success',
        statusText: undefined,
        extractedPrompt: result.prompt,
        extractedPromptZh: result.promptZh || '',
        analysis: result.analysis,
        hasRun: true,
      });
    } catch (err: any) {
      updateNodeData(id, {
        status: 'error',
        statusText: undefined,
        error: `反推失败: ${err?.message || err}`,
        hasRun: true,
      });
      toast(`反推异常: ${err?.message || err}`, 'error');
    }
  };

  // 用框里的提示词向右派生生图节点
  const spawnImageNode = () => {
    const promptToUse = displayText;
    if (!promptToUse) return;
    const curNodes = useCanvasStore.getState().nodes;
    const thisNode = curNodes.find((node) => node.id === id);
    const childId = useCanvasStore.getState().addNode({
      x: thisNode ? thisNode.position.x + 480 : 400,
      y: thisNode ? thisNode.position.y : 200,
      prompt: promptToUse,
      parentId: id,
      sourceImageUrl: nodeData.inputImageUrl,
    });
    void useCanvasStore.getState().triggerGeneration(childId);
    toast('已用该提示词创建图片节点并开始生成', 'success');
  };

  // 参数面板贴节点下沿 +22px，跟随平移/缩放重算（与图片节点同规则）
  const viewport = useViewport();
  const nodeRootRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!selected) return;
    const place = () => {
      const node = nodeRootRef.current;
      const panel = composerRef.current;
      if (!node || !panel) return;
      const rect = node.getBoundingClientRect();
      const width = panel.offsetWidth || 600;
      const height = panel.offsetHeight || 240;
      let top = rect.bottom + 22;
      if (top + height > window.innerHeight - 12) top = Math.max(48, rect.top - height - 22);
      const left = Math.max(12, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 12));
      panel.style.left = `${Math.round(left)}px`;
      panel.style.top = `${Math.round(top)}px`;
      panel.style.visibility = 'visible';
    };
    place();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(place) : null;
    if (observer && composerRef.current) observer.observe(composerRef.current);
    window.addEventListener('resize', place);
    return () => { observer?.disconnect(); window.removeEventListener('resize', place); };
  }, [selected, viewport.x, viewport.y, viewport.zoom]);

  return (
    <div
      ref={nodeRootRef}
      className={`group relative w-[320px] select-none overflow-visible font-sans studio-node--bare ${selected ? 'studio-node--selected' : ''}`}
    >
      <Handle
        type="target"
        position={Position.Left}
        id="target"
        title="接入上游图片，用它的画面反推提示词"
        className="!w-4 !h-4 !bg-[var(--color-paper-3)] !border-2 !border-[var(--color-rule-2)] -ml-2 transition-transform hover:scale-125 pointer-events-auto z-20 before:content-[''] before:absolute before:-inset-2 before:rounded-full before:pointer-events-auto"
      />

      {/* 标题条：白底高对比，与图片节点保持一致 */}
      <div className="node-header-pill mb-1.5 flex items-center gap-2 rounded-md px-2 py-1">
        <span
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
            isGenerating
              ? 'bg-[var(--color-cool)] animate-pulse'
              : nodeData.status === 'success'
              ? 'bg-[var(--color-ok)]'
              : nodeData.status === 'error'
              ? 'bg-[var(--color-bad)]'
              : 'bg-[var(--color-muted)]'
          }`}
          aria-hidden="true"
        />
        {isRenamingTitle ? (
          <input
            autoFocus
            value={titleDraft}
            onChange={(event) => setTitleDraft(event.target.value)}
            onBlur={commitTitle}
            onKeyDown={(event) => {
              if (event.key === 'Enter') commitTitle();
              if (event.key === 'Escape') {
                setTitleDraft(nodeData.title);
                setIsRenamingTitle(false);
              }
            }}
            onMouseDown={(event) => event.stopPropagation()}
            onClick={(event) => event.stopPropagation()}
            className="node-header-pill__input min-w-0 flex-1 rounded border px-1.5 py-0.5 text-[13.5px] font-bold outline-none nodrag nopan"
            aria-label="节点名称"
          />
        ) : (
          <span
            role="textbox"
            tabIndex={0}
            title="双击重命名"
            onDoubleClick={(event) => {
              event.stopPropagation();
              setTitleDraft(nodeData.title);
              setIsRenamingTitle(true);
            }}
            onKeyDown={(event) => {
              if (event.key === 'F2' || event.key === 'Enter') {
                event.stopPropagation();
                setTitleDraft(nodeData.title);
                setIsRenamingTitle(true);
              }
            }}
            className="min-w-0 flex-1 cursor-text truncate text-[13.5px] font-bold tracking-tight outline-none focus-visible:ring-1 focus-visible:ring-[var(--color-focus)]"
          >
            {nodeData.title}
          </span>
        )}
        <button
          onClick={() => deleteNode(id)}
          className="node-header-pill__delete shrink-0 rounded p-0.5 opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100"
          title="删除节点"
          aria-label="删除节点"
        >
          <Trash2 className="h-3 w-3" />
        </button>
      </div>

      {/* 内容框：默认空白，运行过一次后显示提示词 */}
      <div
        data-testid="text-node-body"
        className="node-text-body relative w-full overflow-hidden rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper-2)] p-3"
      >
        {isGenerating ? (
          <div className="flex min-h-[108px] items-center justify-center gap-2 text-xs text-[var(--color-ink-2)]">
            <span className="h-3 w-3 shrink-0 animate-spin rounded-full border border-[var(--color-rule)] border-t-[var(--color-ink)]" />
            <span className="truncate">{nodeData.statusText || '生成中…'}</span>
          </div>
        ) : nodeData.status === 'error' && !displayText ? (
          <div className="flex min-h-[108px] items-start gap-1.5 text-[11px] leading-relaxed text-[var(--color-bad)]">
            <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
            <span className="line-clamp-4">{nodeData.error || '运行遇到异常'}</span>
          </div>
        ) : (displayText || resultZh) ? (
          <div className="relative">
            <div className="absolute -right-1 -top-1 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  void navigator.clipboard?.writeText(copyText);
                  setCopied(true);
                  toast('提示词已复制', 'success');
                  setTimeout(() => setCopied(false), 1500);
                }}
                title="复制提示词"
                aria-label="复制提示词"
                className="flex h-6 w-6 items-center justify-center rounded border border-[var(--color-rule)] bg-[var(--color-paper-3)] text-[var(--color-ink-2)] hover:text-[var(--color-ink)]"
              >
                {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              </button>
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  spawnImageNode();
                }}
                title="用该提示词生成图片"
                aria-label="用该提示词生成图片"
                className="flex h-6 w-6 items-center justify-center rounded border border-[var(--color-rule)] bg-[var(--color-paper-3)] text-[var(--color-ink-2)] hover:text-[var(--color-ink)]"
              >
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
            <div
              onMouseDown={(event) => event.stopPropagation()}
              className="max-h-[260px] space-y-2.5 overflow-y-auto pr-1 select-text nodrag nopan nowheel"
            >
              {resultZh && (
                <div data-testid="text-node-zh">
                  <div className="mb-0.5 text-[11px] font-semibold text-[var(--color-muted)]">中文提示词</div>
                  <p className="whitespace-pre-wrap break-words font-sans text-[13px] font-normal leading-relaxed text-[var(--color-ink)]">
                    {resultZh}
                  </p>
                </div>
              )}
              {displayText && (
                <div data-testid="text-node-en" className={resultZh ? 'border-t border-[var(--color-rule)] pt-2' : ''}>
                  {resultZh && <div className="mb-0.5 text-[11px] font-semibold text-[var(--color-muted)]">英文提示词</div>}
                  <p className="whitespace-pre-wrap break-words font-sans text-[13px] font-normal leading-relaxed text-[var(--color-ink)]">
                    {displayText}
                  </p>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex min-h-[108px] items-center justify-center">
            <p className="text-[12.5px] font-semibold text-[var(--color-muted)] opacity-0 transition-opacity group-hover:opacity-100">
              单击输入提示词
            </p>
          </div>
        )}
      </div>

      <Handle
        type="source"
        position={Position.Right}
        id="source"
        title="拖拽拉线：把这里的提示词带到下游图片节点"
        className="!w-5 !h-5 !bg-[var(--color-paper-3)] !border-2 !border-[var(--color-rule-2)] -mr-2.5 transition-transform hover:scale-125 cursor-crosshair flex items-center justify-center pointer-events-auto z-20 before:content-[''] before:absolute before:-inset-2.5 before:rounded-full before:pointer-events-auto"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-ink-2)] pointer-events-none" />
      </Handle>

      {selected && !isMultiSelected &&
        createPortal(
          <div
            ref={composerRef}
            data-testid="text-node-composer"
            style={{ visibility: 'hidden' }}
            className="node-composer fixed z-40"
          >
            {/* 接入图像：与生图节点浮层一致的纯缩略图与角标序号，支持多图接入 */}
            {orderedInputImages.length > 0 && (
              <div className="mb-2.5 flex flex-wrap items-center gap-2" aria-label="接入图片">
                {orderedInputImages.map((img, idx) => (
                  <div
                    key={img.id || `input_${idx}`}
                    title={img.title || `上游图片 ${idx + 1}`}
                    className="group/ref relative h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-[var(--rule0)] bg-[var(--color-paper-3)]"
                  >
                    <CanvasImage
                      src={img.imageUrl}
                      alt={img.title || `上游图片 ${idx + 1}`}
                      className="h-full w-full object-cover"
                      loading="lazy"
                      decoding="async"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-black/75 px-1 text-[10px] font-medium leading-none text-white"
                    >
                      {idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeTextInputImage(id, img.id)}
                      className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-black/75 text-white opacity-0 transition-opacity group-hover/ref:opacity-100 focus-visible:opacity-100"
                      title="移除接入图片"
                      aria-label={`移除接入图片 ${idx + 1}`}
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <textarea
              value={promptValue}
              onChange={(event) => updateNodeData(id, { prompt: event.target.value })}
              onMouseDown={(event) => event.stopPropagation()}
              onKeyDown={(event) => {
                if (event.repeat || event.nativeEvent.isComposing || event.keyCode === 229 ||
                    useSettingsStore.getState().isSettingsOpen || !matchesShortcut(event, { shortcuts }, 'runNode')) return;
                event.preventDefault();
                event.stopPropagation();
                void runNode();
              }}
              rows={3}
              aria-label="文本提示词"
              placeholder={hasInputImage ? '写下反推指令，例如：根据此图反推出提示词' : `输入提示词内容…（${shortcutLabel({ shortcuts }, 'runNode')} 运行）`}
              className="node-composer__prompt w-full resize-none font-sans text-[13.5px] font-normal leading-relaxed text-[var(--color-ink)] placeholder-[var(--color-muted)] transition-colors focus:outline-none select-text nodrag nopan nowheel"
            />

            <div className="mt-2 flex items-center justify-between gap-2 pt-1">
              {/* 左下角：模型选择 + Agent + 复制（无上方悬浮条） */}
              <div className="flex min-w-0 flex-1 items-center gap-1">
                <NodeParamChip
                  label="模型"
                  hideLabel
                  value={choice?.model.id || (nodeData.modelProviderId ? '模型已停用' : '选择模型')}
                  width={280}
                  className="node-param-chip--compact"
                  contentLabel="文本模型"
                >
                  <ModelOptions category="text" choices={choices} current={choice} onPick={(model) => updateNodeData(id, {
                    model: model.model.id,
                    modelProviderId: model.providerId,
                  })} />
                </NodeParamChip>

                <button
                  type="button"
                  data-testid="text-node-agent-button"
                  onClick={() => {
                    const textToCite = copyText || promptValue.trim();
                    if (!textToCite) {
                      toast('当前文本节点暂无内容', 'info');
                      return;
                    }
                    setPendingTextReference({ title: nodeData.title || '文本节点', text: textToCite });
                    toast('已将文本内容引用至助手侧边栏', 'info');
                  }}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-normal text-[var(--color-ink-2)] transition-colors hover:bg-[var(--color-toolbar-hover)] hover:text-[var(--color-ink)]"
                  title="引用当前文本至灵感助手侧边栏"
                >
                  <MessageSquare className="h-3.5 w-3.5 text-[var(--color-muted)]" />
                  <span>Agent</span>
                </button>

                <button
                  type="button"
                  data-testid="text-node-copy-button"
                  onClick={async () => {
                    const textToCopy = copyText || promptValue.trim();
                    if (!textToCopy) {
                      toast('当前文本节点暂无可复制内容', 'info');
                      return;
                    }
                    try {
                      await navigator.clipboard?.writeText(textToCopy);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                      toast('已复制文本内容到剪贴板', 'success');
                    } catch {
                      toast('复制失败，请手动选中复制', 'error');
                    }
                  }}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-normal text-[var(--color-ink-2)] transition-colors hover:bg-[var(--color-toolbar-hover)] hover:text-[var(--color-ink)]"
                  title="复制文本内容到剪贴板"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5 text-[var(--color-muted)]" />}
                  <span>{copied ? '已复制' : '复制'}</span>
                </button>
              </div>

              {/* 右下角：图标发送按钮 */}
              <button
                type="button"
                data-testid="text-node-run"
                aria-label={isGenerating ? '停止' : hasRun || resultText ? '重新生成' : '生成'}
                title={isGenerating ? '停止' : hasRun || resultText ? '重新生成' : '运行节点'}
                onClick={() => void runNode()}
                className="flex h-8 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent)] text-[var(--color-accent-ink)] transition-colors hover:opacity-90 focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
              >
                {isGenerating ? (
                  <Square className="h-3.5 w-3.5 fill-current" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export const TextNode = React.memo(TextNodeComponent);
