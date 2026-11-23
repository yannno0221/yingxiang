import React from 'react';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { HistoryGalleryModal } from '../components/canvas/HistoryGalleryModal';
import { ToastProvider } from '../components/common/Toast';
import { HISTORY_GALLERY_DRAG_TYPE } from '../services/historyGallery';
import { NativeBackendBridge } from '../services/nativeBackendBridge';
import { useCanvasStore } from '../store/canvasStore';

const imageNode = {
  id: 'gallery-node',
  type: 'imageNode',
  position: { x: 0, y: 0 },
  data: {
    title: 'Gallery image',
    status: 'success',
    resultImageUrl: 'data:image/png;base64,result',
    createdAt: 1,
    completedAt: 2,
    width: 420,
    height: 480,
    params: { prompt: 'A monochrome portrait', model: 'test-model', aspectRatio: '1:1', quality: 'high', outputFormat: 'png', sourceImageUrl: undefined },
    variations: [],
  },
};

describe('History gallery drawer', () => {
  beforeEach(() => {
    vi.spyOn(NativeBackendBridge, 'getHistoryImages').mockResolvedValue([]);
    useCanvasStore.getState().initCanvas([], [], { x: 0, y: 0, zoom: 1 });
    useCanvasStore.setState({ nodes: [imageNode as any], edges: [] });
  });

  it('shows the left drawer with a fixed three-column gallery and draggable assets', async () => {
    const { container } = render(<ToastProvider><HistoryGalleryModal isOpen onClose={vi.fn()} /></ToastProvider>);
    expect(screen.getByRole('dialog', { name: '画布历史图库' })).toBeTruthy();
    await waitFor(() => expect(NativeBackendBridge.getHistoryImages).toHaveBeenCalled());
    expect(container.querySelector('.grid.grid-cols-3')).toBeTruthy();
    const card = container.querySelector('article[draggable="true"]');
    expect(card).toBeTruthy();
    const dataTransfer = { setData: vi.fn(), effectAllowed: '' };
    fireEvent.dragStart(card!, { dataTransfer });
    expect(dataTransfer.setData).toHaveBeenCalledWith(HISTORY_GALLERY_DRAG_TYPE, expect.stringContaining('data:image/png;base64,result'));
  });

  it('loads images from the physical outputs folder and keeps them draggable into the canvas', async () => {
    vi.spyOn(NativeBackendBridge, 'getHistoryImages').mockResolvedValue([{
      filename: 'on-disk-image.png',
      absolutePath: 'D:/image agent/outputs/on-disk-image.png',
      relativePath: 'on-disk-image.png',
      url: '/outputs/on-disk-image.png',
      mtime: 10,
      size: 42,
    }]);
    const { container } = render(<ToastProvider><HistoryGalleryModal isOpen onClose={vi.fn()} /></ToastProvider>);
    expect(await screen.findByAltText('on-disk-image.png')).toBeTruthy();
    const card = screen.getByAltText('on-disk-image.png').closest('article');
    const dataTransfer = { setData: vi.fn(), effectAllowed: '' };
    fireEvent.dragStart(card!, { dataTransfer });
    expect(dataTransfer.setData).toHaveBeenCalledWith(HISTORY_GALLERY_DRAG_TYPE, expect.stringContaining('/outputs/on-disk-image.png'));
    expect(container.querySelector('.grid.grid-cols-3')).toBeTruthy();
  });

  it('deletes selected output files from disk and clears matching canvas references', async () => {
    const deleteSpy = vi.spyOn(NativeBackendBridge, 'deleteHistoryImages').mockResolvedValue({
      success: true,
      deletedRelativePaths: ['nested/render.png'],
      failedRelativePaths: [],
    });
    vi.spyOn(NativeBackendBridge, 'getHistoryImages').mockResolvedValue([{
      filename: 'render.png',
      absolutePath: 'D:/image agent/outputs/nested/render.png',
      relativePath: 'nested/render.png',
      url: '/outputs/nested/render.png',
      mtime: 10,
      size: 42,
    }]);
    render(<ToastProvider><HistoryGalleryModal isOpen onClose={vi.fn()} /></ToastProvider>);
    await screen.findByAltText('render.png');
    const card = screen.getByAltText('render.png').closest('article')!;
    fireEvent.click(within(card).getByRole('button', { name: '删除图片' }));
    expect(screen.getByRole('alertdialog').textContent).toContain('输出文件夹永久删除');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '确认删除' }));
      await Promise.resolve();
    });
    await vi.waitFor(() => expect(deleteSpy).toHaveBeenCalledWith(['nested/render.png']));
  });

  it('confirms deleting an asset and removes its image from the project history', async () => {
    render(<ToastProvider><HistoryGalleryModal isOpen onClose={vi.fn()} /></ToastProvider>);
    await waitFor(() => expect(NativeBackendBridge.getHistoryImages).toHaveBeenCalled());
    const card = screen.getByAltText('A monochrome portrait').closest('article')!;
    fireEvent.click(within(card).getByRole('button', { name: '删除图片' }));
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '确认删除' }));
      await Promise.resolve();
    });
    expect(useCanvasStore.getState().nodes[0].data.resultImageUrl).toBeUndefined();
    expect(useCanvasStore.getState().nodes[0].data.status).toBe('idle');
  });
});
