import React, { useState } from 'react';
import { CanvasImage } from '../common/CanvasImage';
import {
  X,
  Film,
  ZoomIn,
  ZoomOut,
  ArrowLeft,
  ArrowRight,
  RotateCw,
  Wind,
  Video,
  Layers,
  Sliders,
  Clock,
  Compass,
} from 'lucide-react';
import { MotionCameraType, MotionParams } from '../../types';
import { BrandMark } from '../common/BrandMark';
import { useCanvasStore } from '../../store/canvasStore';
import { useToast } from '../common/Toast';

interface MotionModalProps {
  nodeId: string;
  sourceImageUrl: string;
  currentPrompt?: string;
  isOpen: boolean;
  onClose: () => void;
}

interface CameraOption {
  type: MotionCameraType;
  title: string;
  enTitle: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}

const CAMERA_OPTIONS: CameraOption[] = [
  {
    type: 'zoom_in',
    title: '缓慢推近',
    enTitle: 'Zoom In',
    desc: '焦点向主体缓慢推近，强化细节与沉浸戏剧张力',
    icon: ZoomIn,
  },
  {
    type: 'zoom_out',
    title: '渐远拉阔',
    enTitle: 'Zoom Out',
    desc: '从主体缓缓向外延展，展现更宏大的宏观环境',
    icon: ZoomOut,
  },
  {
    type: 'pan_left',
    title: '向左平移',
    enTitle: 'Pan Left',
    desc: '镜头自右向左平滑滑动，呈现电影级横向视差',
    icon: ArrowLeft,
  },
  {
    type: 'pan_right',
    title: '向右平移',
    enTitle: 'Pan Right',
    desc: '镜头自左向右平滑推进，引导演化视觉动线',
    icon: ArrowRight,
  },
  {
    type: 'orbit',
    title: '立体环绕',
    enTitle: 'Orbit 360',
    desc: '镜头围绕画面中心轻微倾斜环绕，增强三维景深',
    icon: RotateCw,
  },
  {
    type: 'crane_up',
    title: '升镜俯瞰',
    enTitle: 'Crane Up',
    desc: '垂直升起并俯瞰全景，极富史诗大片呼吸感',
    icon: Compass,
  },
  {
    type: 'ambient',
    title: '呼吸动效',
    enTitle: 'Ambient Motion',
    desc: '微风、粒子光斑与光影微颤，适合静物或肖像',
    icon: Wind,
  },
];

