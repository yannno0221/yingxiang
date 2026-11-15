import React, { useState } from 'react';
import {
  Compass,
  Sparkles,
  GitBranch,
  SlidersHorizontal,
  LayoutGrid,
  ChevronDown,
  ChevronUp,
  X,
  Play,
  FolderPlus,
  StickyNote,
  FileImage,
  Star,
  Film,
} from 'lucide-react';
import { useCanvasStore } from '../../store/canvasStore';
import { useAgentStore } from '../../store/agentStore';
import { useToast } from '../common/Toast';

export const DemoGuidePill: React.FC = () => {
  const [collapsed, setCollapsed] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const nodes = useCanvasStore((s) => s.nodes);
  const setSelectedNodeId = useCanvasStore((s) => s.setSelectedNodeId);
  const setSelectedNodeIds = useCanvasStore((s) => s.setSelectedNodeIds);
  const createFrameFromSelection = useCanvasStore((s) => s.createFrameFromSelection);
  const tidyUpLayout = useCanvasStore((s) => s.tidyUpLayout);
  const evolveFromNode = useCanvasStore((s) => s.evolveFromNode);
  const addStickyNote = useCanvasStore((s) => s.addStickyNote);
  const switchNodeVariation = useCanvasStore((s) => s.switchNodeVariation);
  const toggleNodeFavorite = useCanvasStore((s) => s.toggleNodeFavorite);
  const setSidecarOpen = useAgentStore((s) => s.setSidecarOpen);
  const fillPromptIntoCanvas = useAgentStore((s) => s.fillPromptIntoCanvas);
  const { toast } = useToast();

  if (dismissed) return null;

  const handleTestVariation = () => {
    const varNode = nodes.find(
      (n) => n.type === 'imageNode' && n.data?.variations && n.data.variations.length > 1
    );
    if (varNode) {
      setSelectedNodeId(varNode.id);
      const curIdx = varNode.data.currentVariationIndex || 0;
      const nextIdx = (curIdx + 1) % varNode.data.variations.length;
      switchNodeVariation(varNode.id, nextIdx);
      toast(`🎞️ 演示：已轮播切换至变体 V${nextIdx + 1}/${varNode.data.variations.length}！底部药丸可随时点「分叉」拉出新节点`, 'success');
    } else {
      toast('未找到包含变体的节点，请在主图节点下方直接点击 < V1/3 >', 'info');
    }
  };

  const handleTestStickyNote = () => {
    const id = addStickyNote({
      title: '随手灵感随记',
      content: '支持 5 种配色与就地编辑，可放入智能画框随画框整体平移！',
      color: 'rose',
    });
    toast('📝 演示：已在视口中心生成粉色灵感便签！', 'success');
  };

  const handleTestEvolve = () => {
    const rootNode = nodes.find((n) => n.type === 'imageNode');
    if (rootNode) {
      setSelectedNodeId(rootNode.id);
      const childId = evolveFromNode(
        rootNode.id,
        'Evolved cybernetic variant with gold volumetric rim light'
      );
      if (childId) {
        toast('🌿 演示：已从主体节点拉出演化子分支（附带血统徽章）！', 'success');
      }
    } else {
      toast('画布上暂无节点，请先双击空白处生成节点', 'info');
    }
  };

  const handleTestAgentCard = () => {
    setSidecarOpen(true);
    const promptText = 'A hyper-detailed solarpunk botanical pavilion at twilight, octane render 8k';
    const res = fillPromptIntoCanvas(promptText);
    if (res.evolved) {
      toast('🚀 演示：检测到选中图片，已自动拉出连线并填入 Agent 提示词！', 'success');
    } else {
      toast('🚀 演示：未选图状态，已在视口中央生成全新独立生图框！', 'success');
    }
  };

  const handleTestTidyUp = () => {
    tidyUpLayout();
    toast('🪄 演示：已一键自动计算层级并梳理演化拓扑！', 'success');
  };

  const handleTestGroupFrame = () => {
    const normalNodes = nodes.filter((n) => n.type !== 'groupFrameNode');
    if (normalNodes.length >= 2) {
      setSelectedNodeIds([normalNodes[0].id, normalNodes[1].id]);
      const fId = createFrameFromSelection('概念设计探索画框', 'purple');
      if (fId) {
        toast('📦 演示：已自动将节点编组为智能画框，支持整体拖拽、换色与折叠！', 'success');
      }
    } else {
      const fId = createFrameFromSelection('新画框容器', 'indigo');
      if (fId) {
        toast('📦 演示：已在视口中心生成全新智能画框容器！', 'success');
      }
    }
  };

  return (
    <div className="absolute bottom-6 right-6 z-40 flex flex-col items-end pointer-events-none select-none">
      <div className="pointer-events-auto rounded-3xl bg-slate-900/95 backdrop-blur-2xl border border-indigo-500/30 p-3.5 shadow-2xl shadow-black/80 max-w-sm animate-fade-in transition-all">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 pb-2 border-b border-white/10">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-xl bg-gradient-to-tr from-indigo-600 to-pink-600 text-white shadow-md">
              <Compass className="w-3.5 h-3.5" />
            </div>
            <div>
              <span className="text-xs font-bold text-slate-100 block">
                新特性交互导览与体验
              </span>
              <span className="text-[10px] text-indigo-300">
                点击快捷按钮直观验证本轮核心特性
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => setCollapsed(!collapsed)}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
              title={collapsed ? '展开导览' : '收起导览'}
            >
              {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={() => setDismissed(true)}
              className="p-1 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
              title="关闭导览"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Action Buttons (When not collapsed) */}
        {!collapsed && (
          <div className="space-y-1.5 pt-2.5 max-h-80 overflow-y-auto pr-1">
            {/* 1. Variations */}
            <button
              onClick={handleTestVariation}
              className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-indigo-600/20 hover:border-indigo-500/30 border border-white/5 text-xs text-slate-200 transition-all text-left group"
            >
              <div className="flex items-center gap-2">
                <Film className="w-3.5 h-3.5 text-indigo-400 group-hover:scale-110 transition-transform" />
                <span>1. 体验历史变体轮播 (V1/3)</span>
              </div>
              <Play className="w-3 h-3 text-slate-500 group-hover:text-indigo-400 transition-colors" />
            </button>

            {/* 2. Sticky Note */}
            <button
              onClick={handleTestStickyNote}
              className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-amber-600/20 hover:border-amber-500/30 border border-white/5 text-xs text-slate-200 transition-all text-left group"
            >
              <div className="flex items-center gap-2">
                <StickyNote className="w-3.5 h-3.5 text-amber-400 group-hover:scale-110 transition-transform" />
                <span>2. 体验新建灵感便签</span>
              </div>
              <Play className="w-3 h-3 text-slate-500 group-hover:text-amber-400 transition-colors" />
            </button>

            {/* 3. Group Frame */}
            <button
              onClick={handleTestGroupFrame}
              className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-purple-600/20 hover:border-purple-500/30 border border-white/5 text-xs text-slate-200 transition-all text-left group"
            >
              <div className="flex items-center gap-2">
                <FolderPlus className="w-3.5 h-3.5 text-purple-400 group-hover:scale-110 transition-transform" />
                <span>3. 体验智能画框一键编组</span>
              </div>
              <Play className="w-3 h-3 text-slate-500 group-hover:text-purple-400 transition-colors" />
            </button>

            {/* 4. Evolve */}
            <button
              onClick={handleTestEvolve}
              className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-emerald-600/20 hover:border-emerald-500/30 border border-white/5 text-xs text-slate-200 transition-all text-left group"
            >
              <div className="flex items-center gap-2">
                <GitBranch className="w-3.5 h-3.5 text-emerald-400 group-hover:scale-110 transition-transform" />
                <span>4. 测试拉线图生图与演化徽章</span>
              </div>
              <Play className="w-3 h-3 text-slate-500 group-hover:text-emerald-400 transition-colors" />
            </button>

            {/* 5. Agent Card */}
            <button
              onClick={handleTestAgentCard}
              className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-pink-600/20 hover:border-pink-500/30 border border-white/5 text-xs text-slate-200 transition-all text-left group"
            >
              <div className="flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-pink-400 group-hover:scale-110 transition-transform" />
                <span>5. 测试 Agent 提示词卡片联动</span>
              </div>
              <Play className="w-3 h-3 text-slate-500 group-hover:text-pink-400 transition-colors" />
            </button>

            {/* 6. Tidy Up */}
            <button
              onClick={handleTestTidyUp}
              className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-sky-600/20 hover:border-sky-500/30 border border-white/5 text-xs text-slate-200 transition-all text-left group"
            >
              <div className="flex items-center gap-2">
                <LayoutGrid className="w-3.5 h-3.5 text-sky-400 group-hover:scale-110 transition-transform" />
                <span>6. 拓扑谱系一键对齐</span>
              </div>
              <Play className="w-3 h-3 text-slate-500 group-hover:text-sky-400 transition-colors" />
            </button>

            <p className="text-[10px] text-slate-400 text-center pt-1.5 border-t border-white/5">
              💡 提示：顶栏【导出海报】可 2x 高清导出 · 按 Ctrl+F 可按星标过滤搜索
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
