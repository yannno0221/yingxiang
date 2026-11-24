import React from 'react';
import fs from 'node:fs';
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

  it('keeps output controls grouped and exposes selected state for keyboard users', () => {
    const { container } = render(<ToastProvider><ReactFlowProvider><ImageNode id={node.id} data={node.data} selected /></ReactFlowProvider></ToastProvider>);
    expect(fs.readFileSync('src/components/canvas/ImageNode.tsx', 'utf8')).toContain('studio-node--selected');
    expect(container.firstElementChild).toHaveClass('studio-node--selected');
    expect(container.firstElementChild).toHaveClass('studio-node--selected');
    fireEvent.click(screen.getByRole('button', { name: '展开参数' }));

    expect(document.querySelector('.image-output-controls__split')).toBeTruthy();
    expect(screen.getByRole('group', { name: '输出分辨率' })).toBeTruthy();
    expect(screen.getByRole('group', { name: '输出格式' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '1K' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'AUTO' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /立即生成图像/ })).toHaveClass('image-generation-primary-action');
  });

  it('shows model-declared sizes/formats and persists node selections', () => {
    const view = render(<ToastProvider><ReactFlowProvider><ImageNode id={node.id} data={node.data} selected /></ReactFlowProvider></ToastProvider>);
    fireEvent.click(screen.getByRole('button', { name: '展开参数' }));
    expect(screen.getByRole('button', { name: '4K' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'AVIF' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'MEDIUM' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '4K' }));
    fireEvent.click(screen.getByRole('button', { name: 'AVIF' }));
    const updated = useCanvasStore.getState().nodes.find((item) => item.id === node.id);
    view.rerender(<ToastProvider><ReactFlowProvider><ImageNode id={node.id} data={updated!.data} selected /></ReactFlowProvider></ToastProvider>);
    expect(screen.getByRole('button', { name: 'AUTO' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'AVIF' })).toHaveAttribute('aria-pressed', 'true');
    expect(updated?.data.params.resolution).toBe('4K');
    expect(updated?.data.params.outputFormat).toBe('avif');
  });
});
