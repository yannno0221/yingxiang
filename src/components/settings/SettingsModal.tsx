import React, { useState, useEffect } from 'react';
import {
  X,
  Palette,
  KeyRound,
  Sliders,
  Folder,
  Upload,
  Check,
  RotateCcw,
  RefreshCw,
  SlidersHorizontal,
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
  Eye,
  EyeOff,
  Sparkles,
  Bot,
  FileText,
  Database,
  ExternalLink,
  Laptop,
  Cloud,
  Terminal,
} from 'lucide-react';
import { useSettingsStore } from '../../store/settingsStore';
import { useCanvasStore } from '../../store/canvasStore';
import { WALLPAPER_PRESETS } from '../../assets/presets';
import { useToast } from '../common/Toast';
import { DesktopAdapter } from '../../services/desktopAdapter';
import { NativeBackendBridge, NativeHealthInfo } from '../../services/nativeBackendBridge';
import { AspectRatio, Quality, ImageFormat } from '../../types';
import { ConnectionTestResult } from '../../services/api';

export const SettingsModal: React.FC = () => {
  const isSettingsOpen = useSettingsStore((s) => s.isSettingsOpen);
  const setSettingsOpen = useSettingsStore((s) => s.setSettingsOpen);

  // Appearance settings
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
  const [showImageKey, setShowImageKey] = useState(false);
  const [showAgentKey, setShowAgentKey] = useState(false);
  const [showTextKey, setShowTextKey] = useState(false);
  const [isTestingLocal, setIsTestingLocal] = useState(false);
  const [isTestingImage, setIsTestingImage] = useState(false);
  const [imageTestResult, setImageTestResult] = useState<ConnectionTestResult | null>(null);
  const [isTestingAgent, setIsTestingAgent] = useState(false);
  const [agentTestResult, setAgentTestResult] = useState<ConnectionTestResult | null>(null);
  const [isTestingText, setIsTestingText] = useState(false);
  const [textTestResult, setTextTestResult] = useState<ConnectionTestResult | null>(null);
  const [isFetchingImageModels, setIsFetchingImageModels] = useState(false);
  const [imageModelFetchMsg, setImageModelFetchMsg] = useState<string | null>(null);
  const [isFetchingAgentModels, setIsFetchingAgentModels] = useState(false);
  const [agentModelFetchMsg, setAgentModelFetchMsg] = useState<string | null>(null);
  const [isFetchingTextModels, setIsFetchingTextModels] = useState(false);
  const [textModelFetchMsg, setTextModelFetchMsg] = useState<string | null>(null);
  const [nativeInfo, setNativeInfo] = useState<NativeHealthInfo | null>(null);
  const [isBackingUp, setIsBackingUp] = useState(false);

  useEffect(() => {
    if (isSettingsOpen) {
      NativeBackendBridge.checkHealth().then((res) => {
        if (res.available && res.info) {
          setNativeInfo(res.info);
        }
      });
    }
  }, [isSettingsOpen]);

  // Generation defaults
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

  // 2. Sidecar Agent credentials & Local Desktop Host Agent
  const agentExecutionMode = useSettingsStore((s) => s.agentExecutionMode || 'direct-api');
  const desktopAgentType = useSettingsStore((s) => s.desktopAgentType || 'workbuddy');
  const desktopAgentBridgeType = useSettingsStore((s) => s.desktopAgentBridgeType || 'http-proxy');
  const desktopAgentEndpoint = useSettingsStore((s) => s.desktopAgentEndpoint || 'http://127.0.0.1:11434');
  const desktopAgentCliCommand = useSettingsStore((s) => s.desktopAgentCliCommand || 'workbuddy');
  const testDesktopAgentConnection = useSettingsStore((s) => s.testDesktopAgentConnection);
  const agentProtocol = useSettingsStore((s) => s.agentProtocol);
  const agentApiKey = useSettingsStore((s) => s.agentApiKey);
  const agentBaseUrl = useSettingsStore((s) => s.agentBaseUrl);
  const agentModel = useSettingsStore((s) => s.agentModel);

  const [isTestingDesktopAgent, setIsTestingDesktopAgent] = useState(false);
  const [desktopAgentTestResult, setDesktopAgentTestResult] = useState<{
    ok: boolean;
    message: string;
    latencyMs?: number;
  } | null>(null);

  const handleTestDesktopAgent = async () => {
    setIsTestingDesktopAgent(true);
    try {
      const res = await testDesktopAgentConnection();
      setDesktopAgentTestResult(res);
      toast(res.message, res.ok ? 'success' : 'error');
    } catch (e: any) {
      setDesktopAgentTestResult({ ok: false, message: e.message || '测试失败' });
    } finally {
      setIsTestingDesktopAgent(false);
    }
  };

  // 3. Vision Prompt Reversal / Text Node credentials
  const textModelProtocol = useSettingsStore((s) => s.textModelProtocol || 'openai-compatible');
  const textModelApiKey = useSettingsStore((s) => s.textModelApiKey || '');
  const textModelBaseUrl = useSettingsStore((s) => s.textModelBaseUrl || 'https://api.openai.com/v1');
  const textModel = useSettingsStore((s) => s.textModel || 'gpt-4o');
  const availableTextModels = useSettingsStore((s) => s.availableTextModels || []);
  const testTextApiConnection = useSettingsStore((s) => s.testTextApiConnection);
  const fetchTextModels = useSettingsStore((s) => s.fetchTextModels);

  const testImageApiConnection = useSettingsStore((s) => s.testImageApiConnection);
  const testAgentApiConnection = useSettingsStore((s) => s.testAgentApiConnection);
  const availableImageModels = useSettingsStore((s) => s.availableImageModels || []);
  const availableAgentModels = useSettingsStore((s) => s.availableAgentModels || []);
  const fetchImageModels = useSettingsStore((s) => s.fetchImageModels);
  const fetchAgentModels = useSettingsStore((s) => s.fetchAgentModels);

  // System & Path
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
        toast('视频文件较大 (大于120MB)，建议适度压缩以保持顺畅', 'info');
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
          isVideo ? '动态视频壁纸已成功应用' : '自定义背景壁纸已成功应用',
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
      isVideo ? '在线动态视频壁纸已成功应用' : '在线背景壁纸已成功应用',
      'success'
    );
  };

  const handleTestConnection = async () => {
    setIsTestingLocal(true);
    try {
      const res = await testLocalConnection();
      toast(res.message, res.ok ? 'success' : 'info');
    } catch {
      toast('无法连接到本地服务，请确认端口与服务状态', 'error');
    } finally {
      setIsTestingLocal(false);
    }
  };

  const handleTestImageConnection = async () => {
    setIsTestingImage(true);
    setImageTestResult(null);
    try {
      const res = await testImageApiConnection();
      setImageTestResult(res);
      toast(res.message, res.ok ? 'success' : 'error');
    } catch (err: any) {
      const errRes: ConnectionTestResult = {
        ok: false,
        latencyMs: 0,
        message: `探测失败: ${err?.message || err}`,
      };
      setImageTestResult(errRes);
      toast(errRes.message, 'error');
    } finally {
      setIsTestingImage(false);
    }
  };

  const handleTestAgentConnection = async () => {
    setIsTestingAgent(true);
    setAgentTestResult(null);
    try {
      const res = await testAgentApiConnection();
      setAgentTestResult(res);
      toast(res.message, res.ok ? 'success' : 'error');
    } catch (err: any) {
      const errRes: ConnectionTestResult = {
        ok: false,
        latencyMs: 0,
        message: `探测失败: ${err?.message || err}`,
      };
      setAgentTestResult(errRes);
      toast(errRes.message, 'error');
    } finally {
      setIsTestingAgent(false);
    }
  };

  const handleFetchImageModels = async () => {
    setIsFetchingImageModels(true);
    setImageModelFetchMsg(null);
    try {
      const res = await fetchImageModels();
      setImageModelFetchMsg(res.message);
      toast(res.message, res.ok ? 'success' : 'error');
    } catch (err: any) {
      const msg = `拉取异常: ${err?.message || err}`;
      setImageModelFetchMsg(msg);
      toast(msg, 'error');
    } finally {
      setIsFetchingImageModels(false);
    }
  };

  const handleFetchAgentModels = async () => {
    setIsFetchingAgentModels(true);
    setAgentModelFetchMsg(null);
    try {
      const res = await fetchAgentModels();
      setAgentModelFetchMsg(res.message);
      toast(res.message, res.ok ? 'success' : 'error');
    } catch (err: any) {
      const msg = `拉取异常: ${err?.message || err}`;
      setAgentModelFetchMsg(msg);
      toast(msg, 'error');
    } finally {
      setIsFetchingAgentModels(false);
    }
  };

  const handleTestTextConnection = async () => {
    setIsTestingText(true);
    setTextTestResult(null);
    try {
      const res = await testTextApiConnection();
      setTextTestResult(res);
      toast(res.message, res.ok ? 'success' : 'error');
    } catch (err: any) {
      const errRes: ConnectionTestResult = {
        ok: false,
        latencyMs: 0,
        message: `探测失败: ${err?.message || err}`,
      };
      setTextTestResult(errRes);
      toast(errRes.message, 'error');
    } finally {
      setIsTestingText(false);
    }
  };

  const handleFetchTextModels = async () => {
    setIsFetchingTextModels(true);
    setTextModelFetchMsg(null);
    try {
      const res = await fetchTextModels();
      setTextModelFetchMsg(res.message);
      toast(res.message, res.ok ? 'success' : 'error');
    } catch (err: any) {
      const msg = `拉取异常: ${err?.message || err}`;
      setTextModelFetchMsg(msg);
      toast(msg, 'error');
    } finally {
      setIsFetchingTextModels(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 select-none animate-fade-in font-sans">
      {/* Modal Dialog Window */}
      <div className="w-full max-w-3xl h-[620px] max-h-[88vh] rounded-2xl bg-[#0f1219] border border-white/10 shadow-2xl flex flex-col overflow-hidden text-xs text-slate-200">
        
        {/* Window Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 bg-white/[0.02] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-white/10 text-white border border-white/15">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold tracking-tight text-white">系统环境与服务首选项</h2>
              <p className="text-[11px] text-slate-400 font-mono">
                PREFERENCES · API CREDENTIALS & RUNTIME PIPELINES
              </p>
            </div>
          </div>

          <button
            onClick={() => setSettingsOpen(false)}
            aria-label="关闭弹窗"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Window Body: Sidebar Navigation + Main Panel */}
        <div className="flex-1 flex overflow-hidden">
          
          {/* Left Sidebar Navigation */}
          <nav className="w-48 border-r border-white/10 p-2.5 space-y-1 bg-[#0a0d13]/70 shrink-0">
            <button
              onClick={() => setActiveTab('appearance')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left text-xs font-medium transition-all ${
                activeTab === 'appearance'
                  ? 'bg-white/10 text-white border-l-2 border-white shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-white/5 border-l-2 border-transparent'
              }`}
            >
              <Palette className="w-3.5 h-3.5 text-slate-300" />
              <span>外观与环境</span>
            </button>

            <button
              onClick={() => setActiveTab('api')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-left text-xs font-medium transition-all ${
                activeTab === 'api'
                  ? 'bg-white/10 text-white border-l-2 border-white shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-white/5 border-l-2 border-transparent'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <KeyRound className="w-3.5 h-3.5 text-slate-300" />
                <span>模型与 API</span>
              </div>
              <span className="font-mono text-[9px] px-1 py-0.2 rounded bg-white/10 text-slate-400 border border-white/10">
                PROT
              </span>
            </button>

            <button
              onClick={() => setActiveTab('defaults')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left text-xs font-medium transition-all ${
                activeTab === 'defaults'
                  ? 'bg-white/10 text-white border-l-2 border-white shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-white/5 border-l-2 border-transparent'
              }`}
            >
              <Sliders className="w-3.5 h-3.5 text-slate-300" />
              <span>生图参数预设</span>
            </button>

            <button
              onClick={() => setActiveTab('system')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left text-xs font-medium transition-all ${
                activeTab === 'system'
                  ? 'bg-white/10 text-white border-l-2 border-white shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-white/5 border-l-2 border-transparent'
              }`}
            >
              <Folder className="w-3.5 h-3.5 text-slate-300" />
              <span>存储与热键</span>
            </button>
          </nav>

          {/* Right Main Content Area */}
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
            
            {/* ========================================================= */}
            {/* TAB 1: APPEARANCE                                         */}
            {/* ========================================================= */}
            {activeTab === 'appearance' && (
              <div className="space-y-6">
                
                {/* Wallpaper Section */}
                <div className="space-y-3">
                  <div>
                    <h3 className="text-xs font-semibold text-white">画布环境背景壁纸</h3>
                    <p className="text-[11px] text-slate-400">选择高质感静态壁纸或上传本地动态视频背景</p>
                  </div>

                  <div className="grid grid-cols-4 gap-2.5">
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
                        className={`group relative h-20 rounded-lg overflow-hidden cursor-pointer border transition-all ${
                          wallpaperPreset === preset.id
                            ? 'border-white ring-1 ring-white/50 shadow-md'
                            : 'border-white/10 hover:border-white/25 bg-black/40'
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
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                          ) : (
                            <div className="w-full h-full bg-slate-950 flex items-center justify-center text-slate-500 text-[10px] font-mono">
                              DARK-BASE
                            </div>
                          )}
                        </div>
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex items-end p-1.5">
                          <span className="text-[10px] text-white truncate font-medium">
                            {preset.name.split(' ')[0]}
                          </span>
                        </div>
                        {wallpaperPreset === preset.id && (
                          <div className="absolute top-1 right-1 p-0.5 rounded-full bg-white text-black shadow">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Upload & Link Row */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <label className="flex-1 flex items-center justify-center gap-2 p-2 rounded-lg border border-dashed border-white/20 hover:border-white/50 bg-white/[0.02] hover:bg-white/[0.04] cursor-pointer text-slate-300 transition-all text-xs">
                        {wallpaperType === 'video' ? (
                          <Video className="w-3.5 h-3.5 text-white" />
                        ) : (
                          <Upload className="w-3.5 h-3.5 text-slate-400" />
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
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/10 hover:border-white/20 bg-white/[0.02] hover:bg-white/[0.05] text-slate-300 text-xs transition-all"
                      >
                        <Link className="w-3.5 h-3.5 text-slate-400" />
                        <span>网络直链</span>
                      </button>
                    </div>

                    {showUrlInput && (
                      <form
                        onSubmit={handleApplyUrl}
                        className="flex items-center gap-2 p-1.5 rounded-lg bg-black/60 border border-white/10"
                      >
                        <input
                          type="url"
                          value={urlInput}
                          onChange={(e) => setUrlInput(e.target.value)}
                          placeholder="粘贴在线图片或视频 MP4/WebM 链接..."
                          className="flex-1 bg-transparent text-xs text-white placeholder-slate-500 focus:outline-none px-2 py-1 font-mono"
                        />
                        <button
                          type="submit"
                          className="px-3 py-1 rounded bg-white text-black text-xs font-semibold hover:bg-neutral-200 transition-colors"
                        >
                          应用
                        </button>
                      </form>
                    )}

                    {(wallpaperPreset === 'custom-upload' || wallpaperPreset === 'custom-video') && (
                      <div className="flex items-center justify-between p-2 rounded-lg bg-white/[0.03] border border-white/10 text-slate-300">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-10 h-7 rounded overflow-hidden bg-black/80 border border-white/10 shrink-0">
                            {wallpaperType === 'video' ? (
                              <video src={wallpaperUrl} autoPlay loop muted playsInline className="w-full h-full object-cover" />
                            ) : (
                              <img src={wallpaperUrl} alt="Custom" className="w-full h-full object-cover" />
                            )}
                          </div>
                          <span className="text-[11px] truncate">
                            {wallpaperType === 'video' ? '动态视频壁纸已启用' : '自定义图片已应用'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {wallpaperType === 'video' && (
                            <button
                              type="button"
                              onClick={() => updateSettings({ videoMuted: !videoMuted })}
                              className="px-2 py-1 rounded bg-white/10 hover:bg-white/15 text-[11px] text-slate-200 transition-colors"
                            >
                              {videoMuted ? '已静音' : '原声开启'}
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
                            className="text-[11px] text-slate-400 hover:text-white px-2 py-1 transition-colors"
                          >
                            重置
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Viewport Filter Sliders */}
                <div className="space-y-4 pt-4 border-t border-white/10">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300">背景模糊度 (Background Blur)</span>
                      <span className="font-mono text-white">{backgroundBlur} px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={40}
                      value={backgroundBlur}
                      onChange={(e) => updateSettings({ backgroundBlur: Number(e.target.value) })}
                      className="w-full accent-white bg-slate-800 rounded cursor-pointer h-1.5"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300">暗色蒙版遮罩浓度 (Overlay Opacity)</span>
                      <span className="font-mono text-white">{overlayOpacity} %</span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={95}
                      value={overlayOpacity}
                      onChange={(e) => updateSettings({ overlayOpacity: Number(e.target.value) })}
                      className="w-full accent-white bg-slate-800 rounded cursor-pointer h-1.5"
                    />
                  </div>
                </div>

                {/* Edge Routing & Magnet Guides */}
                <div className="space-y-4 pt-4 border-t border-white/10">
                  <div>
                    <h4 className="text-xs font-semibold text-white flex items-center gap-1.5">
                      <Route className="w-3.5 h-3.5 text-slate-400" />
                      <span>拓扑连接线与智能磁吸导线</span>
                    </h4>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'smoothstep' as const, label: '平滑直角折线', desc: '工程级清晰整齐' },
                      { id: 'bezier' as const, label: '贝塞尔曲线', desc: '灵动弧线过渡' },
                      { id: 'straight' as const, label: '几何直线', desc: '最短路径直连' },
                    ].map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setEdgeType(item.id)}
                        className={`p-2.5 rounded-lg border text-left transition-all text-xs ${
                          canvasEdgeType === item.id
                            ? 'bg-white/10 border-white text-white ring-1 ring-white/30'
                            : 'bg-white/[0.02] border-white/10 text-slate-400 hover:text-white hover:bg-white/[0.05]'
                        }`}
                      >
                        <div className="font-medium text-slate-200">{item.label}</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">{item.desc}</div>
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-between p-2.5 rounded-lg bg-white/[0.02] border border-white/10">
                    <div className="flex items-center gap-2">
                      <Activity className="w-3.5 h-3.5 text-white" />
                      <div>
                        <div className="text-xs font-medium text-slate-200">连线发光联动 (智能响应)</div>
                        <div className="text-[10px] text-slate-400">常态保持静谧冷灰；选中节点时相连连线自动高亮流动光效</div>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 text-white border border-white/15">
                      选中即点亮
                    </span>
                  </div>

                  <div className="flex items-center justify-between p-2.5 rounded-lg bg-white/[0.02] border border-white/10">
                    <div className="flex items-center gap-2">
                      <Magnet className="w-3.5 h-3.5 text-slate-400" />
                      <div>
                        <div className="text-xs font-medium text-slate-200">智能对齐参考线与磁吸吸附</div>
                        <div className="text-[10px] text-slate-500">拖拽节点时自动计算相邻卡片中线并自动对齐</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => updateSettings({ smartGuidesEnabled: !smartGuidesEnabled })}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        smartGuidesEnabled ? 'bg-white' : 'bg-slate-700'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-black shadow ring-0 transition duration-200 ease-in-out ${
                          smartGuidesEnabled ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ========================================================= */}
            {/* TAB 2: MODELS & API KEYS                                  */}
            {/* ========================================================= */}
            {activeTab === 'api' && (
              <div className="space-y-6">
                
                {/* Architecture Architecture Banner */}
                <div className="px-3.5 py-2.5 rounded-lg bg-white/[0.02] border border-white/10 text-slate-300 text-xs leading-relaxed flex items-center justify-between gap-3 font-mono">
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                    <span>TRIPLE PIPELINE ARCHITECTURE</span>
                    <span className="text-slate-500">|</span>
                    <span className="text-slate-400">视觉生成 (/images) + 架构师 Agent + 视觉反推 (/chat 或 /messages)</span>
                  </div>
                  <span className="text-[10px] text-slate-500">本地私密加密存储</span>
                </div>

                {/* ===================================================== */}
                {/* SECTION 1: IMAGE GENERATION PIPELINE                  */}
                {/* ===================================================== */}
                <section className="rounded-xl border border-white/10 bg-white/[0.02] p-4 space-y-4">
                  
                  {/* Section 1 Header */}
                  <div className="flex items-center justify-between pb-3 border-b border-white/10">
                    <div>
                      <div className="flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-white" />
                        <h3 className="text-xs font-semibold text-white tracking-tight">视觉生成算力管线</h3>
                        <span className="text-[10px] font-mono text-slate-500">IMAGE GENERATION ENGINE</span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        支持 OpenAI / DALL-E / FLUX 兼容协议或本地 ComfyUI / SD-WebUI 显卡驱动
                      </p>
                    </div>

                    {/* Mode Segmented Switcher */}
                    <div className="flex items-center p-0.5 rounded-lg bg-black/60 border border-white/10 text-[11px]">
                      <button
                        type="button"
                        onClick={() => updateSettings({ engineMode: 'cloud' })}
                        className={`px-2.5 py-1 rounded-md transition-all flex items-center gap-1.5 ${
                          engineMode === 'cloud'
                            ? 'bg-white text-black font-medium shadow-sm'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <Server className="w-3 h-3" />
                        <span>云端 API 兼容</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSettings({ engineMode: 'local' })}
                        className={`px-2.5 py-1 rounded-md transition-all flex items-center gap-1.5 ${
                          engineMode === 'local'
                            ? 'bg-white text-black font-medium shadow-sm'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <HardDrive className="w-3 h-3" />
                        <span>本地 ComfyUI</span>
                      </button>
                    </div>
                  </div>

                  {/* Mode Content: Cloud vs Local */}
                  {engineMode === 'cloud' ? (
                    <div className="space-y-3.5">
                      
                      {/* Image API Key Input */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <label className="text-slate-300 font-medium">生图 API Key (OpenAI / 中转)</label>
                          <span className="text-[10px] font-mono text-slate-500">Bearer Token 鉴权</span>
                        </div>
                        <div className="relative flex items-center">
                          <input
                            type={showImageKey ? 'text' : 'password'}
                            value={imageApiKey}
                            onChange={(e) =>
                              updateSettings({ imageApiKey: e.target.value, openaiApiKey: e.target.value })
                            }
                            placeholder="sk-... (留空则默认启用本地高保真离线仿真模式)"
                            className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 pr-9 text-slate-100 font-mono text-xs focus:border-white focus:outline-none transition-colors"
                          />
                          <button
                            type="button"
                            onClick={() => setShowImageKey(!showImageKey)}
                            aria-label={showImageKey ? '隐藏密钥' : '显示密钥'}
                            className="absolute right-2.5 text-slate-400 hover:text-white transition-colors"
                          >
                            {showImageKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>

                      {/* Image Base URL */}
                      <div className="space-y-1">
                        <label className="text-slate-300 font-medium text-xs block">生图服务 Base URL</label>
                        <input
                          type="text"
                          value={imageBaseUrl}
                          onChange={(e) =>
                            updateSettings({ imageBaseUrl: e.target.value, openaiBaseUrl: e.target.value })
                          }
                          placeholder="https://api.openai.com/v1"
                          className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-slate-100 font-mono text-xs focus:border-white focus:outline-none transition-colors"
                        />
                      </div>

                      {/* CC Switch-style Dynamic Image Model Selector */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label className="text-slate-300 font-medium text-xs block">
                            默认视觉生成模型 (Image Generation Model)
                          </label>
                          <button
                            type="button"
                            onClick={handleFetchImageModels}
                            disabled={isFetchingImageModels || !imageApiKey}
                            className="px-2 py-0.5 rounded text-[11px] bg-white/10 hover:bg-white/20 text-white flex items-center gap-1 transition-colors disabled:opacity-40"
                            title="根据上方 Key 与 Base URL 动态拉取服务商提供的模型列表 (CC Switch 模式)"
                          >
                            <RefreshCw className={`w-3 h-3 ${isFetchingImageModels ? 'animate-spin' : ''}`} />
                            <span>{isFetchingImageModels ? '拉取中...' : '拉取在线模型'}</span>
                          </button>
                        </div>

                        {imageModelFetchMsg && (
                          <div className="text-[10px] text-slate-400 font-mono">
                            {imageModelFetchMsg}
                          </div>
                        )}

                        <div className="space-y-1.5">
                          {availableImageModels.length > 0 ? (
                            <select
                              value={availableImageModels.includes(imageModel) ? imageModel : 'custom'}
                              onChange={(e) => {
                                if (e.target.value !== 'custom') {
                                  updateSettings({ imageModel: e.target.value, defaultModel: e.target.value });
                                }
                              }}
                              className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-slate-100 text-xs focus:border-white focus:outline-none transition-colors cursor-pointer"
                            >
                              <optgroup label="服务商在线模型 (从当前 KEY 动态拉取)">
                                {availableImageModels.map((m) => (
                                  <option key={m} value={m}>{m}</option>
                                ))}
                              </optgroup>
                              <optgroup label="自定义">
                                <option value="custom">✏️ 手动输入其他模型代号...</option>
                              </optgroup>
                            </select>
                          ) : null}

                          {(availableImageModels.length === 0 || !availableImageModels.includes(imageModel) || imageModel === 'custom') && (
                            <input
                              type="text"
                              value={imageModel}
                              onChange={(e) =>
                                updateSettings({ imageModel: e.target.value, defaultModel: e.target.value })
                              }
                              placeholder="输入生图模型代号 (如 dall-e-3 或 black-forest-labs/FLUX.1-schnell)"
                              className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-1.5 text-slate-100 font-mono text-[11px] focus:border-white focus:outline-none transition-colors"
                            />
                          )}
                        </div>
                      </div>

                      {/* Cloud API Connectivity Probe */}
                      <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-t border-white/10">
                        <button
                          type="button"
                          onClick={handleTestImageConnection}
                          disabled={isTestingImage}
                          className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-medium text-xs transition-colors shrink-0 flex items-center gap-1.5 disabled:opacity-50"
                        >
                          <Activity className={`w-3.5 h-3.5 ${isTestingImage ? 'animate-spin text-white' : 'text-slate-400'}`} />
                          <span>{isTestingImage ? '正在探测云端 API...' : '测试生图 API 连通性'}</span>
                        </button>
                        {imageTestResult && (
                          <div
                            className={`text-[11px] px-2.5 py-1 rounded-md border font-mono truncate max-w-full ${
                              imageTestResult.ok
                                ? 'bg-white/10 border-white/20 text-white'
                                : 'bg-red-950/40 border-red-500/40 text-red-300'
                            }`}
                          >
                            <span>{imageTestResult.message}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    /* Local Engine Panel */
                    <div className="space-y-3.5 bg-black/30 p-3 rounded-lg border border-white/5">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => updateSettings({ localEngineType: 'comfyui', localEndpoint: 'http://127.0.0.1:8188' })}
                          className={`p-2.5 rounded-lg border text-left transition-all ${
                            localEngineType === 'comfyui'
                              ? 'bg-white/10 border-white text-white'
                              : 'bg-black/40 border-white/10 text-slate-400 hover:text-white'
                          }`}
                        >
                          <div className="font-semibold text-xs text-white">ComfyUI 原生 API</div>
                          <div className="text-[10px] text-slate-500 font-mono mt-0.5">默认端口 :8188</div>
                        </button>
                        <button
                          type="button"
                          onClick={() => updateSettings({ localEngineType: 'sd-webui', localEndpoint: 'http://127.0.0.1:7860' })}
                          className={`p-2.5 rounded-lg border text-left transition-all ${
                            localEngineType === 'sd-webui'
                              ? 'bg-white/10 border-white text-white'
                              : 'bg-black/40 border-white/10 text-slate-400 hover:text-white'
                          }`}
                        >
                          <div className="font-semibold text-xs text-white">SD-WebUI / Forge</div>
                          <div className="text-[10px] text-slate-500 font-mono mt-0.5">默认端口 :7860</div>
                        </button>
                      </div>

                      <div className="space-y-1">
                        <label className="text-slate-300 font-medium text-xs">本地服务监听端点 (Local Endpoint)</label>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={localEndpoint}
                            onChange={(e) => updateSettings({ localEndpoint: e.target.value })}
                            placeholder="http://127.0.0.1:8188"
                            className="flex-1 bg-black/40 border border-white/10 rounded-lg px-3 py-1.5 text-slate-100 font-mono text-xs focus:border-white focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={handleTestConnection}
                            disabled={isTestingLocal}
                            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-medium text-xs transition-colors shrink-0 flex items-center gap-1.5"
                          >
                            <Activity className={`w-3.5 h-3.5 ${isTestingLocal ? 'animate-spin text-white' : 'text-slate-400'}`} />
                            <span>{isTestingLocal ? '探测中...' : '测试连通性'}</span>
                          </button>
                        </div>
                      </div>

                      {localEngineType === 'comfyui' && (
                        <div className="pt-2 border-t border-white/5 space-y-2">
                          <div className="space-y-1">
                            <label className="text-slate-400 text-[11px]">默认 Checkpoint 模型文件名</label>
                            <input
                              type="text"
                              value={comfyuiCheckpoint}
                              onChange={(e) => updateSettings({ comfyuiCheckpoint: e.target.value })}
                              placeholder="v1-5-pruned-emaonly.safetensors"
                              className="w-full bg-black/40 border border-white/10 rounded-lg px-2.5 py-1 text-slate-100 font-mono text-xs focus:border-white focus:outline-none"
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-xs">
                            <div>
                              <span className="text-slate-400 text-[10px] block">采样步数 (Steps)</span>
                              <input
                                type="number"
                                min={5}
                                max={100}
                                value={comfyuiSteps}
                                onChange={(e) => updateSettings({ comfyuiSteps: Number(e.target.value) || 20 })}
                                className="w-full bg-black/40 border border-white/10 rounded-lg px-2.5 py-1 text-slate-100 font-mono focus:border-white focus:outline-none"
                              />
                            </div>
                            <div>
                              <span className="text-slate-400 text-[10px] block">引导系数 (CFG)</span>
                              <input
                                type="number"
                                step={0.5}
                                min={1}
                                max={30}
                                value={comfyuiCfg}
                                onChange={(e) => updateSettings({ comfyuiCfg: Number(e.target.value) || 7.0 })}
                                className="w-full bg-black/40 border border-white/10 rounded-lg px-2.5 py-1 text-slate-100 font-mono focus:border-white focus:outline-none"
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </section>

                {/* ===================================================== */}
                {/* SECTION 2: SIDECAR AGENT PIPELINE                     */}
                {/* ===================================================== */}
                <section className="rounded-xl border border-white/10 bg-white/[0.02] p-4 space-y-4">
                  
                  {/* Section 2 Header */}
                  <div className="flex items-center justify-between pb-3 border-b border-white/10">
                    <div>
                      <div className="flex items-center gap-2">
                        <Bot className="w-4 h-4 text-white" />
                        <h3 className="text-xs font-semibold text-white tracking-tight">灵感助手与提示词架构师</h3>
                        <span className="text-[10px] font-mono text-slate-500">SIDECAR AGENT</span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        赋能智能扩写、多轮对话打磨与画面多模态语义解析
                      </p>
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
                        toast('已将生图 API 凭据快速同步至灵感助手', 'info');
                      }}
                      className="px-2.5 py-1 rounded-md bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/10 transition-all text-[11px] flex items-center gap-1.5"
                      title="一键拷贝生图凭据"
                    >
                      <RotateCcw className="w-3 h-3 text-slate-400" />
                      <span>同步生图凭据</span>
                    </button>
                  </div>

                  {/* Execution Mode Selector: 模式 A vs 模式 B */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <label className="text-slate-300 font-medium">运行驱动模式 (Execution Mode)</label>
                      <span className="text-[10px] font-mono text-slate-500">
                        {agentExecutionMode === 'desktop-agent' ? '本地宿主托管' : 'API Key 直连'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 p-1 bg-black/40 rounded-xl border border-white/10">
                      <button
                        type="button"
                        onClick={() => updateSettings({ agentExecutionMode: 'direct-api' })}
                        className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
                          agentExecutionMode === 'direct-api'
                            ? 'bg-white text-black shadow-sm'
                            : 'text-neutral-400 hover:text-white'
                        }`}
                      >
                        <Cloud className="w-3.5 h-3.5" />
                        <span>模式 A：自填 API Key 直连</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => updateSettings({ agentExecutionMode: 'desktop-agent' })}
                        className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
                          agentExecutionMode === 'desktop-agent'
                            ? 'bg-white text-black shadow-sm'
                            : 'text-neutral-400 hover:text-white'
                        }`}
                      >
                        <Laptop className="w-3.5 h-3.5" />
                        <span>模式 B：本地宿主 Agent 代理 (WorkBuddy/Claude/Codex)</span>
                      </button>
                    </div>
                  </div>

                  {agentExecutionMode === 'desktop-agent' ? (
                    /* ======================================================== */
                    /* MODE B: LOCAL DESKTOP HOST AGENT DELEGATION PANEL        */
                    /* ======================================================== */
                    <div className="space-y-4 pt-1 animate-in fade-in-0 duration-150">
                      {/* Host Agent Preset Selection */}
                      <div className="space-y-1.5">
                        <label className="text-slate-300 font-medium text-xs block">选择电脑上的本地 Agent 宿主</label>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {[
                            { id: 'workbuddy', name: '腾讯 WorkBuddy / CodeBuddy', desc: 'ACP 推荐 · codebuddy --acp' },
                            { id: 'claude-cli', name: 'Claude Code', desc: 'ACP 推荐 · acp-claude-code' },
                            { id: 'codex-cli', name: 'Codex CLI', desc: 'Native: codex exec · ACP adapter required' },
                            { id: 'custom-local', name: '自定义本地服务', desc: 'OpenAI-compatible / 自定义 CLI' },
                          ].map((item) => {
                            const isSelected = desktopAgentType === item.id;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  updateSettings({
                                    desktopAgentType: item.id as any,
                                    desktopAgentBridgeType: 'acp-stdio',
                                    desktopAgentEndpoint: item.id === 'workbuddy' ? 'http://127.0.0.1:18488' : 'http://127.0.0.1:11434',
                                    desktopAgentCliCommand:
                                      item.id === 'workbuddy'
                                        ? 'codebuddy --acp'
                                        : item.id === 'claude-cli'
                                        ? 'acp-claude-code'
                                        : item.id === 'codex-cli'
                                        ? 'codex-acp'
                                        : 'codebuddy --acp',
                                  });
                                }}
                                className={`p-2.5 rounded-lg border text-left transition-all ${
                                  isSelected
                                    ? 'bg-white/10 border-white text-white shadow-sm'
                                    : 'bg-black/30 border-white/10 text-slate-400 hover:text-white'
                                }`}
                              >
                                <div className="flex items-center justify-between">
                                  <span className="font-semibold text-xs text-white truncate">{item.name}</span>
                                  {isSelected && <Check className="w-3 h-3 text-white shrink-0 ml-1" />}
                                </div>
                                <p className="text-[10px] text-slate-400 mt-0.5 truncate">{item.desc}</p>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Communication Channel (Bridge Type) */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="text-slate-300 font-medium text-xs block">本地通信协议与管道方式</label>
                          <span className="text-[10px] font-mono text-emerald-400">优先推荐 ACP 开放标准</span>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              updateSettings({
                                desktopAgentBridgeType: 'acp-stdio',
                                desktopAgentCliCommand:
                                  desktopAgentType === 'workbuddy'
                                    ? 'codebuddy --acp'
                                    : desktopAgentType === 'claude-cli'
                                    ? 'acp-claude-code'
                                    : desktopAgentType === 'codex-cli'
                                    ? 'codex-acp'
                                    : desktopAgentCliCommand,
                              })
                            }
                            className={`py-2 px-2.5 rounded-lg text-xs font-medium border text-center transition-all flex flex-col items-center justify-center gap-0.5 ${
                              desktopAgentBridgeType === 'acp-stdio'
                                ? 'bg-white text-black font-semibold border-white shadow-sm'
                                : 'bg-black/30 text-slate-400 border-white/10 hover:text-white'
                            }`}
                          >
                            <span className="font-bold">⚡ ACP 标准协议</span>
                            <span className="text-[9px] opacity-70">JSON-RPC / stdio 推荐</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => updateSettings({ desktopAgentBridgeType: 'http-proxy' })}
                            className={`py-2 px-2.5 rounded-lg text-xs font-medium border text-center transition-all flex flex-col items-center justify-center gap-0.5 ${
                              desktopAgentBridgeType === 'http-proxy'
                                ? 'bg-white text-black font-semibold border-white shadow-sm'
                                : 'bg-black/30 text-slate-400 border-white/10 hover:text-white'
                            }`}
                          >
                            <span>OpenAI 兼容 HTTP</span>
                            <span className="text-[9px] opacity-70">需 /v1/chat/completions</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => updateSettings({ desktopAgentBridgeType: 'cli-pipe', desktopAgentCliCommand: desktopAgentType === 'workbuddy' ? 'codebuddy' : desktopAgentType === 'codex-cli' ? 'codex exec' : desktopAgentType === 'claude-cli' ? 'claude' : desktopAgentCliCommand })}
                            className={`py-2 px-2.5 rounded-lg text-xs font-medium border text-center transition-all flex flex-col items-center justify-center gap-0.5 ${
                              desktopAgentBridgeType === 'cli-pipe'
                                ? 'bg-white text-black font-semibold border-white shadow-sm'
                                : 'bg-black/30 text-slate-400 border-white/10 hover:text-white'
                            }`}
                          >
                            <span>原生 CLI 管道</span>
                            <span className="text-[9px] opacity-70">直接调用本机 CLI</span>
                          </button>
                        </div>
                      </div>

                      {/* Bridge Configuration Input */}
                      {desktopAgentBridgeType === 'http-proxy' ? (
                        <div className="space-y-1">
                          <label className="text-slate-300 font-medium text-xs block">本地 Agent 服务监听地址 (必须为回环 127.0.0.1)</label>
                          <input
                            type="text"
                            value={desktopAgentEndpoint}
                            onChange={(e) => updateSettings({ desktopAgentEndpoint: e.target.value })}
                            placeholder={desktopAgentType === 'workbuddy' ? 'http://127.0.0.1:18488' : 'http://127.0.0.1:11434'}
                            className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-1.5 text-slate-100 font-mono text-xs focus:border-white focus:outline-none transition-colors"
                          />
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <label className="text-slate-300 font-medium block">
                              {desktopAgentBridgeType === 'acp-stdio' ? 'ACP Agent CLI 启动命令' : '本地 CLI 命令或程序绝对路径'}
                            </label>
                            {desktopAgentBridgeType === 'acp-stdio' && (
                              <span className="text-[10px] text-slate-400 font-mono">
                                CodeBuddy: codebuddy --acp | Codex ACP: codex-acp adapter
                              </span>
                            )}
                          </div>
                          <input
                            type="text"
                            value={desktopAgentCliCommand}
                            onChange={(e) => updateSettings({ desktopAgentCliCommand: e.target.value })}
                            placeholder={desktopAgentBridgeType === 'acp-stdio' ? 'codebuddy --acp' : 'workbuddy / claude'}
                            className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-1.5 text-slate-100 font-mono text-xs focus:border-white focus:outline-none transition-colors"
                          />
                        </div>
                      )}

                      {desktopAgentBridgeType === 'http-proxy' && desktopAgentType === 'workbuddy' && (
                        <div className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-[11px] leading-relaxed text-amber-100">
                          WorkBuddy 的 <span className="font-mono">127.0.0.1:18488</span> 仅提供桌面端健康探测，不是聊天 API；要发送对话请用 CodeBuddy ACP 并完成登录，或配置真正提供 <span className="font-mono">/v1/chat/completions</span> 的服务。
                        </div>
                      )}

                      {/* Explanation Banner */}
                      <div className="p-3 rounded-lg bg-white/5 border border-white/10 text-xs text-slate-300 space-y-1.5">
                        <div className="flex items-center gap-1.5 text-white font-semibold">
                          <Sparkles className="w-3.5 h-3.5 text-white" />
                          <span>ACP (Agent Client Protocol) 行业标准协议与反向 MCP 工具注入</span>
                        </div>
                        <p className="text-[11px] text-slate-400 leading-relaxed">
                          CodeBuddy ACP 默认使用国内微信登录，不会跳到国际版 Google/GitHub 或腾讯内部 iOA 员工入口。请在浏览器完成登录并等待检查返回；若之前已在 CLI 登录但这里仍提示认证，请重新打开 CLI 检查其账号状态。WorkBuddy 桌面端的 18488 端口只是健康探测，不是 OpenAI 聊天接口。
                        </p>
                      </div>

                      {/* Connectivity Probe */}
                      <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-t border-white/10">
                        <button
                          type="button"
                          onClick={handleTestDesktopAgent}
                          disabled={isTestingDesktopAgent}
                          className="px-3 py-1.5 rounded-lg bg-white text-black font-semibold text-xs hover:bg-neutral-200 transition-colors shrink-0 flex items-center gap-1.5 disabled:opacity-50"
                        >
                          <Activity className={`w-3.5 h-3.5 ${isTestingDesktopAgent ? 'animate-spin' : ''}`} />
                          <span>{isTestingDesktopAgent ? '探测中...' : '探测本地宿主 Agent 状态'}</span>
                        </button>

                        {desktopAgentTestResult && (
                          <div className="flex items-center gap-2 text-xs">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                desktopAgentTestResult.ok ? 'bg-emerald-400 animate-pulse' : 'bg-rose-400'
                              }`}
                            />
                            <span className="text-slate-300 text-[11px] font-mono">{desktopAgentTestResult.message}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    /* ======================================================== */
                    /* MODE A: DIRECT CUSTOM API KEY CREDENTIALS PANEL          */
                    /* ======================================================== */
                    <div className="space-y-4 pt-1 animate-in fade-in-0 duration-150">
                      {/* 1. Protocol Switcher */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <label className="text-slate-300 font-medium">接口通信协议 (Protocol)</label>
                          <span className="font-mono text-[10px] text-slate-400">
                            {agentProtocol === 'anthropic-claude' ? 'POST /v1/messages' : 'POST /v1/chat/completions'}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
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
                            className={`p-2.5 rounded-lg border text-left transition-all ${
                              agentProtocol === 'openai-compatible'
                                ? 'bg-white/10 border-white text-white shadow-sm'
                                : 'bg-black/30 border-white/10 text-slate-400 hover:text-white'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-medium text-xs text-white">OpenAI 兼容协议</span>
                              {agentProtocol === 'openai-compatible' && (
                                <Check className="w-3.5 h-3.5 text-white" />
                              )}
                            </div>
                            <p className="text-[10px] text-slate-400 mt-1 leading-snug">
                              标准 /chat/completions，兼容各大主流 API 供应商与本地推理端点
                            </p>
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
                            className={`p-2.5 rounded-lg border text-left transition-all ${
                              agentProtocol === 'anthropic-claude'
                                ? 'bg-white/10 border-white text-white shadow-sm'
                                : 'bg-black/30 border-white/10 text-slate-400 hover:text-white'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-medium text-xs text-white">Anthropic Claude 原生</span>
                              {agentProtocol === 'anthropic-claude' && (
                                <Check className="w-3.5 h-3.5 text-white" />
                              )}
                            </div>
                            <p className="text-[10px] text-slate-400 mt-1 leading-snug">
                              原生 /v1/messages 规范，携带 x-api-key 与版本头，原生支持 Claude 3.5
                            </p>
                          </button>
                        </div>
                      </div>

                      {/* 2. Agent API Key */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <label className="text-slate-300 font-medium">Agent API Key / 鉴权令牌</label>
                          <span className="text-[10px] font-mono text-slate-500">
                            {agentProtocol === 'anthropic-claude' ? 'x-api-key' : 'Authorization: Bearer'}
                          </span>
                        </div>
                        <div className="relative flex items-center">
                          <input
                            type={showAgentKey ? 'text' : 'password'}
                            value={agentApiKey}
                            onChange={(e) => updateSettings({ agentApiKey: e.target.value })}
                            placeholder={
                              agentProtocol === 'anthropic-claude'
                                ? 'sk-ant-api03-... (Anthropic 原生 Key)'
                                : 'sk-... (支持各类兼容 Key)'
                            }
                            className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 pr-9 text-slate-100 font-mono text-xs focus:border-white focus:outline-none transition-colors"
                          />
                          <button
                            type="button"
                            onClick={() => setShowAgentKey(!showAgentKey)}
                            aria-label={showAgentKey ? '隐藏密钥' : '显示密钥'}
                            className="absolute right-2.5 text-slate-400 hover:text-white transition-colors"
                          >
                            {showAgentKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>

                      {/* 3. Base URL + Model ID Grid */}
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-slate-300 font-medium text-xs block">服务 Base URL</label>
                          <input
                            type="text"
                            value={agentBaseUrl}
                            onChange={(e) => updateSettings({ agentBaseUrl: e.target.value })}
                            placeholder={
                              agentProtocol === 'anthropic-claude'
                                ? 'https://api.anthropic.com/v1'
                                : 'https://api.openai.com/v1'
                            }
                            className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-slate-100 font-mono text-xs focus:border-white focus:outline-none transition-colors"
                          />
                          <p className="text-[10px] font-mono text-slate-500 truncate">
                            端点:{' '}
                            <code className="text-slate-400">
                              {agentProtocol === 'anthropic-claude' ? '/messages' : '/chat/completions'}
                            </code>
                          </p>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className="text-slate-300 font-medium text-xs block">模型代号 (Model ID)</label>
                            <button
                              type="button"
                              onClick={handleFetchAgentModels}
                              disabled={isFetchingAgentModels || !agentApiKey}
                              className="px-2 py-0.5 rounded text-[11px] bg-white/10 hover:bg-white/20 text-white flex items-center gap-1 transition-colors disabled:opacity-40"
                              title="从当前 Key 与 URL 动态拉取服务商提供的全部模型 (CC Switch 模式)"
                            >
                              <RefreshCw className={`w-3 h-3 ${isFetchingAgentModels ? 'animate-spin' : ''}`} />
                              <span>{isFetchingAgentModels ? '拉取中...' : '拉取在线模型'}</span>
                            </button>
                          </div>

                          {agentModelFetchMsg && (
                            <div className="text-[10px] text-slate-400 font-mono">
                              {agentModelFetchMsg}
                            </div>
                          )}

                          <div className="space-y-1.5">
                            {availableAgentModels.length > 0 ? (
                              <select
                                value={availableAgentModels.includes(agentModel) ? agentModel : 'custom'}
                                onChange={(e) => {
                                  if (e.target.value !== 'custom') {
                                    updateSettings({ agentModel: e.target.value });
                                  }
                                }}
                                className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-slate-100 text-xs focus:border-white focus:outline-none transition-colors cursor-pointer"
                              >
                                <optgroup label="服务商在线模型 (从当前 KEY 动态拉取)">
                                  {availableAgentModels.map((m) => (
                                    <option key={m} value={m}>{m}</option>
                                  ))}
                                </optgroup>
                                <optgroup label="自定义">
                                  <option value="custom">✏️ 手动输入其他模型代号...</option>
                                </optgroup>
                              </select>
                            ) : null}

                            {(availableAgentModels.length === 0 || !availableAgentModels.includes(agentModel) || agentModel === 'custom') && (
                              <input
                                type="text"
                                value={agentModel}
                                onChange={(e) => updateSettings({ agentModel: e.target.value })}
                                placeholder="输入助手模型代号 (如 gpt-4o 或 claude-3-5-sonnet-20241022)"
                                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-1.5 text-slate-100 font-mono text-[11px] focus:border-white focus:outline-none transition-colors"
                              />
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Agent API Connectivity Probe */}
                      <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-t border-white/10">
                        <button
                          type="button"
                          onClick={handleTestAgentConnection}
                          disabled={isTestingAgent}
                          className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-medium text-xs transition-colors shrink-0 flex items-center gap-1.5 disabled:opacity-50"
                        >
                          <Activity className={`w-3.5 h-3.5 ${isTestingAgent ? 'animate-spin text-white' : 'text-slate-400'}`} />
                          <span>{isTestingAgent ? '正在探测 Agent 服务...' : '测试 Agent 助手连通性'}</span>
                        </button>
                        {agentTestResult && (
                          <div
                            className={`text-[11px] px-2.5 py-1 rounded-md border font-mono truncate max-w-full ${
                              agentTestResult.ok
                                ? 'bg-white/10 border-white/20 text-white'
                                : 'bg-red-950/40 border-red-500/40 text-red-300'
                            }`}
                          >
                            <span>{agentTestResult.message}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </section>

                {/* ===================================================== */}
                {/* SECTION 3: VISION PROMPT & TEXT NODE PIPELINE          */}
                {/* ===================================================== */}
                <section className="rounded-xl border border-white/10 bg-white/[0.02] p-4 space-y-4">
                  {/* Section 3 Header */}
                  <div className="flex items-center justify-between pb-3 border-b border-white/10">
                    <div>
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-white" />
                        <h3 className="text-xs font-semibold text-white tracking-tight">视觉反推与文本节点模型</h3>
                        <span className="text-[10px] font-mono text-slate-500">VISION TEXT PROMPT ENGINE</span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        赋能图片节点连接至文本节点的多模态深度提示词反推与视觉语义特征提取
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        updateSettings({
                          textModelApiKey: agentApiKey || imageApiKey,
                          textModelBaseUrl: agentBaseUrl || imageBaseUrl,
                          textModelProtocol: agentProtocol,
                          textModel: agentModel || 'gpt-4o',
                        });
                        toast('已将助手模型凭据快速同步至文本节点', 'info');
                      }}
                      className="px-2.5 py-1 rounded-md bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/10 transition-all text-[11px] flex items-center gap-1.5"
                      title="一键拷贝助手模型凭据"
                    >
                      <RotateCcw className="w-3 h-3 text-slate-400" />
                      <span>同步助手凭据</span>
                    </button>
                  </div>

                  {/* 1. Protocol Switcher */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <label className="text-slate-300 font-medium">接口通信协议 (Protocol)</label>
                      <span className="font-mono text-[10px] text-slate-400">
                        {textModelProtocol === 'anthropic-claude' ? 'POST /v1/messages' : 'POST /v1/chat/completions'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          updateSettings({
                            textModelProtocol: 'openai-compatible',
                            textModelBaseUrl:
                              textModelBaseUrl.includes('anthropic.com')
                                ? 'https://api.openai.com/v1'
                                : textModelBaseUrl,
                            textModel: textModel.includes('claude') ? 'gpt-4o' : textModel,
                          })
                        }
                        className={`p-2.5 rounded-lg border text-left transition-all ${
                          textModelProtocol === 'openai-compatible'
                            ? 'bg-white/10 border-white text-white shadow-sm'
                            : 'bg-black/30 border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-xs text-white">OpenAI 兼容协议</span>
                          {textModelProtocol === 'openai-compatible' && (
                            <Check className="w-3.5 h-3.5 text-white" />
                          )}
                        </div>
                        <p className="text-[10px] text-slate-400 mt-1 leading-snug">
                          标准多模态 vision /chat/completions (GPT-4o, Qwen-VL, GLM-4V 等)
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          updateSettings({
                            textModelProtocol: 'anthropic-claude',
                            textModelBaseUrl:
                              textModelBaseUrl.includes('openai.com') || textModelBaseUrl.includes('deepseek')
                                ? 'https://api.anthropic.com/v1'
                                : textModelBaseUrl,
                            textModel:
                              textModel === 'gpt-4o' || textModel === 'deepseek-chat'
                                ? 'claude-3-5-sonnet-20241022'
                                : textModel,
                          })
                        }
                        className={`p-2.5 rounded-lg border text-left transition-all ${
                          textModelProtocol === 'anthropic-claude'
                            ? 'bg-white/10 border-white text-white shadow-sm'
                            : 'bg-black/30 border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-xs text-white">Anthropic Claude 原生</span>
                          {textModelProtocol === 'anthropic-claude' && (
                            <Check className="w-3.5 h-3.5 text-white" />
                          )}
                        </div>
                        <p className="text-[10px] text-slate-400 mt-1 leading-snug">
                          原生 /v1/messages 多模态看图规范 (Claude 3.5 Sonnet / Haiku)
                        </p>
                      </button>
                    </div>
                  </div>

                  {/* 2. Text Model API Key */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <label className="text-slate-300 font-medium">反推与文本 API Key / 鉴权令牌</label>
                      <span className="text-[10px] font-mono text-slate-500">
                        {textModelProtocol === 'anthropic-claude' ? 'x-api-key' : 'Authorization: Bearer'}
                      </span>
                    </div>
                    <div className="relative flex items-center">
                      <input
                        type={showTextKey ? 'text' : 'password'}
                        value={textModelApiKey}
                        onChange={(e) => updateSettings({ textModelApiKey: e.target.value })}
                        placeholder={
                          textModelProtocol === 'anthropic-claude'
                            ? 'sk-ant-api03-... (Anthropic 原生 Key)'
                            : 'sk-... (留空则使用内置离线语义反推模拟引擎)'
                        }
                        className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 pr-9 text-slate-100 font-mono text-xs focus:border-white focus:outline-none transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowTextKey(!showTextKey)}
                        aria-label={showTextKey ? '隐藏密钥' : '显示密钥'}
                        className="absolute right-2.5 text-slate-400 hover:text-white transition-colors"
                      >
                        {showTextKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  {/* 3. Base URL + Model ID Grid */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-slate-300 font-medium text-xs block">反推服务 Base URL</label>
                      <input
                        type="text"
                        value={textModelBaseUrl}
                        onChange={(e) => updateSettings({ textModelBaseUrl: e.target.value })}
                        placeholder={
                          textModelProtocol === 'anthropic-claude'
                            ? 'https://api.anthropic.com/v1'
                            : 'https://api.openai.com/v1'
                        }
                        className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-slate-100 font-mono text-xs focus:border-white focus:outline-none transition-colors"
                      />
                      <p className="text-[10px] font-mono text-slate-500 truncate">
                        端点:{' '}
                        <code className="text-slate-400">
                          {textModelProtocol === 'anthropic-claude' ? '/messages' : '/chat/completions'}
                        </code>
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-slate-300 font-medium text-xs block">模型代号 (Model ID)</label>
                        <button
                          type="button"
                          onClick={handleFetchTextModels}
                          disabled={isFetchingTextModels || !textModelApiKey}
                          className="px-2 py-0.5 rounded text-[11px] bg-white/10 hover:bg-white/20 text-white flex items-center gap-1 transition-colors disabled:opacity-40"
                          title="从当前 Key 与 URL 动态拉取服务商提供的模型列表 (CC Switch 模式)"
                        >
                          <RefreshCw className={`w-3 h-3 ${isFetchingTextModels ? 'animate-spin' : ''}`} />
                          <span>{isFetchingTextModels ? '拉取中...' : '拉取在线模型'}</span>
                        </button>
                      </div>

                      {textModelFetchMsg && (
                        <div className="text-[10px] text-slate-400 font-mono">
                          {textModelFetchMsg}
                        </div>
                      )}

                      <div className="space-y-1.5">
                        {availableTextModels.length > 0 ? (
                          <select
                            value={availableTextModels.includes(textModel) ? textModel : 'custom'}
                            onChange={(e) => {
                              if (e.target.value !== 'custom') {
                                updateSettings({ textModel: e.target.value });
                              }
                            }}
                            className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-slate-100 text-xs focus:border-white focus:outline-none transition-colors cursor-pointer"
                          >
                            <optgroup label="服务商在线模型 (从当前 KEY 动态拉取)">
                              {availableTextModels.map((m) => (
                                <option key={m} value={m}>{m}</option>
                              ))}
                            </optgroup>
                            <optgroup label="自定义">
                              <option value="custom">✏️ 手动输入其他视觉模型代号...</option>
                            </optgroup>
                          </select>
                        ) : null}

                        {(availableTextModels.length === 0 || !availableTextModels.includes(textModel) || textModel === 'custom') && (
                          <input
                            type="text"
                            value={textModel}
                            onChange={(e) => updateSettings({ textModel: e.target.value })}
                            placeholder="输入多模态视觉模型代号 (如 gpt-4o 或 qwen-vl-max)"
                            className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-1.5 text-slate-100 font-mono text-[11px] focus:border-white focus:outline-none transition-colors"
                          />
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Text API Connectivity Probe */}
                  <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-t border-white/10">
                    <button
                      type="button"
                      onClick={handleTestTextConnection}
                      disabled={isTestingText}
                      className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-medium text-xs transition-colors shrink-0 flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Activity className={`w-3.5 h-3.5 ${isTestingText ? 'animate-spin text-white' : 'text-slate-400'}`} />
                      <span>{isTestingText ? '正在探测反推服务...' : '测试文本/反推模型连通性'}</span>
                    </button>
                    {textTestResult && (
                      <div
                        className={`text-[11px] px-2.5 py-1 rounded-md border font-mono truncate max-w-full ${
                          textTestResult.ok
                            ? 'bg-white/10 border-white/20 text-white'
                            : 'bg-red-950/40 border-red-500/40 text-red-300'
                        }`}
                      >
                        <span>{textTestResult.message}</span>
                      </div>
                    )}
                  </div>
                </section>
              </div>
            )}

            {/* ========================================================= */}
            {/* TAB 3: GENERATION DEFAULTS                                */}
            {/* ========================================================= */}
            {activeTab === 'defaults' && (
              <div className="space-y-5">
                
                {/* Aspect Ratio */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <label className="text-white font-medium">默认生图画幅比例 (Aspect Ratio)</label>
                    <span className="text-[10px] text-slate-500">支持在节点上随时无损切换</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(['auto', '1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '21:9'] as AspectRatio[]).map((r) => (
                      <button
                        key={r}
                        onClick={() => updateSettings({ defaultRatio: r })}
                        className={`py-2 rounded-lg border text-center transition-all text-xs font-mono ${
                          defaultRatio === r
                            ? 'bg-white/15 border-white text-white font-medium'
                            : 'bg-white/[0.02] border-white/10 text-slate-400 hover:text-white hover:bg-white/[0.05]'
                        }`}
                      >
                        {r === 'auto' ? 'AUTO (自适应)' : r}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Quality */}
                <div className="space-y-2">
                  <label className="text-white font-medium text-xs block">默认渲染画质 (Render Quality)</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['low', 'standard', 'high'] as Quality[]).map((q) => (
                      <button
                        key={q}
                        onClick={() => updateSettings({ defaultQuality: q })}
                        className={`py-2 rounded-lg border text-center transition-all text-xs ${
                          defaultQuality === q
                            ? 'bg-white/15 border-white text-white font-medium'
                            : 'bg-white/[0.02] border-white/10 text-slate-400 hover:text-white hover:bg-white/[0.05]'
                        }`}
                      >
                        {q === 'low' && '低显存速览 (Low)'}
                        {q === 'standard' && '标准均衡 (Standard)'}
                        {q === 'high' && '高清精修 (High/HD)'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Global Fallback Model */}
                <div className="space-y-1.5 pt-2 border-t border-white/10">
                  <label className="text-white font-medium text-xs block">全局生图默认引擎模型</label>
                  <input
                    type="text"
                    value={defaultModel}
                    onChange={(e) => updateSettings({ defaultModel: e.target.value })}
                    placeholder="输入全局默认生图模型 (如 dall-e-3 或 gpt-image-2.6)"
                    className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-slate-100 font-mono text-xs focus:border-white focus:outline-none"
                  />
                </div>
              </div>
            )}

            {/* ========================================================= */}
            {/* TAB 4: STORAGE & NATIVE BACKEND SUITE                     */}
            {/* ========================================================= */}
            {activeTab === 'system' && (
              <div className="space-y-5">
                {/* 1. Physical Output Directory */}
                <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Folder className="w-4 h-4 text-white" />
                      <h3 className="text-xs font-semibold text-white">本地物理磁盘输出目录</h3>
                      <span className="text-[10px] font-mono text-emerald-400">NATIVE DISK STORAGE</span>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await DesktopAdapter.openOutputFolder(saveDirectory);
                        toast(res.message, res.success ? 'success' : 'info');
                      }}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-white text-[11px] font-medium transition-colors border border-white/10"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>在资源管理器中打开</span>
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    画布生成、重绘与放大的图片自动物理落盘至此目录，点击【在文件夹中显示】真实调用 explorer.exe /select 定位。
                  </p>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={saveDirectory}
                      onChange={(e) => updateSettings({ saveDirectory: e.target.value })}
                      placeholder="D:\image agent\outputs"
                      className="flex-1 bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-slate-100 font-mono text-xs focus:border-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        await NativeBackendBridge.setOutputDir(saveDirectory);
                        toast('已更新本地落盘物理目录', 'success');
                      }}
                      className="px-3 py-2 rounded-lg bg-white text-black hover:bg-neutral-200 text-xs font-semibold transition-colors shrink-0"
                    >
                      应用目录
                    </button>
                  </div>
                </div>

                {/* 2. SQLite Database Status */}
                <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Database className="w-4 h-4 text-white" />
                      <h3 className="text-xs font-semibold text-white">本地单文件 SQLite 数据库</h3>
                      <span className="text-[10px] font-mono text-slate-400">
                        {nativeInfo?.database?.engine || 'node:sqlite'}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={isBackingUp}
                      onClick={async () => {
                        setIsBackingUp(true);
                        const res = await NativeBackendBridge.createSqliteBackup();
                        setIsBackingUp(false);
                        if (res.success) {
                          toast(`已成功创建物理快照备份 (${(res.size / 1024).toFixed(1)} KB)`, 'success');
                        } else {
                          toast('创建备份失败', 'error');
                        }
                      }}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-white text-[11px] font-medium transition-colors border border-white/10 disabled:opacity-50"
                    >
                      <HardDrive className="w-3 h-3" />
                      <span>{isBackingUp ? '正在导出...' : '创建备份快照'}</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2 py-1">
                    <div className="p-2 rounded-lg bg-black/40 border border-white/5">
                      <div className="text-[10px] text-slate-500 font-mono">物理文件位置</div>
                      <div className="text-xs font-mono text-slate-200 truncate mt-0.5" title={nativeInfo?.database?.filePath}>
                        {nativeInfo?.database?.filePath || 'data/workspace.sqlite'}
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-black/40 border border-white/5">
                      <div className="text-[10px] text-slate-500 font-mono">数据库大小</div>
                      <div className="text-xs font-mono text-emerald-400 font-semibold mt-0.5">
                        {nativeInfo?.database?.fileSizeBytes
                          ? `${(nativeInfo.database.fileSizeBytes / 1024).toFixed(1)} KB`
                          : '动态自愈中'}
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-black/40 border border-white/5">
                      <div className="text-[10px] text-slate-500 font-mono">同步工程 / 节点数</div>
                      <div className="text-xs font-mono text-white mt-0.5">
                        {nativeInfo?.database?.projectsCount ?? 1} 个工程 · {nativeInfo?.database?.nodesCount ?? 0} 节点
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    画布操作自动热备写入本地独立单文件 SQLite，彻底消除清理浏览器缓存导致工程丢失的顾虑。
                  </p>
                </div>

                {/* 3. MCP & Collab Gateway Status */}
                <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 space-y-2">
                  <div className="flex items-center gap-2">
                    <Server className="w-4 h-4 text-white" />
                    <h3 className="text-xs font-semibold text-white">原生 MCP stdio 与实时协同网关</h3>
                    <span className="text-[10px] font-mono text-emerald-400">ONLINE</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div className="p-2 rounded-lg bg-black/40 border border-white/5 flex items-center justify-between">
                      <div>
                        <div className="text-xs font-medium text-slate-200">标准 MCP stdio 子进程通道</div>
                        <div className="text-[10px] text-slate-500">支持腾讯 WorkBuddy 与本地工具</div>
                      </div>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                        {nativeInfo?.mcpProcesses?.length ? `${nativeInfo.mcpProcesses.length} 个运行中` : '进程宿主就绪'}
                      </span>
                    </div>

                    <div className="p-2 rounded-lg bg-black/40 border border-white/5 flex items-center justify-between">
                      <div>
                        <div className="text-xs font-medium text-slate-200">WebSocket 实时协同服务</div>
                        <div className="text-[10px] text-slate-500">多窗口/多端同屏光标与节点广播</div>
                      </div>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                        信令监听开启
                      </span>
                    </div>
                  </div>
                </div>

                {/* 4. Hotkeys */}
                <div className="space-y-1.5 pt-1">
                  <label className="text-white font-medium text-xs block">Agent 灵感助手快捷唤起组合键</label>
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-1.5 rounded-lg bg-black/60 font-mono text-white border border-white/10 text-xs">
                      {sidecarShortcut || 'Control+j'}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      默认快捷键 Ctrl + J (可在全局画布任意处随时收折侧边栏)
                    </span>
                  </div>
                </div>

                <div className="pt-4 border-t border-white/10 flex items-center justify-between">
                  <div>
                    <span className="text-white font-medium text-xs block">恢复所有出厂默认设置</span>
                    <span className="text-[11px] text-slate-500">
                      将画布外观、壁纸与生图配置一键重置为初始状态
                    </span>
                  </div>
                  <button
                    onClick={() => {
                      resetSettings();
                      toast('已成功恢复系统出厂配置', 'info');
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/10 text-xs transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>恢复默认</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Window Footer */}
        <div className="px-5 py-3 border-t border-white/10 bg-white/[0.02] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 text-[11px] text-slate-500 font-mono">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            <span>CONFIG AUTO-SYNCED & SAVED</span>
          </div>

          <button
            onClick={() => {
              setSettingsOpen(false);
              toast('系统偏好设置已保存', 'success');
            }}
            className="px-5 py-1.5 rounded-lg bg-white hover:bg-neutral-200 text-black font-semibold text-xs transition-all active:scale-95 shadow-sm"
          >
            完成
          </button>
        </div>
      </div>
    </div>
  );
};
