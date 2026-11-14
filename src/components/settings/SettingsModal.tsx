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
} from 'lucide-react';
import { useSettingsStore } from '../../store/settingsStore';
import { WALLPAPER_PRESETS } from '../../assets/presets';
import { useToast } from '../common/Toast';
import { AspectRatio, Quality, ImageFormat } from '../../types';

export const SettingsModal: React.FC = () => {
  const isSettingsOpen = useSettingsStore((s) => s.isSettingsOpen);
  const setSettingsOpen = useSettingsStore((s) => s.setSettingsOpen);

  // Settings state
  const wallpaperUrl = useSettingsStore((s) => s.wallpaperUrl);
  const wallpaperPreset = useSettingsStore((s) => s.wallpaperPreset);
  const backgroundBlur = useSettingsStore((s) => s.backgroundBlur);
  const overlayOpacity = useSettingsStore((s) => s.overlayOpacity);

  const defaultModel = useSettingsStore((s) => s.defaultModel);
  const defaultRatio = useSettingsStore((s) => s.defaultRatio);
  const defaultQuality = useSettingsStore((s) => s.defaultQuality);
  const defaultFormat = useSettingsStore((s) => s.defaultFormat);

  const openaiApiKey = useSettingsStore((s) => s.openaiApiKey);
  const openaiBaseUrl = useSettingsStore((s) => s.openaiBaseUrl);
  const deepseekApiKey = useSettingsStore((s) => s.deepseekApiKey);
  const deepseekBaseUrl = useSettingsStore((s) => s.deepseekBaseUrl);
  const customApiKey = useSettingsStore((s) => s.customApiKey);
  const customBaseUrl = useSettingsStore((s) => s.customBaseUrl);
  const saveDirectory = useSettingsStore((s) => s.saveDirectory);
  const sidecarShortcut = useSettingsStore((s) => s.sidecarShortcut);

  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const resetSettings = useSettingsStore((s) => s.resetSettings);
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<'appearance' | 'api' | 'defaults' | 'system'>('appearance');

  if (!isSettingsOpen) return null;

  const handleCustomWallpaperUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const url = ev.target?.result as string;
        updateSettings({
          wallpaperUrl: url,
          wallpaperPreset: 'custom-upload',
        });
        toast('🖼️ 自定义背景壁纸已成功应用！', 'success');
      };
      reader.readAsDataURL(file);
    }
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
              className={`w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-left font-medium transition-all ${
                activeTab === 'api'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <KeyRound className="w-4 h-4" />
              <span>模型与 API Key</span>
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
                  <div className="grid grid-cols-3 gap-3 mb-3">
                    {WALLPAPER_PRESETS.map((preset) => (
                      <div
                        key={preset.id}
                        onClick={() =>
                          updateSettings({
                            wallpaperUrl: preset.url,
                            wallpaperPreset: preset.id,
                          })
                        }
                        className={`group relative h-20 rounded-xl overflow-hidden cursor-pointer border-2 transition-all ${
                          wallpaperPreset === preset.id
                            ? 'border-indigo-500 ring-2 ring-indigo-500/40 shadow-lg'
                            : 'border-white/10 hover:border-white/30'
                        }`}
                      >
                        {preset.url ? (
                          <img
                            src={preset.url}
                            alt={preset.name}
                            className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                          />
                        ) : (
                          <div className="w-full h-full bg-slate-950 flex items-center justify-center text-slate-500 text-[10px]">
                            沉浸暗色
                          </div>
                        )}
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

                  {/* Upload Local Custom Wallpaper */}
                  <label className="flex items-center justify-center gap-2 p-3 rounded-xl border border-dashed border-white/20 hover:border-indigo-500/60 bg-white/[0.02] hover:bg-indigo-950/20 cursor-pointer text-slate-300 transition-all">
                    <Upload className="w-4 h-4 text-indigo-400" />
                    <span>上传本地高清壁纸 (JPG / PNG)</span>
                    <input
                      type="file"
                      accept="image/png, image/jpeg, image/webp"
                      onChange={handleCustomWallpaperUpload}
                      className="hidden"
                    />
                  </label>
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
              </div>
            )}

            {/* API Keys Tab */}
            {activeTab === 'api' && (
              <div className="space-y-4">
                <div className="p-3 rounded-xl bg-indigo-950/30 border border-indigo-500/20 text-indigo-300 text-[11px] leading-relaxed">
                  💡 <strong>本地优先隐私原则</strong>：所有 API Key 与通信凭据仅安全保存在您本地的
                  SQLite/IndexedDB 数据库中，绝不上报任何外部服务器。如不填 Key，工作台将自动启用离线高保真仿真出图模式。
                </div>

                <div className="space-y-1.5">
                  <label className="text-slate-300 font-medium">OpenAI API Key</label>
                  <input
                    type="password"
                    value={openaiApiKey}
                    onChange={(e) => updateSettings({ openaiApiKey: e.target.value })}
                    placeholder="sk-..."
                    className="w-full bg-slate-950 border border-white/10 rounded-xl px-3 py-2 text-slate-100 font-mono focus:border-indigo-500 outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-slate-300 font-medium">OpenAI 兼容 Base URL</label>
                  <input
                    type="text"
                    value={openaiBaseUrl}
                    onChange={(e) => updateSettings({ openaiBaseUrl: e.target.value })}
                    placeholder="https://api.openai.com/v1"
                    className="w-full bg-slate-950 border border-white/10 rounded-xl px-3 py-2 text-slate-100 font-mono focus:border-indigo-500 outline-none"
                  />
                </div>

                <div className="space-y-1.5 pt-2 border-t border-white/10">
                  <label className="text-slate-300 font-medium">DeepSeek API Key</label>
                  <input
                    type="password"
                    value={deepseekApiKey}
                    onChange={(e) => updateSettings({ deepseekApiKey: e.target.value })}
                    placeholder="sk-..."
                    className="w-full bg-slate-950 border border-white/10 rounded-xl px-3 py-2 text-slate-100 font-mono focus:border-indigo-500 outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-slate-300 font-medium">第三方中转 / 兼容聚合 API Key (Custom)</label>
                  <input
                    type="password"
                    value={customApiKey}
                    onChange={(e) => updateSettings({ customApiKey: e.target.value })}
                    placeholder="自定义中转站 API Key"
                    className="w-full bg-slate-950 border border-white/10 rounded-xl px-3 py-2 text-slate-100 font-mono focus:border-indigo-500 outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-slate-300 font-medium">第三方 Base URL</label>
                  <input
                    type="text"
                    value={customBaseUrl}
                    onChange={(e) => updateSettings({ customBaseUrl: e.target.value })}
                    placeholder="https://api.siliconflow.cn/v1"
                    className="w-full bg-slate-950 border border-white/10 rounded-xl px-3 py-2 text-slate-100 font-mono focus:border-indigo-500 outline-none"
                  />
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
