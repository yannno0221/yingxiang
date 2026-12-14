import React from 'react';
import { afterEach, describe, expect, it, beforeEach, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { HistoryGalleryModal } from '../components/canvas/HistoryGalleryModal';
import { ToastProvider } from '../components/common/Toast';
import { HISTORY_GALLERY_DRAG_TYPE } from '../services/historyGallery';
import { NativeBackendBridge } from '../services/nativeBackendBridge';
import { WebImageAssetService } from '../services/webImageAssets';
import { useCanvasStore } from '../store/canvasStore';
import { useProjectStore } from '../store/projectStore';
import { useCanvasWorkspaceStore } from '../store/canvasWorkspaceStore';
import { db } from '../db';
import fs from 'node:fs';
import { Blob as NodeBlob } from 'node:buffer';
const OriginalBlob = globalThis.Blob;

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
  beforeEach(async () => {
    Object.defineProperty(globalThis, 'Blob', { configurable: true, writable: true, value: NodeBlob });
    window.__IS_DESKTOP__ = true;
    await db.imageAssets.clear();
    await db.imageAssetRefs.clear();
    vi.spyOn(NativeBackendBridge, 'getHistoryImages').mockResolvedValue([]);
    useCanvasStore.getState().initCanvas([], [], { x: 0, y: 0, zoom: 1 });
    useCanvasStore.setState({ nodes: [imageNode as any], edges: [] });
    useCanvasWorkspaceStore.getState().resetWorkspaceState();
    useProjectStore.setState({ activeProjectId: 'current', activeProject: { id: 'current', name: 'Current canvas', nodes: [imageNode], edges: [], createdAt: 1, updatedAt: 2, viewport: { x: 0, y: 0, zoom: 1 } } as any, projects: [] });
  });

  afterEach(() => {
    globalThis.Blob = OriginalBlob;
    vi.restoreAllMocks();
    delete window.__IS_DESKTOP__;
    delete (globalThis.URL as any).createObjectURL;
    delete (globalThis.URL as any).revokeObjectURL;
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
    const actionStrip = card!.querySelector('[aria-label="复制提示词"]')?.parentElement;
    expect(actionStrip?.className).toContain('top-2');
    expect(actionStrip?.className).toContain('history-gallery__asset-actions');
    expect(actionStrip?.className).toContain('bg-black/90');
    expect(actionStrip?.querySelector('button')?.className).toContain('bg-white');
    expect(actionStrip?.querySelectorAll('button')).toHaveLength(4);
    expect(styles).toContain('.history-gallery__asset-card:hover .history-gallery__asset-actions');
    expect(styles).toContain('.history-gallery__asset-card:focus-within .history-gallery__asset-actions');
    expect(styles).toContain('opacity: 0; visibility: hidden; pointer-events: none');
    expect(styles).toContain('@media (hover: none) { .history-gallery__asset-actions');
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

    // 脱离后会收成小窗，尺寸从当前值起算，这里按脱开后的高度做偏移断言
    const detachedHeight = Number.parseFloat(screen.getByTestId('history-gallery-panel').style.height) || 680;
    const southeastHandle = screen.getByTestId('history-gallery-resize-se');
    act(() => fireEvent.mouseDown(southeastHandle, { clientX: 500, clientY: 700 }));
    act(() => fireEvent.mouseMove(window, { clientX: 540, clientY: 740 }));
    expect(screen.getByTestId('history-gallery-panel')).toHaveStyle({ width: '520px', height: `${detachedHeight + 40}px` });
    act(() => fireEvent.mouseUp(window));

    view.rerender(<ToastProvider><HistoryGalleryModal isOpen={false} onClose={onClose} /></ToastProvider>);
    expect(screen.queryByRole('dialog', { name: '历史图库' })).toBeNull();
    view.rerender(<ToastProvider><HistoryGalleryModal isOpen onClose={onClose} /></ToastProvider>);
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByTestId('history-gallery-panel')).toHaveAttribute('data-mode', 'floating');
    expect(screen.getByTestId('history-gallery-panel')).toHaveStyle({ width: '520px', height: `${detachedHeight + 40}px` });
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


  it('loads the original only in gallery preview and supports zoom, space-pan, wheel-pan, navigation, and blank-click close', async () => {
    window.__IS_DESKTOP__ = false;
    const firstRef = 'web-image://gallery-first';
    const nextRef = 'web-image://gallery-next';
    const firstOriginal = new Blob(['full-resolution-first'], { type: 'image/png' });
    const nextOriginal = new Blob(['full-resolution-next'], { type: 'image/jpeg' });
    await db.imageAssets.bulkPut([
      { id: 'gallery-first', sha256: '', originalBlob: firstOriginal, previewBlob: new Blob(['thumb-1'], { type: 'image/webp' }), mimeType: 'image/png', previewMimeType: 'image/webp', width: 4096, height: 3072, createdAt: 10 },
      { id: 'gallery-next', sha256: '', originalBlob: nextOriginal, previewBlob: new Blob(['thumb-2'], { type: 'image/webp' }), mimeType: 'image/jpeg', previewMimeType: 'image/webp', width: 2048, height: 2048, createdAt: 9 },
    ]);
    const firstNode = { ...imageNode, data: { ...imageNode.data, title: 'First image', resultImageUrl: firstRef, resultPrompt: 'First prompt', params: { ...imageNode.data.params, prompt: 'Later prompt edit' } } } as any;
    const nextNode = { ...imageNode, id: 'gallery-node-next', data: { ...imageNode.data, title: 'Next image', resultImageUrl: nextRef, params: { ...imageNode.data.params, prompt: 'Next prompt' } } } as any;
    useCanvasStore.setState({ nodes: [firstNode, nextNode], edges: [] });
    useProjectStore.setState({ activeProjectId: 'current', activeProject: { id: 'current', name: 'Current canvas', nodes: [firstNode, nextNode], edges: [], createdAt: 1, updatedAt: 2, viewport: { x: 0, y: 0, zoom: 1 } } as any, projects: [] });
    const createUrl = vi.fn((blob: Blob) => blob === firstOriginal ? 'blob:first-original' : blob === nextOriginal ? 'blob:next-original' : 'blob:preview');
    Object.defineProperty(globalThis.URL, 'createObjectURL', { configurable: true, value: createUrl });
    Object.defineProperty(globalThis.URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });

    render(<ToastProvider><HistoryGalleryModal isOpen onClose={vi.fn()} /></ToastProvider>);
    const thumbnail = await screen.findByAltText('First prompt');
    await waitFor(() => expect(globalThis.URL.createObjectURL).toHaveBeenCalledWith(expect.objectContaining({ type: 'image/webp' })));
    expect(globalThis.URL.createObjectURL).not.toHaveBeenCalledWith(firstOriginal);
    fireEvent.click(thumbnail.closest('article')!);
    const backdrop = screen.getByTestId('history-gallery-preview-backdrop');
    expect(backdrop.parentElement).toBe(document.body);
    expect(backdrop).toHaveStyle({ zIndex: '2147483647' });
    const dialog = await screen.findByRole('dialog', { name: '图片原图预览' });
    await waitFor(() => expect(globalThis.URL.createObjectURL).toHaveBeenCalledWith(firstOriginal));
    const viewport = dialog.querySelector('.overscroll-contain') as HTMLDivElement;
    expect(viewport).toBeTruthy();
    vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: 1000, bottom: 700, width: 1000, height: 700, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);

    fireEvent.wheel(viewport, { altKey: true, deltaY: -120, clientX: 500, clientY: 350 });
    expect(within(dialog).getByText(/原图预览/).textContent).toContain('1.1×');
    const imageStage = viewport.querySelector('div[style*="transform:"]') as HTMLDivElement;
    const beforePan = imageStage.style.transform;
    fireEvent.keyDown(window, { code: 'Space', key: ' ' });
    expect(viewport.className).toContain('cursor-grab');
    fireEvent.pointerDown(viewport, { pointerId: 4, button: 0, clientX: 100, clientY: 120 });
    fireEvent.pointerMove(viewport, { pointerId: 4, clientX: 160, clientY: 180 });
    fireEvent.pointerUp(viewport, { pointerId: 4, button: 0, clientX: 160, clientY: 180 });
    fireEvent.keyUp(window, { code: 'Space', key: ' ' });
    fireEvent.click(viewport);
    expect(screen.getByRole('dialog', { name: '图片原图预览' })).toBeInTheDocument();
    expect(imageStage.style.transform).not.toBe(beforePan);
    const beforeWheelPan = imageStage.style.transform;
    fireEvent.wheel(viewport, { deltaY: 90, deltaX: 0 });
    expect(imageStage.style.transform).not.toBe(beforeWheelPan);

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    await waitFor(() => expect(within(dialog).getAllByText('Next image').length).toBeGreaterThan(0));
    await waitFor(() => expect(globalThis.URL.createObjectURL).toHaveBeenCalledWith(nextOriginal));
    const previewImage = dialog.querySelector('img[alt="Next prompt"]')!;
    fireEvent.click(previewImage);
    expect(screen.getByRole('dialog', { name: '图片原图预览' })).toBeInTheDocument();
    const activeStage = dialog.querySelector('div[style*="transform:"]') as HTMLDivElement;
    fireEvent.click(activeStage);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '图片原图预览' })).toBeNull());
  });
});