export const MotionModal: React.FC<MotionModalProps> = ({
  nodeId,
  sourceImageUrl,
  currentPrompt,
  isOpen,
  onClose,
}) => {
  const [cameraType, setCameraType] = useState<MotionCameraType>('zoom_in');
  const [strength, setStrength] = useState<number>(6);
  const [duration, setDuration] = useState<3 | 5>(5);
  const [motionPrompt, setMotionPrompt] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState(false);

  const generateMotionVideo = useCanvasStore((s) => s.generateMotionVideo);
  const { toast } = useToast();

  if (!isOpen) return null;

  const handleGenerate = async () => {
    setIsProcessing(true);

    const params: MotionParams = {
      cameraType,
      strength,
      duration,
      prompt: motionPrompt.trim() || undefined,
    };

    try {
      const childId = generateMotionVideo(nodeId, params);
      if (childId) {
        toast('🎬 图生视频演化已启动！新视频节点已实例化并自动连线', 'success');
        onClose();
      } else {
        toast('生成运镜视频失败，请重试', 'error');
      }
    } catch (e: any) {
      toast(`运镜生成异常: ${e?.message || e}`, 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in select-none">
      <div className="relative w-full max-w-4xl bg-slate-900/95 border border-white/15 rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-slate-950/60">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-white/10 text-white border border-white/20 shadow-sm">
              <Film className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <span>图生视频运镜动画 (Image-to-Video)</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/10 text-slate-200 border border-white/20">
                  Kling / Runway 管道兼容
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                将静止二维概念图转化为动态运镜视频，构建“文生图 → 图生图 → 图生视频”完整空间演化动线
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body: Two Columns */}
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* Left Column: Source Image Preview */}
          <div className="md:col-span-5 flex flex-col gap-3">
            <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-neutral-300" />
              <span>当前参考静止画面</span>
            </label>

            <div className="relative w-full aspect-square rounded-2xl overflow-hidden bg-slate-950 border border-white/10 shadow-inner flex items-center justify-center group">
              <CanvasImage
                src={sourceImageUrl}
                alt="Source"
                className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-80" />
              <div className="absolute bottom-3 left-3 right-3 text-left">
                <span className="text-[10px] text-neutral-300 font-mono block">上游画面提示词:</span>
                <p className="text-xs text-slate-200 line-clamp-2 leading-relaxed">
                  {currentPrompt || '概念视觉画面'}
                </p>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/10 text-[11px] text-slate-300 space-y-1">
              <div className="flex items-center gap-1.5 font-medium text-white">
                <BrandMark className="w-3.5 h-3.5 shrink-0" />
                <span>演化连线感知</span>
              </div>
              <p className="text-slate-400 leading-normal">
                生成后将在原节点右侧自动拉出发光贝塞尔曲线，并打上「图生视频演化」徽章。
              </p>
            </div>
          </div>

          {/* Right Column: Camera & Motion Controls */}
          <div className="md:col-span-7 space-y-5">
            {/* Camera Movement Selector */}
            <div>
              <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5 mb-2.5">
                <Video className="w-3.5 h-3.5 text-neutral-300" />
                <span>运镜风格设定 (Camera Movement)</span>
              </label>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {CAMERA_OPTIONS.map((cam) => {
                  const Icon = cam.icon;
                  const isSelected = cameraType === cam.type;
                  return (
                    <div
                      key={cam.type}
                      onClick={() => setCameraType(cam.type)}
                      className={`p-2.5 rounded-2xl border cursor-pointer transition-all flex flex-col gap-1.5 ${
                        isSelected
                          ? 'bg-white/10 border-white text-white shadow-sm ring-1 ring-white/30'
                          : 'bg-slate-950/60 border-white/10 hover:border-white/20 hover:bg-slate-900/60'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`p-1.5 rounded-xl ${
                            isSelected ? 'bg-white text-black' : 'bg-white/5 text-slate-400'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">{cam.enTitle}</span>
                      </div>
                      <div className="font-semibold text-xs text-slate-100">{cam.title}</div>
                      <div className="text-[10px] text-slate-400 line-clamp-2 leading-tight">
                        {cam.desc}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Motion Strength Slider */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-neutral-300" />
                  <span>运镜动感强度 (Motion Strength: {strength})</span>
                </label>
                <span className="text-[11px] font-mono text-neutral-300">
                  {strength <= 3 ? '轻柔平缓' : strength <= 7 ? '标准电影运镜' : '剧烈动感'}
                </span>
              </div>

              <input
                type="range"
                min={1}
                max={10}
                value={strength}
                onChange={(e) => setStrength(Number(e.target.value))}
                className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-white"
              />
              <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                <span>1 (微妙微动)</span>
                <span>5 (平衡运镜)</span>
                <span>10 (狂飙剧烈)</span>
              </div>
            </div>

            {/* Video Duration Options */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-neutral-300" />
                <span>生成视频时长 (Duration)</span>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setDuration(3)}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-all flex items-center justify-center gap-2 ${
                    duration === 3
                      ? 'bg-white text-black border-white shadow-sm'
                      : 'bg-slate-950/60 border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  <span>3 秒标准片段</span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${
                    duration === 3 ? 'bg-black/10 text-black' : 'bg-white/10 text-slate-300'
                  }`}>
                    快速出片
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setDuration(5)}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-all flex items-center justify-center gap-2 ${
                    duration === 5
                      ? 'bg-white text-black border-white shadow-sm'
                      : 'bg-slate-950/60 border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  <span>5 秒长镜头</span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${
                    duration === 5 ? 'bg-black/10 text-black' : 'bg-white/10 text-slate-300'
                  }`}>
                    推荐大片
                  </span>
                </button>
              </div>
            </div>

            {/* Optional Motion Prompt */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <BrandMark className="w-3.5 h-3.5 text-neutral-300 shrink-0" />
                <span>动作补充描述 (选填 Motion Prompt)</span>
              </label>
              <textarea
                value={motionPrompt}
                onChange={(e) => setMotionPrompt(e.target.value)}
                placeholder="例如：雨丝划过车窗、霓虹灯闪烁、发丝在风中飘拂、车灯形成光轨..."
                rows={2}
                className="w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-white transition-colors resize-none"
              />
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-white/10 bg-slate-950/60">
          <div className="text-[11px] text-slate-500 flex items-center gap-1">
            <span>运镜模式将自动继承源图作为初始帧并生成顺畅视频循环</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              disabled={isProcessing}
              className="px-4 py-2 rounded-xl text-xs text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
            >
              取消
            </button>

            <button
              onClick={handleGenerate}
              disabled={isProcessing}
              className="px-6 py-2.5 rounded-xl bg-white hover:bg-neutral-200 active:scale-[0.98] text-black font-semibold text-xs shadow-sm flex items-center gap-2 transition-all disabled:opacity-50"
            >
              <Film className="w-4 h-4 text-black" />
              <span>{isProcessing ? '正在生成运镜演化...' : '立即生成动态运镜视频'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
