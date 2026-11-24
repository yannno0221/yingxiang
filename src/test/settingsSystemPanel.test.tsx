import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SettingsModal } from '../components/settings/SettingsModal';
import { ToastProvider } from '../components/common/Toast';
import { NativeBackendBridge } from '../services/nativeBackendBridge';
import { useSettingsStore } from '../store/settingsStore';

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
});
