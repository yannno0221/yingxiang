import React from 'react';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { HistoryGalleryModal } from '../components/canvas/HistoryGalleryModal';
import { ToastProvider } from '../components/common/Toast';
import { HISTORY_GALLERY_DRAG_TYPE } from '../services/historyGallery';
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
    useCanvasStore.getState().initCanvas([], [], { x: 0, y: 0, zoom: 1 });
    useCanvasStore.setState({ nodes: [imageNode as any], edges: [] });
  });

  it('shows the left drawer with a fixed three-column gallery and draggable assets', () => {
    const { container } = render(<ToastProvider><HistoryGalleryModal isOpen onClose={vi.fn()} /></ToastProvider>);
    expect(screen.getByRole('dialog', { name: '画布历史图库' })).toBeTruthy();
    expect(container.querySelector('.grid.grid-cols-3')).toBeTruthy();
    const card = container.querySelector('article[draggable="true"]');
    expect(card).toBeTruthy();
    const dataTransfer = { setData: vi.fn(), effectAllowed: '' };
    fireEvent.dragStart(card!, { dataTransfer });
    expect(dataTransfer.setData).toHaveBeenCalledWith(HISTORY_GALLERY_DRAG_TYPE, expect.stringContaining('data:image/png;base64,result'));
  });

  it('confirms deleting an asset and removes its image from the project history', () => {
    render(<ToastProvider><HistoryGalleryModal isOpen onClose={vi.fn()} /></ToastProvider>);
    fireEvent.click(screen.getByRole('button', { name: '删除图片' }));
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '确认删除' }));
    expect(useCanvasStore.getState().nodes[0].data.resultImageUrl).toBeUndefined();
    expect(useCanvasStore.getState().nodes[0].data.status).toBe('idle');
  });
});
