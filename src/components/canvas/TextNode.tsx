import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Handle, Position } from '@xyflow/react';
import {
  Sparkles,
  RefreshCw,
  Trash2,
  AlertTriangle,
  ArrowRight,
  DownloadCloud,
  Square,
  Copy,
  Check,
} from 'lucide-react';
import { CanvasTextNodeData } from '../../types';
import { useCanvasStore, TEXT_REVERSE_DEFAULT_PROMPT } from '../../store/canvasStore';
import { useSettingsStore } from '../../store/settingsStore';
import { AIService } from '../../services/api';
import { CanvasImage } from '../common/CanvasImage';
import { useToast } from '../common/Toast';
import { NodeParamChip, NodeParamOption } from './NodeParamChip';

/**
 * 文本节点：画布上就是一个空白的框。
 * 点击后浮出输入面板——左下角选模型，右下角运行。
 * 运行一次之后，框里显示这次的提示词内容。
 */
const TextNodeComponent: React.FC<any> = ({ id, data, selected }) => {
  const nodeData = data as CanvasTextNodeData;
  const updateNodeData = useCanvasStore((s) => s.updateNodeData);
  const deleteNode = useCanvasStore((s) => s.deleteNode);

  const globalTextModel = useSettingsStore((s) => s.textModel);
  const availableTextModels = useSettingsStore((s) => s.availableTextModels);
  const fetchTextModels = useSettingsStore((s) => s.fetchTextModels);
  const textModelApiKey = useSettingsStore((s) => s.textModelApiKey);
  const textModelBaseUrl = useSettingsStore((s) => s.textModelBaseUrl);
  const textModelProtocol = useSettingsStore((s) => s.textModelProtocol);
  const agentApiKey = useSettingsStore((s) => s.agentApiKey);
  const agentBaseUrl = useSettingsStore((s) => s.agentBaseUrl);
  const { toast } = useToast();

  const currentModel = nodeData.model || globalTextModel || 'gpt-4o';
  const [isFetchingModels, setIsFetchingModels] = useState(false);
  const [customModelText, setCustomModelText] = useState('');
  const [copied, setCopied] = useState(false);
  const [isRenamingTitle, setIsRenamingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(nodeData.title);

  useEffect(() => {
    if (!isRenamingTitle) setTitleDraft(nodeData.title);
  }, [nodeData.title, isRenamingTitle]);

  const promptValue = nodeData.prompt || '';
  const resultText = (nodeData.extractedPrompt || '').trim();
  const hasRun = Boolean(nodeData.hasRun);
  // 运行过一次才在框里显示内容：反推结果优先，纯文本节点则显示用户写下的提示词。
  const displayText = resultText || (hasRun ? promptValue.trim() : '');
  const isGenerating = nodeData.status === 'generating';
  const hasInputImage = Boolean(nodeData.inputImageUrl);

  const handleModelChange = (newModel: string) => {
    const trimmed = newModel.trim();
    if (!trimmed) return;
    updateNodeData(id, { model: trimmed });
    setCustomModelText('');
    toast(`文本模型已设为: ${trimmed}`, 'info');
  };

  const handlePullOnlineModels = async (event: React.MouseEvent) => {
    event.stopPropagation();
    setIsFetchingModels(true);
    try {
      const res = await fetchTextModels();
      toast(res.message, res.ok ? 'success' : 'error');
    } finally {
      setIsFetchingModels(false);
    }
  };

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

    // 没有上游图片：这就是一段纯文本，运行即把提示词落到框里。
    if (!liveData.inputImageUrl) {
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
      const result = await AIService.reversePromptFromImage(liveData.inputImageUrl, {
        apiKey: textModelApiKey || agentApiKey,
        baseUrl: textModelBaseUrl || agentBaseUrl,
        model: currentModel,
        protocol: textModelProtocol || 'openai-compatible',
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

  return (
    <div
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
            className="node-header-pill__input min-w-0 flex-1 rounded border px-1.5 py-0.5 text-xs font-medium outline-none nodrag nopan"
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
            className="min-w-0 flex-1 cursor-text truncate text-xs font-medium tracking-tight outline-none focus-visible:ring-1 focus-visible:ring-[var(--color-focus)]"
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
        ) : displayText ? (
          <div className="relative">
            <div className="absolute -right-1 -top-1 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  void navigator.clipboard?.writeText(displayText);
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
            <p
              onMouseDown={(event) => event.stopPropagation()}
              className="max-h-[220px] overflow-y-auto whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--color-ink)] select-text nodrag nopan nowheel"
            >
              {displayText}
            </p>
          </div>
        ) : (
          <div className="flex min-h-[108px] items-center justify-center">
            <p className="text-[10px] text-[var(--color-muted)] opacity-0 transition-opacity group-hover:opacity-100">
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

      {selected &&
        createPortal(
          <div
            data-testid="text-node-composer"
            className="node-composer fixed bottom-5 left-1/2 z-40 w-[min(520px,calc(100vw-24px))] -translate-x-1/2 rounded-xl border border-[var(--color-rule-2)] bg-[var(--color-paper-2)] p-2.5 shadow-[0_20px_50px_var(--color-label-shadow)]"
          >
            {nodeData.inputImageUrl && (
              <div className="mb-2 flex w-fit max-w-full items-center gap-1.5 rounded-md border border-[var(--color-rule)] bg-[var(--color-paper-3)] py-1 pl-1.5 pr-2">
                <CanvasImage
                  src={nodeData.inputImageUrl}
                  alt="上游参考图"
                  className="h-5 w-5 shrink-0 rounded border border-[var(--color-rule)] object-cover"
                  loading="lazy"
                  decoding="async"
                />
                <span className="truncate text-[10px] text-[var(--color-ink-2)]">已接入上游图片</span>
              </div>
            )}
            <textarea
              value={promptValue}
              onChange={(event) => updateNodeData(id, { prompt: event.target.value })}
              onMouseDown={(event) => event.stopPropagation()}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) void runNode();
              }}
              rows={3}
              aria-label="文本提示词"
              placeholder={hasInputImage ? '写下反推指令，例如：根据此图反推出提示词' : '输入提示词内容…（Ctrl + Enter 运行）'}
              className="node-composer__prompt w-full resize-none rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper-3)] px-2.5 py-2 text-xs leading-relaxed text-[var(--color-ink)] placeholder-[var(--color-muted)] transition-colors focus:border-[var(--color-focus)] focus:outline-none select-text nodrag nopan nowheel"
            />

            <div className="mt-2 flex items-center justify-between gap-2">
              {/* 左下角：模型选择模块 */}
              <NodeParamChip
                label="模型"
                value={currentModel}
                width={280}
                className="node-param-chip--compact"
                contentLabel="文本模型"
              >
                <div className="mb-1.5 flex items-center justify-between px-1">
                  <span className="text-[10px] text-[var(--color-muted)]">选择文本模型</span>
                  <button
                    type="button"
                    onClick={handlePullOnlineModels}
                    disabled={isFetchingModels}
                    className="flex items-center gap-1 text-[10px] text-[var(--color-ink-2)] transition-colors hover:text-[var(--color-ink)] disabled:opacity-50"
                  >
                    <DownloadCloud className="h-3 w-3" />
                    <span>{isFetchingModels ? '拉取中…' : '在线拉取'}</span>
                  </button>
                </div>
                <div className="max-h-48 overflow-y-auto pr-0.5">
                  {availableTextModels && availableTextModels.length > 0 ? (
                    <div className="space-y-0.5">
                      {availableTextModels.map((model) => (
                        <NodeParamOption
                          key={model}
                          variant="row"
                          selected={currentModel === model}
                          onClick={() => handleModelChange(model)}
                        >
                          {model}
                        </NodeParamOption>
                      ))}
                    </div>
                  ) : (
                    <p className="rounded-md border border-dashed border-[var(--color-rule)] px-2 py-3 text-center text-[10px] leading-relaxed text-[var(--color-muted)]">
                      还没有拉取到在线模型
                      <br />
                      点击上方「在线拉取」，或在下方直接输入模型名
                    </p>
                  )}
                </div>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (customModelText.trim()) handleModelChange(customModelText.trim());
                  }}
                  className="mt-1.5 flex items-center gap-1 border-t border-[var(--color-rule)] pt-1.5"
                >
                  <input
                    type="text"
                    value={customModelText}
                    onChange={(event) => setCustomModelText(event.target.value)}
                    onMouseDown={(event) => event.stopPropagation()}
                    placeholder="自定义模型名…"
                    aria-label="自定义模型名"
                    className="min-w-0 flex-1 rounded border border-[var(--color-rule)] bg-[var(--color-paper-3)] px-2 py-1 font-mono text-[11px] text-[var(--color-ink)] placeholder-[var(--color-muted)] focus:border-[var(--color-focus)] focus:outline-none select-text nodrag nopan"
                  />
                  <button
                    type="submit"
                    disabled={!customModelText.trim()}
                    className="shrink-0 rounded border border-[var(--color-rule-2)] px-2 py-1 text-[10px] text-[var(--color-ink)] transition-colors hover:bg-[var(--color-toolbar-hover)] disabled:opacity-40"
                  >
                    确定
                  </button>
                </form>
              </NodeParamChip>

              {/* 右下角：生成模块 */}
              <button
                type="button"
                data-testid="text-node-run"
                onClick={() => void runNode()}
                className="flex h-8 shrink-0 items-center gap-1.5 rounded-md bg-[var(--color-accent)] px-3.5 text-[11px] font-semibold text-[var(--color-accent-ink)] transition-colors hover:opacity-90 focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
              >
                {isGenerating ? (
                  <>
                    <Square className="h-3 w-3 fill-current" />
                    <span>停止</span>
                  </>
                ) : hasRun || resultText ? (
                  <>
                    <RefreshCw className="h-3 w-3" />
                    <span>重新生成</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3 w-3" />
                    <span>生成</span>
                  </>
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
