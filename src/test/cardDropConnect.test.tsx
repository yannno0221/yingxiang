import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, act, fireEvent } from '@testing-library/react';
import { ToastProvider } from '../components/common/Toast';
import { useCanvasStore } from '../store/canvasStore';

let capturedFlowProps: any = null;

vi.mock('@xyflow/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@xyflow/react')>();
  return {
    ...actual,
    ReactFlow: (props: any) => {
      capturedFlowProps = props;
      return (
        <div className="react-flow">
          {(props.nodes || []).map((n: any) => (
            <div key={n.id} className="react-flow__node" data-id={n.id}>
              {n.data?.title}
            </div>
          ))}
        </div>
      );
    },
    useReactFlow: () => ({
      screenToFlowPosition: ({ x, y }: { x: number; y: number }) => ({ x, y }),
      getViewport: () => ({ x: 0, y: 0, zoom: 1 }),
      setViewport: vi.fn(),
      fitView: vi.fn(),
      zoomIn: vi.fn(),
      zoomOut: vi.fn(),
    }),
    Background: () => null,
    Controls: () => null,
    MiniMap: () => null,
  };
});

import { InfiniteCanvas } from '../components/canvas/InfiniteCanvas';

describe('InfiniteCanvas card-drop wire connection', () => {
  beforeEach(() => {
    capturedFlowProps = null;
    useCanvasStore.setState({
      nodes: [],
      edges: [],
      selectedNodeId: null,
      selectedNodeIds: [],
    });
  });

  it('automatically connects wire when dragged onto target card body and hovered', async () => {
    const srcId = useCanvasStore.getState().addNode({ title: 'Upstream A', resultImageUrl: 'data:image/png;base64,QQ==' });
    const dstId = useCanvasStore.getState().addNode({ title: 'Downstream B', prompt: 'Styled output' });

    const { container } = render(
      <ToastProvider>
        <InfiniteCanvas />
      </ToastProvider>
    );

    const dstEl = container.querySelector(`.react-flow__node[data-id="${dstId}"]`) as HTMLElement;
    expect(dstEl).toBeTruthy();
    expect(capturedFlowProps?.onConnectStart).toBeTypeOf('function');
    expect(capturedFlowProps?.onConnectEnd).toBeTypeOf('function');

    vi.spyOn(dstEl, 'getBoundingClientRect').mockReturnValue({
      x: 500,
      y: 100,
      left: 500,
      top: 100,
      right: 920,
      bottom: 580,
      width: 420,
      height: 480,
      toJSON: () => ({}),
    } as DOMRect);

    const origElementsFromPoint = document.elementsFromPoint;
    (document as any).elementsFromPoint = (x: number, y: number) =>
      x >= 500 && x <= 920 && y >= 100 && y <= 580 ? [dstEl] : [];

    try {
      await act(async () => {
        capturedFlowProps.onConnectStart({}, { nodeId: srcId, handleId: 'source', handleType: 'source' });
        fireEvent(window, new MouseEvent('pointermove', { bubbles: true, clientX: 680, clientY: 260 }));
      });

      expect(dstEl.getAttribute('data-connect-hover')).toBe('true');

      await act(async () => {
        fireEvent(window, new MouseEvent('pointerup', { bubbles: true, clientX: 680, clientY: 260 }));
        capturedFlowProps.onConnectEnd({ clientX: 680, clientY: 260, target: dstEl });
      });

      const edges = useCanvasStore.getState().edges;
      expect(edges.some((e) => e.source === srcId && e.target === dstId)).toBe(true);
      const updatedDst = useCanvasStore.getState().nodes.find((n) => n.id === dstId)!;
      expect(updatedDst.data.params.referenceImages?.[0]?.sourceNodeId).toBe(srcId);
    } finally {
      (document as any).elementsFromPoint = origElementsFromPoint;
    }
  });
});
