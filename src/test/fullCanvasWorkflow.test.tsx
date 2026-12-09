import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, fireEvent, act, screen } from '@testing-library/react';
import { InfiniteCanvas } from '../components/canvas/InfiniteCanvas';
import { useCanvasStore } from '../store/canvasStore';
import { useProjectStore } from '../store/projectStore';
import { ToastProvider } from '../components/common/Toast';
import { HISTORY_GALLERY_DRAG_TYPE } from '../services/historyGallery';
import { WebImageAssetService } from '../services/webImageAssets';

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', ResizeObserverMock);

describe('InfiniteCanvas Full Render & Multi-Select', () => {
  beforeEach(async () => {
    useCanvasStore.setState({ activeAnnotationNodeId: null, annotationDrafts: {}, isSpacePanning: false });
    // Load starter project
    await useProjectStore.getState().loadProjects();
    const proj = useProjectStore.getState().projects[0];
    if (proj) {
      await useProjectStore.getState().openProject(proj.id);
    }
  });

  it('renders InfiniteCanvas without throwing', () => {
    const { container } = render(
      <ToastProvider>
        <InfiniteCanvas />
      </ToastProvider>
    );
    expect(container).toBeDefined();
    const header = container.querySelector('.canvas-header') as HTMLElement;
    // 40px 通栏：位置交给 CSS（left/right:0），内容组只在放不下时整体等比缩小
    expect(header.style.left).toBe('');
    expect(header.style.transform).toBe('');
    const content = header.querySelector('.canvas-header__content') as HTMLElement;
    expect(content).toBeTruthy();
    expect(content.style.transform === '' || content.style.transform.startsWith('scale(')).toBe(true);
    expect(document.documentElement.style.getPropertyValue('--studio-toolbar-bottom')).toBe('80px');
  });

  it('drops a history gallery image onto the canvas as a new node', async () => {
    const { container } = render(
      <ToastProvider>
        <InfiniteCanvas />
      </ToastProvider>
    );
    const canvas = container.querySelector('.relative.w-full.h-full');
    expect(canvas).toBeTruthy();
    const dataTransfer = {
      getData: (type: string) => type === HISTORY_GALLERY_DRAG_TYPE
        ? JSON.stringify({ url: 'data:image/png;base64,dragged', prompt: 'Dragged prompt', title: 'Dragged asset' })
        : '',
      files: [],
      dropEffect: 'none',
    };
    fireEvent.drop(canvas!, { clientX: 640, clientY: 380, dataTransfer });
    const dropped = useCanvasStore.getState().nodes.find((node) => node.data.resultImageUrl === 'data:image/png;base64,dragged');
    expect(dropped).toBeDefined();
    expect(dropped?.data.params.prompt).toBe('Dragged prompt');
    expect(dropped?.data.title).toContain('Dragged asset');
  });

  it('opens the enlarged annotation dialog and isolates brush controls from canvas shortcuts', () => {
    const nodeId = useCanvasStore.getState().addNode({
      x: 140, y: 160, title: '待标注图片', resultImageUrl: 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22100%22 height=%22100%22/%3E',
    });
    act(() => useCanvasStore.getState().setSelectedNodeId(nodeId));
    render(<ToastProvider><InfiniteCanvas /></ToastProvider>);
    fireEvent.click(screen.getByRole('button', { name: '标注' }));

    expect(useCanvasStore.getState().activeAnnotationNodeId).toBe(nodeId);
    const dialog = screen.getByRole('dialog', { name: '标注需要修改的区域' });
    expect(dialog.className).toContain('max-w-[1500px]');
    expect(screen.getByRole('button', { name: '标注颜色：琥珀' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '撤回上一笔' })).toBeDisabled();

    const brushSize = screen.getByRole('slider', { name: '笔刷大小' }) as HTMLInputElement;
    fireEvent.pointerDown(brushSize, { button: 0, pointerId: 1, clientX: 240 });
    fireEvent.pointerMove(brushSize, { pointerId: 1, clientX: 260 });
    fireEvent.change(brushSize, { target: { value: '84' } });
    fireEvent.pointerUp(brushSize, { pointerId: 1, clientX: 260 });
    expect(screen.getByText('84 px')).toBeTruthy();

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true }));
    });
    expect(useCanvasStore.getState().isSpacePanning).toBe(false);
    expect(useCanvasStore.getState().activeAnnotationNodeId).toBe(nodeId);
  });

  it('handles multi-node selection and Ctrl+G grouping without throwing', () => {
    const { container } = render(
      <ToastProvider>
        <InfiniteCanvas />
      </ToastProvider>
    );

    act(() => {
      // Simulate multi-selection
      useCanvasStore.getState().setSelectedNodeIds(['node-root-1', 'node-evolve-2']);
    });

    // Verify BatchActionBar is rendered
    expect(container).toBeDefined();

    // Trigger Ctrl+G keydown event
    act(() => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'g',
          ctrlKey: true,
          bubbles: true,
        })
      );
    });

    expect(container).toBeDefined();
  });

  it('unifies pan and select mode: defaults to box-select and activates space-panning on Space hold', () => {
    // 1. Initial State: should default to selectionMode: 'select' and isSpacePanning: false
    expect(useCanvasStore.getState().selectionMode).toBe('select');
    expect(useCanvasStore.getState().isSpacePanning).toBe(false);

    const { container } = render(
      <ToastProvider>
        <InfiniteCanvas />
      </ToastProvider>
    );

    // Initial container does not have canvas-space-panning
    const canvasContainer = container.querySelector('.relative.w-full.h-full');
    expect(canvasContainer?.classList.contains('canvas-space-panning')).toBe(false);

    // 2. Press Space key (keydown)
    act(() => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', {
          code: 'Space',
          key: ' ',
          bubbles: true,
          cancelable: true,
        })
      );
    });

    // isSpacePanning should now be active
    expect(useCanvasStore.getState().isSpacePanning).toBe(true);
    expect(canvasContainer?.classList.contains('canvas-space-panning')).toBe(true);

    // 3. Release Space key (keyup)
    act(() => {
      window.dispatchEvent(
        new KeyboardEvent('keyup', {
          code: 'Space',
          key: ' ',
          bubbles: true,
        })
      );
    });

    // isSpacePanning should now be inactive, returning to box-select mode
    expect(useCanvasStore.getState().isSpacePanning).toBe(false);
    expect(canvasContainer?.classList.contains('canvas-space-panning')).toBe(false);

    // 4. Typing in input element should NOT trigger space panning
    const fakeInput = document.createElement('input');
    document.body.appendChild(fakeInput);
    fakeInput.focus();

    act(() => {
      fakeInput.dispatchEvent(
        new KeyboardEvent('keydown', {
          code: 'Space',
          key: ' ',
          bubbles: true,
          cancelable: true,
        })
      );
    });

    expect(useCanvasStore.getState().isSpacePanning).toBe(false);
    document.body.removeChild(fakeInput);
  });
  it('shows all four node types (image, text, sticky note, sketch) after a blank-canvas double-click', () => {
    const { container } = render(<ToastProvider><InfiniteCanvas /></ToastProvider>);
    const pane = container.querySelector('.react-flow__pane');
    expect(pane).toBeTruthy();
    fireEvent.doubleClick(pane!, { clientX: 540, clientY: 360 });
    expect(screen.getByRole('group', { name: '新建节点' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '图片节点' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '文本节点' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '便签节点' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '草图节点' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '文本节点' }));
    expect(useCanvasStore.getState().nodes.some((node) => node.type === 'textNode')).toBe(true);
    expect(screen.queryByRole('group', { name: '新建节点' })).toBeNull();
  });

  it('creates an image node with auto aspect ratio when pasting a clipboard image', async () => {
    const storeSpy = vi.spyOn(WebImageAssetService, 'store').mockResolvedValue('data:image/png;base64,pastedclip');
    render(<ToastProvider><InfiniteCanvas /></ToastProvider>);
    const beforeCount = useCanvasStore.getState().nodes.length;
    const pngFile = new File([new Uint8Array([137, 80, 78, 71])], 'clip.png', { type: 'image/png' });
    const pasteEvent = new Event('paste', { bubbles: true, cancelable: true }) as ClipboardEvent;
    Object.defineProperty(pasteEvent, 'clipboardData', {
      value: {
        items: [{ type: 'image/png', getAsFile: () => pngFile }],
        files: [pngFile],
      },
    });
    await act(async () => {
      window.dispatchEvent(pasteEvent);
      await new Promise((resolve) => setTimeout(resolve, 60));
    });
    const nodes = useCanvasStore.getState().nodes;
    expect(nodes.length).toBe(beforeCount + 1);
    const pasted = nodes.find((node) => node.data?.title === '粘贴图片' || node.data?.resultImageUrl === 'data:image/png;base64,pastedclip');
    expect(pasted).toBeDefined();
    expect(pasted!.data.params.aspectRatio).toBe('auto');
    storeSpy.mockRestore();
  });
});
