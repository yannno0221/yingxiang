import React, { useEffect, useState } from 'react';
import { Copy, DownloadCloud, LayoutGrid, Minus, Settings, Square, X } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { ThemeToggleButton } from './ThemeToggleButton';
import { useProjectStore } from '../../store/projectStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useCanvasStore } from '../../store/canvasStore';
import { useUpdateStore } from '../../store/updateStore';

export const AppWindowTopbar: React.FC = () => {
  const projects = useProjectStore((s) => s.projects);
  const openProjectIds = useProjectStore((s) => s.openProjectIds);
  const activeProjectId = useProjectStore((s) => s.activeProjectId);
  const activeProject = useProjectStore((s) => s.activeProject);
  const switchProjectTab = useProjectStore((s) => s.switchProjectTab);
  const closeProjectTab = useProjectStore((s) => s.closeProjectTab);
  const closeProject = useProjectStore((s) => s.closeProject);
  const activeGenerationCounts = useCanvasStore((s) => s.activeGenerationCounts);
  const setSettingsOpen = useSettingsStore((s) => s.setSettingsOpen);
  const updateCheckResult = useUpdateStore((s) => s.checkResult);
  const availableVersion = updateCheckResult?.status === 'available' ? updateCheckResult.latestVersion : null;
  const [isMaximized, setIsMaximized] = useState(false);

  const windowBridge = typeof window !== 'undefined' ? window.desktopWindow : undefined;
  const hasIntegratedWindowControls = Boolean(
    windowBridge?.minimize || windowBridge?.toggleMaximize || windowBridge?.close
  );

  useEffect(() => {
    if (!windowBridge) return;
    let active = true;
    if (windowBridge.isMaximized) {
      void windowBridge
        .isMaximized()
        .then((maximized) => {
          if (active) setIsMaximized(Boolean(maximized));
        })
        .catch(() => {});
    }
    const unsubscribe = windowBridge.onMaximizeChange?.((maximized) => {
      setIsMaximized(Boolean(maximized));
    });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [windowBridge]);

  const handleReturnDashboard = () => {
    closeProject();
  };

  const handleHeaderDoubleClick = (event: React.MouseEvent<HTMLElement>) => {
    if (!windowBridge?.toggleMaximize) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, textarea, nav')) return;
    void windowBridge.toggleMaximize().then((maximized) => {
      setIsMaximized(Boolean(maximized));
    }).catch(() => {});
  };

  return (
    <header
      className="dashboard-surface dashboard-topbar studio-window-topbar fixed top-0 left-0 right-0 z-50 flex items-center justify-between gap-3 px-4 select-none"
      data-testid="app-window-topbar"
      onDoubleClick={handleHeaderDoubleClick}
    >
      {/* Left: Brand Identity without inline version badge */}
      <button
        type="button"
        onClick={handleReturnDashboard}
        className="flex shrink-0 items-center gap-2.5 rounded-md py-1 pr-1.5 text-left transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
        title="返回应象大厅"
      >
        <div className="dashboard-brand-mark flex items-center justify-center text-[var(--color-ink)]">
          <BrandMark className="h-5 w-5" title="应象" />
        </div>
        <h1 className="text-[13.5px] font-bold tracking-[0.18em] text-[var(--color-ink)]">
          应象
        </h1>
      </button>

      {/* Center: Browser-style Open Canvas Tabs */}
      {openProjectIds.length > 0 && (
        <nav
          aria-label="已打开画布窗口"
          data-testid="window-project-tabs"
          className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto no-scrollbar py-1"
        >
          <button
            type="button"
            onClick={handleReturnDashboard}
            data-testid="window-tab-dashboard"
            aria-current={activeProjectId === null ? 'page' : undefined}
            className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-3.5 text-[12.5px] transition-colors ${
              activeProjectId === null
                ? 'border-[var(--rule1)] bg-[var(--surf2)] font-medium text-[var(--ink0)]'
                : 'border-transparent bg-transparent font-normal text-[var(--ink2)] hover:bg-[var(--surf2)]/60 hover:text-[var(--ink0)]'
            }`}
            title="回到项目大厅"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span>大厅</span>
          </button>

          {openProjectIds.map((projectId) => {
            const meta = projects.find((project) => project.id === projectId);
            const title = meta?.name || (activeProject?.id === projectId ? activeProject.name : '画布工程');
            const isActive = activeProjectId === projectId;
            const activeGenCount = activeGenerationCounts[projectId] || 0;
            return (
              <div
                key={projectId}
                data-testid={`window-tab-${projectId}`}
                className={`group inline-flex h-8 min-w-[136px] max-w-[260px] shrink-0 items-center rounded-lg border transition-colors ${
                  isActive
                    ? 'border-[var(--rule1)] bg-[var(--surf2)] text-[var(--ink0)]'
                    : 'border-transparent bg-transparent text-[var(--ink2)] hover:bg-[var(--surf2)]/60 hover:text-[var(--ink0)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => void switchProjectTab(projectId)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex h-full min-w-0 flex-1 items-center gap-1.5 truncate pl-3.5 pr-1.5 text-left text-[12.5px] ${
                    isActive ? 'font-medium' : 'font-normal'
                  }`}
                  title={activeGenCount > 0 ? `${title} · ${activeGenCount} 个生成任务进行中` : title}
                >
                  {activeGenCount > 0 && (
                    <span
                      aria-label={`正在生成 ${activeGenCount} 项`}
                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--ink0)] animate-pulse"
                    />
                  )}
                  <span className="truncate">{title}</span>
                </button>
                <button
                  type="button"
                  aria-label={`关闭 ${title} 标签页`}
                  data-testid={`close-tab-${projectId}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    void closeProjectTab(projectId);
                  }}
                  className="mr-1.5 flex h-5 w-5 shrink-0 items-center justify-center rounded text-[var(--ink2)] opacity-70 transition-colors hover:bg-[var(--color-paper-3)] hover:text-[var(--ink0)] hover:opacity-100"
                  title={`关闭 ${title}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </nav>
      )}

      {/* Right: Persistent Update Pill (when available) + Theme Toggle + Settings + Integrated Desktop Window Controls */}
      <div className="dashboard-topbar__actions flex shrink-0 items-center gap-2">
        {availableVersion && (
          <button
            type="button"
            onClick={() => setSettingsOpen(true, 'updates')}
            data-testid="topbar-update-available"
            className="flex h-8 items-center gap-1.5 rounded-md border border-[var(--color-ink-2)] bg-[var(--color-paper-3)] px-2.5 text-[11.5px] font-medium text-[var(--color-ink)] transition-colors duration-150 hover:bg-[var(--color-ink)] hover:text-[var(--color-paper)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
            title={`发现新版本 v${availableVersion}，点击查看更新`}
          >
            <DownloadCloud className="h-3.5 w-3.5" />
            <span>v{availableVersion}</span>
          </button>
        )}
        <ThemeToggleButton />
        <button
          type="button"
          onClick={() => setSettingsOpen(true, 'api')}
          className="relative flex h-8 items-center gap-1.5 rounded-md border border-[var(--rule0)] bg-[var(--color-paper-2)] px-2.5 text-[12px] font-normal text-[var(--color-ink-2)] transition-colors duration-150 hover:bg-[var(--color-paper-3)] hover:text-[var(--color-ink)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
          title={availableVersion ? `发现新版本 v${availableVersion}，打开系统设置更新` : '换肤与模型服务配置'}
        >
          <Settings className="h-3.5 w-3.5 text-[var(--color-muted)]" />
          <span>系统设置</span>
          {availableVersion && (
            <span
              aria-hidden="true"
              data-testid="settings-update-dot"
              className="pointer-events-none absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-[#22c55e] ring-2 ring-[var(--color-paper-2)]"
            />
          )}
        </button>

        {hasIntegratedWindowControls && (
          <div
            className="ml-1 flex items-center gap-0.5 border-l border-[var(--rule-header)] pl-2"
            data-testid="desktop-window-controls"
          >
            <button
              type="button"
              onClick={() => void windowBridge?.minimize?.()}
              aria-label="最小化窗口"
              title="最小化"
              className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--color-ink-2)] transition-colors hover:bg-[var(--surf2)] hover:text-[var(--ink0)]"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                void windowBridge
                  ?.toggleMaximize?.()
                  .then((maximized) => setIsMaximized(Boolean(maximized)))
                  .catch(() => {})
              }
              aria-label={isMaximized ? '还原窗口' : '最大化窗口'}
              title={isMaximized ? '还原' : '最大化'}
              className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--color-ink-2)] transition-colors hover:bg-[var(--surf2)] hover:text-[var(--ink0)]"
            >
              {isMaximized ? (
                <Copy className="h-3 w-3 -scale-x-100" />
              ) : (
                <Square className="h-3 w-3" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void windowBridge?.close?.()}
              aria-label="关闭窗口"
              title="关闭"
              className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--color-ink-2)] transition-colors hover:bg-[var(--surf2)] hover:text-[var(--ink0)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
