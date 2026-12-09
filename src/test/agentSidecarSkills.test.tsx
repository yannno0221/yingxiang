import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AgentSidecar } from '../components/sidecar/AgentSidecar';
import { ToastProvider } from '../components/common/Toast';
import { useAgentStore } from '../store/agentStore';
import { useSettingsStore } from '../store/settingsStore';

const skill = {
  id: 'skill-composition', name: 'composition-review', description: 'Review composition and framing.',
  instructions: 'Describe the subject, visual hierarchy, and negative space.', enabled: true, createdAt: 1, updatedAt: 1,
};
const session = { id: 'session-picker', title: '测试对话', messages: [], createdAt: 1, updatedAt: 1 } as any;

describe('Assistant composer skill picker', () => {
  beforeEach(() => {
    HTMLElement.prototype.scrollIntoView = vi.fn();
    useSettingsStore.getState().resetSettings();
    useSettingsStore.setState({ agentSkills: [skill] });
    useAgentStore.setState({
      isSidecarOpen: true,
      sidecarMode: 'docked',
      sidecarWidth: 380,
      sessions: [session],
      activeSessionId: session.id,
      activeSession: session,
      isStreaming: false,
      pendingImage: null,
      loadSessions: vi.fn().mockResolvedValue(undefined),
      sendMessage: vi.fn().mockResolvedValue(undefined),
    });
  });
  afterEach(() => {
    useAgentStore.setState({ isSidecarOpen: false, sessions: [], activeSessionId: null, activeSession: null, isStreaming: false, pendingImage: null });
    useSettingsStore.getState().resetSettings();
  });

  it('filters enabled skills from slash input and injects the selected skill on send', () => {
    render(<ToastProvider><AgentSidecar /></ToastProvider>);
    const input = screen.getByRole('textbox', { name: '助手消息' });
    fireEvent.change(input, { target: { value: '/composition' } });
    expect(screen.getByRole('listbox', { name: '可用 Skills' })).toBeTruthy();
    const option = screen.getByRole('option', { name: /composition-review/ });
    fireEvent.click(option);
    expect((input as HTMLTextAreaElement).value).toBe('/composition-review ');

    fireEvent.change(input, { target: { value: '/composition-review describe this portrait' } });
    fireEvent.click(screen.getByRole('button', { name: '发送' }));
    expect(useAgentStore.getState().sendMessage).toHaveBeenCalledWith('describe this portrait', skill.id);
  });

  it('places plus menu, model selector, and context ring in the composer below the prompt input', () => {
    render(<ToastProvider><AgentSidecar /></ToastProvider>);
    expect(screen.queryByRole('button', { name: '管理助手技能' })).toBeNull();
    const input = screen.getByRole('textbox', { name: '助手消息' });
    expect(input).toHaveClass('studio-assistant-composer__textarea');
    const composer = input.parentElement!;
    expect(composer).toHaveClass('studio-assistant-composer');
    expect(composer.contains(screen.getByRole('button', { name: /助手模型：/ }))).toBe(true);
    expect(composer.contains(screen.getByTestId('context-usage-ring'))).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: '添加参考图或技能' }));
    expect(screen.getByText('参考图')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '选择 Skill' }));
    expect(screen.getByRole('button', { name: '管理 Skills' })).toBeTruthy();
  });
});


