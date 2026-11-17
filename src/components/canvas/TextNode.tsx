import React, { useState, useRef, useEffect } from 'react';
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

const PRESET_TEXT_MODELS = [
  { id: 'gpt-4o', name: 'OpenAI GPT-4o (高精视觉多模态)', provider: 'OpenAI' },
  { id: 'gpt-4o-mini', name: 'OpenAI GPT-4o Mini (轻量极速反推)', provider: 'OpenAI' },
  { id: 'claude-3-5-sonnet-20241022', name: 'Claude 3.5 Sonnet (艺术细节极强)', provider: 'Anthropic' },
  { id: 'deepseek-chat', name: 'DeepSeek V3 (通用多模态/文本)', provider: 'DeepSeek' },
  { id: 'qwen-vl-max', name: '通义千问 Qwen-VL Max', provider: 'Qwen' },
];

export const TextNode: React.FC<any> = ({ id, data, selected }) => {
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

  // Copy prompt text
  const handleCopy = () => {
    if (!nodeData.extractedPrompt) return;
    navigator.clipboard.writeText(nodeData.extractedPrompt);
    setCopied(true);
    toast('📋 反推提示词已复制到剪贴板', 'success');
    setTimeout(() => setCopied(false), 2000);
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
      edgeLabel: '📝 提示词注入',
    });

    toast('🎨 已在右侧生成派生生图框，提示词已自动填充！', 'success');
  };

  return (
    <div
      className={`group relative rounded-xl bg-[var(--color-paper-2,#161a24)] border w-[420px] select-none font-sans overflow-visible transition-colors duration-150 shadow-2xl ${
        selected
          ? 'border-white ring-1 ring-white/40'
          : 'border-[var(--color-rule,rgba(255,255,255,0.12))] hover:border-[var(--color-rule-2,rgba(255,255,255,0.25))]'
      }`}
    >
      {/* Target Handle: Connect from upstream image node */}
      <Handle
        type="target"
        position={Position.Left}
        id="target"
        title="连接上游生图节点，传入待反推参考图"
        className="!w-3.5 !h-3.5 !bg-[var(--color-paper-3,#11141c)] !border-2 !border-emerald-400 -ml-2 transition-transform hover:scale-125"
      />

      {/* Node Header Strip */}
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[var(--color-rule,rgba(255,255,255,0.08))] bg-[var(--color-paper-3,#11141c)]/40 rounded-t-xl">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`w-2 h-2 rounded-full shrink-0 ${
              nodeData.status === 'generating'
                ? 'bg-emerald-400 animate-pulse'
                : nodeData.status === 'success'
                ? 'bg-emerald-400'
                : nodeData.status === 'error'
                ? 'bg-rose-400'
                : 'bg-slate-400'
            }`}
          />
          <div className="flex items-center gap-1.5 truncate">
            <FileText className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="text-xs font-medium text-[var(--color-ink,#f1f5f9)] tracking-tight truncate max-w-[140px]">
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
              className="text-[10px] font-mono px-2 py-0.5 rounded bg-[var(--color-paper-3,#11141c)] text-slate-200 hover:text-white border border-white/10 flex items-center gap-1 max-w-[130px] truncate transition-colors"
              title={`当前反推模型: ${currentModel} (点击切换)`}
            >
              <Cpu className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
              <span className="truncate">{currentModel}</span>
              <ChevronDown className={`w-2.5 h-2.5 text-slate-400 transition-transform ${showModelMenu ? 'rotate-180' : ''}`} />
            </button>

            {/* Model Selection Dropdown */}
            {showModelMenu && (
              <div className="absolute right-0 top-full mt-1.5 w-64 z-50 rounded-xl bg-[#0d1017]/98 backdrop-blur-xl border border-white/20 p-2.5 shadow-2xl text-xs space-y-2 animate-in fade-in-0 duration-150">
                <div className="flex items-center justify-between pb-1.5 border-b border-white/10 text-[11px] text-[var(--color-muted,#94a3b8)]">
                  <span>反推提示词模型</span>
                  <button
                    type="button"
                    onClick={handlePullOnlineModels}
                    disabled={isFetchingModels}
                    className="text-[10px] text-white/80 hover:text-white flex items-center gap-1 transition-colors"
                  >
                    <DownloadCloud className="w-3 h-3" />
                    <span>{isFetchingModels ? '拉取中...' : '在线拉取'}</span>
                  </button>
                </div>

                {/* Online models */}
                {availableTextModels && availableTextModels.length > 0 && (
                  <div>
                    <div className="text-[10px] text-emerald-400 font-mono font-medium px-1 mb-1">
                      在线检测模型 ({availableTextModels.length})
                    </div>
                    <div className="max-h-24 overflow-y-auto space-y-0.5 pr-1">
                      {availableTextModels.map((m) => {
                        const isCur = currentModel === m;
                        return (
                          <button
                            key={m}
                            type="button"
                            onClick={() => handleModelChange(m)}
                            className={`w-full px-2 py-1 rounded text-left font-mono text-[11px] flex items-center justify-between transition-colors ${
                              isCur
                                ? 'bg-white text-black font-semibold shadow-sm'
                                : 'text-[var(--color-ink,#f1f5f9)] hover:bg-white/10'
                            }`}
                          >
                            <span className="truncate">{m}</span>
                            {isCur && <Check className="w-3 h-3 text-black shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Preset Vision Models */}
                <div>
                  <div className="text-[10px] text-slate-400 px-1 mb-1">推荐多模态视觉模型</div>
                  <div className="space-y-0.5">
                    {PRESET_TEXT_MODELS.map((pm) => {
                      const isCur = currentModel === pm.id;
                      return (
                        <button
                          key={pm.id}
                          type="button"
                          onClick={() => handleModelChange(pm.id)}
                          className={`w-full px-2 py-1 rounded text-left text-[11px] flex items-center justify-between transition-colors ${
                            isCur
                              ? 'bg-white text-black font-semibold shadow-sm'
                              : 'text-[var(--color-ink,#f1f5f9)] hover:bg-white/10'
                          }`}
                        >
                          <span className="truncate">{pm.name}</span>
                          {isCur && <Check className="w-3 h-3 text-black shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Custom Model Input */}
                <div className="pt-1.5 border-t border-white/10">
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
                      placeholder="自定义多模态模型..."
                      className="flex-1 bg-black/50 border border-white/15 rounded px-2 py-1 text-[11px] font-mono text-white placeholder-slate-500 focus:outline-none focus:border-white/50"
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

          <button
            onClick={() => deleteNode(id)}
            className="p-1 rounded text-[var(--color-muted,#64748b)] hover:text-rose-400 hover:bg-rose-950/30 transition-colors"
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
          <div className="relative rounded-lg overflow-hidden border border-white/15 bg-black/40 p-2 flex items-center gap-3">
            <img
              src={nodeData.inputImageUrl}
              alt="Input"
              className="w-16 h-16 rounded object-cover border border-white/15 shrink-0 bg-black/60"
            />
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-medium text-white truncate">参考图像已载入</span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-[10px] text-slate-400 hover:text-white underline transition-colors"
                >
                  更换图片
                </button>
              </div>
              <p className="text-[10px] text-slate-400 truncate">
                源自: {nodeData.parentId ? '上游节点连线' : '本地上传'}
              </p>
              <button
                type="button"
                disabled={isReversing}
                onClick={handleReversePrompt}
                className="mt-1.5 w-full py-1 px-2 rounded bg-emerald-500 hover:bg-emerald-400 text-black text-[11px] font-semibold flex items-center justify-center gap-1 transition-all disabled:opacity-50"
              >
                <Sparkles className={`w-3 h-3 ${isReversing ? 'animate-spin' : ''}`} />
                <span>{isReversing ? '正在深度反推...' : '反推提示词 (Reverse Prompt)'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div
            onClick={() => fileInputRef.current?.click()}
            className="rounded-lg border-2 border-dashed border-white/15 hover:border-emerald-400/60 p-4 flex flex-col items-center justify-center text-center cursor-pointer transition-colors bg-white/[0.02]"
          >
            <Upload className="w-6 h-6 text-slate-400 mb-1" />
            <p className="text-xs text-slate-200 font-medium">点击上传图片 或 从上游生图节点拉线连接</p>
            <p className="text-[10px] text-slate-400 mt-0.5">支持 PNG / JPG / WEBP / GIF</p>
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
          <div className="p-2.5 rounded-lg bg-rose-950/40 border border-rose-500/30 flex items-center gap-2 text-xs text-rose-300">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
            <span className="truncate">{nodeData.error || '反推遇到异常'}</span>
          </div>
        )}

        {/* Extracted Prompt Textarea */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span className="font-medium">反推提示词 (Extracted Prompt)</span>
            {nodeData.extractedPrompt && (
              <button
                type="button"
                onClick={handleCopy}
                className="text-[11px] text-slate-400 hover:text-white flex items-center gap-1 transition-colors"
                title="复制提示词"
              >
                {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>{copied ? '已复制' : '复制'}</span>
              </button>
            )}
          </div>

          <textarea
            value={nodeData.extractedPrompt || ''}
            onChange={(e) => updateNodeData(id, { extractedPrompt: e.target.value })}
            placeholder="尚未执行反推。载入图片后点击「反推提示词」，模型将自动解析并生成最佳生图词..."
            rows={4}
            className="w-full text-xs bg-[var(--color-paper-3,#11141c)] border border-[var(--color-rule,rgba(255,255,255,0.1))] rounded-lg p-2.5 text-[var(--color-ink,#f1f5f9)] placeholder-slate-500 focus:outline-none focus:border-white/50 transition-colors resize-none font-sans leading-relaxed"
          />
        </div>

        {/* Action Button: Spawn New Image Node */}
        <button
          type="button"
          onClick={handleSpawnImageNode}
          disabled={!nodeData.extractedPrompt?.trim()}
          className="w-full py-2 px-3 rounded-lg bg-white text-black hover:bg-neutral-200 active:scale-[0.98] disabled:opacity-30 disabled:hover:bg-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shadow-sm"
        >
          <ArrowRight className="w-3.5 h-3.5" />
          <span>以该提示词派生生图框 (拉线衍生)</span>
        </button>
      </div>

      {/* Source Handle: Hook to downstream image generation nodes */}
      <Handle
        type="source"
        position={Position.Right}
        id="source"
        title="拖拽拉线：将反推提示词注入下游生图节点"
        className="!w-4 !h-4 !bg-[var(--color-paper-3,#11141c)] !border-2 !border-emerald-400 -mr-2 transition-transform hover:scale-125 cursor-crosshair flex items-center justify-center"
      >
        <span className="w-1 h-1 rounded-full bg-emerald-400" />
      </Handle>
    </div>
  );
};
