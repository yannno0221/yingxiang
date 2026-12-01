import React, { useState, useRef, useEffect } from 'react';
import { CanvasImage } from '../common/CanvasImage';
import { Handle, Position } from '@xyflow/react';
import {
  Sparkles,
  RefreshCw,
  Copy,
  Check,
  Trash2,
  AlertTriangle,
  Upload,
  ArrowRight,
  Cpu,
  ChevronDown,
  Layers,
  FileText,
  DownloadCloud,
} from 'lucide-react';
import { CanvasTextNodeData } from '../../types';
import { useCanvasStore } from '../../store/canvasStore';
import { useSettingsStore } from '../../store/settingsStore';
import { AIService } from '../../services/api';
import { useToast } from '../common/Toast';
import { DesktopAdapter } from '../../services/desktopAdapter';
import { WebImageAssetService } from '../../services/webImageAssets';

const TextNodeComponent: React.FC<any> = ({ id, data, selected }) => {
  const nodeData = data as CanvasTextNodeData;
  const updateNodeData = useCanvasStore((s) => s.updateNodeData);
  const deleteNode = useCanvasStore((s) => s.deleteNode);
  const addNode = useCanvasStore((s) => s.addNode);

  const globalTextModel = useSettingsStore((s) => s.textModel);
  const availableTextModels = useSettingsStore((s) => s.availableTextModels);
  const fetchTextModels = useSettingsStore((s) => s.fetchTextModels);
  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const textModelApiKey = useSettingsStore((s) => s.textModelApiKey);
  const textModelBaseUrl = useSettingsStore((s) => s.textModelBaseUrl);
  const textModelProtocol = useSettingsStore((s) => s.textModelProtocol);
  const agentApiKey = useSettingsStore((s) => s.agentApiKey);
  const agentBaseUrl = useSettingsStore((s) => s.agentBaseUrl);
  const { toast } = useToast();

  const currentModel = nodeData.model || globalTextModel || 'gpt-4o';
  const [showModelMenu, setShowModelMenu] = useState(false);
  const [isFetchingModels, setIsFetchingModels] = useState(false);
  const [isReversing, setIsReversing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [customModelText, setCustomModelText] = useState('');
  const modelMenuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Close dropdown on outside click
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

  // Model switch
  const handleModelChange = (newModel: string) => {
    const trimmed = newModel.trim();
    if (!trimmed) return;
    updateNodeData(id, { model: trimmed });
    updateSettings({ textModel: trimmed });
    setShowModelMenu(false);
    setCustomModelText('');
    toast(`文本节点反推模型已设为: ${trimmed}`, 'info');
  };

  // Pull online models
  const handlePullOnlineModels = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsFetchingModels(true);
    try {
      const res = await fetchTextModels();
      if (res.ok) {
        toast(res.message, 'success');
      } else {
        toast(res.message, 'error');
      }
    } finally {
      setIsFetchingModels(false);
    }
  };

  // Upload local image directly into node
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && file.type.startsWith('image/')) {
      if (!DesktopAdapter.isDesktop) {
        void WebImageAssetService.store(file).then((assetRef) => {
          updateNodeData(id, { inputImageUrl: assetRef, status: 'idle', error: undefined });
          toast('参考图已安全保存，可点击反推！', 'info');
        }).catch((error) => {
          console.warn('Could not store Web text-node image:', error);
          toast('浏览器无法保存此图片，请检查网站存储空间或图片格式', 'error');
        });
        e.target.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = (ev) => {
        const url = ev.target?.result as string;
        updateNodeData(id, { inputImageUrl: url, status: 'idle', error: undefined });
        toast('🖼️ 参考图像已载入文本节点，可点击反推！', 'info');
      };
      reader.readAsDataURL(file);
    }
  };

  // Trigger Vision Reverse Prompting
  const handleReversePrompt = async () => {
    if (!nodeData.inputImageUrl) {
      toast('请先连线上游图片节点或上传一张参考图', 'info');
      return;
    }

    setIsReversing(true);
    updateNodeData(id, {
      status: 'generating',
      statusText: '正在进行多模态视觉反推解析...',
      error: undefined,
    });

    try {
      const effectiveApiKey = textModelApiKey || agentApiKey;
      const effectiveBaseUrl = textModelBaseUrl || agentBaseUrl;

      const result = await AIService.reversePromptFromImage(nodeData.inputImageUrl, {
        apiKey: effectiveApiKey,
        baseUrl: effectiveBaseUrl,
        model: currentModel,
        protocol: textModelProtocol || 'openai-compatible',
      });

      updateNodeData(id, {
        status: 'success',
        statusText: undefined,
        extractedPrompt: result.prompt,
        extractedPromptZh: result.promptZh || '',
        analysis: result.analysis,
      });
      toast('✨ 提示词反推成功！已提取专业生图词', 'success');
    } catch (err: any) {
      updateNodeData(id, {
        status: 'error',
        statusText: undefined,
        error: `反推失败: ${err?.message || err}`,
      });
      toast(`反推异常: ${err?.message || err}`, 'error');
    } finally {
      setIsReversing(false);
    }
  };

  // Copy either language without combining generation prompts.
  const handleCopy = async (language: 'en' | 'zh') => {
    const prompt = language === 'en' ? nodeData.extractedPrompt : nodeData.extractedPromptZh;
    if (!prompt) return;
    await navigator.clipboard.writeText(prompt);
    setCopied(true);
    toast(language === 'en' ? '英文提示词已复制' : '中文提示词已复制', 'success');
    setTimeout(() => setCopied(false), 1600);
  };

  // Spawn downstream image node with this prompt
  const handleSpawnImageNode = () => {
    const promptToUse = nodeData.extractedPrompt?.trim();
    if (!promptToUse) {
      toast('暂无可用的反推提示词，请先执行反推', 'info');
      return;
    }

    const curNodes = useCanvasStore.getState().nodes;
    const thisNode = curNodes.find((n) => n.id === id);
    const posX = thisNode ? thisNode.position.x + 480 : 400;
    const posY = thisNode ? thisNode.position.y : 200;

    const childId = addNode({
      x: posX,
      y: posY,
      prompt: promptToUse,
      parentId: id,
      sourceImageUrl: nodeData.inputImageUrl,
      title: `衍生出图 (${nodeData.title.slice(0, 10)})`,
      edgeLabel: '提示词注入',
    });

    void useCanvasStore.getState().triggerGeneration(childId);
    toast('🎨 已用该提示词创建生图节点并开始生成', 'success');
  };

  return (
    <div
      className={`group relative rounded-xl bg-[var(--color-paper-2)] border w-[420px] select-none font-sans overflow-visible transition-colors duration-150 shadow-2xl ${
        selected
          ? 'studio-node--selected'
          : 'border-[var(--color-rule)] hover:border-[var(--color-rule-2)]'
      }`}
    >
      {/* Target Handle: Connect from upstream image node */}
      <Handle
        type="target"
        position={Position.Left}
        id="target"
        title="连接上游生图节点，传入待反推参考图"
        className="!w-4 !h-4 !bg-[var(--color-paper-3)] !border-2 !border-[var(--color-rule-2)] -ml-2 transition-transform hover:scale-125 hover:border-[var(--color-rule-2)] pointer-events-auto z-20 before:content-[''] before:absolute before:-inset-2 before:rounded-full before:pointer-events-auto"
      />

      {/* Node Header Strip */}
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[var(--color-rule)] studio-node-header bg-[var(--color-paper-3)]/40 rounded-t-xl">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`w-2 h-2 rounded-full shrink-0 ${
              nodeData.status === 'generating'
                ? 'bg-[var(--color-ok)] animate-pulse'
                : nodeData.status === 'success'
                ? 'bg-[var(--color-ok)]'
                : nodeData.status === 'error'
                ? 'bg-[var(--color-bad)]'
                : 'bg-[var(--color-muted)]'
            }`}
          />
          <div className="flex items-center gap-1.5 truncate">
            <FileText className="w-3.5 h-3.5 text-[var(--color-ok)] shrink-0" />
            <span className="text-xs font-medium text-[var(--color-ink)] tracking-tight truncate max-w-[140px]">
              {nodeData.title || '视觉反推提示词'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Model Selector Bar */}
          <div className="relative" ref={modelMenuRef}>
            <button
              type="button"
              onClick={() => setShowModelMenu(!showModelMenu)}
              className="text-[10px] font-mono px-2 py-0.5 rounded bg-[var(--color-paper-3)] text-[var(--color-ink-2)] hover:text-[var(--color-ink)] border border-[var(--color-rule)] flex items-center gap-1 max-w-[130px] truncate transition-colors"
              title={`当前反推模型: ${currentModel} (点击切换)`}
            >
              <Cpu className="w-2.5 h-2.5 text-[var(--color-ok)] shrink-0" />
              <span className="truncate">{currentModel}</span>
              <ChevronDown className={`w-2.5 h-2.5 text-[var(--color-muted)] transition-transform ${showModelMenu ? 'rotate-180' : ''}`} />
            </button>

            {/* Model Selection Dropdown */}
            {showModelMenu && (
              <div className="absolute right-0 top-full mt-1.5 w-64 z-50 rounded-xl bg-[var(--color-paper-2)] backdrop-blur-xl border border-[var(--color-rule)] p-2.5 shadow-lg text-xs space-y-2 animate-in fade-in-0 duration-150">
                <div className="flex items-center justify-between pb-1.5 border-b border-[var(--color-rule)] text-[11px] text-[var(--color-muted)]">
                  <span>反推提示词模型</span>
                  <button
                    type="button"
                    onClick={handlePullOnlineModels}
                    disabled={isFetchingModels}
                    className="text-[10px] text-[var(--color-ink)]/80 hover:text-[var(--color-ink)] flex items-center gap-1 transition-colors"
                  >
                    <DownloadCloud className="w-3 h-3" />
                    <span>{isFetchingModels ? '拉取中...' : '在线拉取'}</span>
                  </button>
                </div>

                {/* Online models */}
                {availableTextModels && availableTextModels.length > 0 ? (
                  <div>
                    <div className="text-[10px] text-[var(--color-ok)] font-mono font-medium px-1 mb-1">
                      在线检测模型 ({availableTextModels.length})
                    </div>
                    <div className="max-h-36 overflow-y-auto space-y-0.5 pr-1">
                      {availableTextModels.map((m) => {
                        const isCur = currentModel === m;
                        return (
                          <button
                            key={m}
                            type="button"
                            onClick={() => handleModelChange(m)}
                            className={`w-full px-2 py-1.5 rounded text-left font-mono text-[11px] flex items-center justify-between transition-colors ${
                              isCur
                                ? 'bg-[var(--color-accent)] text-[var(--color-accent-ink)] font-semibold shadow-sm'
                                : 'text-[var(--color-ink)] hover:bg-[var(--color-toolbar-hover)]'
                            }`}
                          >
                            <span className="truncate">{m}</span>
                            {isCur && <Check className="w-3 h-3 text-[var(--color-accent-ink)] shrink-0 ml-1" />}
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
                        handleModelChange(customModelText.trim());
                      }
                    }}
                    className="flex items-center gap-1"
                  >
                    <input
                      type="text"
                      value={customModelText}
                      onChange={(e) => setCustomModelText(e.target.value)}
                      onMouseDown={(e) => e.stopPropagation()}
                      placeholder="自定义多模态模型..."
                      className="flex-1 bg-black/50 border border-[var(--color-rule)] rounded px-2 py-1 text-[11px] font-mono text-[var(--color-ink)] placeholder-slate-500 focus:outline-none focus:border-white/50 select-text nodrag nopan"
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

          <button
            onClick={() => deleteNode(id)}
            className="p-1 rounded text-[var(--color-muted)] hover:text-[var(--color-bad)] hover:bg-[var(--color-bad-soft)] transition-colors"
            title="删除文本节点"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="p-3.5 space-y-3">
        {/* Source Image Area */}
        {nodeData.inputImageUrl ? (
          <div className="relative rounded-lg overflow-hidden border border-[var(--color-rule)] bg-black/40 p-2 flex items-center gap-3">
            <CanvasImage
              src={nodeData.inputImageUrl}
              alt="Input"
              className="w-16 h-16 rounded object-cover border border-[var(--color-rule)] shrink-0 bg-black/60"
            />
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-medium text-[var(--color-ink)] truncate">参考图像已载入</span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-[10px] text-[var(--color-muted)] hover:text-[var(--color-ink)] underline transition-colors"
                >
                  更换图片
                </button>
              </div>
              <p className="text-[10px] text-[var(--color-muted)] truncate">
                源自: {nodeData.parentId ? '上游节点连线' : '本地上传'}
              </p>
              <button
                type="button"
                disabled={isReversing}
                onClick={handleReversePrompt}
                className="text-node-primary-action mt-2 flex min-h-10 w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-55"
              >
                <Sparkles className={`w-3 h-3 ${isReversing ? 'animate-spin' : ''}`} />
                <span>{isReversing ? '正在深度反推...' : '反推提示词 (Reverse Prompt)'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div
            onClick={() => fileInputRef.current?.click()}
            className="rounded-lg border-2 border-dashed border-[var(--color-rule)] hover:border-[var(--color-rule-2)]/60 p-4 flex flex-col items-center justify-center text-center cursor-pointer transition-colors bg-[var(--color-paper-2)]/20"
          >
            <Upload className="w-6 h-6 text-[var(--color-muted)] mb-1" />
            <p className="text-xs text-[var(--color-ink-2)] font-medium">点击上传图片 或 从上游生图节点拉线连接</p>
            <p className="text-[10px] text-[var(--color-muted)] mt-0.5">支持 PNG / JPG / WEBP / GIF</p>
          </div>
        )}

        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileUpload}
          accept="image/*"
          className="hidden"
        />

        {/* Error Notification */}
        {nodeData.status === 'error' && (
          <div className="p-2.5 rounded-lg bg-[var(--color-bad-soft)] border border-[var(--color-bad)]/30 flex items-center gap-2 text-xs text-[var(--color-bad)]">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[var(--color-bad)]" />
            <span className="truncate">{nodeData.error || '反推遇到异常'}</span>
          </div>
        )}

        <div className="space-y-3">
          <div className="min-w-0">
            <h3 className="text-xs font-semibold text-[var(--color-ink)]">双语反推提示词</h3>
            <p className="mt-0.5 text-[10px] text-[var(--color-muted)]">两种语言表达同一画面；派生生图使用英文</p>
          </div>
          <div className="block space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-medium text-[var(--color-ink-2)]">
              <label htmlFor={`${id}-prompt-en`}>English · 生成用</label>
              <button type="button" aria-label="复制英文提示词" onClick={() => void handleCopy('en')} disabled={!nodeData.extractedPrompt} className="studio-control-muted flex items-center gap-1 rounded border px-2 py-1 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]">{copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}复制英文</button>
            </div>
            <textarea id={`${id}-prompt-en`} aria-label="英文生图提示词" value={nodeData.extractedPrompt || ''} onChange={(e) => updateNodeData(id, { extractedPrompt: e.target.value })} onMouseDown={(e) => e.stopPropagation()} placeholder="执行反推后显示英文生图提示词" rows={5} className="text-node-prompt w-full rounded-lg border border-[var(--color-rule-2)] bg-[var(--color-paper-3)] p-2.5 text-xs leading-relaxed text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)] select-text nodrag nopan nowheel" />
          </div>
          <div className="block space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-medium text-[var(--color-ink-2)]">
              <label htmlFor={`${id}-prompt-zh`}>中文 · 对照与编辑</label>
              <button type="button" aria-label="复制中文提示词" onClick={() => void handleCopy('zh')} disabled={!nodeData.extractedPromptZh} className="studio-control-muted flex items-center gap-1 rounded border px-2 py-1 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]">{copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}复制中文</button>
            </div>
            <textarea id={`${id}-prompt-zh`} aria-label="中文提示词译本" value={nodeData.extractedPromptZh || ''} onChange={(e) => updateNodeData(id, { extractedPromptZh: e.target.value })} onMouseDown={(e) => e.stopPropagation()} placeholder="模型会提供与英文版本内容一致的中文译本" rows={4} className="text-node-prompt w-full rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper-2)] p-2.5 text-xs leading-relaxed text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)] select-text nodrag nopan nowheel" />
          </div>
        </div>
        {/* Action Button: Spawn New Image Node */}
        <button
          type="button"
          onClick={handleSpawnImageNode}
          disabled={!nodeData.extractedPrompt?.trim()}
          className="text-node-primary-action w-full rounded-lg px-3 py-2 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:cursor-not-allowed disabled:opacity-50"
        >
          <ArrowRight className="w-3.5 h-3.5" />
          <span>用该提示词生成图片</span>
        </button>
      </div>

      {/* Source Handle: Hook to downstream image generation nodes */}
      <Handle
        type="source"
        position={Position.Right}
        id="source"
        title="拖拽拉线：将反推提示词注入下游生图节点"
        className="!w-5 !h-5 !bg-[var(--color-paper-3)] !border-2 !border-[var(--color-rule-2)] -mr-2.5 transition-transform hover:scale-125 hover:border-[var(--color-ink-2)] cursor-crosshair flex items-center justify-center pointer-events-auto z-20 before:content-[''] before:absolute before:-inset-2.5 before:rounded-full before:pointer-events-auto"
      >
        <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-ok)] pointer-events-none" />
      </Handle>
    </div>
  );
};

export const TextNode = React.memo(TextNodeComponent);
