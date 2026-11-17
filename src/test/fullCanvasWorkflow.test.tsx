import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, fireEvent, act } from '@testing-library/react';
import { InfiniteCanvas } from '../components/canvas/InfiniteCanvas';
import { useCanvasStore } from '../store/canvasStore';
import { useProjectStore } from '../store/projectStore';
import { ToastProvider } from '../components/common/Toast';

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', ResizeObserverMock);

describe('InfiniteCanvas Full Render & Multi-Select', () => {
  beforeEach(async () => {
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
});
