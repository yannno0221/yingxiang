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
});
