import React, { useState } from 'react';
import {
  X,
  Palette,
  KeyRound,
  Sliders,
  Folder,
  Upload,
  Check,
  RotateCcw,
  Sparkles,
  Video,
  Volume2,
  VolumeX,
  Link,
  Cpu,
  Server,
  Activity,
  HardDrive,
  Magnet,
  Route,
} from 'lucide-react';
import { useSettingsStore } from '../../store/settingsStore';
import { useCanvasStore } from '../../store/canvasStore';
import { WALLPAPER_PRESETS } from '../../assets/presets';
import { useToast } from '../common/Toast';
import { AspectRatio, Quality, ImageFormat, AgentProtocol, CanvasEdgeType } from '../../types';

export const SettingsModal: React.FC = () => {
  const isSettingsOpen = useSettingsStore((s) => s.isSettingsOpen);
  const setSettingsOpen = useSettingsStore((s) => s.setSettingsOpen);

  // Settings state
  const wallpaperUrl = useSettingsStore((s) => s.wallpaperUrl);
  const wallpaperPreset = useSettingsStore((s) => s.wallpaperPreset);
  const wallpaperType = useSettingsStore((s) => s.wallpaperType);
  const videoMuted = useSettingsStore((s) => s.videoMuted ?? true);
  const backgroundBlur = useSettingsStore((s) => s.backgroundBlur);
  const overlayOpacity = useSettingsStore((s) => s.overlayOpacity);
  const canvasEdgeType = useSettingsStore((s) => s.canvasEdgeType || 'smoothstep');
  const canvasEdgeAnimated = useSettingsStore((s) => s.canvasEdgeAnimated ?? true);
  const smartGuidesEnabled = useSettingsStore((s) => s.smartGuidesEnabled ?? true);
  const snapThreshold = useSettingsStore((s) => s.snapThreshold ?? 8);

  const setEdgeType = useCanvasStore((s) => s.setEdgeType);
  const setEdgeAnimated = useCanvasStore((s) => s.setEdgeAnimated);

  const [urlInput, setUrlInput] = useState('');
  const [showUrlInput, setShowUrlInput] = useState(false);

  const defaultModel = useSettingsStore((s) => s.defaultModel);
  const defaultRatio = useSettingsStore((s) => s.defaultRatio);
  const defaultQuality = useSettingsStore((s) => s.defaultQuality);
  const defaultFormat = useSettingsStore((s) => s.defaultFormat);

  // 1. Image Generation Engine credentials
  const imageApiKey = useSettingsStore((s) => s.imageApiKey);
  const imageBaseUrl = useSettingsStore((s) => s.imageBaseUrl);
  const imageModel = useSettingsStore((s) => s.imageModel);
  const engineMode = useSettingsStore((s) => s.engineMode || 'cloud');
  const localEngineType = useSettingsStore((s) => s.localEngineType || 'comfyui');
  const localEndpoint = useSettingsStore((s) => s.localEndpoint || 'http://127.0.0.1:8188');
  const testLocalConnection = useSettingsStore((s) => s.testLocalConnection);
  const comfyuiCheckpoint = useSettingsStore((s) => s.comfyuiCheckpoint || 'v1-5-pruned-emaonly.safetensors');
  const comfyuiSteps = useSettingsStore((s) => s.comfyuiSteps || 20);
  const comfyuiCfg = useSettingsStore((s) => s.comfyuiCfg || 7.0);
  const comfyuiSampler = useSettingsStore((s) => s.comfyuiSampler || 'euler');
  const comfyuiScheduler = useSettingsStore((s) => s.comfyuiScheduler || 'normal');

  // 2. Sidecar Agent credentials
  const agentProtocol = useSettingsStore((s) => s.agentProtocol);
  const agentApiKey = useSettingsStore((s) => s.agentApiKey);
  const agentBaseUrl = useSettingsStore((s) => s.agentBaseUrl);
  const agentModel = useSettingsStore((s) => s.agentModel);

  const saveDirectory = useSettingsStore((s) => s.saveDirectory);
  const sidecarShortcut = useSettingsStore((s) => s.sidecarShortcut);

  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const resetSettings = useSettingsStore((s) => s.resetSettings);
  const activeTab = useSettingsStore((s) => s.settingsTab);
  const setActiveTab = useSettingsStore((s) => s.setSettingsTab);
  const { toast } = useToast();

  if (!isSettingsOpen) return null;

  const handleCustomWallpaperUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 120 * 1024 * 1024) {
        toast('⚠️ 视频文件较大 (大于120MB)，建议适度压缩以保持顺畅', 'info');
      }

      const isVideo = file.type.startsWith('video/') || /\.(mp4|webm|mov|ogg)$/i.test(file.name);
      const reader = new FileReader();
      reader.onload = (ev) => {
        const url = ev.target?.result as string;
        updateSettings({
          wallpaperUrl: url,
          wallpaperPreset: isVideo ? 'custom-video' : 'custom-upload',
          wallpaperType: isVideo ? 'video' : 'image',
          videoMuted: true,
        });
        toast(
          isVideo ? '🎬 自定义动态视频壁纸已成功应用！' : '🖼️ 自定义背景壁纸已成功应用！',
          'success'
        );
      };
      reader.readAsDataURL(file);
    }
  };

  const handleApplyUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) return;

    const isVideo = /\.(mp4|webm|mov|ogg)(\?.*)?$/i.test(trimmed);
    updateSettings({
      wallpaperUrl: trimmed,
      wallpaperPreset: isVideo ? 'custom-video' : 'custom-upload',
      wallpaperType: isVideo ? 'video' : 'image',
      videoMuted: true,
    });
    setUrlInput('');
    setShowUrlInput(false);
    toast(
      isVideo ? '🎬 在线动态视频壁纸已成功应用！' : '🖼️ 在线背景壁纸已成功应用！',
      'success'
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 select-none">
      <div className="w-full max-w-2xl max-h-[85vh] rounded-3xl bg-slate-900/95 border border-white/15 shadow-2xl flex flex-col overflow-hidden animate-fade-in text-xs">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-white/[0.02]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-600/20 text-indigo-400 border border-indigo-500/30">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-100">个性化换肤与系统设置</h2>
              <p className="text-[11px] text-slate-400">
                自定义毛玻璃质感、API Key 凭据与生图默认参数
              </p>
            </div>
          </div>

          <button
            onClick={() => setSettingsOpen(false)}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body with Sidebar Tabs */}
        <div className="flex-1 flex overflow-hidden">
          {/* Tabs */}
          <div className="w-44 border-r border-white/10 p-3 space-y-1 bg-black/20 shrink-0">
            <button
              onClick={() => setActiveTab('appearance')}
              className={`w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-left font-medium transition-all ${
                activeTab === 'appearance'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Palette className="w-4 h-4" />
              <span>外观与换肤</span>
            </button>

            <button
              onClick={() => setActiveTab('api')}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left font-medium transition-all ${
                activeTab === 'api'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4" />
                <span>模型与 API Key</span>
              </div>
              <span className="px-1.5 py-0.5 rounded text-[9px] bg-purple-400/20 text-purple-200 border border-purple-400/30">
                多协议
              </span>
            </button>

            <button
              onClick={() => setActiveTab('defaults')}
              className={`w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-left font-medium transition-all ${
                activeTab === 'defaults'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Sliders className="w-4 h-4" />
              <span>生图参数预设</span>
            </button>

            <button
              onClick={() => setActiveTab('system')}
              className={`w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-left font-medium transition-all ${
                activeTab === 'system'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Folder className="w-4 h-4" />
              <span>路径与热键</span>
            </button>
          </div>

          {/* Tab Content Panes */}
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {/* Appearance Tab */}
            {activeTab === 'appearance' && (
              <div className="space-y-5">
                <div>
                  <h3 className="font-semibold text-slate-200 mb-2">背景壁纸换肤 (Wallpaper)</h3>
                  <div className="grid grid-cols-4 gap-2.5 mb-3">
                    {WALLPAPER_PRESETS.map((preset) => (
                      <div
                        key={preset.id}
                        onClick={() =>
                          updateSettings({
                            wallpaperUrl: preset.url,
                            wallpaperPreset: preset.id,
                            wallpaperType: preset.type || 'image',
                          })
                        }
                        className={`group relative h-20 rounded-xl overflow-hidden cursor-pointer border-2 transition-all ${
                          wallpaperPreset === preset.id
                            ? 'border-indigo-500 ring-2 ring-indigo-500/40 shadow-lg'
                            : 'border-white/10 hover:border-white/30'
                        }`}
                      >
                        <div className={`w-full h-full bg-gradient-to-br ${preset.gradient || 'from-slate-900 to-slate-950'} flex items-center justify-center`}>
                          {preset.url ? (
                            <img
                              src={preset.url}
                              alt={preset.name}
                              loading="lazy"
                              onError={(e) => {
                                (e.currentTarget as HTMLElement).style.display = 'none';
                              }}
                              className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                            />
                          ) : (
                            <div className="w-full h-full bg-slate-950 flex items-center justify-center text-slate-500 text-[10px]">
                              沉浸暗色
                            </div>
                          )}
                        </div>
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex items-end p-1.5">
                          <span className="text-[10px] text-white truncate font-medium">
                            {preset.name.split(' ')[0]}
                          </span>
                        </div>
                        {wallpaperPreset === preset.id && (
                          <div className="absolute top-1 right-1 p-0.5 rounded-full bg-indigo-600 text-white shadow-md">
                            <Check className="w-3 h-3" />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Upload Local Custom Wallpaper or Video */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <label className="flex-1 flex items-center justify-center gap-2 p-2.5 rounded-xl border border-dashed border-white/20 hover:border-indigo-500/60 bg-white/[0.02] hover:bg-indigo-950/20 cursor-pointer text-slate-300 transition-all text-xs group">
                        {wallpaperType === 'video' ? (
                          <Video className="w-4 h-4 text-purple-400 group-hover:scale-110 transition-transform" />
                        ) : (
                          <Upload className="w-4 h-4 text-indigo-400 group-hover:scale-110 transition-transform" />
                        )}
                        <span>上传本地壁纸或动态视频 (JPG / PNG / MP4 / WEBM)</span>
                        <input
                          type="file"
                          accept="image/png, image/jpeg, image/webp, video/mp4, video/webm, video/quicktime, video/ogg"
                          onChange={handleCustomWallpaperUpload}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowUrlInput(!showUrlInput)}
                        className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-white/10 hover:border-white/20 bg-white/[0.02] hover:bg-white/[0.05] text-slate-300 text-xs transition-all"
                        title="输入网络图片或视频直链"
                      >
                        <Link className="w-4 h-4 text-indigo-400" />
                        <span>网络直链</span>
                      </button>
                    </div>

                    {/* Online URL input form */}
                    {showUrlInput && (
                      <form
                        onSubmit={handleApplyUrl}
                        className="flex items-center gap-2 p-2 rounded-xl bg-slate-950/80 border border-white/10 animate-fade-in"
                      >
                        <Link className="w-4 h-4 text-indigo-400 shrink-0 ml-2" />
                        <input
                          type="url"
                          value={urlInput}
                          onChange={(e) => setUrlInput(e.target.value)}
                          placeholder="粘贴在线图片或动态视频 MP4 / WebM 直链..."
                          className="flex-1 bg-transparent text-xs text-white placeholder-slate-500 focus:outline-none px-2 py-1"
                        />
                        <button
                          type="submit"
                          className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition-all"
                        >
                          应用
                        </button>
                      </form>
                    )}

                    {/* Custom Media Active Banner */}
                    {(wallpaperPreset === 'custom-upload' || wallpaperPreset === 'custom-video') && (
                      <div className="flex items-center justify-between p-2.5 rounded-xl bg-indigo-950/30 border border-indigo-500/30 text-indigo-200">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-12 h-8 rounded-lg overflow-hidden bg-black/60 border border-white/10 shrink-0 flex items-center justify-center">
                            {wallpaperType === 'video' ? (
                              <video
                                src={wallpaperUrl}
                                autoPlay
                                loop
                                muted
                                playsInline
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <img
                                src={wallpaperUrl}
                                alt="Custom"
                                className="w-full h-full object-cover"
                              />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs font-medium">
                              <span>
                                {wallpaperType === 'video' ? '🎬 动态视频壁纸已生效' : '🖼️ 自定义图片壁纸已生效'}
                              </span>
                              {wallpaperType === 'video' && (
                                <span className="px-1.5 py-0.2 rounded text-[9px] bg-purple-500/30 text-purple-200 border border-purple-500/40">
                                  Live Video
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-slate-400 truncate">
                              已应用为全局无限画布背景
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {wallpaperType === 'video' && (
                            <button
                              type="button"
                              onClick={() => updateSettings({ videoMuted: !videoMuted })}
                              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-xs transition-colors"
                              title={videoMuted ? '当前已静音 (点击开启原声)' : '当前播放原声 (点击静音)'}
                            >
                              {videoMuted ? (
                                <>
                                  <VolumeX className="w-3.5 h-3.5 text-slate-400" />
                                  <span>已静音</span>
                                </>
                              ) : (
                                <>
                                  <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                                  <span>原声</span>
                                </>
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              updateSettings({
                                wallpaperPreset: WALLPAPER_PRESETS[0].id,
                                wallpaperUrl: WALLPAPER_PRESETS[0].url,
                                wallpaperType: 'image',
                              })
                            }
                            className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-rose-300 text-xs transition-colors"
                            title="恢复官方默认壁纸"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>重置</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Blur Slider */}
                <div className="space-y-2 pt-2 border-t border-white/10">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-300 font-medium">背景毛玻璃模糊度 (Blur)</span>
                    <span className="font-mono text-indigo-400">{backgroundBlur} px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    value={backgroundBlur}
                    onChange={(e) => updateSettings({ backgroundBlur: Number(e.target.value) })}
                    className="w-full accent-indigo-500 bg-slate-800 rounded-lg cursor-pointer"
                  />
                </div>

                {/* Opacity Slider */}
                <div className="space-y-2 pt-2 border-t border-white/10">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-300 font-medium">暗色半透明蒙版浓度 (Overlay Opacity)</span>
                    <span className="font-mono text-indigo-400">{overlayOpacity} %</span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={95}
                    value={overlayOpacity}
                    onChange={(e) => updateSettings({ overlayOpacity: Number(e.target.value) })}
                    className="w-full accent-indigo-500 bg-slate-800 rounded-lg cursor-pointer"
                  />
                </div>

                {/* Canvas Alignment & Edge Routing */}
                <div className="space-y-4 pt-4 border-t border-white/10">
                  <div>
                    <h4 className="font-semibold text-slate-200 text-xs flex items-center gap-1.5">
                      <Route className="w-4 h-4 text-cyan-400" />
                      <span>画布连线形态与流向 (Edge Routing & Animation)</span>
                    </h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      定制节点间拓扑连接线的几何形态与动态流动光效
                    </p>
                  </div>

                  {/* Edge Type selector */}
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'smoothstep' as const, label: '平滑直角折线', desc: '工业级清晰排布' },
                      { id: 'bezier' as const, label: '贝塞尔曲线', desc: '灵动弧线过渡' },
                      { id: 'straight' as const, label: '几何直线', desc: '最短路径直连' },
                    ].map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setEdgeType(item.id)}
                        className={`p-2.5 rounded-xl border text-left transition-all text-xs ${
                          canvasEdgeType === item.id
                            ? 'bg-cyan-950/40 border-cyan-500 text-cyan-200 ring-1 ring-cyan-500/40'
                            : 'bg-white/5 border-white/10 text-slate-300 hover:text-white hover:bg-white/10'
                        }`}
                      >
                        <div className="font-semibold">{item.label}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">{item.desc}</div>
                      </button>
                    ))}
                  </div>

                  {/* Edge Pulse Animation Toggle */}
                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-900/60 border border-white/10">
                    <div className="flex items-center gap-2.5">
                      <div className="p-1.5 rounded-lg bg-cyan-500/20 text-cyan-300">
                        <Activity className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <div className="text-xs font-medium text-slate-200">连线脉冲流动光效</div>
                        <div className="text-[10px] text-slate-400">展示节点之间的数据流转与动态流动</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEdgeAnimated(!canvasEdgeAnimated)}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        canvasEdgeAnimated ? 'bg-cyan-600' : 'bg-slate-700'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                          canvasEdgeAnimated ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Smart Snapping & Guides */}
                <div className="space-y-4 pt-4 border-t border-white/10">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-semibold text-slate-200 text-xs flex items-center gap-1.5">
                        <Magnet className="w-4 h-4 text-indigo-400" />
                        <span>智能辅助对齐与磁吸导线 (Smart Guides & Snapping)</span>
                      </h4>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        拖拽卡片节点时自动探测相邻节点的中心与边缘，显示辅助对齐参考虚线并自动吸附
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => updateSettings({ smartGuidesEnabled: !smartGuidesEnabled })}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        smartGuidesEnabled ? 'bg-indigo-600' : 'bg-slate-700'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                          smartGuidesEnabled ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {smartGuidesEnabled && (
                    <div className="space-y-2 p-3 rounded-xl bg-slate-900/60 border border-white/10">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-300">吸附感应阈值 (Snap Threshold)</span>
                        <span className="font-mono text-indigo-400">{snapThreshold} px</span>
                      </div>
                      <input
                        type="range"
                        min={4}
                        max={20}
                        step={1}
                        value={snapThreshold}
                        onChange={(e) => updateSettings({ snapThreshold: Number(e.target.value) })}
                        className="w-full accent-indigo-500 bg-slate-800 rounded-lg cursor-pointer"
                      />
                      <div className="flex justify-between text-[10px] text-slate-500">
                        <span>4px (微弱轻吸)</span>
                        <span>8px (标准推荐)</span>
                        <span>20px (强力磁吸)</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* API Keys Tab */}
            {activeTab === 'api' && (
              <div className="space-y-5">
                <div className="p-3 rounded-2xl bg-indigo-950/40 border border-indigo-500/20 text-indigo-300 text-xs leading-relaxed flex items-start gap-2.5">
                  <div className="p-1.5 rounded-lg bg-indigo-500/20 text-indigo-300 shrink-0 mt-0.5">
                    <KeyRound className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <strong className="text-indigo-200">双管道架构规范</strong>：系统将{' '}
                    <strong>🎨 图像生成引擎</strong>（对应 gpt-image-2 规范，调用{' '}
                    <code>/v1/images/generations</code>）与 <strong>🤖 灵感助手 Agent</strong>
                    （调用 <code>/v1/chat/completions</code> 提示词对话与多模态识图）清晰分层。
                    所有凭据仅保存在本地，未填 Key 时自动启用离线高保真仿真模式。
                  </div>
                </div>

                {/* Section 1: Image Generation Pipeline (gpt-image-2 standard) */}
                <div className="p-4 rounded-2xl bg-slate-950/50 border border-white/10 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-base">🎨</span>
                      <div>
                        <h4 className="font-semibold text-slate-100 text-xs">
                          生图模型算力管道 (Generation Pipeline)
                        </h4>
                        <p className="text-[11px] text-slate-400">
                          支持云端兼容 API 或无缝桥接本地 ComfyUI / SD-WebUI 算力
                        </p>
                      </div>
                    </div>
                    
                    {/* Mode Toggle: Cloud vs Local */}
                    <div className="flex items-center p-0.5 rounded-xl bg-slate-900 border border-white/10 text-[10px]">
                      <button
                        type="button"
                        onClick={() => updateSettings({ engineMode: 'cloud' })}
                        className={`px-2 py-1 rounded-lg transition-all flex items-center gap-1 ${
                          engineMode === 'cloud'
                            ? 'bg-indigo-600 text-white font-semibold shadow'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <Server className="w-3 h-3" />
                        <span>云端 API</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSettings({ engineMode: 'local' })}
                        className={`px-2 py-1 rounded-lg transition-all flex items-center gap-1 ${
                          engineMode === 'local'
                            ? 'bg-purple-600 text-white font-semibold shadow'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <HardDrive className="w-3 h-3" />
                        <span>本地算力 (ComfyUI)</span>
                      </button>
                    </div>
                  </div>

                  {engineMode === 'local' ? (
                    /* Local Engine Panel */
                    <div className="p-3.5 rounded-xl bg-purple-950/20 border border-purple-500/30 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-purple-200 flex items-center gap-1.5">
                          <Cpu className="w-3.5 h-3.5 text-purple-400" />
                          <span>本地显卡算力引擎配置</span>
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          无需消耗云端 Token · 100% 隐私掌控
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => updateSettings({ localEngineType: 'comfyui', localEndpoint: 'http://127.0.0.1:8188' })}
                          className={`p-2 rounded-xl border text-xs font-medium text-left transition-all ${
                            localEngineType === 'comfyui'
                              ? 'bg-purple-600/30 border-purple-500 text-white ring-1 ring-purple-500/50'
                              : 'bg-slate-900 border-white/10 text-slate-400 hover:text-white'
                          }`}
                        >
                          <div className="font-semibold text-slate-200">ComfyUI 原生</div>
                          <div className="text-[10px] text-slate-500 font-mono">默认 8188 端口</div>
                        </button>

                        <button
                          type="button"
                          onClick={() => updateSettings({ localEngineType: 'sd-webui', localEndpoint: 'http://127.0.0.1:7860' })}
                          className={`p-2 rounded-xl border text-xs font-medium text-left transition-all ${
                            localEngineType === 'sd-webui'
                              ? 'bg-purple-600/30 border-purple-500 text-white ring-1 ring-purple-500/50'
                              : 'bg-slate-900 border-white/10 text-slate-400 hover:text-white'
                          }`}
                        >
                          <div className="font-semibold text-slate-200">SD-WebUI / Forge</div>
                          <div className="text-[10px] text-slate-500 font-mono">默认 7860 端口</div>
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-slate-300 font-medium text-xs">本地服务 API 监听端点</label>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={localEndpoint}
                            onChange={(e) => updateSettings({ localEndpoint: e.target.value })}
                            placeholder="http://127.0.0.1:8188"
                            className="flex-1 bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-slate-100 font-mono focus:border-purple-500 outline-none text-xs"
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await testLocalConnection();
                              toast(res.message, res.ok ? 'success' : 'info');
                            }}
                            className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium text-purple-200 hover:text-white transition-colors shrink-0 flex items-center gap-1.5"
                          >
                            <Activity className="w-3.5 h-3.5 text-purple-400" />
                            <span>测试连通性</span>
                          </button>
                        </div>
                      </div>

                      {/* ComfyUI Specific Workflow Presets & Parameters */}
                      {localEngineType === 'comfyui' && (
                        <div className="p-3.5 rounded-2xl bg-purple-950/20 border border-purple-500/20 space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-purple-300 text-xs">ComfyUI 工作流默认配置</span>
                            <span className="text-[10px] text-slate-400 font-mono">标准 API 节点拓扑</span>
                          </div>

                          <div className="space-y-1">
                            <label className="text-slate-300 text-[11px]">默认 Checkpoint 模型 (ckpt_name)</label>
                            <input
                              type="text"
                              value={comfyuiCheckpoint}
                              onChange={(e) => updateSettings({ comfyuiCheckpoint: e.target.value })}
                              placeholder="v1-5-pruned-emaonly.safetensors 或 sd_xl_base_1.0.safetensors"
                              className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-1.5 text-slate-100 font-mono focus:border-purple-500 outline-none text-xs"
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1">
                              <label className="text-slate-300 text-[11px]">采样步数 (Steps: 10~50)</label>
                              <input
                                type="number"
                                min={5}
                                max={100}
                                value={comfyuiSteps}
                                onChange={(e) => updateSettings({ comfyuiSteps: Number(e.target.value) || 20 })}
                                className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-1.5 text-slate-100 font-mono focus:border-purple-500 outline-none text-xs"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-slate-300 text-[11px]">提示词引导系数 (CFG: 1~20)</label>
                              <input
                                type="number"
                                step={0.5}
                                min={1}
                                max={30}
                                value={comfyuiCfg}
                                onChange={(e) => updateSettings({ comfyuiCfg: Number(e.target.value) || 7.0 })}
                                className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-1.5 text-slate-100 font-mono focus:border-purple-500 outline-none text-xs"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1">
                              <label className="text-slate-300 text-[11px]">采样算法 (Sampler)</label>
                              <select
                                value={comfyuiSampler}
                                onChange={(e) => updateSettings({ comfyuiSampler: e.target.value })}
                                className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-1.5 text-slate-100 font-mono focus:border-purple-500 outline-none text-xs"
                              >
                                <option value="euler">euler</option>
                                <option value="euler_ancestral">euler_ancestral</option>
                                <option value="dpmpp_2m_karras">dpmpp_2m_karras</option>
                                <option value="dpmpp_sde_karras">dpmpp_sde_karras</option>
                                <option value="ddim">ddim</option>
                                <option value="uni_pc">uni_pc</option>
                              </select>
                            </div>
                            <div className="space-y-1">
                              <label className="text-slate-300 text-[11px]">调度器 (Scheduler)</label>
                              <select
                                value={comfyuiScheduler}
                                onChange={(e) => updateSettings({ comfyuiScheduler: e.target.value })}
                                className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-1.5 text-slate-100 font-mono focus:border-purple-500 outline-none text-xs"
                              >
                                <option value="normal">normal</option>
                                <option value="karras">karras</option>
                                <option value="exponential">exponential</option>
                                <option value="sgm_uniform">sgm_uniform</option>
                                <option value="simple">simple</option>
                              </select>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Cloud API Panel */
                    <>
                      <div className="space-y-1.5">
                        <label className="text-slate-300 font-medium">生图 API Key (OpenAI / 中转)</label>
                        <input
                          type="password"
                          value={imageApiKey}
                          onChange={(e) =>
                            updateSettings({ imageApiKey: e.target.value, openaiApiKey: e.target.value })
                          }
                          placeholder="sk-..."
                          className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-slate-100 font-mono focus:border-indigo-500 outline-none text-xs"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-slate-300 font-medium">生图 Base URL</label>
                        <input
                          type="text"
                          value={imageBaseUrl}
                          onChange={(e) =>
                            updateSettings({ imageBaseUrl: e.target.value, openaiBaseUrl: e.target.value })
                          }
                          placeholder="https://api.openai.com/v1"
                          className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-slate-100 font-mono focus:border-indigo-500 outline-none text-xs"
                        />
                        <div className="flex items-center gap-2 text-[10px] text-slate-500">
                          <span>常用预设：</span>
                          <button
                            type="button"
                            onClick={() =>
                              updateSettings({
                                imageBaseUrl: 'https://api.openai.com/v1',
                                openaiBaseUrl: 'https://api.openai.com/v1',
                              })
                            }
                            className="hover:text-indigo-400 underline"
                          >
                            OpenAI 官方
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateSettings({
                                imageBaseUrl: 'https://api.siliconflow.cn/v1',
                                openaiBaseUrl: 'https://api.siliconflow.cn/v1',
                              })
                            }
                            className="hover:text-indigo-400 underline"
                          >
                            硅基流动
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-slate-300 font-medium">默认生图模型</label>
                        <select
                          value={imageModel || defaultModel}
                          onChange={(e) =>
                            updateSettings({ imageModel: e.target.value, defaultModel: e.target.value })
                          }
                          className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-slate-100 text-xs focus:border-indigo-500 outline-none"
                        >
                          <option value="gpt-image-2">GPT-Image-2 (Tauri/本地架构推荐)</option>
                          <option value="dall-e-3">OpenAI DALL-E 3 (原生高清)</option>
                          <option value="flux-schnell">FLUX.1 Schnell (极速生成)</option>
                          <option value="flux-dev">FLUX.1 Dev (艺术超清)</option>
                        </select>
                      </div>
                    </>
                  )}
                </div>

                {/* Section 2: Sidecar Agent Pipeline (Custom Multi-Protocol) */}
                <div className="p-4 rounded-2xl bg-slate-950/50 border border-white/10 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-base">🤖</span>
                      <div>
                        <h4 className="font-semibold text-slate-100 text-xs flex items-center gap-1.5">
                          灵感助手与提示词架构师 (Sidecar Agent - 自定义接入)
                          <span className="px-1.5 py-0.5 rounded text-[10px] bg-purple-500/20 text-purple-300 border border-purple-500/30">
                            多协议支持
                          </span>
                        </h4>
                        <p className="text-[11px] text-slate-400">
                          支持自定义接入 OpenAI、Claude、DeepSeek、硅基流动或自建端点，用于侧边栏对话生图词打磨与看图
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        updateSettings({
                          agentApiKey: imageApiKey,
                          agentBaseUrl: imageBaseUrl,
                          agentProtocol: 'openai-compatible',
                          agentModel: 'gpt-4o',
                        });
                        toast('已将生图 API 凭据快速同步至灵感助手！', 'info');
                      }}
                      className="text-[10px] px-2.5 py-1 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 transition-all font-medium flex items-center gap-1"
                      title="快速复用生图 Key 与地址"
                    >
                      <RotateCcw className="w-3 h-3" />
                      复用生图配置
                    </button>
                  </div>

                  {/* 1. Protocol Switcher */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-slate-300 font-medium">接口通信协议 (Protocol)</label>
                      <span className="text-[11px] text-slate-400 font-mono">
                        {agentProtocol === 'anthropic-claude' ? 'POST /v1/messages' : 'POST /v1/chat/completions'}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          updateSettings({
                            agentProtocol: 'openai-compatible',
                            agentBaseUrl:
                              agentBaseUrl.includes('anthropic.com')
                                ? 'https://api.openai.com/v1'
                                : agentBaseUrl,
                            agentModel: agentModel.includes('claude') ? 'gpt-4o' : agentModel,
                          })
                        }
                        className={`p-2.5 rounded-xl border text-left transition-all text-xs flex flex-col gap-1 ${
                          agentProtocol === 'openai-compatible'
                            ? 'bg-indigo-600/20 border-indigo-500 text-indigo-200 font-medium shadow-sm shadow-indigo-500/10'
                            : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-200">OpenAI 兼容协议</span>
                          {agentProtocol === 'openai-compatible' && <Check className="w-3.5 h-3.5 text-indigo-400" />}
                        </div>
                        <span className="text-[10px] text-slate-400 leading-tight">
                          标准 <code>/chat/completions</code> 规范，兼容 OpenAI、DeepSeek、硅基流动、Ollama、OneAPI 等
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          updateSettings({
                            agentProtocol: 'anthropic-claude',
                            agentBaseUrl:
                              agentBaseUrl.includes('openai.com') || agentBaseUrl.includes('deepseek')
                                ? 'https://api.anthropic.com/v1'
                                : agentBaseUrl,
                            agentModel:
                              agentModel === 'gpt-4o' || agentModel === 'deepseek-chat'
                                ? 'claude-3-5-sonnet-20241022'
                                : agentModel,
                          })
                        }
                        className={`p-2.5 rounded-xl border text-left transition-all text-xs flex flex-col gap-1 ${
                          agentProtocol === 'anthropic-claude'
                            ? 'bg-purple-600/20 border-purple-500 text-purple-200 font-medium shadow-sm shadow-purple-500/10'
                            : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-200">Anthropic Claude 原生协议</span>
                          {agentProtocol === 'anthropic-claude' && <Check className="w-3.5 h-3.5 text-purple-400" />}
                        </div>
                        <span className="text-[10px] text-slate-400 leading-tight">
                          原生 <code>/v1/messages</code> 规范，携带 <code>x-api-key</code> 与版本标头，原生支持 Claude 3.5
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* 2. Quick Preset Pills */}
                  <div className="space-y-1.5">
                    <label className="text-slate-400 text-[11px]">常用模板快捷填入 (点击填入后仍可随意自定义修改)</label>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        {
                          name: '⚡ OpenAI 官方',
                          protocol: 'openai-compatible' as AgentProtocol,
                          baseUrl: 'https://api.openai.com/v1',
                          model: 'gpt-4o',
                        },
                        {
                          name: '⚡ Anthropic Claude',
                          protocol: 'anthropic-claude' as AgentProtocol,
                          baseUrl: 'https://api.anthropic.com/v1',
                          model: 'claude-3-5-sonnet-20241022',
                        },
                        {
                          name: '⚡ DeepSeek (深度思考)',
                          protocol: 'openai-compatible' as AgentProtocol,
                          baseUrl: 'https://api.deepseek.com',
                          model: 'deepseek-chat',
                        },
                        {
                          name: '⚡ 硅基流动 (SiliconFlow)',
                          protocol: 'openai-compatible' as AgentProtocol,
                          baseUrl: 'https://api.siliconflow.cn/v1',
                          model: 'Qwen/Qwen2.5-72B-Instruct',
                        },
                        {
                          name: '⚡ Ollama (本地)',
                          protocol: 'openai-compatible' as AgentProtocol,
                          baseUrl: 'http://localhost:11434/v1',
                          model: 'llama3.2',
                        },
                      ].map((preset) => (
                        <button
                          key={preset.name}
                          type="button"
                          onClick={() => {
                            updateSettings({
                              agentProtocol: preset.protocol,
                              agentBaseUrl: preset.baseUrl,
                              agentModel: preset.model,
                            });
                            toast(`已快速应用「${preset.name}」模版参数`, 'info');
                          }}
                          className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/10 text-[11px] transition-all"
                        >
                          {preset.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 3. Custom API Key */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-slate-300 font-medium">
                        自定义 Agent API Key / Token
                      </label>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {agentProtocol === 'anthropic-claude'
                          ? '鉴权标头: x-api-key'
                          : '鉴权标头: Authorization: Bearer'}
                      </span>
                    </div>
                    <input
                      type="password"
                      value={agentApiKey}
                      onChange={(e) => updateSettings({ agentApiKey: e.target.value })}
                      placeholder={
                        agentProtocol === 'anthropic-claude'
                          ? 'sk-ant-api03-... (Anthropic 官方或中转 API Key)'
                          : 'sk-... (支持 OpenAI / DeepSeek / 硅基 / OneAPI 等 Key)'
                      }
                      className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-slate-100 font-mono focus:border-indigo-500 outline-none text-xs"
                    />
                  </div>

                  {/* 4. Custom Base URL & Model Name */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-slate-300 font-medium">自定义 Base URL (服务接口前缀)</label>
                      <input
                        type="text"
                        value={agentBaseUrl}
                        onChange={(e) => updateSettings({ agentBaseUrl: e.target.value })}
                        placeholder={
                          agentProtocol === 'anthropic-claude'
                            ? 'https://api.anthropic.com/v1'
                            : 'https://api.openai.com/v1'
                        }
                        className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-slate-100 font-mono focus:border-indigo-500 outline-none text-xs"
                      />
                      <p className="text-[10px] text-slate-500">
                        实际端点:{' '}
                        <code className="text-slate-400">
                          {agentBaseUrl || (agentProtocol === 'anthropic-claude' ? 'https://api.anthropic.com/v1' : 'https://api.openai.com/v1')}
                          {agentProtocol === 'anthropic-claude' ? '/messages' : '/chat/completions'}
                        </code>
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-slate-300 font-medium">自定义模型名称 (Model ID)</label>
                      <input
                        type="text"
                        value={agentModel}
                        onChange={(e) => updateSettings({ agentModel: e.target.value })}
                        placeholder={
                          agentProtocol === 'anthropic-claude'
                            ? 'claude-3-5-sonnet-20241022'
                            : 'gpt-4o / deepseek-chat'
                        }
                        className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-slate-100 font-mono focus:border-indigo-500 outline-none text-xs"
                      />
                      <p className="text-[10px] text-slate-500">
                        可任意输入厂商模型 ID 或自建权重名称
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Defaults Tab */}
            {activeTab === 'defaults' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-slate-300 font-medium">默认生图比例 (支持模型自定/词控)</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['auto', '1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '21:9'] as AspectRatio[]).map((r) => (
                      <button
                        key={r}
                        onClick={() => updateSettings({ defaultRatio: r })}
                        className={`py-2 rounded-xl border text-center transition-all text-xs ${
                          defaultRatio === r
                            ? 'bg-indigo-600/30 border-indigo-500 text-indigo-200 font-medium'
                            : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        {r === 'auto' ? '🤖 模型自定' : r}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-slate-300 font-medium">默认渲染画质</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['low', 'standard', 'high'] as Quality[]).map((q) => (
                      <button
                        key={q}
                        onClick={() => updateSettings({ defaultQuality: q })}
                        className={`py-2 rounded-xl border text-center transition-all text-xs ${
                          defaultQuality === q
                            ? 'bg-indigo-600/30 border-indigo-500 text-indigo-200 font-medium'
                            : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        {q === 'low' && '低质量 (低显存)'}
                        {q === 'standard' && '标准质量'}
                        {q === 'high' && '高质量 (HD)'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-slate-300 font-medium">默认导出格式</label>
                  <div className="grid grid-cols-4 gap-2">
                    {(['png', 'webp', 'jpeg', 'svg'] as ImageFormat[]).map((f) => (
                      <button
                        key={f}
                        onClick={() => updateSettings({ defaultFormat: f })}
                        className={`py-2 rounded-xl border text-center transition-all uppercase text-xs ${
                          defaultFormat === f
                            ? 'bg-indigo-600/30 border-indigo-500 text-indigo-200 font-medium'
                            : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        {f === 'jpeg' ? 'JPG' : f}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-slate-300 font-medium">默认视觉生成模型</label>
                  <select
                    value={defaultModel}
                    onChange={(e) => updateSettings({ defaultModel: e.target.value })}
                    className="w-full bg-slate-950 border border-white/10 rounded-xl px-3 py-2 text-slate-100 focus:border-indigo-500 outline-none"
                  >
                    <option value="dall-e-3">OpenAI DALL-E 3 (原生高清)</option>
                    <option value="gpt-image-2">GPT-Image-2 (Tauri 管道推荐)</option>
                    <option value="flux-schnell">FLUX.1 Schnell (极速生成)</option>
                    <option value="flux-dev">FLUX.1 Dev (艺术超清)</option>
                  </select>
                </div>
              </div>
            )}

            {/* System Tab */}
            {activeTab === 'system' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-slate-300 font-medium">
                    图片自动落地保存目录 (Windows 本地路径)
                  </label>
                  <input
                    type="text"
                    value={saveDirectory}
                    onChange={(e) => updateSettings({ saveDirectory: e.target.value })}
                    placeholder="D:\image agent\output"
                    className="w-full bg-slate-950 border border-white/10 rounded-xl px-3 py-2 text-slate-100 font-mono focus:border-indigo-500 outline-none"
                  />
                  <p className="text-[11px] text-slate-500">
                    单击选中图片并点击【📂 在文件夹中显示】时，系统将调用 explorer.exe /select 定位该路径。
                  </p>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-white/10">
                  <label className="text-slate-300 font-medium">Agent 侧边栏唤起快捷键</label>
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-1.5 rounded-xl bg-white/10 font-mono text-slate-200 border border-white/10">
                      {sidecarShortcut || 'Control+j'}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      默认 Ctrl + J (可在各页面全局唤起与收折)
                    </span>
                  </div>
                </div>

                <div className="pt-4 border-t border-white/10 flex items-center justify-between">
                  <div>
                    <span className="text-slate-300 font-medium block">恢复所有出厂默认设置</span>
                    <span className="text-[11px] text-slate-500">
                      将外观、壁纸与生图配置重置为初始状态
                    </span>
                  </div>
                  <button
                    onClick={() => {
                      resetSettings();
                      toast('已恢复出厂配置', 'info');
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>恢复默认</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 border-t border-white/10 bg-white/[0.02] flex items-center justify-between">
          <span className="text-[11px] text-slate-500">配置实时生效并持久化入库</span>
          <button
            onClick={() => {
              setSettingsOpen(false);
              toast('✅ 设置已保存', 'success');
            }}
            className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold transition-all active:scale-95 shadow-md shadow-indigo-600/30"
          >
            完成
          </button>
        </div>
      </div>
    </div>
  );
};
