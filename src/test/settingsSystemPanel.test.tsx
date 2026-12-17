import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SettingsModal } from '../components/settings/SettingsModal';
import { AppWindowTopbar } from '../components/common/AppWindowTopbar';
import { UpdateAnnouncementModal } from '../components/common/UpdateAnnouncementModal';
import { ToastProvider } from '../components/common/Toast';
import { NativeBackendBridge } from '../services/nativeBackendBridge';
import { APP_VERSION } from '../services/appVersion';
import { LAST_SEEN_APP_VERSION_KEY, getReleaseAnnouncement } from '../services/releaseAnnouncements';
import { useSettingsStore } from '../store/settingsStore';
import { useUpdateStore } from '../store/updateStore';

describe('System settings status panel', () => {
  beforeEach(() => {
    useSettingsStore.getState().resetSettings();
    useSettingsStore.setState({ isSettingsOpen: true, settingsTab: 'system' });
    vi.spyOn(NativeBackendBridge, 'checkHealth').mockResolvedValue({ available: false });
  });

  afterEach(() => vi.restoreAllMocks());

  it('omits the unused MCP/collaboration status card while retaining storage settings', () => {
    render(<ToastProvider><SettingsModal /></ToastProvider>);

    expect(screen.getByText('本地物理磁盘输出目录')).toBeInTheDocument();
    expect(screen.queryByText('原生 MCP stdio 与实时协同网关')).not.toBeInTheDocument();
    expect(screen.queryByText('标准 MCP stdio 子进程通道')).not.toBeInTheDocument();
    expect(screen.queryByText('WebSocket 实时协同服务')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '生图参数预设' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '版本与更新' }));
    expect(screen.queryByText('发布者如何提供更新清单')).toBeNull();
  });
  it('explains and disables the local CodeBuddy CLI connector in public Web mode', async () => {
    useSettingsStore.setState({ settingsTab: 'api', modelSettingsCategory: 'agent', agentExecutionMode: 'desktop-agent', desktopAgentType: 'codebuddy-cli' });
    render(<ToastProvider><SettingsModal /></ToastProvider>);
    expect(await screen.findByRole('note')).toHaveTextContent('无法访问本机 CLI、进程或 127.0.0.1 服务');
    expect(screen.getByRole('button', { name: /模式 B：本机 CLI/ })).toBeDisabled();
  });

  it('chooses and immediately applies an output folder without manual path entry', async () => {
    const selectedPath = 'D:\\Studio\\AI Canvas';
    const nativeInfo: any = {
      status: 'ok', platform: 'win32', nodeVersion: 'v22', outputDir: 'D:\\AI Infinite Canvas\\user\\outputs',
      database: { engine: 'node:sqlite', filePath: 'workspace.sqlite', fileSizeBytes: 0, projectsCount: 0, nodesCount: 0, edgesCount: 0 },
    };
    vi.spyOn(NativeBackendBridge, 'checkHealth').mockResolvedValue({ available: true, info: nativeInfo });
    useSettingsStore.setState({ saveDirectory: nativeInfo.outputDir });
    const chooseSpy = vi.spyOn(NativeBackendBridge, 'chooseOutputDirectory').mockResolvedValue({ success: true, outputDir: selectedPath });

    render(<ToastProvider><SettingsModal /></ToastProvider>);
    const chooseButton = await screen.findByRole('button', { name: '选择文件夹' });
    expect(screen.getByText(nativeInfo.outputDir)).toBeInTheDocument();

    await act(async () => { fireEvent.click(chooseButton); });

    await waitFor(() => expect(useSettingsStore.getState().saveDirectory).toBe(selectedPath));
    expect(chooseSpy).toHaveBeenCalledWith(nativeInfo.outputDir);
    expect(screen.queryByRole('button', { name: '应用目录' })).not.toBeInTheDocument();
  });

  it('does not change the output directory when the picker is canceled', async () => {
    vi.spyOn(NativeBackendBridge, 'checkHealth').mockResolvedValue({
      available: true,
      info: { status: 'ok', platform: 'win32', nodeVersion: 'v22', outputDir: 'D:\\Existing', database: { engine: 'node:sqlite', filePath: 'workspace.sqlite', fileSizeBytes: 0, projectsCount: 0, nodesCount: 0, edgesCount: 0 } } as any,
    });
    vi.spyOn(NativeBackendBridge, 'chooseOutputDirectory').mockResolvedValue({ success: false, canceled: true });
    const setDirectorySpy = vi.spyOn(NativeBackendBridge, 'setOutputDir');
    const before = useSettingsStore.getState().saveDirectory;
    render(<ToastProvider><SettingsModal /></ToastProvider>);

    const chooseButton = await screen.findByRole('button', { name: '选择文件夹' });
    await waitFor(() => expect(chooseButton).toBeEnabled());
    await act(async () => { fireEvent.click(chooseButton); });

    expect(useSettingsStore.getState().saveDirectory).toBe(before);
    expect(setDirectorySpy).not.toHaveBeenCalled();
  });

  it('guides the user with green dots across topbar Settings, updates tab, and check button when an update is available', async () => {
    useSettingsStore.setState({ isSettingsOpen: false, settingsTab: 'api' });
    useUpdateStore.setState({
      checkResult: null,
      errorMessage: '',
      isChecking: false,
      isInstalling: false,
      downloadProgress: null,
    });

    render(
      <ToastProvider>
        <AppWindowTopbar />
        <SettingsModal />
      </ToastProvider>
    );

    expect(screen.queryByTestId('settings-update-dot')).not.toBeInTheDocument();

    act(() => {
      useUpdateStore.setState({
        checkResult: {
          status: 'available',
          currentVersion: '1.9.1',
          latestVersion: '1.9.2',
          manifest: {
            version: '1.9.2',
            downloadUrl: 'https://github.com/yannno0221/yingxiang/releases/latest/download/Yingxiang-1.9.2-x64-Setup.exe',
            sha256: 'd'.repeat(64),
          },
        },
      });
    });

    const settingsBtn = screen.getByRole('button', { name: '系统设置' });
    expect(settingsBtn).toContainElement(screen.getByTestId('settings-update-dot'));

    fireEvent.click(settingsBtn);

    const updatesTabBtn = await screen.findByRole('button', { name: '版本与更新' });
    expect(updatesTabBtn).toContainElement(screen.getByTestId('updates-tab-dot'));

    fireEvent.click(updatesTabBtn);

    const checkBtn = await screen.findByRole('button', { name: '检查更新' });
    expect(checkBtn).toContainElement(screen.getByTestId('check-updates-dot'));

    act(() => {
      useUpdateStore.setState({
        checkResult: {
          status: 'current',
          currentVersion: '1.9.2',
          latestVersion: '1.9.2',
          manifest: {
            version: '1.9.2',
            downloadUrl: 'https://github.com/yannno0221/yingxiang/releases/latest/download/Yingxiang-1.9.2-x64-Setup.exe',
            sha256: 'd'.repeat(64),
          },
        },
      });
    });

    expect(screen.queryByTestId('settings-update-dot')).not.toBeInTheDocument();
    expect(screen.queryByTestId('updates-tab-dot')).not.toBeInTheDocument();
    expect(screen.queryByTestId('check-updates-dot')).not.toBeInTheDocument();
  });

  it('shows post-update announcement once after version upgrade and embeds announcements inside updates settings', async () => {
    window.localStorage.setItem(LAST_SEEN_APP_VERSION_KEY, '1.9.2');
    useSettingsStore.setState({ isSettingsOpen: false, settingsTab: 'api' });

    const { rerender } = render(
      <ToastProvider>
        <UpdateAnnouncementModal ready={false} />
        <SettingsModal />
      </ToastProvider>
    );

    expect(screen.queryByTestId('update-announcement-modal')).not.toBeInTheDocument();

    rerender(
      <ToastProvider>
        <UpdateAnnouncementModal ready />
        <SettingsModal />
      </ToastProvider>
    );

    const modal = await screen.findByTestId('update-announcement-modal');
    expect(modal).toBeInTheDocument();
    expect(screen.getByTestId('update-announcement-version')).toHaveTextContent(`v${APP_VERSION}`);
    const currentNote = getReleaseAnnouncement(APP_VERSION);
    expect(modal).toHaveTextContent(currentNote.title);
    expect(modal).toHaveTextContent(currentNote.highlights[0]);

    fireEvent.click(screen.getByRole('button', { name: '我知道了' }));
    expect(screen.queryByTestId('update-announcement-modal')).not.toBeInTheDocument();
    expect(window.localStorage.getItem(LAST_SEEN_APP_VERSION_KEY)).toBe(APP_VERSION);

    // Same version does not re-open on next launch
    rerender(
      <ToastProvider>
        <UpdateAnnouncementModal ready />
        <SettingsModal />
      </ToastProvider>
    );
    expect(screen.queryByTestId('update-announcement-modal')).not.toBeInTheDocument();

    // Open updates tab via "查看全部更新记录" after simulated upgrade
    window.localStorage.setItem(LAST_SEEN_APP_VERSION_KEY, '1.8.5');
    rerender(
      <ToastProvider>
        <UpdateAnnouncementModal key="recheck" ready />
        <SettingsModal />
      </ToastProvider>
    );
    fireEvent.click(await screen.findByRole('button', { name: '查看全部更新记录' }));

    const settingsSection = await screen.findByTestId('settings-update-announcement');
    expect(settingsSection).toHaveTextContent('更新公告');
    expect(settingsSection).toHaveTextContent(`v${APP_VERSION}`);
    expect(settingsSection).toHaveTextContent(currentNote.highlights[0]);

    const toggleHistory = screen.getByTestId('toggle-release-history');
    fireEvent.click(toggleHistory);
    expect(settingsSection).toHaveTextContent('v1.9.3');
    expect(settingsSection).toHaveTextContent('v1.9.2');
  });
});
