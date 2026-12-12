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

  it('waits for both halves of the CSS timeline before completing', () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();
    render(<SplashScreen onComplete={onComplete} />);

    act(() => {
      vi.advanceTimersByTime(SPLASH_TOTAL_MS - 50);
    });
    expect(onComplete).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(4000);
    });
    // A JS timeout must not cut short an animation that is still rendering.
    expect(onComplete).not.toHaveBeenCalled();

    const halves = screen.getByTestId('app-splash').querySelectorAll('.splash__half');
    fireEvent(halves[0], new Event('animationend', { bubbles: true }));
    expect(onComplete).not.toHaveBeenCalled();
    fireEvent(halves[1], new Event('animationend', { bubbles: true }));
    expect(onComplete).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(220);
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

  it('does not skip on pointer events outside the splash overlay', () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();
    render(<SplashScreen onComplete={onComplete} />);

    fireEvent.pointerDown(window);
    act(() => vi.advanceTimersByTime(SPLASH_TOTAL_MS + 500));
    expect(onComplete).not.toHaveBeenCalled();

    fireEvent.pointerDown(screen.getByTestId('app-splash'));
    act(() => vi.advanceTimersByTime(220));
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

    // 重渲染不应卸载动画或锁定旧回调。
    expect(first).not.toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();

    const halves = screen.getByTestId('app-splash').querySelectorAll('.splash__half');
    fireEvent(halves[0], new Event('animationend', { bubbles: true }));
    fireEvent(halves[1], new Event('animationend', { bubbles: true }));
    act(() => {
      vi.advanceTimersByTime(220);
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
