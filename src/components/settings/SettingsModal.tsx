import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Palette,
  KeyRound,
  Folder,
  FolderOpen,
  Upload,
  Check,
  RotateCcw,
  RefreshCw,
  SlidersHorizontal,
  Cpu,
  Server,
  Activity,
  HardDrive,
  Magnet,
  Route,
  Database,
  ExternalLink,
  Laptop,
  Cloud,
  Terminal,
  DownloadCloud,
} from 'lucide-react';
import { useSettingsStore } from '../../store/settingsStore';
import { useCanvasStore } from '../../store/canvasStore';
import { WALLPAPER_PRESETS } from '../../assets/presets';
import { useToast } from '../common/Toast';
import { DesktopAdapter } from '../../services/desktopAdapter';
import { NativeBackendBridge, NativeHealthInfo } from '../../services/nativeBackendBridge';
import { ModelManagement } from './ModelManagement';
import { ShortcutSettings } from './ShortcutSettings';
import { ThemeToggleButton } from '../common/ThemeToggleButton';
import { WallpaperField } from '../common/WallpaperField';
import { WallpaperCropModal } from '../common/WallpaperCropModal';
import { checkForUpdates, UpdateCheckResult } from '../../services/updateChecker';
import { APP_VERSION } from '../../services/appVersion';

const formatStorageSize = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
};

