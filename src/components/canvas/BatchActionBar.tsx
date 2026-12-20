import React, { useMemo, useState } from 'react';
import {
  Layers,
  AlignHorizontalDistributeCenter,
  AlignVerticalDistributeCenter,
  Play,
  Square,
  Trash2,
  X,
  BookmarkPlus,
  Loader2,
  Check,
  FolderPlus,
  SlidersHorizontal,
  Archive,
  Zap,
  Scissors,
  Palette,
  Maximize2,
  FileCheck,
  Globe,
  Settings2,
} from 'lucide-react';
import { useCanvasStore } from '../../store/canvasStore';
import { BrandMark } from '../common/BrandMark';
import { useShallow } from 'zustand/react/shallow';
import { useAgentStore } from '../../store/agentStore';
import { useProjectStore } from '../../store/projectStore';
import { useToast } from '../common/Toast';

const STYLE_PRESETS = [
  { name: '赛博霓虹', prompt: 'cyberpunk style, neon aesthetic, chromatic aberration, ray tracing, octane render' },
  { name: '吉卜力水彩', prompt: 'Studio Ghibli style, vibrant watercolor texture, soft anime lighting, detailed hand-painted' },
  { name: '微缩粘土', prompt: 'claymation style, plasticine texture, cute miniature stop-motion, tilt-shift lens, soft studio lighting' },
  { name: '80s复古胶片', prompt: '1980s retro film photography, Kodak Portra 400, grainy film texture, vintage cinematic lighting' },
  { name: '暗黑写实科幻', prompt: 'dark sci-fi cinematic realism, atmospheric haze, ultra-detailed mech textures, Unreal Engine 5 render' },
];

