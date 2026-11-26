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

  it('loads finished full-resolution images lazily and decodes them asynchronously', () => {
    const imageData = { ...node.data, status: 'success', resultImageUrl: 'data:image/png;base64,aW1hZ2U=' };
    render(<ToastProvider><ReactFlowProvider><ImageNode id={node.id} data={imageData} selected /></ReactFlowProvider></ToastProvider>);
    const image = screen.getByRole('img', { name: 'test prompt' });
    expect(image).toHaveAttribute('loading', 'lazy');
    expect(image).toHaveAttribute('decoding', 'async');
  });

  it('shows ordered reference images without unverified role or weight controls', () => {
    const referenceData = {
      ...node.data,
      params: {
        ...node.data.params,
        sourceImageUrl: 'data:image/png;base64,one',
        referenceImages: [
          { id: 'reference-one', sourceNodeId: 'source-one', imageUrl: 'data:image/png;base64,one', role: 'style', weight: 1, order: 1, title: '主体图' },
          { id: 'reference-two', sourceNodeId: 'source-two', imageUrl: 'data:image/png;base64,two', role: 'composition', weight: 1, order: 2, title: '场景图' },
        ],
      },
    };
    useCanvasStore.setState({ nodes: [{ ...node, data: referenceData } as any], edges: [], selectedNodeId: node.id, selectedNodeIds: [node.id] });
    render(<ToastProvider><ReactFlowProvider><ImageNode id={node.id} data={referenceData} selected /></ReactFlowProvider></ToastProvider>);
    expect(screen.getByText('图一')).toBeTruthy();
    expect(screen.getByText('图二')).toBeTruthy();
    expect(screen.getByText('主体图')).toBeTruthy();
    expect(screen.getByText('场景图')).toBeTruthy();
    expect(screen.queryByText(/角色:/)).toBeNull();
    expect(document.querySelector('input[type="range"]')).toBeNull();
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
