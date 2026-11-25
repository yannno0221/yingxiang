import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import { fireEvent, render, screen } from '@testing-library/react';
import { ReactFlowProvider } from '@xyflow/react';
import { useCanvasStore } from '../store/canvasStore';
import { BatchActionBar } from '../components/canvas/BatchActionBar';
import { ContextToolbar } from '../components/canvas/ContextToolbar';
import { GroupFrameNode } from '../components/canvas/GroupFrameNode';
import { ToastProvider } from '../components/common/Toast';

describe('Component Crash Diagnostics', () => {
  beforeEach(() => {
    useCanvasStore.getState().initCanvas(
      [
        {
          id: 'n1',
          type: 'imageNode',
          position: { x: 0, y: 0 },
          data: {
            title: 'Node 1',
            status: 'idle',
            params: {
              prompt: 'test prompt',
              aspectRatio: '1:1',
              quality: 'standard',
              outputFormat: 'png',
              model: 'gpt-image-2',
            },
            width: 400,
            height: 400,
            createdAt: Date.now(),
          },
        },
        {
          id: 'n2',
          type: 'imageNode',
          position: { x: 500, y: 0 },
          data: {
            title: 'Node 2',
            status: 'idle',
            params: {
              prompt: 'test prompt 2',
              aspectRatio: '1:1',
              quality: 'standard',
              outputFormat: 'png',
              model: 'gpt-image-2',
            },
            width: 400,
            height: 400,
            createdAt: Date.now(),
          },
        },
        {
          id: 'frame-1',
          type: 'groupFrameNode',
          position: { x: -50, y: -50 },
          data: {
            title: 'Frame 1',
            color: 'purple',
            width: 1000,
            height: 500,
            isCollapsed: false,
            childNodeIds: ['n1', 'n2'],
            createdAt: Date.now(),
          } as any,
        },
      ],
      []
    );
  });

  it('renders accessible monochrome frame controls using theme tokens', () => {
    const frameData = { title: 'Frame 1', color: 'purple', width: 1000, height: 500, isCollapsed: false, childNodeIds: ['n1', 'n2'] } as any;
    const { container } = render(
      <ToastProvider>
        <ReactFlowProvider><GroupFrameNode id="frame-1" type="groupFrameNode" data={frameData} selected={false} dragging={false} draggable={true} selectable={true} deletable={true} zIndex={0} isConnectable={false} positionAbsoluteX={0} positionAbsoluteY={0} /></ReactFlowProvider>
      </ToastProvider>
    );
    expect(container.querySelector('.group-frame-node')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '更换画框灰阶' }));
    expect(screen.getByRole('button', { name: '选择画框灰阶 1' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /选择画框灰阶/ })).toHaveLength(7);
    const styles = fs.readFileSync('src/index.css', 'utf8');
    expect(styles).toContain('.group-frame-node button:focus-visible');
    expect(styles).toContain('color: var(--color-ink-2)');
    expect(styles).toContain('background-color: var(--color-toolbar-hover)');
    const source = fs.readFileSync('src/components/canvas/GroupFrameNode.tsx', 'utf8');
    expect(source).toContain('makeNeutralFrameTheme');
    expect(source).not.toContain('purple-500');
  });

  it('renders BatchActionBar when multiple nodes are selected without crash', () => {
    useCanvasStore.getState().setSelectedNodeIds(['n1', 'n2']);

    const { container } = render(
      <ToastProvider>
        <ReactFlowProvider>
          <BatchActionBar />
        </ReactFlowProvider>
      </ToastProvider>
    );

    expect(container).toBeDefined();
  });

  it('renders BatchActionBar when selection includes a groupFrameNode without crash', () => {
    useCanvasStore.getState().setSelectedNodeIds(['n1', 'frame-1']);

    const { container } = render(
      <ToastProvider>
        <ReactFlowProvider>
          <BatchActionBar />
        </ReactFlowProvider>
      </ToastProvider>
    );

    expect(container).toBeDefined();
  });

  it('renders ContextToolbar without crash when frame is selected or single node selected', () => {
    useCanvasStore.getState().setSelectedNodeIds(['frame-1']);
    useCanvasStore.getState().setSelectedNodeId('frame-1');

    const { container } = render(
      <ToastProvider>
        <ReactFlowProvider>
          <ContextToolbar />
        </ReactFlowProvider>
      </ToastProvider>
    );

    expect(container).toBeDefined();
  });
});