const BatchActionBarComponent: React.FC = () => {
  const selectedNodeIds = useCanvasStore((s) => s.selectedNodeIds);
  const isNodeDragging = useCanvasStore((s) => s.isNodeDragging);
  // Selection UI needs node data, not pointer-frequency positions. Preserve
  // this selector result while selected nodes are being dragged.
  const selectedNodeData = useCanvasStore(useShallow((s) => {
    const selected = new Set(s.selectedNodeIds);
    return s.nodes.filter((node) => selected.has(node.id)).map((node) => node.data);
  }));
  const selectedNodes = useMemo(() => {
    const selected = new Set(selectedNodeIds);
    return useCanvasStore.getState().nodes.filter((node) => selected.has(node.id));
  }, [selectedNodeIds, selectedNodeData]);
  const alignSelectedNodes = useCanvasStore((s) => s.alignSelectedNodes);
  const deleteSelectedNodes = useCanvasStore((s) => s.deleteSelectedNodes);
  const batchGenerate = useCanvasStore((s) => s.batchGenerate);
  const batchCancelGeneration = useCanvasStore((s) => s.batchCancelGeneration);
  const batchUpscale = useCanvasStore((s) => s.batchUpscale);
  const batchCutout = useCanvasStore((s) => s.batchCutout);
  const batchStyleTransfer = useCanvasStore((s) => s.batchStyleTransfer);
  const batchExportZip = useCanvasStore((s) => s.batchExportZip);
  const createCompareNode = useCanvasStore((s) => s.createCompareNode);
  const saveSelectedAsMacro = useCanvasStore((s) => s.saveSelectedAsMacro);
  const createFrameFromSelection = useCanvasStore((s) => s.createFrameFromSelection);
  const clearSelection = useCanvasStore((s) => s.clearSelection);

  const activeProject = useProjectStore((s) => s.activeProject);
  const setPendingImage = useAgentStore((s) => s.setPendingImage);
  const setSidecarOpen = useAgentStore((s) => s.setSidecarOpen);
  const { toast } = useToast();

  const [isSavingMacro, setIsSavingMacro] = useState(false);
  const [showPipelineMenu, setShowPipelineMenu] = useState(false);
  const [showZipModal, setShowZipModal] = useState(false);
  const [showStyleModal, setShowStyleModal] = useState(false);

  // Zip export settings
  const [exportProjectName, setExportProjectName] = useState(activeProject?.name || '无限画布项目');
  const [includeContactSheet, setIncludeContactSheet] = useState(true);
  const [includeManifest, setIncludeManifest] = useState(true);
  const [includeProjectJson, setIncludeProjectJson] = useState(true);
  const [zipProgress, setZipProgress] = useState<{ percent: number; text: string } | null>(null);

  // Style transfer custom input
  const [customStylePrompt, setCustomStylePrompt] = useState('');
  const [selectedPresetName, setSelectedPresetName] = useState('赛博霓虹');

  const [macroName, setMacroName] = useState('');
  const [macroDesc, setMacroDesc] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  // Only render when 2 or more nodes are selected and not actively dragging
  if (isNodeDragging || selectedNodeIds.length < 2) {
    return null;
  }

  const idleCount = selectedNodeData.filter(
    (data) => data.status === 'idle' || data.status === 'error'
  ).length;
  const generatingCount = selectedNodeData.filter((data) => data.status === 'generating').length;
  const readyCount = selectedNodeData.filter((data) => Boolean(data.resultImageUrl)).length;

  const handleAlignHorizontal = () => {
    alignSelectedNodes('horizontal');
    toast('已横向等距对齐选中的节点', 'success');
  };

  const handleAlignVertical = () => {
    alignSelectedNodes('vertical');
    toast('已纵向等距对齐选中的节点', 'success');
  };

  const handleBatchGenerate = async () => {
    if (idleCount === 0) {
      toast('选中的节点已全部完成渲染，无需出图', 'info');
      return;
    }
    setIsProcessing(true);
    toast(`正在并发触发 ${idleCount} 个节点的图像生成...`, 'info');
    await batchGenerate();
    setIsProcessing(false);
    toast(`已触发 ${idleCount} 个节点的生成任务`, 'success');
  };

  const handleBatchUpscale = async (scale: 2 | 4) => {
    if (readyCount === 0) {
      toast('选中的节点中没有已完成的图像可供放大', 'error');
      return;
    }
    setShowPipelineMenu(false);
    setIsProcessing(true);
    toast(`正在批量执行 ${readyCount} 张图片的 ${scale}x 超清超分辨率放大...`, 'info');
    const childIds = await batchUpscale(scale);
    setIsProcessing(false);
    toast(`成功派生并生成 ${childIds.length} 个 ${scale}x 高清放大节点`, 'success');
  };

  const handleBatchCutout = async () => {
    if (readyCount === 0) {
      toast('选中的节点中没有已完成的图像可供抠图', 'error');
      return;
    }
    setShowPipelineMenu(false);
    setIsProcessing(true);
    toast(`正在批量执行 ${readyCount} 张图片的智能去底透明通道提取...`, 'info');
    const childIds = await batchCutout();
    setIsProcessing(false);
    toast(`成功派生并生成 ${childIds.length} 个透明背景 PNG 节点`, 'success');
  };

  const handleConfirmStyleTransfer = async () => {
    const preset = STYLE_PRESETS.find((p) => p.name === selectedPresetName);
    const stylePrompt = customStylePrompt.trim() || (preset ? preset.prompt : 'artistic style');
    const styleName = preset ? preset.name : '自定义风格';

    setShowStyleModal(false);
    setShowPipelineMenu(false);
    setIsProcessing(true);
    toast(`正在将【${styleName}】批量注入 ${selectedNodes.length} 个节点并派生出图...`, 'info');
    const childIds = await batchStyleTransfer(stylePrompt, styleName);
    setIsProcessing(false);
    toast(`成功批量派生 ${childIds.length} 个【${styleName}】演化子节点并已触发生成`, 'success');
  };

  const handleConfirmZipExport = async () => {
    if (readyCount === 0) {
      toast('选中的节点中没有已出图的资产可供打包', 'error');
      return;
    }

    setZipProgress({ percent: 10, text: '正在初始化打包引擎...' });
    try {
      const res = await batchExportZip({
        projectName: exportProjectName.trim() || 'Canvas_Assets',
        includeContactSheet,
        includeManifest,
        includeProjectJson,
        onProgress: (percent, text) => {
          setZipProgress({ percent, text });
        },
      });

      if (res) {
        toast(`成功打包并导出 ${res.totalAssets} 张高清图片及离线画册！文件：${res.filename}`, 'success');
        setTimeout(() => {
          setShowZipModal(false);
          setZipProgress(null);
        }, 800);
      } else {
        toast('打包导出失败，未找到有效图像', 'error');
        setZipProgress(null);
      }
    } catch (e: any) {
      toast(`打包异常: ${e?.message || e}`, 'error');
      setZipProgress(null);
    }
  };

  const handleSendToAgent = () => {
    const firstReady = selectedNodes.find((n) => n.data.resultImageUrl);
    if (firstReady && firstReady.data.resultImageUrl) {
      setPendingImage(firstReady.data.resultImageUrl, firstReady.data.title || '画布参考图');
      toast(`已将选区中的参考图载入灵感助手，准备进行综合比对分析`, 'info');
    } else {
      setSidecarOpen(true);
      toast(`已打开灵感助手`, 'info');
    }
  };

  const handleConfirmSaveMacro = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!macroName.trim()) {
      toast('请输入宏模板名称', 'error');
      return;
    }

    const macro = await saveSelectedAsMacro(macroName, macroDesc, ['自定义', '多节点']);
    if (macro) {
      setIsSavingMacro(false);
      setMacroName('');
      setMacroDesc('');
      toast(`成功将 ${selectedNodes.length} 个节点保存为工作流宏【${macro.name}】`, 'success');
    } else {
      toast('保存工作流宏失败', 'error');
    }
  };

  return (
    <>
      <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 flex w-max max-w-[calc(100vw-24px)] flex-wrap items-center justify-center gap-1.5 p-1.5 rounded-xl bg-[var(--color-paper-2,#161a24)] border border-[var(--color-rule,rgba(255,255,255,0.15))] shadow-2xl text-[13px] font-semibold font-sans text-[var(--color-ink,#f1f5f9)] animate-in fade-in slide-in-from-bottom-3 duration-150">
        {/* Selection Badge */}
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--color-paper-3,#11141c)] text-[var(--color-ink-2,#cbd5e1)] font-mono text-[12px] font-bold border border-[var(--color-rule,rgba(255,255,255,0.1))]">
          <Layers className="w-3.5 h-3.5 text-white/90" />
          <span>已选 {selectedNodeIds.length} 项</span>
        </div>

        <span className="w-px h-4 bg-[var(--color-rule,rgba(255,255,255,0.12))] mx-0.5" />

        {/* Alignment */}
        <button
          onClick={handleAlignHorizontal}
          className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[var(--color-paper-3,#11141c)] text-[var(--color-muted,#94a3b8)] hover:text-white transition-colors duration-150"
          title="横向等距对齐选中的节点"
        >
          <AlignHorizontalDistributeCenter className="w-3.5 h-3.5 text-[var(--color-cool,#38bdf8)]" />
          <span>横向对齐</span>
        </button>

        <button
          onClick={handleAlignVertical}
          className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[var(--color-paper-3,#11141c)] text-[var(--color-muted,#94a3b8)] hover:text-white transition-colors duration-150"
          title="纵向等距对齐选中的节点"
        >
          <AlignVerticalDistributeCenter className="w-3.5 h-3.5 text-[var(--color-cool,#38bdf8)]" />
          <span>纵向对齐</span>
        </button>

        <span className="w-px h-4 bg-[var(--color-rule,rgba(255,255,255,0.12))] mx-0.5" />

        {/* Batch Generate */}
        <button
          onClick={handleBatchGenerate}
          disabled={isProcessing}
          className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-black hover:bg-neutral-200 font-semibold transition-all duration-150 active:scale-[0.98] disabled:opacity-40 disabled:hover:bg-white"
          title="并发触发未出图节点的生成"
        >
          {isProcessing ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Play className="w-3.5 h-3.5 fill-current" />
          )}
          <span>批量出图 {idleCount > 0 ? `(${idleCount})` : ''}</span>
        </button>

        {generatingCount > 0 && (
          <button
            type="button"
            onClick={() => {
              const stopped = batchCancelGeneration(selectedNodeIds);
              if (stopped > 0) toast(`已终止 ${stopped} 个生成任务`, 'info');
            }}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--color-paper-3,#11141c)] hover:bg-white hover:text-black text-white border border-[var(--color-rule,rgba(255,255,255,0.18))] font-semibold transition-colors duration-150"
            title="终止选中节点的生成任务"
          >
            <Square className="w-3 h-3 fill-current" />
            <span>终止生成 ({generatingCount})</span>
          </button>
        )}

        {/* Batch Pipeline Popover Trigger */}
        <div className="relative">
          <button
            onClick={() => setShowPipelineMenu(!showPipelineMenu)}
            disabled={readyCount === 0 || isProcessing}
            className={`flex items-center gap-1 px-2 py-1 rounded-lg border transition-colors duration-150 ${
              showPipelineMenu
                ? 'bg-white text-black border-white shadow-sm'
                : 'hover:bg-[var(--color-paper-3,#11141c)] border-transparent text-[var(--color-ink-2,#cbd5e1)] hover:text-white'
            } disabled:opacity-40`}
            title="展开批量任务流水线"
          >
            <Zap className={`w-3.5 h-3.5 ${showPipelineMenu ? 'text-black' : 'text-neutral-300'}`} />
            <span>流水线</span>
          </button>

          {showPipelineMenu && (
            <div className="absolute bottom-full left-0 mb-2 w-52 rounded-xl bg-[var(--color-paper-2,#161a24)] border border-[var(--color-rule,rgba(255,255,255,0.15))] p-1.5 shadow-2xl space-y-0.5 z-50 animate-in fade-in duration-100">
              <div className="px-2 py-1 text-[10px] font-mono text-[var(--color-muted,#64748b)] uppercase tracking-wider">
                批量处理流水线
              </div>
              <button
                onClick={() => handleBatchUpscale(2)}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs text-[var(--color-ink-2,#cbd5e1)] hover:text-white hover:bg-[var(--color-paper-3,#11141c)] transition-colors text-left"
              >
                <Maximize2 className="w-3.5 h-3.5 text-[var(--color-cool,#38bdf8)]" />
                <span>批量 2x 超清放大</span>
              </button>
              <button
                onClick={() => handleBatchUpscale(4)}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs text-[var(--color-ink-2,#cbd5e1)] hover:text-white hover:bg-[var(--color-paper-3,#11141c)] transition-colors text-left"
              >
                <BrandMark className="w-3.5 h-3.5 text-white/90 shrink-0" />
                <span>批量 4x 极限超分</span>
              </button>
              <button
                onClick={handleBatchCutout}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs text-[var(--color-ink-2,#cbd5e1)] hover:text-white hover:bg-[var(--color-paper-3,#11141c)] transition-colors text-left"
              >
                <Scissors className="w-3.5 h-3.5 text-[var(--color-ok,#10b981)]" />
                <span>批量去底抠图 (透明PNG)</span>
              </button>
              <button
                onClick={() => {
                  setShowPipelineMenu(false);
                  setShowStyleModal(true);
                }}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs text-[var(--color-ink-2,#cbd5e1)] hover:text-white hover:bg-[var(--color-paper-3,#11141c)] transition-colors text-left"
              >
                <Palette className="w-3.5 h-3.5 text-[var(--color-cool,#38bdf8)]" />
                <span>批量风格演化迁移...</span>
              </button>
            </div>
          )}
        </div>

        {/* ZIP Exporter Button */}
        <button
          onClick={() => setShowZipModal(true)}
          disabled={readyCount === 0}
          className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--color-paper-3,#11141c)] hover:bg-[var(--color-paper,#0b0d13)] text-[var(--color-ok,#10b981)] border border-[var(--color-rule,rgba(255,255,255,0.1))] font-medium transition-colors duration-150 disabled:opacity-40"
          title="打包导出选中的资产为 ZIP 压缩包"
        >
          <Archive className="w-3.5 h-3.5" />
          <span>ZIP 资产包 {readyCount > 0 ? `(${readyCount})` : ''}</span>
        </button>

        {/* Send to Sidecar */}
        <button
          onClick={handleSendToAgent}
          className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[var(--color-paper-3,#11141c)] text-[var(--color-muted,#94a3b8)] hover:text-white transition-colors duration-150"
          title="将选区发给灵感助手探讨"
        >
          <BrandMark className="w-3.5 h-3.5 text-neutral-300 shrink-0" />
          <span>送至助手</span>
        </button>

        {/* Save as Macro */}
        <button
          onClick={() => setIsSavingMacro(true)}
          className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[var(--color-paper-3,#11141c)] text-[var(--color-muted,#94a3b8)] hover:text-white transition-colors duration-150"
          title="存为工作流宏模板"
        >
          <BookmarkPlus className="w-3.5 h-3.5 text-neutral-300" />
          <span>存为宏</span>
        </button>

        {/* A/B Compare Node Spawn for exactly 2 nodes */}
        {selectedNodeIds.length === 2 && readyCount === 2 && (
          <button
            onClick={() => {
              const compareId = createCompareNode(selectedNodeIds[0], selectedNodeIds[1]);
              if (compareId) {
                toast('已在两节点间生成对比节点（支持卷帘门 / 不透明度）', 'success');
              } else {
                toast('请确保两个节点均包含可对比的图像', 'info');
              }
            }}
            className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--color-paper-3,#11141c)] border border-[var(--color-rule)] text-[var(--color-ink)] hover:bg-[var(--color-toolbar-hover)] transition-colors duration-150 font-medium"
            title="在两个节点之间拉出图像对比节点（卷帘门 / 不透明度）"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>对比</span>
          </button>
        )}

        {/* Group into Frame */}
        <button
          onClick={() => {
            const fId = createFrameFromSelection();
            if (fId) {
              toast('已将选中节点编组成智能画框容器 (Ctrl+G)', 'success');
            }
          }}
          className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[var(--color-paper-3,#11141c)] text-[var(--color-muted,#94a3b8)] hover:text-white transition-colors duration-150"
          title="编组画框 (Ctrl+G)"
        >
          <FolderPlus className="w-3.5 h-3.5 text-[var(--color-muted,#94a3b8)]" />
          <span>画框</span>
        </button>

        <span className="w-px h-4 bg-[var(--color-rule,rgba(255,255,255,0.12))] mx-0.5" />

        {/* Batch Delete */}
        <button
          onClick={() => {
            deleteSelectedNodes();
            toast(`已删除 ${selectedNodes.length} 个选中节点`, 'info');
          }}
          className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[var(--color-bad-soft,#3f1515)] text-[var(--color-bad,#f87171)] transition-colors duration-150"
          title="批量删除所有选中节点及其连线"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>删除</span>
        </button>

        {/* Clear Selection */}
        <button
          onClick={clearSelection}
          className="p-1 rounded-lg hover:bg-[var(--color-paper-3,#11141c)] text-[var(--color-muted,#64748b)] hover:text-white transition-colors"
          title="取消多选 (Esc)"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* ZIP Multi-Asset Export Modal */}
      {showZipModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150 font-sans">
          <div className="w-full max-w-md bg-[var(--color-paper-2,#161a24)] border border-[var(--color-rule,rgba(255,255,255,0.15))] rounded-xl p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-lg bg-[var(--color-paper-3,#11141c)] border border-[var(--color-rule,rgba(255,255,255,0.1))] text-[var(--color-ok,#10b981)]">
                  <Archive className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[var(--color-ink,#f1f5f9)]">导出多资产 ZIP 压缩包</h3>
                  <p className="text-xs text-[var(--color-muted,#94a3b8)]">
                    一键打包当前选中的 {readyCount} 张图像资产与项目元数据
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  if (!zipProgress) setShowZipModal(false);
                }}
                disabled={Boolean(zipProgress)}
                className="p-1 rounded text-[var(--color-muted,#64748b)] hover:text-white disabled:opacity-30"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[var(--color-ink-2,#cbd5e1)] mb-1">
                  资产包项目名称
                </label>
                <input
                  type="text"
                  value={exportProjectName}
                  onChange={(e) => setExportProjectName(e.target.value)}
                  placeholder="项目名称"
                  disabled={Boolean(zipProgress)}
                  className="w-full px-3 py-2 rounded-lg bg-[var(--color-paper-3,#11141c)] border border-[var(--color-rule,rgba(255,255,255,0.1))] text-[var(--color-ink,#f1f5f9)] text-xs focus:outline-none focus:border-[var(--color-rule-2,#94a3b8)]"
                />
              </div>

              {/* Options */}
              <div className="p-3 rounded-lg bg-[var(--color-paper-3,#11141c)] border border-[var(--color-rule,rgba(255,255,255,0.08))] space-y-2 text-xs">
                <div className="text-[10px] font-mono text-[var(--color-muted,#64748b)] uppercase tracking-wider mb-0.5">
                  包含内容定制
                </div>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeContactSheet}
                    onChange={(e) => setIncludeContactSheet(e.target.checked)}
                    disabled={Boolean(zipProgress)}
                    className="rounded bg-[var(--color-paper-2,#161a24)] border-[var(--color-rule,rgba(255,255,255,0.2))] text-white focus:ring-0"
                  />
                  <Globe className="w-3.5 h-3.5 text-[var(--color-cool,#38bdf8)]" />
                  <div>
                    <span className="font-medium text-[var(--color-ink,#f1f5f9)]">index.html (离线全景画册查看器)</span>
                    <p className="text-[11px] text-[var(--color-muted,#94a3b8)]">双击免安装独立全屏预览，支持 Prompt 搜索与复制</p>
                  </div>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeManifest}
                    onChange={(e) => setIncludeManifest(e.target.checked)}
                    disabled={Boolean(zipProgress)}
                    className="rounded bg-[var(--color-paper-2,#161a24)] border-[var(--color-rule,rgba(255,255,255,0.2))] text-white focus:ring-0"
                  />
                  <FileCheck className="w-3.5 h-3.5 text-white/90" />
                  <div>
                    <span className="font-medium text-[var(--color-ink,#f1f5f9)]">manifest.json (机器可读元数据清单)</span>
                    <p className="text-[11px] text-[var(--color-muted,#94a3b8)]">包含完整提示词、模型、种子、尺寸与优胜标记</p>
                  </div>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeProjectJson}
                    onChange={(e) => setIncludeProjectJson(e.target.checked)}
                    disabled={Boolean(zipProgress)}
                    className="rounded bg-[var(--color-paper-2,#161a24)] border-[var(--color-rule,rgba(255,255,255,0.2))] text-white focus:ring-0"
                  />
                  <Settings2 className="w-3.5 h-3.5 text-[var(--color-ok,#10b981)]" />
                  <div>
                    <span className="font-medium text-[var(--color-ink,#f1f5f9)]">project.json (画布工程恢复快照)</span>
                    <p className="text-[11px] text-[var(--color-muted,#94a3b8)]">可在 Web 端工程菜单中一键导入复原拓扑关系</p>
                  </div>
                </label>
              </div>

              {/* Progress Bar */}
              {zipProgress && (
                <div className="p-3 rounded-lg bg-[var(--color-paper-3,#11141c)] border border-[var(--color-rule,rgba(255,255,255,0.1))] space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--color-ink-2,#cbd5e1)] font-medium flex items-center gap-1.5">
                      <Loader2 className="w-3 h-3 animate-spin text-white" />
                      {zipProgress.text}
                    </span>
                    <span className="font-mono text-white font-bold">{zipProgress.percent}%</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[var(--color-paper-2,#161a24)] overflow-hidden">
                    <div
                      className="h-full bg-white transition-all duration-200"
                      style={{ width: `${zipProgress.percent}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--color-rule,rgba(255,255,255,0.1))]">
              <button
                type="button"
                onClick={() => setShowZipModal(false)}
                disabled={Boolean(zipProgress)}
                className="px-3.5 py-1.5 rounded-lg text-xs text-[var(--color-muted,#94a3b8)] hover:text-white transition-colors"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleConfirmZipExport}
                disabled={Boolean(zipProgress)}
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-white text-black font-semibold text-xs transition-all hover:bg-neutral-200 active:scale-[0.98] disabled:opacity-50"
              >
                {zipProgress ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Archive className="w-3.5 h-3.5" />
                )}
                <span>{zipProgress ? '正在打包...' : '开始打包并下载'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Batch Style Transfer Modal */}
      {showStyleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150 font-sans">
          <div className="w-full max-w-md bg-[var(--color-paper-2,#161a24)] border border-[var(--color-rule,rgba(255,255,255,0.15))] rounded-xl p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-[var(--color-paper-3,#11141c)] text-[var(--color-cool,#38bdf8)] border border-[var(--color-rule,rgba(255,255,255,0.1))]">
                  <Palette className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[var(--color-ink,#f1f5f9)]">批量风格演化迁移</h3>
                  <p className="text-xs text-[var(--color-muted,#94a3b8)]">
                    为选中的 {selectedNodes.length} 个节点批量注入风格修饰并衍生新版本
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowStyleModal(false)}
                className="p-1 rounded text-[var(--color-muted,#64748b)] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[var(--color-ink-2,#cbd5e1)] mb-1.5">
                  推荐视觉风格预设
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {STYLE_PRESETS.map((preset) => {
                    const isSelected = selectedPresetName === preset.name;
                    return (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => setSelectedPresetName(preset.name)}
                        className={`p-2 rounded-lg border text-left text-xs transition-colors ${
                          isSelected
                            ? 'bg-[var(--color-paper-3,#11141c)] border-white text-white font-semibold'
                            : 'bg-[var(--color-paper-3,#11141c)]/40 border-[var(--color-rule,rgba(255,255,255,0.08))] text-[var(--color-muted,#94a3b8)] hover:text-white'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span>{preset.name}</span>
                          {isSelected && <Check className="w-3 h-3 text-white" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--color-ink-2,#cbd5e1)] mb-1">
                  自定义风格提示词 (留空将使用上述预设)
                </label>
                <textarea
                  value={customStylePrompt}
                  onChange={(e) => setCustomStylePrompt(e.target.value)}
                  placeholder="例如：gothic oil painting, dramatic chiaroscuro, heavy brushstrokes, dark mood"
                  rows={3}
                  className="w-full px-3 py-2 rounded-lg bg-[var(--color-paper-3,#11141c)] border border-[var(--color-rule,rgba(255,255,255,0.1))] text-[var(--color-ink,#f1f5f9)] text-xs focus:outline-none focus:border-white/50 resize-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--color-rule,rgba(255,255,255,0.1))]">
              <button
                type="button"
                onClick={() => setShowStyleModal(false)}
                className="px-3.5 py-1.5 rounded-lg text-xs text-[var(--color-muted,#94a3b8)] hover:text-white transition-colors"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleConfirmStyleTransfer}
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-white text-black font-semibold text-xs transition-all hover:bg-neutral-200 active:scale-[0.98]"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>批量演化并出图</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Save Macro Modal */}
      {isSavingMacro && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150 font-sans">
          <div className="w-full max-w-md bg-[var(--color-paper-2,#161a24)] border border-[var(--color-rule,rgba(255,255,255,0.15))] rounded-xl p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-[var(--color-paper-3,#11141c)] text-white border border-[var(--color-rule,rgba(255,255,255,0.1))]">
                  <BookmarkPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[var(--color-ink,#f1f5f9)]">存为工作流宏模板</h3>
                  <p className="text-xs text-[var(--color-muted,#94a3b8)]">
                    将当前选中的 {selectedNodes.length} 个节点及拓扑连线沉淀为模板
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsSavingMacro(false)}
                className="p-1 rounded text-[var(--color-muted,#64748b)] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmSaveMacro} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[var(--color-ink-2,#cbd5e1)] mb-1">
                  宏模板名称
                </label>
                <input
                  type="text"
                  value={macroName}
                  onChange={(e) => setMacroName(e.target.value)}
                  placeholder="例如：3D 角色三视图演化流"
                  autoFocus
                  required
                  className="w-full px-3 py-2 rounded-lg bg-[var(--color-paper-3,#11141c)] border border-[var(--color-rule,rgba(255,255,255,0.1))] text-[var(--color-ink,#f1f5f9)] text-xs focus:outline-none focus:border-white/50"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--color-ink-2,#cbd5e1)] mb-1">
                  模板说明 (可选)
                </label>
                <textarea
                  value={macroDesc}
                  onChange={(e) => setMacroDesc(e.target.value)}
                  placeholder="记录该工作流的创作意图或适用场景..."
                  rows={3}
                  className="w-full px-3 py-2 rounded-lg bg-[var(--color-paper-3,#11141c)] border border-[var(--color-rule,rgba(255,255,255,0.1))] text-[var(--color-ink,#f1f5f9)] text-xs focus:outline-none focus:border-white/50 resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--color-rule,rgba(255,255,255,0.1))]">
                <button
                  type="button"
                  onClick={() => setIsSavingMacro(false)}
                  className="px-3.5 py-1.5 rounded-lg text-xs text-[var(--color-muted,#94a3b8)] hover:text-white transition-colors"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-white text-black font-semibold text-xs transition-all hover:bg-neutral-200 active:scale-[0.98]"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>确定保存</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </>
  );
};

export const BatchActionBar = React.memo(BatchActionBarComponent);
