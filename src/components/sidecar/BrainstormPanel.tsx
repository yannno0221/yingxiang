import React, { useState } from 'react';
import {
  Zap,
  Sparkles,
  Layers,
  Copy,
  Check,
  ArrowUpRight,
  RefreshCw,
  Image as ImageIcon,
  X,
  Upload,
  LayoutGrid,
} from 'lucide-react';
import { useAgentStore } from '../../store/agentStore';
import { useCanvasStore } from '../../store/canvasStore';
import { PersonaBrainstormResult, AGENT_PERSONAS } from '../../services/agentPersonas';
import { useToast } from '../common/Toast';

const PRESET_CONCEPTS = [
  '赛博雨夜中的机械猫，霓虹倒影与水洼波纹',
  '悬浮在云端之上的未来东方禅意茶室',
  '身着宇航服的文艺复兴少女，星云光晕',
  '光合作用驱动的深海机械鲸鱼，通透发光生物',
];

export const BrainstormPanel: React.FC = () => {
  const brainstormConcept = useAgentStore((s) => s.brainstormConcept);
  const setBrainstormConcept = useAgentStore((s) => s.setBrainstormConcept);
  const brainstormResults = useAgentStore((s) => s.brainstormResults);
  const isBrainstorming = useAgentStore((s) => s.isBrainstorming);
  const runMultiAgentBrainstorm = useAgentStore((s) => s.runMultiAgentBrainstorm);
  const deployBrainstormToCanvas = useAgentStore((s) => s.deployBrainstormToCanvas);
  const deploySinglePersonaToCanvas = useAgentStore((s) => s.deploySinglePersonaToCanvas);

  const selectedNodeId = useCanvasStore((s) => s.selectedNodeId);
  const nodes = useCanvasStore((s) => s.nodes);
  const selectedNode = selectedNodeId ? nodes.find((n) => n.id === selectedNodeId) : null;
  const selectedNodeImage =
    selectedNode?.data?.resultImageUrl ||
    (selectedNode?.data?.params?.sourceImageUrl as string) ||
    undefined;

  const [localImage, setLocalImage] = useState<string | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState<string | null>(null);
  const { toast } = useToast();

  const effectiveImage = localImage || selectedNodeImage;

  const handleStartBrainstorm = async () => {
    if (isBrainstorming) return;
    const conceptToRun = brainstormConcept.trim() || '未来视界中的神秘主体';
    toast('⚡ 4 大视觉专家正在并发推演各自视角...', 'info');
    await runMultiAgentBrainstorm(conceptToRun, effectiveImage);
    toast('🎉 专家会议推演完毕！已生成 4 大维度的专属方案', 'success');
  };

  const handleDeployAll = () => {
    const { nodeIds, frameId } = deployBrainstormToCanvas();
    if (nodeIds.length > 0) {
      toast(`🚀 成功在画布中以 2x2 网格排布 4 个专家节点，并编组为智能画框！`, 'success');
    } else {
      toast('暂无风暴结果可分发', 'error');
    }
  };

  const handleDeploySingle = (item: PersonaBrainstormResult) => {
    deploySinglePersonaToCanvas(item);
    toast(`🌿 已将【${item.tag}】方案实例化为画布生图节点！`, 'success');
  };

  const handleCopyPrompt = async (prompt: string, id: string) => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopiedPrompt(id);
      setTimeout(() => setCopiedPrompt(null), 2000);
      toast('📋 提示词已成功复制到剪贴板！', 'success');
    } catch {
      toast('复制失败，请手动选取文字', 'error');
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        setLocalImage(ev.target?.result as string);
        toast('🖼️ 本地参考图已载入风暴会议', 'info');
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs select-text">
      {/* Intro Header */}
      <div className="p-3.5 rounded-2xl bg-gradient-to-br from-indigo-950/60 via-purple-950/40 to-slate-900/60 border border-indigo-500/20 shadow-lg">
        <div className="flex items-center gap-2 mb-1.5">
          <div className="w-6 h-6 rounded-lg bg-indigo-600/30 text-indigo-400 flex items-center justify-center border border-indigo-500/30">
            <Zap className="w-3.5 h-3.5" />
          </div>
          <h3 className="font-semibold text-slate-100 text-sm">
            4 大视觉专家头脑风暴会议
          </h3>
        </div>
        <p className="text-[11px] text-slate-300 leading-relaxed">
          输入种子概念或挂载画布参考图，构图大师、电影布光导师、商业时尚总监、科幻先锋 4 位专家将并发输出各自维度的独家剖析与定制 Prompt，并支持一键 2x2 网格分发入画布。
        </p>
      </div>

      {/* Seed Concept Input */}
      <div className="space-y-2">
        <label className="text-[11px] font-medium text-slate-300 flex items-center justify-between">
          <span>种子创意或画面核心</span>
          <span className="text-[10px] text-slate-400">支持中文/英文描述</span>
        </label>
        <textarea
          rows={3}
          value={brainstormConcept}
          onChange={(e) => setBrainstormConcept(e.target.value)}
          placeholder="例如：赛博雨夜中的机械猫，霓虹倒影与水洼波纹..."
          className="w-full bg-slate-900/90 border border-white/10 rounded-xl p-2.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/50 resize-none transition-all"
        />

        {/* Preset suggestions */}
        <div className="flex flex-wrap gap-1.5 pt-1">
          {PRESET_CONCEPTS.map((preset, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setBrainstormConcept(preset)}
              className="text-[10px] px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/5 transition-all text-left truncate max-w-full"
            >
              {preset}
            </button>
          ))}
        </div>
      </div>

      {/* Reference Image Attachment */}
      <div className="p-3 rounded-xl bg-slate-900/60 border border-white/10 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-slate-300 flex items-center gap-1.5">
            <ImageIcon className="w-3.5 h-3.5 text-indigo-400" />
            <span>参考图关联 (可选)</span>
          </span>
          {effectiveImage && (
            <button
              onClick={() => setLocalImage(null)}
              className="text-[10px] text-slate-400 hover:text-rose-400 flex items-center gap-1"
            >
              <X className="w-3 h-3" /> 清除
            </button>
          )}
        </div>

        {effectiveImage ? (
          <div className="flex items-center gap-2.5 p-2 rounded-lg bg-black/30 border border-white/5">
            <img
              src={effectiveImage}
              alt="Ref"
              className="w-12 h-12 rounded object-cover border border-white/10 shrink-0"
            />
            <div className="flex-1 min-w-0">
              <div className="text-[11px] text-slate-200 truncate font-medium">
                {localImage ? '本地上传参考图' : `关联画布节点: ${selectedNode?.data?.title || '选中的节点'}`}
              </div>
              <div className="text-[10px] text-emerald-400">已就绪，专家将融合此图推演</div>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <label className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 cursor-pointer text-slate-300 hover:text-white text-[11px] transition-all">
              <Upload className="w-3.5 h-3.5 text-indigo-400" />
              <span>上传本地图片</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
              />
            </label>
            {selectedNode && (
              <button
                type="button"
                onClick={() => {
                  if (selectedNodeImage) setLocalImage(selectedNodeImage);
                }}
                className="flex-1 py-2 px-3 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white text-[11px] truncate transition-all"
              >
                关联画布选中图
              </button>
            )}
          </div>
        )}
      </div>

      {/* Start Brainstorm Button */}
      <button
        type="button"
        disabled={isBrainstorming}
        onClick={handleStartBrainstorm}
        className={`w-full py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 font-semibold text-xs text-white shadow-lg transition-all ${
          isBrainstorming
            ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
            : 'bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 hover:from-indigo-500 hover:to-pink-500 shadow-indigo-600/30 active:scale-[0.98]'
        }`}
      >
        <Zap className={`w-4 h-4 ${isBrainstorming ? 'animate-spin' : ''}`} />
        <span>{isBrainstorming ? '4 位专家正在并发深度推演中...' : '⚡ 启动 4 大专家并发推演'}</span>
      </button>

      {/* Brainstorm Results Section */}
      {brainstormResults.length > 0 && (
        <div className="space-y-3 pt-2">
          {/* Top Actions: Deploy All */}
          <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-indigo-950/50 border border-indigo-500/30">
            <div className="flex items-center gap-1.5 text-indigo-300 font-medium text-xs">
              <LayoutGrid className="w-4 h-4 text-indigo-400 shrink-0" />
              <span>4 专家推演就绪</span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleStartBrainstorm}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white transition-all"
                title="重新推演"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={handleDeployAll}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-semibold text-xs shadow-md shadow-indigo-600/30 transition-all active:scale-95"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>🚀 一键全部分发入画布</span>
              </button>
            </div>
          </div>

          {/* 4 Expert Cards */}
          <div className="space-y-3">
            {brainstormResults.map((item) => {
              const borderClass =
                item.personaId === 'composition_master'
                  ? 'border-emerald-500/40 bg-emerald-950/20 shadow-emerald-950/30'
                  : item.personaId === 'cinematic_lighting'
                  ? 'border-amber-500/40 bg-amber-950/20 shadow-amber-950/30'
                  : item.personaId === 'commercial_stylist'
                  ? 'border-fuchsia-500/40 bg-fuchsia-950/20 shadow-fuchsia-950/30'
                  : 'border-cyan-500/40 bg-cyan-950/20 shadow-cyan-950/30';

              const badgeClass =
                item.personaId === 'composition_master'
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                  : item.personaId === 'cinematic_lighting'
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                  : item.personaId === 'commercial_stylist'
                  ? 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/30'
                  : 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30';

              return (
                <div
                  key={item.personaId}
                  className={`rounded-2xl border p-3.5 shadow-lg space-y-2.5 transition-all hover:border-opacity-80 ${borderClass}`}
                >
                  {/* Expert Header */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{item.avatar}</span>
                      <div>
                        <div className="font-semibold text-slate-100 flex items-center gap-1.5">
                          <span>{item.personaName}</span>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded-full border font-mono ${badgeClass}`}
                          >
                            {item.tag}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Aesthetic Focus Tags */}
                  {item.aestheticFocus && item.aestheticFocus.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {item.aestheticFocus.map((focus, fIdx) => (
                        <span
                          key={fIdx}
                          className="text-[10px] px-2 py-0.5 rounded-md bg-white/5 text-slate-300 border border-white/5"
                        >
                          #{focus}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Critique */}
                  <p className="text-[11px] text-slate-200 leading-relaxed bg-black/25 p-2 rounded-xl border border-white/5">
                    {item.critique}
                  </p>

                  {/* Prompt Box */}
                  <div className="space-y-1.5">
                    <div className="text-[10px] text-slate-400 font-medium">专属建议提示词 (Prompt)：</div>
                    <p className="text-[11px] text-slate-200 font-mono leading-relaxed bg-black/40 p-2.5 rounded-xl border border-white/10 break-words select-text select-all">
                      {item.suggestedPrompt}
                    </p>
                  </div>

                  {/* Card Actions */}
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleCopyPrompt(item.suggestedPrompt, item.personaId)}
                      className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white text-xs font-medium border border-white/10 transition-all active:scale-95"
                    >
                      {copiedPrompt === item.personaId ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedPrompt === item.personaId ? '已复制' : '复制词条'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeploySingle(item)}
                      className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold border border-white/15 transition-all active:scale-95"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      <span>单独入画布</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
