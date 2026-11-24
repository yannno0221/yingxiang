import React from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ReactFlowProvider } from '@xyflow/react';
import { ImageNode } from '../components/canvas/ImageNode';
import { ToastProvider } from '../components/common/Toast';
import { useCanvasStore } from '../store/canvasStore';
import { useSettingsStore } from '../store/settingsStore';

describe('ImageNode model capability controls', () => {
  const node = {
    id: 'capability-node', type: 'imageNode', position: { x: 0, y: 0 },
    data: { title: '能力测试', status: 'idle', width: 420, params: {
      prompt: 'test prompt', model: 'vendor/image-preview', aspectRatio: '1:1', quality: 'high', outputFormat: 'auto', resolution: '1K',
    } },
  } as any;

  beforeEach(() => {
    useSettingsStore.setState({
      imageModel: 'vendor/image-preview', engineMode: 'cloud',
      availableImageModels: ['vendor/image-preview'],
      availableImageModelCapabilities: { 'vendor/image-preview': { formats: ['png', 'avif'], resolutions: ['1K', '2K', '4K'], qualities: ['medium', 'high'], source: 'provider' } },
    });
    useCanvasStore.setState({ nodes: [node], edges: [], selectedNodeId: node.id, selectedNodeIds: [node.id] });
  });

  it('shows model-declared sizes/formats and persists node selections', () => {
    render(<ToastProvider><ReactFlowProvider><ImageNode id={node.id} data={node.data} selected /></ReactFlowProvider></ToastProvider>);
    fireEvent.click(screen.getByRole('button', { name: '展开参数' }));
    expect(screen.getByRole('button', { name: '4K' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'AVIF' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'MEDIUM' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '4K' }));
    fireEvent.click(screen.getByRole('button', { name: 'AVIF' }));
    const updated = useCanvasStore.getState().nodes.find((item) => item.id === node.id);
    expect(updated?.data.params.resolution).toBe('4K');
    expect(updated?.data.params.outputFormat).toBe('avif');
  });
});
