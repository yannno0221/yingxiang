import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BRAND_MARK_DOT,
  BRAND_MARK_RING_INNER,
  BRAND_MARK_RING_OUTER,
  BRAND_MARK_VIEWBOX,
} from './BrandMark';
import '../../splash.css';

/** 开屏总时长，与 splash.css 的时间轴保持一致（3.95s） */
export const SPLASH_TOTAL_MS = 3950;
const SPLASH_LEAVE_MS = 220;

const prefersReducedMotion = (): boolean => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
};

interface SplashScreenProps {
  /** 动画结束（或被跳过）后回调，宿主负责卸载 */
  onComplete: () => void;
  /** 关闭开屏（测试与首屏调试用） */
  disabled?: boolean;
}

/**
 * 开屏动画：圆点弹跳 → 线条向右延伸并带动镜头 → 圆点融入线条
 * → Logo 轮廓自中线向上下绘制 → 上下纸面拉开露出大厅。
 */
export const SplashScreen: React.FC<SplashScreenProps> = ({ onComplete, disabled = false }) => {
  const [isLeaving, setIsLeaving] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const topHalfRef = useRef<HTMLDivElement>(null);
  const bottomHalfRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef(false);
  const leavingRef = useRef(false);
  const completedHalvesRef = useRef(new Set<'top' | 'bottom'>());
  // 宿主每次渲染都会传入新的回调，用 ref 固定引用，避免 effect 重启把开屏时长拉长
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    onCompleteRef.current();
  }, []);

  const skip = useCallback(() => {
    if (doneRef.current || leavingRef.current) return;
    leavingRef.current = true;
    setIsLeaving(true);
    window.setTimeout(finish, SPLASH_LEAVE_MS);
  }, [finish]);

  const handleHalfAnimationEnd = useCallback((half: 'top' | 'bottom') => {
    if (doneRef.current || leavingRef.current) return;
    completedHalvesRef.current.add(half);
    // The opening is complete only when both paper halves finish their CSS
    // animation. A timer started at mount can run ahead of a throttled or
    // backgrounded renderer and cut the visual timeline short.
    if (completedHalvesRef.current.size === 2) skip();
  }, [skip]);

  useEffect(() => {
    const topHalf = topHalfRef.current;
    const bottomHalf = bottomHalfRef.current;
    const onTopAnimationEnd = (event: AnimationEvent) => {
      if (event.target === topHalf) handleHalfAnimationEnd('top');
    };
    const onBottomAnimationEnd = (event: AnimationEvent) => {
      if (event.target === bottomHalf) handleHalfAnimationEnd('bottom');
    };
    topHalf?.addEventListener('animationend', onTopAnimationEnd);
    bottomHalf?.addEventListener('animationend', onBottomAnimationEnd);
    return () => {
      topHalf?.removeEventListener('animationend', onTopAnimationEnd);
      bottomHalf?.removeEventListener('animationend', onBottomAnimationEnd);
    };
  }, [handleHalfAnimationEnd]);

  useEffect(() => {
    if (disabled || prefersReducedMotion()) {
      finish();
      return;
    }

    const handleVisibilityChange = () => {
      setIsPaused(document.visibilityState === 'hidden');
    };
    const handleKey = () => skip();

    handleVisibilityChange();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('keydown', handleKey);
    };
  }, [disabled, finish, skip]);

  if (disabled) return null;

  const stage = (
    <div className="splash__stage">
      <div className="splash__grid" />
      <div className="splash__world">
        <div className="splash__line" />
        <div className="splash__dot" />
      </div>
      <svg
        className="splash__logo"
        viewBox={BRAND_MARK_VIEWBOX}
        aria-hidden="true"
        focusable="false"
      >
        <path
          className="brand-mark__ring brand-mark__ring--outer"
          d={BRAND_MARK_RING_OUTER}
          pathLength={1}
        />
        <path
          className="brand-mark__ring brand-mark__ring--inner"
          d={BRAND_MARK_RING_INNER}
          pathLength={1}
        />
        <circle
          className="brand-mark__dot"
          cx={BRAND_MARK_DOT.cx}
          cy={BRAND_MARK_DOT.cy}
          r={BRAND_MARK_DOT.r}
          pathLength={1}
        />
      </svg>
    </div>
  );

  return (
    <div
      className={`splash${isLeaving ? ' splash--leaving' : ''}${isPaused ? ' splash--paused' : ''}`}
      data-testid="app-splash"
      role="status"
      aria-label="应象正在启动，按任意键跳过"
      onPointerDown={skip}
    >
      <div
        ref={topHalfRef}
        className="splash__half splash__half--top"
      >{stage}</div>
      <div
        ref={bottomHalfRef}
        className="splash__half splash__half--bottom"
      >{stage}</div>
    </div>
  );
};

export default SplashScreen;
