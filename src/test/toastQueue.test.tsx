import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ToastProvider, useToast } from '../components/common/Toast';

const ToastHarness: React.FC = () => {
  const { toast } = useToast();
  return <button type="button" onClick={() => toast('操作完成')}>触发提示</button>;
};

describe('Toast queue', () => {
  afterEach(() => vi.useRealTimers());

  it('keeps only the latest five notices and reduces each older notice opacity by 20%', () => {
    vi.useFakeTimers();
    render(<ToastProvider><ToastHarness /></ToastProvider>);
    const trigger = screen.getByRole('button', { name: '触发提示' });
    for (let index = 0; index < 7; index++) fireEvent.click(trigger);

    const notices = screen.getAllByRole('status');
    expect(notices).toHaveLength(5);
    expect(notices.map((notice) => notice.getAttribute('style'))).toEqual([
      'opacity: 0.2;',
      'opacity: 0.4;',
      'opacity: 0.6;',
      'opacity: 0.8;',
      'opacity: 1;',
    ]);
  });

  it('removes each notice after three seconds and allows manual dismissal', () => {
    vi.useFakeTimers();
    render(<ToastProvider><ToastHarness /></ToastProvider>);
    fireEvent.click(screen.getByRole('button', { name: '触发提示' }));
    expect(screen.getAllByRole('status')).toHaveLength(1);

    act(() => vi.advanceTimersByTime(2999));
    expect(screen.getAllByRole('status')).toHaveLength(1);
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryAllByRole('status')).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: '触发提示' }));
    fireEvent.click(screen.getByRole('button', { name: '关闭提示' }));
    expect(screen.queryAllByRole('status')).toHaveLength(0);
  });
});
