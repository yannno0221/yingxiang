import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { SplashScreen, SPLASH_TOTAL_MS } from '../components/common/SplashScreen';

describe('Splash screen', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('renders the two paper halves with dot, line and brand logo', () => {
    const onComplete = vi.fn();
    const { container } = render(<SplashScreen onComplete={onComplete} />);

    expect(screen.getByTestId('app-splash')).toBeTruthy();
    expect(container.querySelectorAll('.splash__half')).toHaveLength(2);
    expect(container.querySelectorAll('.splash__dot')).toHaveLength(2);
    expect(container.querySelectorAll('.splash__line')).toHaveLength(2);
    // Logo outline是三个可描边轮廓：外环、内环、底部圆点
    expect(container.querySelectorAll('.splash__logo path')).toHaveLength(4);
    expect(container.querySelectorAll('.splash__logo circle')).toHaveLength(2);
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('completes automatically after the full timeline', () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();
    render(<SplashScreen onComplete={onComplete} />);

    act(() => {
      vi.advanceTimersByTime(SPLASH_TOTAL_MS - 50);
    });
    expect(onComplete).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('skips on any key press and never completes twice', () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();
    render(<SplashScreen onComplete={onComplete} />);

    fireEvent.keyDown(window, { key: 'Escape' });
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(onComplete).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(SPLASH_TOTAL_MS);
    });
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('renders nothing and completes when disabled', () => {
    const onComplete = vi.fn();
    render(<SplashScreen onComplete={onComplete} disabled />);

    expect(screen.queryByTestId('app-splash')).toBeNull();
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('keeps the timeline stable when the parent re-renders with a new callback', () => {
    vi.useFakeTimers();
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = render(<SplashScreen onComplete={first} />);

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    rerender(<SplashScreen onComplete={second} />);
    act(() => {
      vi.advanceTimersByTime(SPLASH_TOTAL_MS - 2100);
    });

    // 重渲染不应重启计时器，也使用最新的回调
    expect(first).not.toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('completes immediately when the user prefers reduced motion', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }));

    const onComplete = vi.fn();
    render(<SplashScreen onComplete={onComplete} />);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});
