import React, { useState } from 'react';
import {
  Layers,
  AlignHorizontalDistributeCenter,
  AlignVerticalDistributeCenter,
  Play,
  Trash2,
  X,
  Sparkles,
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
import { useAgentStore } from '../../store/agentStore';
import { useProjectStore } from '../../store/projectStore';
import { useToast } from '../common/Toast';
import { CompareModal } from './CompareModal';

const STYLE_PRESETS = [
  { name: '赛博霓虹', prompt: 'cyberpunk style, neon aesthetic, chromatic aberration, ray tracing, octane render' },
  { name: '吉卜力水彩', prompt: 'Studio Ghibli style, vibrant watercolor texture, soft anime lighting, detailed hand-painted' },
  { name: '微缩粘土', prompt: 'claymation style, plasticine texture, cute miniature stop-motion, tilt-shift lens, soft studio lighting' },
  { name: '80s复古胶片', prompt: '1980s retro film photography, Kodak Portra 400, grainy film texture, vintage cinematic lighting' },
  { name: '暗黑写实科幻', prompt: 'dark sci-fi cinematic realism, atmospheric haze, ultra-detailed mech textures, Unreal Engine 5 render' },
];

export const BatchActionBar: React.FC = () => {
  const selectedNodeIds = useCanvasStore((s) => s.selectedNodeIds);
  const nodes = useCanvasStore((s) => s.nodes);
  const alignSelectedNodes = useCanvasStore((s) => s.alignSelectedNodes);
  const deleteSelectedNodes = useCanvasStore((s) => s.deleteSelectedNodes);
  const batchGenerate = useCanvasStore((s) => s.batchGenerate);
  const batchUpscale = useCanvasStore((s) => s.batchUpscale);
  const batchCutout = useCanvasStore((s) => s.batchCutout);
  const batchStyleTransfer = useCanvasStore((s) => s.batchStyleTransfer);
  const batchExportZip = useCanvasStore((s) => s.batchExportZip);
  const saveSelectedAsMacro = useCanvasStore((s) => s.saveSelectedAsMacro);
  const createFrameFromSelection = useCanvasStore((s) => s.createFrameFromSelection);
  const clearSelection = useCanvasStore((s) => s.clearSelection);

  const activeProject = useProjectStore((s) => s.activeProject);
  const setPendingImage = useAgentStore((s) => s.setPendingImage);
  const setSidecarOpen = useAgentStore((s) => s.setSidecarOpen);
  const { toast } = useToast();

  const [isSavingMacro, setIsSavingMacro] = useState(false);
  const [showCompareModal, setShowCompareModal] = useState(false);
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

  // Only render when 2 or more nodes are selected
  if (selectedNodeIds.length < 2) {
    return null;
  }

  const selectedNodes = nodes.filter((n) => selectedNodeIds.includes(n.id));
  const idleCount = selectedNodes.filter(
    (n) => n.data.status === 'idle' || n.data.status === 'error'
  ).length;
  const readyCount = selectedNodes.filter((n) => Boolean(n.data.resultImageUrl)).length;

  const handleAlignHorizontal = () => {
    alignSelectedNodes('horizontal');
    toast('📐 已横向等距对齐选中的节点！', 'success');
  };

  const handleAlignVertical = () => {
    alignSelectedNodes('vertical');
    toast('📐 已纵向等距对齐选中的节点！', 'success');
  };

  const handleBatchGenerate = async () => {
    if (idleCount === 0) {
      toast('选中的节点已全部完成渲染，无需出图', 'info');
      return;
    }
    setIsProcessing(true);
    toast(`⚡ 正在并发触发 ${idleCount} 个节点的图像生成...`, 'info');
    await batchGenerate();
    setIsProcessing(false);
    toast(`✨ 已触发 ${idleCount} 个节点的生成任务！`, 'success');
  };

  const handleBatchUpscale = async (scale: 2 | 4) => {
    if (readyCount === 0) {
      toast('选中的节点中没有已完成的图像可供放大', 'error');
      return;
    }
    setShowPipelineMenu(false);
    setIsProcessing(true);
    toast(`🔍 正在批量执行 ${readyCount} 张图片的 ${scale}x 超清超分辨率放大...`, 'info');
    const childIds = await batchUpscale(scale);
    setIsProcessing(false);
    toast(`✨ 成功派生并生成 ${childIds.length} 个 ${scale}x 高清放大节点！`, 'success');
  };

  const handleBatchCutout = async () => {
    if (readyCount === 0) {
      toast('选中的节点中没有已完成的图像可供抠图', 'error');
      return;
    }
    setShowPipelineMenu(false);
    setIsProcessing(true);
    toast(`✂️ 正在批量执行 ${readyCount} 张图片的智能去底透明通道提取...`, 'info');
    const childIds = await batchCutout();
    setIsProcessing(false);
    toast(`✨ 成功派生并生成 ${childIds.length} 个透明背景 PNG 节点！`, 'success');
  };

  const handleConfirmStyleTransfer = async () => {
    const preset = STYLE_PRESETS.find((p) => p.name === selectedPresetName);
    const stylePrompt = customStylePrompt.trim() || (preset ? preset.prompt : 'artistic style');
    const styleName = preset ? preset.name : '自定义风格';

    setShowStyleModal(false);
    setShowPipelineMenu(false);
    setIsProcessing(true);
    toast(`🎨 正在将【${styleName}】批量注入 ${selectedNodes.length} 个节点并派生出图...`, 'info');
    const childIds = await batchStyleTransfer(stylePrompt, styleName);
    setIsProcessing(false);
    toast(`✨ 成功批量派生 ${childIds.length} 个【${styleName}】演化子节点并已触发生成！`, 'success');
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
        toast(`📦 成功打包并导出 ${res.totalAssets} 张高清图片及离线画册！文件：${res.filename}`, 'success');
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
      setPendingImage(firstReady.data.resultImageUrl);
      toast(`💬 已将选区中的参考图载入灵感助手，准备进行综合比对分析！`, 'info');
    } else {
      setSidecarOpen(true);
      toast(`💬 已打开灵感助手`, 'info');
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
      toast(`🎉 成功将 ${selectedNodes.length} 个节点保存为工作流宏【${macro.name}】！`, 'success');
    } else {
      toast('保存工作流宏失败', 'error');
    }
  };

  return (
    <>
      <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1.5 p-1.5 rounded-2xl bg-slate-950/85 backdrop-blur-2xl border border-indigo-500/30 shadow-2xl shadow-indigo-950/60 text-xs animate-in fade-in slide-in-from-bottom-4 duration-200">
        {/* Selection Badge */}
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-indigo-600/20 text-indigo-300 font-semibold border border-indigo-500/30">
          <Layers className="w-4 h-4 text-indigo-400" />
          <span>已选 {selectedNodeIds.length} 项</span>
        </div>

        <div className="w-[1px] h-5 bg-white/10 mx-0.5" />

        {/* Alignment */}
        <button
          onClick={handleAlignHorizontal}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-slate-200 hover:text-white transition-all active:scale-95"
          title="横向等距对齐选中的节点"
        >
          <AlignHorizontalDistributeCenter className="w-4 h-4 text-sky-400" />
          <span>横向对齐</span>
        </button>

        <button
          onClick={handleAlignVertical}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-slate-200 hover:text-white transition-all active:scale-95"
          title="纵向等距对齐选中的节点"
        >
          <AlignVerticalDistributeCenter className="w-4 h-4 text-sky-400" />
          <span>纵向对齐</span>
        </button>

        <div className="w-[1px] h-5 bg-white/10 mx-0.5" />

        {/* Batch Generate */}
        <button
          onClick={handleBatchGenerate}
          disabled={isProcessing}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-indigo-600/30 text-indigo-300 hover:text-indigo-100 transition-all active:scale-95 disabled:opacity-50"
          title="并发触发未出图节点的生成"
        >
          {isProcessing ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Play className="w-4 h-4 fill-indigo-400 text-indigo-400" />
          )}
          <span>批量出图 {idleCount > 0 ? `(${idleCount})` : ''}</span>
        </button>

        {/* Batch Pipeline Trigger Button */}
        <div className="relative">
          <button
            onClick={() => setShowPipelineMenu(!showPipelineMenu)}
            disabled={readyCount === 0 || isProcessing}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl transition-all active:scale-95 ${
              showPipelineMenu
                ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                : 'hover:bg-amber-600/20 text-amber-300 hover:text-amber-100'
            } disabled:opacity-40`}
            title="展开批量任务流水线 (批量放大/批量抠图/批量风格演化)"
          >
            <Zap className="w-4 h-4 text-amber-400" />
            <span>批量流水线</span>
          </button>

          {/* Pipeline Popover Dropdown */}
          {showPipelineMenu && (
            <div className="absolute bottom-full left-0 mb-3 w-56 rounded-2xl bg-slate-900/95 border border-white/15 p-2 shadow-2xl backdrop-blur-xl space-y-1 z-50 animate-in fade-in slide-in-from-bottom-2 duration-150">
              <div className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-amber-400" />
                <span>批量任务流水线</span>
              </div>
              <button
                onClick={() => handleBatchUpscale(2)}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs text-slate-200 hover:text-white hover:bg-white/10 transition-all"
              >
                <Maximize2 className="w-4 h-4 text-sky-400" />
                <span>批量 2x 超清放大</span>
              </button>
              <button
                onClick={() => handleBatchUpscale(4)}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs text-slate-200 hover:text-white hover:bg-white/10 transition-all"
              >
                <Sparkles className="w-4 h-4 text-indigo-400" />
                <span>批量 4x 极限超分</span>
              </button>
              <button
                onClick={handleBatchCutout}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs text-slate-200 hover:text-white hover:bg-white/10 transition-all"
              >
                <Scissors className="w-4 h-4 text-emerald-400" />
                <span>批量智能抠图 (透明PNG)</span>
              </button>
              <button
                onClick={() => {
                  setShowPipelineMenu(false);
                  setShowStyleModal(true);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs text-slate-200 hover:text-white hover:bg-white/10 transition-all"
              >
                <Palette className="w-4 h-4 text-pink-400" />
                <span>批量风格演化迁移...</span>
              </button>
            </div>
          )}
        </div>

        {/* ZIP Multi-Asset Exporter Button */}
        <button
          onClick={() => setShowZipModal(true)}
          disabled={readyCount === 0}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 hover:text-emerald-100 border border-emerald-500/30 transition-all active:scale-95 disabled:opacity-40"
          title="打包导出选中的资产为 ZIP 压缩包 (内附离线画册与元数据)"
        >
          <Archive className="w-4 h-4 text-emerald-400" />
          <span>ZIP 资产包 {readyCount > 0 ? `(${readyCount})` : ''}</span>
        </button>

        {/* Send to Sidecar */}
        <button
          onClick={handleSendToAgent}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-purple-600/20 text-purple-300 hover:text-purple-100 transition-all active:scale-95"
          title="将选区发给灵感助手探讨"
        >
          <Sparkles className="w-4 h-4 text-purple-400" />
          <span>送至助手</span>
        </button>

        {/* Save as Macro */}
        <button
          onClick={() => setIsSavingMacro(true)}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-amber-600/20 text-amber-300 hover:text-amber-100 transition-all active:scale-95"
          title="将选中的节点与连线保存为可复用工作流宏模板"
        >
          <BookmarkPlus className="w-4 h-4 text-amber-400" />
          <span>存为宏模板</span>
        </button>

        {/* A/B Compare Button for exactly 2 nodes */}
        {selectedNodeIds.length === 2 && readyCount === 2 && (
          <button
            onClick={() => setShowCompareModal(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-sky-600/30 to-indigo-600/30 hover:from-sky-600/50 hover:to-indigo-600/50 text-sky-200 hover:text-white border border-sky-400/30 transition-all active:scale-95 shadow-md shadow-sky-950/40"
            title="开启两图深度对比评测镜 (A/B Compare)"
          >
            <SlidersHorizontal className="w-4 h-4 text-sky-300" />
            <span>A/B 深度对比</span>
          </button>
        )}

        {/* Group into Frame */}
        <button
          onClick={() => {
            const fId = createFrameFromSelection();
            if (fId) {
              toast('📦 已将选中节点编组成智能画框容器！', 'success');
            }
          }}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-indigo-600/30 text-indigo-300 hover:text-indigo-100 transition-all active:scale-95"
          title="将选中的节点编组成智能画框容器 (Ctrl+G)"
        >
          <FolderPlus className="w-4 h-4 text-indigo-400" />
          <span>编组画框</span>
        </button>

        <div className="w-[1px] h-5 bg-white/10 mx-0.5" />

        {/* Batch Delete */}
        <button
          onClick={() => {
            deleteSelectedNodes();
            toast(`🗑️ 已删除 ${selectedNodes.length} 个选中节点`, 'info');
          }}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-rose-600/30 text-rose-300 hover:text-rose-100 transition-all active:scale-95"
          title="批量删除所有选中节点及其连线"
        >
          <Trash2 className="w-4 h-4" />
          <span>删除</span>
        </button>

        {/* Clear Selection */}
        <button
          onClick={clearSelection}
          className="p-1.5 rounded-xl hover:bg-white/10 text-slate-400 hover:text-slate-200 transition-all active:scale-95"
          title="取消多选 (Esc)"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* ZIP Multi-Asset Export Modal */}
      {showZipModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-slate-900 border border-white/15 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-400">
                  <Archive className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-white">导出多资产 ZIP 压缩包</h3>
                  <p className="text-xs text-slate-400">
                    一键打包当前选中的 {readyCount} 张图像资产与项目元数据
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  if (!zipProgress) setShowZipModal(false);
                }}
                disabled={Boolean(zipProgress)}
                className="p-1 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 disabled:opacity-30"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  资产包项目名称
                </label>
                <input
                  type="text"
                  value={exportProjectName}
                  onChange={(e) => setExportProjectName(e.target.value)}
                  placeholder="项目名称"
                  disabled={Boolean(zipProgress)}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-slate-800/80 border border-white/10 text-white text-sm focus:outline-none focus:border-emerald-400"
                />
              </div>

              {/* Options */}
              <div className="p-3.5 rounded-2xl bg-slate-800/40 border border-white/5 space-y-2.5 text-xs text-slate-300">
                <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
                  包含内容定制
                </div>

                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeContactSheet}
                    onChange={(e) => setIncludeContactSheet(e.target.checked)}
                    disabled={Boolean(zipProgress)}
                    className="rounded bg-slate-800 border-white/20 text-emerald-500 focus:ring-emerald-500/30"
                  />
                  <Globe className="w-4 h-4 text-sky-400" />
                  <div>
                    <span className="font-medium text-white">index.html (离线全景画册查看器)</span>
                    <p className="text-[11px] text-slate-400">双击免安装独立全屏预览，支持 Prompt 搜索与复制</p>
                  </div>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeManifest}
                    onChange={(e) => setIncludeManifest(e.target.checked)}
                    disabled={Boolean(zipProgress)}
                    className="rounded bg-slate-800 border-white/20 text-emerald-500 focus:ring-emerald-500/30"
                  />
                  <FileCheck className="w-4 h-4 text-amber-400" />
                  <div>
                    <span className="font-medium text-white">manifest.json (机器可读元数据清单)</span>
                    <p className="text-[11px] text-slate-400">包含完整提示词、模型、种子、尺寸与优胜标记</p>
                  </div>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeProjectJson}
                    onChange={(e) => setIncludeProjectJson(e.target.checked)}
                    disabled={Boolean(zipProgress)}
                    className="rounded bg-slate-800 border-white/20 text-emerald-500 focus:ring-emerald-500/30"
                  />
                  <Settings2 className="w-4 h-4 text-purple-400" />
                  <div>
                    <span className="font-medium text-white">project.json (画布工程恢复快照)</span>
                    <p className="text-[11px] text-slate-400">可重新导入无限画布无缝恢复选区的节点与拓扑关系</p>
                  </div>
                </label>
              </div>

              {/* Progress Bar */}
              {zipProgress && (
                <div className="p-3.5 rounded-2xl bg-emerald-950/30 border border-emerald-500/30 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-emerald-300 font-medium flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      {zipProgress.text}
                    </span>
                    <span className="font-mono text-emerald-400 font-bold">{zipProgress.percent}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-200"
                      style={{ width: `${zipProgress.percent}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowZipModal(false)}
                disabled={Boolean(zipProgress)}
                className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:bg-white/10 disabled:opacity-40"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleConfirmZipExport}
                disabled={Boolean(zipProgress)}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs transition-all shadow-lg shadow-emerald-500/20 disabled:opacity-50"
              >
                {zipProgress ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Archive className="w-4 h-4" />
                )}
                <span>{zipProgress ? '正在打包...' : '开始打包并下载'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Batch Style Transfer Modal */}
      {showStyleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-slate-900 border border-white/15 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-pink-500/20 border border-pink-500/30 text-pink-400">
                  <Palette className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-white">批量风格演化迁移</h3>
                  <p className="text-xs text-slate-400">
                    为选中的 {selectedNodes.length} 个节点批量注入风格修饰并衍生新版本
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowStyleModal(false)}
                className="p-1 rounded-xl text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  推荐视觉风格预设
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {STYLE_PRESETS.map((preset) => {
                    const isSelected = selectedPresetName === preset.name;
                    return (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => setSelectedPresetName(preset.name)}
                        className={`p-2.5 rounded-xl border text-left text-xs transition-all ${
                          isSelected
                            ? 'bg-pink-500/20 border-pink-500/50 text-pink-200 font-semibold shadow-md shadow-pink-950/40'
                            : 'bg-slate-800/60 border-white/10 text-slate-300 hover:bg-white/5'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span>{preset.name}</span>
                          {isSelected && <Check className="w-3.5 h-3.5 text-pink-400" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  自定义风格提示词 (留空将使用上述预设)
                </label>
                <textarea
                  value={customStylePrompt}
                  onChange={(e) => setCustomStylePrompt(e.target.value)}
                  placeholder="例如：gothic oil painting, dramatic chiaroscuro, heavy brushstrokes, dark mood"
                  rows={3}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-slate-800/80 border border-white/10 text-white text-sm focus:outline-none focus:border-pink-400 resize-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowStyleModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:bg-white/10"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleConfirmStyleTransfer}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-pink-500 hover:bg-pink-400 text-slate-950 font-semibold text-xs transition-all shadow-lg shadow-pink-500/20"
              >
                <Zap className="w-4 h-4" />
                <span>批量演化并出图</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Save Macro Modal */}
      {isSavingMacro && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-slate-900 border border-white/15 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/20 border border-amber-500/30 text-amber-400">
                  <BookmarkPlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-white">存为工作流宏模板</h3>
                  <p className="text-xs text-slate-400">
                    将当前选中的 {selectedNodes.length} 个节点及拓扑连线沉淀为自定义模板
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsSavingMacro(false)}
                className="p-1 rounded-xl text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmSaveMacro} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  宏模板名称
                </label>
                <input
                  type="text"
                  value={macroName}
                  onChange={(e) => setMacroName(e.target.value)}
                  placeholder="例如：3D 角色三视图演化流"
                  autoFocus
                  required
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-slate-800/80 border border-white/10 text-white text-sm focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  模板说明 (可选)
                </label>
                <textarea
                  value={macroDesc}
                  onChange={(e) => setMacroDesc(e.target.value)}
                  placeholder="记录该工作流的创作意图、适用场景或推荐参数配置..."
                  rows={3}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-slate-800/80 border border-white/10 text-white text-sm focus:outline-none focus:border-amber-400 resize-none"
                />
              </div>

              <div className="p-3 rounded-2xl bg-slate-800/40 border border-white/5 space-y-1.5 text-xs text-slate-400">
                <div className="flex justify-between">
                  <span>包含节点数:</span>
                  <span className="font-mono text-slate-200">{selectedNodes.length}</span>
                </div>
                <div className="flex justify-between">
                  <span>模板保存位置:</span>
                  <span className="text-amber-400">本地 IndexedDB (离线可用)</span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsSavingMacro(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:bg-white/10"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs transition-all shadow-lg shadow-amber-500/20"
                >
                  <Check className="w-4 h-4" />
                  <span>确定保存</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* A/B Multi-Mode Compare Modal */}
      {showCompareModal && selectedNodes.length === 2 && (
        <CompareModal
          isOpen={showCompareModal}
          onClose={() => setShowCompareModal(false)}
          nodeA={selectedNodes[0] as any}
          nodeB={selectedNodes[1] as any}
        />
      )}
    </>
  );
};
