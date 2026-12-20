import React from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { ReactFlowProvider } from '@xyflow/react';
import fs from 'node:fs';
import { ImageNode } from '../components/canvas/ImageNode';
import { TextNode } from '../components/canvas/TextNode';
import { ContextToolbar } from '../components/canvas/ContextToolbar';
import { ToastProvider } from '../components/common/Toast';
import { useCanvasStore } from '../store/canvasStore';
import { useSettingsStore } from '../store/settingsStore';

describe('Node drag isolation and click-only floating UI', () => {
  const imageNode = {
    id: 'img-drag-1',
    type: 'imageNode',
    position: { x: 200, y: 200 },
    selected: true,
    data: {
      title: '测试图片节点',
      status: 'success',
      width: 420,
      resultImageUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      params: { prompt: 'studio render', model: 'gpt-image-2.6-sunburst', aspectRatio: '1:1', quality: 'high', outputFormat: 'auto', resolution: '1K' },
    },
  } as any;

  const textNode = {
    id: 'txt-drag-1',
    type: 'textNode',
    position: { x: 700, y: 200 },
    selected: true,
    data: {
      title: '测试文本节点',
      status: 'idle',
      prompt: 'reverse prompt',
    },
  } as any;

  beforeEach(() => {
    useSettingsStore.setState({
      imageModel: 'gpt-image-2.6-sunburst',
      engineMode: 'cloud',
      availableImageModels: ['gpt-image-2.6-sunburst'],
    });
    useCanvasStore.setState({
      nodes: [JSON.parse(JSON.stringify(imageNode)), JSON.parse(JSON.stringify(textNode))],
      edges: [],
      selectedNodeId: imageNode.id,
      selectedNodeIds: [imageNode.id],
      isNodeDragging: false,
    });
  });

  it('hides ContextToolbar and node-composer while isNodeDragging is true and restores when not dragging', () => {
    const { rerender } = render(
      <ToastProvider>
        <ReactFlowProvider>
          <ContextToolbar />
          <ImageNode id={imageNode.id} data={imageNode.data} selected={true} dragging={false} />
        </ReactFlowProvider>
      </ToastProvider>
    );

    expect(screen.getByTestId('context-toolbar')).toBeTruthy();
    expect(screen.getByTestId('node-composer')).toBeTruthy();

    // Start dragging
    act(() => {
      useCanvasStore.getState().setIsNodeDragging(true);
    });
    rerender(
      <ToastProvider>
        <ReactFlowProvider>
          <ContextToolbar />
          <ImageNode id={imageNode.id} data={imageNode.data} selected={true} dragging={true} />
        </ReactFlowProvider>
      </ToastProvider>
    );

    expect(screen.queryByTestId('context-toolbar')).toBeNull();
    expect(screen.queryByTestId('node-composer')).toBeNull();

    // Finish dragging
    act(() => {
      useCanvasStore.getState().setIsNodeDragging(false);
    });
    rerender(
      <ToastProvider>
        <ReactFlowProvider>
          <ContextToolbar />
          <ImageNode id={imageNode.id} data={imageNode.data} selected={true} dragging={false} />
        </ReactFlowProvider>
      </ToastProvider>
    );

    expect(screen.getByTestId('context-toolbar')).toBeTruthy();
    expect(screen.getByTestId('node-composer')).toBeTruthy();
  });

  it('hides TextNode composer while dragging', () => {
    useCanvasStore.setState({
      selectedNodeId: textNode.id,
      selectedNodeIds: [textNode.id],
      isNodeDragging: true,
    });

    const { rerender } = render(
      <ToastProvider>
        <ReactFlowProvider>
          <TextNode id={textNode.id} data={textNode.data} selected={true} dragging={true} />
        </ReactFlowProvider>
      </ToastProvider>
    );

    expect(screen.queryByTestId('text-node-composer')).toBeNull();

    act(() => {
      useCanvasStore.getState().setIsNodeDragging(false);
    });
    rerender(
      <ToastProvider>
        <ReactFlowProvider>
          <TextNode id={textNode.id} data={textNode.data} selected={true} dragging={false} />
        </ReactFlowProvider>
      </ToastProvider>
    );

    expect(screen.getByTestId('text-node-composer')).toBeTruthy();
  });

  it('configures ReactFlow with selectNodesOnDrag=false so dragging unselected nodes never selects them', () => {
    const source = fs.readFileSync('src/components/canvas/InfiniteCanvas.tsx', 'utf8');
    expect(source).toContain('selectNodesOnDrag={false}');
    expect(source).toContain('onNodeDragStart={handleNodeDragStart}');
    expect(source).toContain('onNodeDragStop={handleNodeDragStop}');
  });
});
