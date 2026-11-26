import React from 'react';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { HistoryGalleryModal } from '../components/canvas/HistoryGalleryModal';
import { ToastProvider } from '../components/common/Toast';
import { HISTORY_GALLERY_DRAG_TYPE } from '../services/historyGallery';
import { NativeBackendBridge } from '../services/nativeBackendBridge';
import { useCanvasStore } from '../store/canvasStore';
import { useProjectStore } from '../store/projectStore';
import { db } from '../db';
import fs from 'node:fs';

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
    useProjectStore.setState({ activeProjectId: 'current', activeProject: { id: 'current', name: 'Current canvas', nodes: [imageNode], edges: [], createdAt: 1, updatedAt: 2, viewport: { x: 0, y: 0, zoom: 1 } } as any, projects: [] });
  });

  it('shows a nondimming resizable gallery drawer with a responsive grid and draggable assets', async () => {
    const { container } = render(<ToastProvider><HistoryGalleryModal isOpen onClose={vi.fn()} /></ToastProvider>);
    const panel = screen.getByRole('dialog', { name: '历史图库' });
    expect(panel).toHaveAttribute('aria-modal', 'false');
    expect(panel.className).not.toContain('backdrop-blur');
    const firstPreview = screen.getByAltText('A monochrome portrait');
    expect(firstPreview).toHaveAttribute('loading', 'eager');
    expect(firstPreview).toHaveAttribute('fetchpriority', 'high');
    expect(screen.queryByRole('button', { name: '关闭历史图库' })).toBeNull();
    await waitFor(() => expect(NativeBackendBridge.getHistoryImages).toHaveBeenCalled());
    const dockedResize = screen.getByTestId('history-gallery-docked-resize');
    fireEvent.mouseDown(dockedResize, { clientX: 480, clientY: 200 });
    await act(async () => { await Promise.resolve(); });
    act(() => {
      fireEvent.mouseMove(window, { clientX: 600, clientY: 200 });
      fireEvent.mouseUp(window);
    });
    expect(panel).toHaveStyle({ width: '588px' });
    expect(container.querySelector('.history-gallery-grid')).toBeTruthy();
    const styles = fs.readFileSync('src/index.css', 'utf8');
    expect(styles).toContain('grid-template-columns: repeat(auto-fill, minmax(min(100%, 168px), 1fr))');
    const card = container.querySelector('article[draggable="true"]');
    expect(card).toBeTruthy();
    const dataTransfer = { setData: vi.fn(), effectAllowed: '' };
    fireEvent.dragStart(card!, { dataTransfer });
    expect(dataTransfer.setData).toHaveBeenCalledWith(HISTORY_GALLERY_DRAG_TYPE, expect.stringContaining('data:image/png;base64,result'));
  });

  it('filters current, another canvas, and all canvas history from the titlebar selector', async () => {
    const otherNode = { ...imageNode, id: 'other-node', data: { ...imageNode.data, title: 'Other project image', resultImageUrl: 'data:image/png;base64,other', params: { ...imageNode.data.params, prompt: 'Other canvas portrait' } } };
    vi.spyOn(db.projectCards, 'toArray').mockResolvedValueOnce([{ id: 'other', name: 'Other canvas', nodeCount: 1, createdAt: 1, updatedAt: 3, viewport: { x: 0, y: 0, zoom: 1 } }] as any);
    vi.spyOn(db.projects, 'toArray').mockResolvedValueOnce([{ id: 'other', name: 'Other canvas', nodes: [otherNode], edges: [], createdAt: 1, updatedAt: 3 }] as any);
    vi.spyOn(db.projects, 'get').mockResolvedValue({ id: 'other', name: 'Other canvas', nodes: [otherNode], edges: [], createdAt: 1, updatedAt: 3 } as any);
    render(<ToastProvider><HistoryGalleryModal isOpen onClose={vi.fn()} /></ToastProvider>);
    const scope = await screen.findByRole('combobox', { name: '选择历史图库工程范围' });
    expect(await screen.findByAltText('A monochrome portrait')).toBeTruthy();
    expect(screen.queryByAltText('Other canvas portrait')).toBeNull();
    fireEvent.change(scope, { target: { value: 'other' } });
    expect(await screen.findByAltText('Other canvas portrait')).toBeTruthy();
    expect(screen.queryByAltText('A monochrome portrait')).toBeNull();
    fireEvent.change(scope, { target: { value: 'all' } });
    expect(await screen.findByAltText('A monochrome portrait')).toBeTruthy();
    expect(await screen.findByAltText('Other canvas portrait')).toBeTruthy();
  });

  it('detaches by dragging the title bar and supports floating resize', async () => {
    const onClose = vi.fn();
    const view = render(<ToastProvider><HistoryGalleryModal isOpen onClose={onClose} /></ToastProvider>);
    await waitFor(() => expect(NativeBackendBridge.getHistoryImages).toHaveBeenCalled());
    await act(async () => { await Promise.resolve(); });
    const titlebar = screen.getByTestId('history-gallery-titlebar');
    act(() => fireEvent.mouseDown(titlebar, { clientX: 40, clientY: 80 }));
    act(() => fireEvent.mouseMove(window, { clientX: 90, clientY: 120 }));
    expect(screen.getByTestId('history-gallery-panel')).toHaveAttribute('data-mode', 'floating');
    expect(screen.getByRole('button', { name: '停靠历史图库' })).toBeTruthy();
    expect(screen.getByTestId('history-gallery-panel').style.top).toContain('var(--studio-toolbar-bottom, 88px)');

    const southeastHandle = screen.getByTestId('history-gallery-resize-se');
    act(() => fireEvent.mouseDown(southeastHandle, { clientX: 500, clientY: 700 }));
    act(() => fireEvent.mouseMove(window, { clientX: 540, clientY: 740 }));
    expect(screen.getByTestId('history-gallery-panel')).toHaveStyle({ width: '520px', height: '720px' });
    act(() => fireEvent.mouseUp(window));

    view.rerender(<ToastProvider><HistoryGalleryModal isOpen={false} onClose={onClose} /></ToastProvider>);
    expect(screen.queryByRole('dialog', { name: '历史图库' })).toBeNull();
    view.rerender(<ToastProvider><HistoryGalleryModal isOpen onClose={onClose} /></ToastProvider>);
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByTestId('history-gallery-panel')).toHaveAttribute('data-mode', 'floating');
    expect(screen.getByTestId('history-gallery-panel')).toHaveStyle({ width: '520px', height: '720px' });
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
    fireEvent.change(screen.getByRole('combobox', { name: '选择历史图库工程范围' }), { target: { value: 'all' } });
    expect(await screen.findByAltText('on-disk-image.png')).toBeTruthy();
    const card = screen.getByAltText('on-disk-image.png').closest('article');
    const dataTransfer = { setData: vi.fn(), effectAllowed: '' };
    fireEvent.dragStart(card!, { dataTransfer });
    expect(dataTransfer.setData).toHaveBeenCalledWith(HISTORY_GALLERY_DRAG_TYPE, expect.stringContaining('/outputs/on-disk-image.png'));
    expect(container.querySelector('.history-gallery-grid')).toBeTruthy();
  });

  it('deletes a referenced image only from the selected project and mirrors that project to SQLite', async () => {
    const otherNode = { ...imageNode, id: 'other-node', data: { ...imageNode.data, title: 'Other canvas image', resultImageUrl: 'data:image/png;base64,other-result', params: { ...imageNode.data.params, prompt: 'Other canvas prompt' } } };
    const otherProject: any = { id: 'other-project', name: 'Other canvas', description: 'other', nodes: [otherNode], edges: [], createdAt: 1, updatedAt: 2, viewport: { x: 0, y: 0, zoom: 1 } };
    vi.spyOn(db.projectCards, 'toArray').mockResolvedValueOnce([{ id: otherProject.id, name: otherProject.name, nodeCount: otherProject.nodes.length, createdAt: 1, updatedAt: 2, viewport: { x: 0, y: 0, zoom: 1 } }] as any);
    vi.spyOn(db.projects, 'toArray').mockResolvedValueOnce([otherProject]);
    const getProject = vi.spyOn(db.projects, 'get').mockResolvedValue(otherProject);
    const updateProject = vi.spyOn(db.projects, 'update').mockResolvedValue(1 as any);
    const sqliteSync = vi.spyOn(NativeBackendBridge, 'syncToSqlite').mockResolvedValue({ success: true, message: 'synced' });
    render(<ToastProvider><HistoryGalleryModal isOpen onClose={vi.fn()} /></ToastProvider>);
    const scope = await screen.findByRole('combobox', { name: '选择历史图库工程范围' });
    fireEvent.change(scope, { target: { value: 'other-project' } });
    const card = await screen.findByAltText('Other canvas prompt');
    fireEvent.click(within(card.closest('article')!).getByRole('button', { name: '删除图片' }));
    expect(screen.getByRole('alertdialog').textContent).toContain('Other canvas');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '确认删除' })); await Promise.resolve(); });
    await waitFor(() => expect(updateProject).toHaveBeenCalledWith('other-project', expect.objectContaining({ nodes: expect.any(Array), edges: [], nodeCount: 1 })));
    expect(sqliteSync).toHaveBeenCalledWith(expect.objectContaining({ project: expect.objectContaining({ id: 'other-project', title: 'Other canvas' }), nodes: expect.any(Array), edges: [] }));
    expect(getProject).toHaveBeenCalledWith('other-project');
    expect(useCanvasStore.getState().nodes[0].data.resultImageUrl).toBe('data:image/png;base64,result');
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
    fireEvent.change(screen.getByRole('combobox', { name: '选择历史图库工程范围' }), { target: { value: 'all' } });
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
