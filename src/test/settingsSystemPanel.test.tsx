import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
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
});