export const SettingsModal: React.FC = () => {
  const isSettingsOpen = useSettingsStore((s) => s.isSettingsOpen);
  const setSettingsOpen = useSettingsStore((s) => s.setSettingsOpen);

  // Appearance settings
  const themeMode = useSettingsStore((s) => s.themeMode || 'dark');
  const wallpaperPreset = useSettingsStore((s) => s.wallpaperPreset);
  const wallpaperUrl = useSettingsStore((s) => s.wallpaperUrl);
  const backgroundBlur = useSettingsStore((s) => s.backgroundBlur ?? 0);
  const canvasEdgeType = useSettingsStore((s) => s.canvasEdgeType || 'smoothstep');
  const canvasEdgeAnimated = useSettingsStore((s) => s.canvasEdgeAnimated ?? true);
  const smartGuidesEnabled = useSettingsStore((s) => s.smartGuidesEnabled ?? true);
  const snapThreshold = useSettingsStore((s) => s.snapThreshold ?? 8);

  const setEdgeType = useCanvasStore((s) => s.setEdgeType);
  const setEdgeAnimated = useCanvasStore((s) => s.setEdgeAnimated);

  const [isTestingLocal, setIsTestingLocal] = useState(false);
  const [nativeInfo, setNativeInfo] = useState<NativeHealthInfo | null>(null);
  const isPublicWebMode = !nativeInfo;
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [isReclaiming, setIsReclaiming] = useState(false);
  const [isChoosingOutputDirectory, setIsChoosingOutputDirectory] = useState(false);
  const [wallpaperCropSource, setWallpaperCropSource] = useState<string | null>(null);
  const [dialogOffset, setDialogOffset] = useState({ x: 0, y: 0 });
  const [isDraggingDialog, setIsDraggingDialog] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const dialogDragRef = useRef({ startX: 0, startY: 0, baseX: 0, baseY: 0 });

  useEffect(() => {
    if (isSettingsOpen) setDialogOffset({ x: 0, y: 0 });
  }, [isSettingsOpen]);

  useEffect(() => {
    if (!isDraggingDialog) return;
    const handleMouseMove = (event: MouseEvent) => {
      const dialogEl = dialogRef.current;
      const dx = event.clientX - dialogDragRef.current.startX;
      const dy = event.clientY - dialogDragRef.current.startY;
      let nextX = dialogDragRef.current.baseX + dx;
      let nextY = dialogDragRef.current.baseY + dy;
      if (dialogEl && typeof window !== 'undefined') {
        const maxX = Math.max(24, (window.innerWidth - dialogEl.offsetWidth) / 2 + dialogEl.offsetWidth * 0.45);
        const maxY = Math.max(24, (window.innerHeight - dialogEl.offsetHeight) / 2 + dialogEl.offsetHeight * 0.35);
        nextX = Math.max(-maxX, Math.min(maxX, nextX));
        nextY = Math.max(-maxY, Math.min(maxY, nextY));
      }
      setDialogOffset({ x: nextX, y: nextY });
    };
    const handleMouseUp = () => setIsDraggingDialog(false);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDraggingDialog]);

  const handleDialogHeaderMouseDown = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest('button, input, textarea, select, a')) return;
    event.preventDefault();
    dialogDragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      baseX: dialogOffset.x,
      baseY: dialogOffset.y,
    };
    setIsDraggingDialog(true);
  };

  useEffect(() => {
    if (isSettingsOpen) {
      NativeBackendBridge.checkHealth().then((res) => {
        if (res.available && res.info) {
          setNativeInfo(res.info);
        }
      });
    }
  }, [isSettingsOpen]);

  const engineMode = useSettingsStore((s) => s.engineMode || 'cloud');
  const localEngineType = useSettingsStore((s) => s.localEngineType || 'comfyui');
  const localEndpoint = useSettingsStore((s) => s.localEndpoint || 'http://127.0.0.1:8188');
  const testLocalConnection = useSettingsStore((s) => s.testLocalConnection);
  const comfyuiCheckpoint = useSettingsStore((s) => s.comfyuiCheckpoint || 'v1-5-pruned-emaonly.safetensors');
  const comfyuiSteps = useSettingsStore((s) => s.comfyuiSteps || 20);
  const comfyuiCfg = useSettingsStore((s) => s.comfyuiCfg || 7.0);

  const agentExecutionMode = useSettingsStore((s) => s.agentExecutionMode || 'direct-api');
  const desktopAgentType = useSettingsStore((s) => s.desktopAgentType || 'codebuddy-cli');
  const desktopAgentBridgeType = useSettingsStore((s) => s.desktopAgentBridgeType || 'cli-pipe');
  const desktopAgentEndpoint = useSettingsStore((s) => s.desktopAgentEndpoint || 'http://127.0.0.1:11434');
  const desktopAgentCliCommand = useSettingsStore((s) => s.desktopAgentCliCommand || 'codebuddy');
  const testDesktopAgentConnection = useSettingsStore((s) => s.testDesktopAgentConnection);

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

  const saveDirectory = useSettingsStore((s) => s.saveDirectory);
  const updateManifestUrl = useSettingsStore((s) => s.updateManifestUrl || '');
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [updateCheckResult, setUpdateCheckResult] = useState<UpdateCheckResult | null>(null);
  const [updateCheckError, setUpdateCheckError] = useState('');
  const configuredUpdateManifestUrl = updateManifestUrl || (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env?.VITE_UPDATE_MANIFEST_URL || '';

  const handleCheckForUpdates = async () => {
    setIsCheckingUpdate(true);
    setUpdateCheckError('');
    try {
      const result = await checkForUpdates(APP_VERSION, configuredUpdateManifestUrl);
      setUpdateCheckResult(result);
    } catch (error) {
      setUpdateCheckError(error instanceof Error ? error.message : String(error));
    } finally {
      setIsCheckingUpdate(false);
    }
  };

  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const resetSettings = useSettingsStore((s) => s.resetSettings);
  const activeTab = useSettingsStore((s) => s.settingsTab);
  const setActiveTab = useSettingsStore((s) => s.setSettingsTab);
  const { toast } = useToast();

  if (!isSettingsOpen) return null;

  const handleCustomWallpaperUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 120 * 1024 * 1024) {
      toast('视频文件较大 (大于120MB)，建议适度压缩以保持顺畅', 'info');
    }

    const isVideo = file.type.startsWith('video/') || /\.(mp4|webm|mov|ogg)$/i.test(file.name);
    const reader = new FileReader();
    reader.onerror = () => toast('读取壁纸文件失败，请重新选择图片或视频', 'error');
    reader.onload = (ev) => {
      const url = ev.target?.result as string;
      if (!url) {
        toast('读取壁纸文件失败，请重新选择图片或视频', 'error');
        return;
      }
      if (!isVideo) {
        setWallpaperCropSource(url);
        return;
      }
      void updateSettings({ wallpaperUrl: url, wallpaperPreset: 'custom-video', wallpaperType: 'video', videoMuted: true });
      toast('动态视频壁纸已成功应用', 'success');
    };
    reader.readAsDataURL(file);
  };

  const handleWallpaperCropConfirm = (croppedImageUrl: string) => {
    void updateSettings({ wallpaperUrl: croppedImageUrl, wallpaperPreset: 'custom-upload', wallpaperType: 'image', videoMuted: true });
    setWallpaperCropSource(null);
    toast('已应用裁切后的自定义壁纸', 'success');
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

  return (
    <div className="fixed inset-0 z-50 studio-modal-scrim flex items-center justify-center p-4 select-none motion-safe:animate-fade-in motion-reduce:animate-none font-sans">
      {/* Modal Dialog Window */}
      <div ref={dialogRef} role="dialog" aria-label="系统设置" aria-modal="true" style={{ transform: `translate3d(${dialogOffset.x}px, ${dialogOffset.y}px, 0)` }} className="w-full max-w-3xl h-[620px] max-h-[88vh] rounded-[var(--r3)] bg-[var(--color-paper-2)] border border-[var(--color-rule)] flex flex-col overflow-hidden text-xs text-[var(--color-ink-2)]">

        {/* Window Header */}
        <div onMouseDown={handleDialogHeaderMouseDown} data-testid="settings-modal-drag-handle" className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 bg-white/[0.02] shrink-0 cursor-grab active:cursor-grabbing">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-white/10 text-white border border-white/15">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold tracking-tight text-white">系统环境与服务首选项</h2>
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
          <nav className="w-48 border-r border-white/10 p-2.5 space-y-1 bg-[var(--color-paper-3)]/70 shrink-0">
            <button
              onClick={() => setActiveTab('appearance')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left text-xs font-medium transition-colors ${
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
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-left text-xs font-medium transition-colors ${
                activeTab === 'api'
                  ? 'bg-white/10 text-white border-l-2 border-white shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-white/5 border-l-2 border-transparent'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <KeyRound className="w-3.5 h-3.5 text-slate-300" />
                <span>模型管理</span>
              </div>
            </button>



            <button
              onClick={() => setActiveTab('system')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left text-xs font-medium transition-colors ${
                activeTab === 'system'
                  ? 'bg-white/10 text-white border-l-2 border-white shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-white/5 border-l-2 border-transparent'
              }`}
            >
              <Folder className="w-3.5 h-3.5 text-slate-300" />
              <span>存储与热键</span>
            </button>
            <button
              onClick={() => setActiveTab('updates')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left text-xs font-medium transition-colors ${
                activeTab === 'updates'
                  ? 'bg-white/10 text-white border-l-2 border-white shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-white/5 border-l-2 border-transparent'
              }`}
            >
              <DownloadCloud className="w-3.5 h-3.5 text-slate-300" />
              <span>版本与更新</span>
            </button>
          </nav>

          {/* Right Main Content Area */}
          <div className="min-w-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">

            {activeTab === 'updates' && (
              <section className="space-y-5">
                <div className="rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper-2)] p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--color-ink)]">应用版本</h3>
                      <p className="mt-1 text-xs text-[var(--color-muted)]">当前版本 <span className="font-mono text-[var(--color-ink-2)]">v{APP_VERSION}</span></p>
                    </div>
                    <button type="button" onClick={() => void handleCheckForUpdates()} disabled={isCheckingUpdate} aria-busy={isCheckingUpdate} className="studio-primary-action inline-flex min-h-9 items-center gap-2 rounded-md border px-3 text-xs disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]">
                      <RefreshCw className={`h-3.5 w-3.5 ${isCheckingUpdate ? 'animate-spin' : ''}`} />
                      {isCheckingUpdate ? '正在检查…' : '检查更新'}
                    </button>
                  </div>
                  <label className="mt-5 block space-y-1.5">
                    <span className="text-xs font-medium text-[var(--color-ink-2)]">HTTPS 更新清单地址</span>
                    <input value={updateManifestUrl} onChange={(event) => { void updateSettings({ updateManifestUrl: event.target.value }); setUpdateCheckResult(null); setUpdateCheckError(''); }} placeholder="https://updates.example.com/stable/latest.json" className="w-full rounded-md border border-[var(--color-rule-2)] bg-[var(--color-paper-3)] px-3 py-2 font-mono text-xs text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]" />
                  </label>
                  <p className="mt-2 text-[11px] leading-relaxed text-[var(--color-muted)]">清单只用于检查版本并取得下载地址；安装包由你确认后在浏览器中下载并手动运行，不会静默覆盖用户数据。</p>
                  {configuredUpdateManifestUrl ? <p className="mt-2 break-all text-[10px] text-[var(--color-muted)]">当前检查源：{configuredUpdateManifestUrl}</p> : <p className="mt-2 text-[11px] text-[var(--color-muted)]">尚未配置发布清单。项目发布者需提供 HTTPS JSON 地址；个人部署也可以在此填写自己的发布清单。</p>}
                  {updateCheckError && <p role="alert" className="mt-3 rounded-md border border-[var(--color-bad)] bg-[var(--color-bad-soft)] px-3 py-2 text-xs text-[var(--color-bad)]">{updateCheckError}</p>}
                  {updateCheckResult?.status === 'unconfigured' && <p role="status" className="mt-3 rounded-md border border-[var(--color-rule)] bg-[var(--color-paper-3)] px-3 py-2 text-xs text-[var(--color-ink-2)]">{updateCheckResult.message}</p>}
                  {updateCheckResult?.status === 'current' && <p role="status" className="mt-3 rounded-md border border-[var(--color-ok)] bg-[var(--color-ok-soft)] px-3 py-2 text-xs text-[var(--color-ok)]">当前已是清单中的最新版本 v{updateCheckResult.latestVersion}。</p>}
                  {updateCheckResult?.status === 'available' && <div role="status" className="mt-3 rounded-md border border-[var(--color-cool)] bg-[var(--color-cool-soft)] p-3 text-xs text-[var(--color-ink)]"><p className="font-semibold">发现新版本 v{updateCheckResult.latestVersion}</p>{updateCheckResult.manifest.releaseNotes && <p className="mt-1 whitespace-pre-wrap text-[var(--color-ink-2)]">{updateCheckResult.manifest.releaseNotes}</p>}<button type="button" onClick={() => void DesktopAdapter.openExternal(updateCheckResult.manifest.downloadUrl)} className="studio-primary-action mt-3 inline-flex min-h-9 items-center gap-2 rounded-md border px-3 focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"><DownloadCloud className="h-3.5 w-3.5" />打开安装包下载</button></div>}
                </div>

              </section>
            )}

            {/* ========================================================= */}
            {/* TAB 1: APPEARANCE                                         */}
            {/* ========================================================= */}
            {activeTab === 'appearance' && (
              <div className="space-y-6">

                <section className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper-2)] px-4 py-3">
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--color-ink)]">工作台主题</h3>
                      <p className="mt-1 text-[11px] text-[var(--color-muted)]">浅色与深色各自使用匹配的表面和对比度。</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-[var(--color-muted)]">{themeMode === 'dark' ? '深色' : '浅色'}模式</span>
                      <ThemeToggleButton />
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-end justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-semibold text-[var(--color-ink)]">动效壁纸</h3>
                        <p className="mt-1 text-[11px] text-[var(--color-muted)]">低对比、缓慢运作；画布内容始终优先。</p>
                      </div>
                      <span className="rounded border border-[var(--color-rule)] px-2 py-1 text-[10px] text-[var(--color-muted)]">CSS 动效 · 无外部图片</span>
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      {WALLPAPER_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          aria-pressed={wallpaperPreset === preset.id}
                          onClick={() => void updateSettings({ wallpaperUrl: '', wallpaperPreset: preset.id, wallpaperType: 'image', overlayOpacity: 0, backgroundBlur: 0 })}
                          className={"group relative flex min-w-0 flex-col overflow-hidden rounded-lg border text-left transition-colors focus-visible:outline-2 focus-visible:outline-[var(--color-focus)] " + (wallpaperPreset === preset.id ? 'border-[var(--color-ink-2)] ring-1 ring-[var(--color-ink-2)]' : 'border-[var(--color-rule)] hover:border-[var(--color-rule-2)]')}
                        >
                          <div className="relative h-24 w-full overflow-hidden bg-[var(--color-paper)]">
                            <WallpaperField presetId={preset.id} />
                            <span className="absolute bottom-2 left-2 rounded border border-[var(--color-rule)] bg-[var(--color-paper-2)]/90 px-1.5 py-0.5 font-mono text-[10px] text-[var(--color-muted)]">{preset.pattern}</span>
                            {wallpaperPreset === preset.id && <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded border border-[var(--color-rule)] bg-[var(--color-paper-2)] text-[var(--color-ink)]"><Check className="h-3 w-3" /></span>}
                          </div>
                          <div className="border-t border-[var(--color-rule)] bg-[var(--color-paper-2)] px-3 py-2.5">
                            <span className="block text-xs font-medium text-[var(--color-ink)]">{preset.name}</span>
                            <span className="mt-1 block text-[10px] text-[var(--color-muted)]">{preset.description}</span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-4 border-t border-[var(--color-rule)] pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[var(--color-ink-2)]">自定义动态背景</p>
                        <p className="mt-1 text-[10px] text-[var(--color-muted)]">图片上传后可先裁切再应用；视频支持 MP4 / WebM / MOV / OGG。</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--color-rule)] px-2.5 py-1.5 text-[11px] text-[var(--color-ink-2)] hover:bg-[var(--color-paper-3)] focus-within:outline focus-within:outline-2 focus-within:outline-[var(--color-focus)]">
                          <Upload className="h-3.5 w-3.5" />选择文件
                          <input type="file" accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,video/quicktime,video/ogg" onChange={handleCustomWallpaperUpload} className="sr-only" />
                        </label>
                        {wallpaperPreset === 'custom-upload' && wallpaperUrl ? (
                          <button type="button" onClick={() => setWallpaperCropSource(wallpaperUrl)} className="rounded-md border border-[var(--color-rule)] px-2.5 py-1.5 text-[11px] text-[var(--color-ink-2)] hover:bg-[var(--color-paper-3)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]">重新裁切</button>
                        ) : null}
                        {wallpaperPreset === 'custom-upload' || wallpaperPreset === 'custom-video' ? (
                          <button type="button" onClick={() => void updateSettings({ wallpaperUrl: '', wallpaperPreset: 'dot-grid', wallpaperType: 'image', backgroundBlur: 0, overlayOpacity: 0 })} className="rounded-md px-2 py-1.5 text-[11px] text-[var(--color-muted)] hover:text-[var(--color-ink)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]">恢复点阵</button>
                        ) : null}
                      </div>
                    </div>

                    {(wallpaperPreset === 'custom-upload' || wallpaperPreset === 'custom-video') ? (
                      <div className="grid gap-3">
                        <label className="rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper-3)] px-3 py-2.5">
                        <span className="flex items-center justify-between gap-3 text-[11px] font-medium text-[var(--color-ink-2)]"><span>背景模糊度</span><output className="font-mono text-[var(--color-ink)]">{backgroundBlur}px</output></span>
                        <input aria-label="背景模糊度" type="range" min="0" max="40" step="1" value={backgroundBlur} onChange={(event) => void updateSettings({ backgroundBlur: Number(event.target.value) })} className="mt-2 w-full accent-[var(--color-ink)]" />
                        <span className="mt-1 block text-[10px] text-[var(--color-muted)]">让自定义图片或视频更柔和，范围 0–40px。</span>
                      </label>
                      </div>
                    ) : (
                      <p className="rounded-lg border border-dashed border-[var(--color-rule)] px-3 py-2.5 text-[10px] text-[var(--color-muted)]">选择自定义图片后会先进入裁切，按窗口比例取景；应用后仍可随时点「重新裁切」调整。</p>
                    )}
                  </div>
                </section>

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
                        className={`p-2.5 rounded-lg border text-left transition-colors text-xs ${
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
              <ModelManagement
                imageRuntime={(
                <section className="rounded-xl border border-white/10 bg-white/[0.02] p-4 space-y-4">

                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                    <h3 className="text-xs font-semibold text-[var(--color-ink)]">生图运行方式</h3>
                    <div className="flex items-center p-0.5 rounded-lg bg-black/60 border border-white/10 text-[11px]">
                      <button
                        type="button"
                        onClick={() => updateSettings({ engineMode: 'cloud' })}
                        className={`px-2.5 py-1 rounded-md transition-colors flex items-center gap-1.5 ${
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
                        className={`px-2.5 py-1 rounded-md transition-colors flex items-center gap-1.5 ${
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

                  {engineMode === 'local' && (
                    <div className="space-y-3.5 bg-black/30 p-3 rounded-lg border border-white/5">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => updateSettings({ localEngineType: 'comfyui', localEndpoint: 'http://127.0.0.1:8188' })}
                          className={`p-2.5 rounded-lg border text-left transition-colors ${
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
                          className={`p-2.5 rounded-lg border text-left transition-colors ${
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
                            className={`px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-medium text-xs transition-colors shrink-0 flex items-center gap-1.5 ${isTestingLocal ? 'sweep-button' : ''}`}
                          >
                            <Activity className={`w-3.5 h-3.5 ${isTestingLocal ? 'text-white' : 'text-slate-400'}`} />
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
                )}
                agentRuntime={(
                <section className="rounded-xl border border-white/10 bg-white/[0.02] p-4 space-y-4">

                  <h3 className="border-b border-white/10 pb-3 text-xs font-semibold text-[var(--color-ink)]">Agent 运行方式</h3>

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
                        className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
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
                        disabled={isPublicWebMode}
                        title={isPublicWebMode ? '公网 Web 无法访问本机 CLI；请使用桌面版或本机开发服务' : undefined}
                        className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                          agentExecutionMode === 'desktop-agent'
                            ? 'bg-white text-black shadow-sm'
                            : 'text-neutral-400 hover:text-white'
                        }`}
                      >
                        <Laptop className="w-3.5 h-3.5" />
                        <span>模式 B：本机 CLI / Agent 账号托管</span>
                      </button>
                    </div>
                    {isPublicWebMode && <p role="note" className="px-1 text-[10px] leading-relaxed text-slate-400">公网 Web 运行在浏览器沙箱中，无法访问本机 CLI、进程或 127.0.0.1 服务。要使用本机账号，请打开桌面版，或在本机运行 Web 开发服务。</p>}
                  </div>

                  {agentExecutionMode === 'desktop-agent' && (
                    <div className="space-y-4 pt-1 animate-in fade-in-0 duration-150">
                      {/* Host Agent Preset Selection */}
                      <div className="space-y-1.5">
                        <label className="text-slate-300 font-medium text-xs block">选择本机对话服务</label>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {[
                            { id: 'codebuddy-cli', name: '腾讯 CodeBuddy CLI', desc: '中国站账号 · 本机 CLI' },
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
                                    desktopAgentBridgeType: item.id === 'codebuddy-cli' ? 'cli-pipe' : item.id === 'custom-local' ? 'http-proxy' : 'acp-stdio',
                                    desktopAgentEndpoint: item.id === 'workbuddy' ? 'http://127.0.0.1:18488' : 'http://127.0.0.1:11434',
                                    desktopAgentCliCommand:
                                      item.id === 'codebuddy-cli'
                                        ? 'codebuddy'
                                        : item.id === 'claude-cli'
                                        ? 'acp-claude-code'
                                        : item.id === 'codex-cli'
                                        ? 'codex-acp'
                                        : desktopAgentCliCommand,
                                  });
                                }}
                                className={`p-2.5 rounded-lg border text-left transition-colors ${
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
                      {desktopAgentType === 'codebuddy-cli' ? null : (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <label className="text-slate-300 font-medium text-xs block">本地连接方式</label>
                            <span className="text-[10px] font-mono text-slate-400">按所选服务能力配置</span>
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                            {desktopAgentType !== 'custom-local' && <button type="button" onClick={() => updateSettings({ desktopAgentBridgeType: 'acp-stdio', desktopAgentCliCommand: desktopAgentType === 'claude-cli' ? 'acp-claude-code' : 'codex-acp' })} className={`py-2 px-2.5 rounded-lg text-xs font-medium border text-center ${desktopAgentBridgeType === 'acp-stdio' ? 'bg-white text-black' : 'bg-black/30 text-slate-400 border-white/10'}`}>ACP 适配器</button>}
                            <button type="button" onClick={() => updateSettings({ desktopAgentBridgeType: 'cli-pipe', desktopAgentCliCommand: desktopAgentType === 'codex-cli' ? 'codex exec' : desktopAgentType === 'claude-cli' ? 'claude' : desktopAgentCliCommand })} className={`py-2 px-2.5 rounded-lg text-xs font-medium border text-center ${desktopAgentBridgeType === 'cli-pipe' ? 'bg-white text-black' : 'bg-black/30 text-slate-400 border-white/10'}`}>本机 CLI</button>
                            {desktopAgentType === 'custom-local' && <button type="button" onClick={() => updateSettings({ desktopAgentBridgeType: 'http-proxy' })} className={`py-2 px-2.5 rounded-lg text-xs font-medium border text-center ${desktopAgentBridgeType === 'http-proxy' ? 'bg-white text-black' : 'bg-black/30 text-slate-400 border-white/10'}`}>兼容 HTTP</button>}
                          </div>
                        </div>
                      )}

                      {/* Bridge Configuration Input */}
                      {desktopAgentType === 'codebuddy-cli' ? null : desktopAgentBridgeType === 'http-proxy' ? (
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
                                ACP adapters: acp-claude-code / codex-acp (CodeBuddy uses its CLI)
                              </span>
                            )}
                          </div>
                          <input
                            type="text"
                            value={desktopAgentCliCommand}
                            onChange={(e) => updateSettings({ desktopAgentCliCommand: e.target.value })}
                            placeholder={desktopAgentBridgeType === 'acp-stdio' ? 'ACP adapter command' : 'CLI command or executable path'}
                            className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-1.5 text-slate-100 font-mono text-xs focus:border-white focus:outline-none transition-colors"
                          />
                        </div>
                      )}

                      {desktopAgentBridgeType === 'http-proxy' && desktopAgentType === 'workbuddy' && (
                        <div className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-[11px] leading-relaxed text-amber-100">
                          WorkBuddy 的 <span className="font-mono">127.0.0.1:18488</span> 仅提供桌面端健康探测，不是聊天 API。请改选 CodeBuddy CLI，或配置真正提供 <span className="font-mono">/v1/chat/completions</span> 的自定义服务。
                        </div>
                      )}

                      {/* Connectivity Probe */}
                      <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-t border-white/10">
                        <button
                          type="button"
                          onClick={handleTestDesktopAgent}
                          disabled={isTestingDesktopAgent || isPublicWebMode}
                          title={isPublicWebMode ? '公网 Web 无法连接本机 Agent/CLI' : undefined}
                          className={`px-3 py-1.5 rounded-lg bg-white text-black font-semibold text-xs hover:bg-neutral-200 transition-colors shrink-0 flex items-center gap-1.5 disabled:opacity-50 ${isTestingDesktopAgent ? 'sweep-button' : ''}`}
                        >
                          <Activity className="w-3.5 h-3.5" />
                          <span>{isTestingDesktopAgent ? '探测中...' : isPublicWebMode ? '公网 Web 不支持本机 Agent' : desktopAgentType === 'codebuddy-cli' ? '检查 CodeBuddy CLI' : '探测本地 Agent 状态'}</span>
                        </button>

                        {desktopAgentTestResult && (
                          <div className="flex items-center gap-2 text-xs">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                desktopAgentTestResult.ok ? 'bg-emerald-400 motion-safe:animate-pulse motion-reduce:animate-none' : 'bg-rose-400'
                              }`}
                            />
                            <span className="text-slate-300 text-[11px] font-mono">{desktopAgentTestResult.message}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </section>
                )}
              />
            )}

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
                    画布生成、重绘与放大的图片会保存到此目录；可选择文件夹更改位置，或在资源管理器中打开。
                  </p>
                  <div className="flex items-center gap-2">
                    <div
                      aria-label="图片输出目录"
                      title={saveDirectory}
                      className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-slate-100 break-all"
                    >
                      {saveDirectory || '尚未设置输出目录'}
                    </div>
                    <button
                      type="button"
                      disabled={!nativeInfo || isChoosingOutputDirectory}
                      aria-busy={isChoosingOutputDirectory}
                      onClick={async () => {
                        setIsChoosingOutputDirectory(true);
                        try {
                          const result = await NativeBackendBridge.chooseOutputDirectory(saveDirectory);
                          if (result.success && result.outputDir) {
                            await updateSettings({ saveDirectory: result.outputDir });
                            setNativeInfo((current) => current ? { ...current, outputDir: result.outputDir! } : current);
                            toast('图片输出目录已更改', 'success');
                          } else if (!result.canceled) {
                            toast(result.message || '无法选择输出文件夹', 'error');
                          }
                        } finally {
                          setIsChoosingOutputDirectory(false);
                        }
                      }}
                      className="flex shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-white text-xs font-semibold text-black px-3 py-2 transition-colors hover:bg-neutral-200 focus-visible:outline-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      {isChoosingOutputDirectory ? '正在选择…' : '选择文件夹'}
                    </button>
                  </div>
                  {!nativeInfo && (
                    <p className="text-[11px] text-slate-500">文件夹选择和物理落盘仅在桌面端本地服务可用时启用。</p>
                  )}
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
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isReclaiming || !nativeInfo}
                        onClick={async () => {
                          setIsReclaiming(true);
                          const res = await NativeBackendBridge.reclaimSqliteSpace(true);
                          setIsReclaiming(false);
                          toast(
                            res.message || (res.success ? '数据库空间回收完成' : '数据库空间回收失败'),
                            res.success ? (res.reclaimedBytes > 0 ? 'success' : 'info') : 'error',
                          );
                          const health = await NativeBackendBridge.checkHealth();
                          if (health.available && health.info) setNativeInfo(health.info);
                        }}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-white text-[11px] font-medium transition-colors border border-white/10 disabled:opacity-45"
                      >
                        <RefreshCw className={`w-3 h-3 ${isReclaiming ? 'animate-spin' : ''}`} />
                        <span>{isReclaiming ? '回收中...' : '回收磁盘空间'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBackingUp}
                        onClick={async () => {
                          setIsBackingUp(true);
                          const res = await NativeBackendBridge.createSqliteBackup();
                          setIsBackingUp(false);
                          if (res.success) {
                            toast(`已成功创建物理快照备份 (${formatStorageSize(res.size)})`, 'success');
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
                          ? formatStorageSize(nativeInfo.database.fileSizeBytes)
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
                  {(nativeInfo?.database?.reclaimableBytes ?? 0) > 0 && (
                    <p className="text-[11px] text-slate-400" data-testid="sqlite-reclaimable-hint">
                      检测到 {formatStorageSize(nativeInfo?.database?.reclaimableBytes ?? 0)} 空闲页（图片迁移为轻量引用后的历史碎片），点击上方「回收磁盘空间」可立即释放。
                    </p>
                  )}
                  <p className="text-[11px] text-slate-500">
                    画布操作自动热备写入本地独立单文件 SQLite，彻底消除清理浏览器缓存导致工程丢失的顾虑。
                  </p>
                </div>

                <ShortcutSettings />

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
            className="px-5 py-1.5 rounded-lg bg-white hover:bg-neutral-200 text-black font-semibold text-xs transition-colors active:scale-95 shadow-sm"
          >
            完成
          </button>
        </div>
      </div>
      {wallpaperCropSource && (
        <WallpaperCropModal imageUrl={wallpaperCropSource} onCancel={() => setWallpaperCropSource(null)} onConfirm={handleWallpaperCropConfirm} />
      )}
    </div>
  );
};
