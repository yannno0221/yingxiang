import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AnnotationCanvas } from '../components/canvas/ImageNode';
import { ToastProvider } from '../components/common/Toast';
import { useCanvasStore } from '../store/canvasStore';

const recordedStrokeColors: string[] = [];
const canvasContexts = new WeakMap<HTMLCanvasElement, any>();

function makeContext() {
  let hasWhitePixels = false;
  let fillStyle = '#000000';
  let strokeStyle = '#000000';
  const ctx: any = {
    save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(),
    arc: vi.fn(), drawImage: vi.fn(), putImageData: vi.fn(), setTransform: vi.fn(),
    clearRect: vi.fn(() => { hasWhitePixels = false; }),
    fillRect: vi.fn(() => { hasWhitePixels = fillStyle.toLowerCase() !== '#000000'; }),
    fill: vi.fn(() => { if (fillStyle.toLowerCase() !== '#000000') hasWhitePixels = true; }),
    stroke: vi.fn(() => { recordedStrokeColors.push(strokeStyle); hasWhitePixels = strokeStyle.toLowerCase() !== '#000000'; }),
    get _hasWhitePixels() { return hasWhitePixels; },
    getImageData: vi.fn((_x: number, _y: number, width: number, height: number) => {
      const data = new Uint8ClampedArray(width * height * 4);
      if (hasWhitePixels) for (let index = 0; index < data.length; index += 4) data[index] = data[index + 1] = data[index + 2] = data[index + 3] = 255;
      return { data };
    }),
  };
  Object.defineProperties(ctx, {
    fillStyle: { get: () => fillStyle, set: (value) => { fillStyle = value; } },
    strokeStyle: { get: () => strokeStyle, set: (value) => { strokeStyle = value; } },
  });
  return ctx;
}

const box = (width: number, height: number) => ({
  x: 0, y: 0, top: 0, left: 0, right: width, bottom: height, width, height, toJSON: () => ({}),
});

describe('Large annotation dialog controls', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    recordedStrokeColors.length = 0;
    useCanvasStore.getState().cancelNodeAnnotation();
  });

  it('loads the source, paints with the chosen color, and supports undo and redo', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      if (!canvasContexts.has(this)) canvasContexts.set(this, makeContext());
      return canvasContexts.get(this);
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,marked');
    vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockImplementation(() => box(640, 360) as DOMRect);

    render(<ToastProvider><AnnotationCanvas nodeId="node-1" imageUrl="data:image/png;base64,source" /></ToastProvider>);
    const dialog = screen.getByRole('dialog', { name: '标注需要修改的区域' });
    const image = screen.getByRole('img', { name: '正在标注的原图' });
    Object.defineProperty(image, 'naturalWidth', { configurable: true, value: 640 });
    Object.defineProperty(image, 'naturalHeight', { configurable: true, value: 360 });
    fireEvent.load(image);

    fireEvent.click(screen.getByRole('button', { name: '标注颜色：琥珀' }));
    expect(screen.getByRole('button', { name: '标注颜色：琥珀' }).getAttribute('aria-pressed')).toBe('true');
    const canvas = image.parentElement?.querySelector('canvas[aria-label="绘制需要修改的标注区域"]');
    expect(canvas).toBeTruthy();
    fireEvent.pointerDown(canvas!, { button: 0, pointerId: 1, clientX: 150, clientY: 120 });
    fireEvent.pointerMove(canvas!, { pointerId: 1, clientX: 240, clientY: 170 });
    fireEvent.pointerUp(canvas!, { pointerId: 1, clientX: 240, clientY: 170 });

    const undo = screen.getByRole('button', { name: '撤回上一笔' });
    expect(undo).toBeEnabled();
    expect(recordedStrokeColors).toContain('#f59e0b');
    expect(screen.getByText('已标注 1 笔；选中颜色以半透明笔迹显示')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '橡皮擦' }));
    expect(screen.getByRole('button', { name: '橡皮已启用' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: '橡皮已启用' }));

    fireEvent.keyDown(dialog, { key: 'z', ctrlKey: true, bubbles: true });
    expect(undo).toBeDisabled();
    expect(useCanvasStore.getState().isSpacePanning).toBe(false);
    const redo = screen.getByRole('button', { name: '重做已撤回笔画' });
    expect(redo).toBeEnabled();
    fireEvent.click(redo);
    expect(undo).toBeEnabled();
    expect(redo).toBeDisabled();
    fireEvent.click(undo);
    expect(undo).toBeDisabled();
    expect(screen.getByText('在图片上拖动鼠标或手指以标出修改范围')).toBeTruthy();
  });
});