import { describe, it, expect, beforeEach, vi } from 'vitest';
import React from 'react';
import { render, fireEvent } from '@testing-library/react';
import { ReactFlowProvider } from '@xyflow/react';
import { GeneratingDotMatrix } from '../components/canvas/GeneratingDotMatrix';
import { ImageNode } from '../components/canvas/ImageNode';
import { useCanvasStore } from '../store/canvasStore';
import { useSettingsStore } from '../store/settingsStore';

describe('GeneratingDotMatrix & ImageNode Generating Visual Effect', () => {
  beforeEach(() => {
    useSettingsStore.getState().resetSettings();
    useCanvasStore.setState({
      nodes: [],
      edges: [],
      selectedNodeId: null,
      selectedNodeIds: [],
    });
  });

  it('renders a bottom-left to top-right dot-matrix wave overlay and tracks pointer hover attraction state', () => {
    const { getByTestId } = render(<GeneratingDotMatrix progress={42} />);
    const matrix = getByTestId('generating-dot-matrix');

    expect(matrix.getAttribute('data-beam-direction')).toBe('bottom-left-to-top-right');
    expect(matrix.getAttribute('data-progress')).toBe('42');
    expect(matrix.getAttribute('data-hovered')).toBe('false');
    expect(matrix.querySelector('canvas')).not.toBeNull();
    expect(matrix.querySelector('.generating-dot-sweep')).not.toBeNull();

    fireEvent.pointerMove(matrix, { clientX: 80, clientY: 60 });
    expect(matrix.getAttribute('data-hovered')).toBe('true');

    fireEvent.pointerLeave(matrix);
    expect(matrix.getAttribute('data-hovered')).toBe('false');
  });

  it('renders GeneratingDotMatrix inside an ImageNode during generation without covering status text', () => {
    const nodeData = {
      title: '测试生成节点',
      status: 'generating' as const,
      progress: 65,
      statusText: '正在渲染画面...',
      createdAt: Date.now(),
      params: {
        prompt: 'Minimal monochrome studio render',
        aspectRatio: '16:9' as const,
        quality: 'high' as const,
        outputFormat: 'auto' as const,
      },
    };

    const { getByTestId, getByText } = render(
      <ReactFlowProvider>
        <ImageNode
          id="gen-node-1"
          data={nodeData as any}
          selected={false}
          type="imageNode"
          dragging={false}
          zIndex={1}
          selectable
          deletable
          draggable
          isConnectable
          positionAbsoluteX={0}
          positionAbsoluteY={0}
        />
      </ReactFlowProvider>
    );

    expect(getByTestId('generating-dot-matrix')).toBeTruthy();
    expect(getByText('正在渲染画面...')).toBeTruthy();
  });

  it('labels a local offline sample result as simulation output', () => {
    const view = render(
      <ReactFlowProvider>
        <ImageNode
          id="simulation-node"
          data={{
            title: '仿真节点',
            status: 'success',
            isSimulation: true,
            resultImageUrl: 'data:image/png;base64,QQ==',
            createdAt: Date.now(),
            params: { prompt: 'simulation', aspectRatio: '1:1', quality: 'standard', outputFormat: 'png' },
          } as any}
          selected={false}
          type="imageNode"
          dragging={false}
          zIndex={1}
          selectable
          deletable
          draggable
          isConnectable
          positionAbsoluteX={0}
          positionAbsoluteY={0}
        />
      </ReactFlowProvider>
    );

    expect(view.getByTestId('simulation-result-badge').textContent).toContain('仿真样图');
  });

  it('reorders the reference array and thumbnail sequence after a pointer drag', () => {
    const srcA = useCanvasStore.getState().addNode({ title: '参考A', resultImageUrl: 'data:image/png;base64,QQ==' });
    const srcB = useCanvasStore.getState().addNode({ title: '参考B', resultImageUrl: 'data:image/png;base64,Qg==' });
    const targetId = useCanvasStore.getState().addNode({ title: '目标节点', prompt: 'Combine both' });
    useCanvasStore.getState().onConnect({ source: srcA, target: targetId, sourceHandle: 'source', targetHandle: 'target' });
    useCanvasStore.getState().onConnect({ source: srcB, target: targetId, sourceHandle: 'source', targetHandle: 'target' });

    const targetNode = useCanvasStore.getState().nodes.find((n) => n.id === targetId)!;
    const view = render(
      <ReactFlowProvider>
        <ImageNode
          id={targetId}
          data={targetNode.data as any}
          selected
          type="imageNode"
          dragging={false}
          zIndex={1}
          selectable
          deletable
          draggable
          isConnectable
          positionAbsoluteX={0}
          positionAbsoluteY={0}
        />
      </ReactFlowProvider>
    );

    const chip0 = view.getByTestId('ref-chip-0');
    const chip1 = view.getByTestId('ref-chip-1');
    fireEvent.pointerDown(chip0, { button: 0, pointerId: 1 });
    fireEvent.pointerUp(chip1, { button: 0, pointerId: 1 });

    const reordered = useCanvasStore.getState().nodes.find((n) => n.id === targetId)!.data.params.referenceImages!;
    expect(reordered[0].sourceNodeId).toBe(srcB);
    expect(reordered[0].order).toBe(1);
    expect(reordered[1].sourceNodeId).toBe(srcA);
    expect(reordered[1].order).toBe(2);

    const reorderedNode = useCanvasStore.getState().nodes.find((n) => n.id === targetId)!;
    view.rerender(
      <ReactFlowProvider>
        <ImageNode
          id={targetId}
          data={reorderedNode.data as any}
          selected
          type="imageNode"
          dragging={false}
          zIndex={1}
          selectable
          deletable
          draggable
          isConnectable
          positionAbsoluteX={0}
          positionAbsoluteY={0}
        />
      </ReactFlowProvider>
    );
    expect(view.getByTestId('ref-chip-0').querySelector('img')?.getAttribute('alt')).toBe('参考B');
    expect(view.getByTestId('ref-chip-1').querySelector('img')?.getAttribute('alt')).toBe('参考A');
  });

  it('reorders a thumbnail when the pointer drag ends over another thumbnail', () => {
    const firstId = useCanvasStore.getState().addNode({ title: '第一张', resultImageUrl: 'data:image/png;base64,MQ==' });
    const secondId = useCanvasStore.getState().addNode({ title: '第二张', resultImageUrl: 'data:image/png;base64,Mg==' });
    const thirdId = useCanvasStore.getState().addNode({ title: '第三张', resultImageUrl: 'data:image/png;base64,Mw==' });
    const targetId = useCanvasStore.getState().addNode({ title: '排序目标' });
    useCanvasStore.getState().onConnect({ source: firstId, target: targetId, sourceHandle: 'source', targetHandle: 'target' });
    useCanvasStore.getState().onConnect({ source: secondId, target: targetId, sourceHandle: 'source', targetHandle: 'target' });
    useCanvasStore.getState().onConnect({ source: thirdId, target: targetId, sourceHandle: 'source', targetHandle: 'target' });
    const node = useCanvasStore.getState().nodes.find((item) => item.id === targetId)!;
    const view = render(
      <ReactFlowProvider>
        <ImageNode id={targetId} data={node.data as any} selected type="imageNode" dragging={false} zIndex={1}
          selectable deletable draggable isConnectable positionAbsoluteX={0} positionAbsoluteY={0} />
      </ReactFlowProvider>
    );
    const firstChip = view.getByTestId('ref-chip-0');
    const thirdChip = view.getByTestId('ref-chip-2');
    fireEvent.pointerDown(thirdChip, { button: 0, pointerId: 7 });
    const previousElementFromPoint = document.elementFromPoint;
    Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: vi.fn(() => firstChip) });
    try {
      // Simulate implicit pointer capture keeping pointerup targeted at the
      // source thumbnail while coordinates land over the first thumbnail.
      fireEvent.pointerUp(thirdChip, { button: 0, pointerId: 7, clientX: 10, clientY: 10 });
    } finally {
      if (previousElementFromPoint) Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: previousElementFromPoint });
      else delete (document as Partial<Document>).elementFromPoint;
    }

    const refs = useCanvasStore.getState().nodes.find((item) => item.id === targetId)!.data.params.referenceImages!;
    expect(refs).toMatchObject([
      { sourceNodeId: thirdId, order: 1 },
      { sourceNodeId: firstId, order: 2 },
      { sourceNodeId: secondId, order: 3 },
    ]);
  });
});
