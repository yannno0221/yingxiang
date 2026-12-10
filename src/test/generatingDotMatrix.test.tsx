import { describe, it, expect, beforeEach } from 'vitest';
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
});
