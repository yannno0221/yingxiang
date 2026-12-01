import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import fs from 'node:fs';
import { computeAspectCrop, normalizeRect, resizeRect, WallpaperCropModal } from '../components/common/WallpaperCropModal';

describe('Wallpaper crop controls', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
  it('keeps a crop rectangle inside the displayed image and enforces a usable minimum', () => {
    expect(normalizeRect({ x: -20, y: 170, width: 500, height: 80 }, { width: 320, height: 240 })).toEqual({
      x: 0,
      y: 160,
      width: 320,
      height: 80,
    });
    expect(normalizeRect({ x: 0, y: 0, width: 4, height: 12 }, { width: 320, height: 240 })).toEqual({
      x: 0,
      y: 0,
      width: 48,
      height: 48,
    });
  });

  it('resizes from all directions without allowing the crop to escape the image', () => {
    const bounds = { width: 640, height: 360 };
    const initial = { x: 120, y: 80, width: 280, height: 180 };
    expect(resizeRect(initial, 'nw', -200, -120, bounds)).toEqual({ x: 0, y: 0, width: 400, height: 260 });
    expect(resizeRect(initial, 'se', 500, 500, bounds)).toEqual({ x: 120, y: 80, width: 520, height: 280 });
    expect(resizeRect(initial, 'w', 500, 0, bounds)).toEqual({ x: 352, y: 80, width: 48, height: 180 });
  });

  it('lets the user move the crop window and exports only the selected image region', async () => {
    const onConfirm = vi.fn();
    const drawImage = vi.fn();
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { callback(0); return 1; });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ({ drawImage } as any));
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,cropped');

    const { container } = render(<WallpaperCropModal imageUrl="data:image/png;base64,source" onCancel={vi.fn()} onConfirm={onConfirm} />);
    const stage = screen.getByTestId('wallpaper-crop-stage');
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: 640, bottom: 360, width: 640, height: 360, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
    const image = screen.getByAltText('待裁切壁纸');
    Object.defineProperty(image, 'naturalWidth', { configurable: true, value: 1280 });
    Object.defineProperty(image, 'naturalHeight', { configurable: true, value: 720 });
    fireEvent.load(image);

    await waitFor(() => expect(container.querySelector('[data-crop-move]')).toBeTruthy());
    const moveHandle = container.querySelector('[data-crop-move]')!;
    const cropFrame = container.querySelector('.pointer-events-auto.absolute.border-2') as HTMLDivElement;
    const initialLeft = Number.parseFloat(cropFrame.style.left);
    fireEvent.pointerDown(moveHandle, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(stage, { pointerId: 1, clientX: 120, clientY: 115 });
    fireEvent.pointerUp(stage, { pointerId: 1, clientX: 120, clientY: 115 });
    expect(Number.parseFloat(cropFrame.style.left)).toBeCloseTo(initialLeft + 20);

    fireEvent.click(screen.getByRole('button', { name: '应用裁切' }));
    expect(drawImage).toHaveBeenCalledWith(image, expect.any(Number), expect.any(Number), expect.any(Number), expect.any(Number), 0, 0, expect.any(Number), expect.any(Number));
    expect(onConfirm).toHaveBeenCalledWith('data:image/png;base64,cropped');
  });

  it('starts from a window-shaped crop box so the result fills the canvas without extra trimming', () => {
    // 640x360 舞台 + 4:3 目标比例 → 以高度为准，左右居中留白
    expect(computeAspectCrop({ width: 640, height: 360 }, 4 / 3)).toEqual({
      x: 80,
      y: 0,
      width: 480,
      height: 360,
    });
    // 超宽目标比例 → 以宽度为准，上下居中
    const ultrawide = computeAspectCrop({ width: 640, height: 360 }, 21 / 9);
    expect(ultrawide.width).toBe(640);
    expect(ultrawide.height).toBeCloseTo(640 / (21 / 9));
    expect(ultrawide.x).toBe(0);
    expect(ultrawide.y).toBeCloseTo((360 - 640 / (21 / 9)) / 2);
    // 非法比例回退到舞台比例
    const fallback = computeAspectCrop({ width: 320, height: 240 }, Number.NaN);
    expect(fallback.width / fallback.height).toBeCloseTo(320 / 240);
  });

  it('keeps the crop entry point and drops the wallpaper mask control from appearance settings', () => {
    const settings = fs.readFileSync('src/components/settings/SettingsModal.tsx', 'utf8');
    expect(settings).toContain('裁切后的自定义壁纸');
    expect(settings).toContain('aria-label="背景模糊度"');
    expect(settings).toContain('min="0" max="40"');
    expect(settings).toContain('setWallpaperCropSource');
    // 遮罩已移除：用户改用裁切决定取景，而不是压低亮度
    expect(settings).not.toContain('aria-label="背景遮罩"');
    expect(settings).not.toContain('背景遮罩');
  });

  it('re-crops an already applied wallpaper from the appearance panel', () => {
    const settings = fs.readFileSync('src/components/settings/SettingsModal.tsx', 'utf8');
    expect(settings).toContain('重新裁切');
    expect(settings).toContain("wallpaperPreset === 'custom-upload' && wallpaperUrl");
  });
});
