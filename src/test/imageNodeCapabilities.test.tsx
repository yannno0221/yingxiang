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

  it('exposes the four parameter modules and keeps the primary action visible', () => {
    const { container } = render(<ToastProvider><ReactFlowProvider><ImageNode id={node.id} data={node.data} selected /></ReactFlowProvider></ToastProvider>);
    expect(fs.readFileSync('src/components/canvas/ImageNode.tsx', 'utf8')).toContain('studio-node--selected');
    expect(container.firstElementChild).toHaveClass('studio-node--selected');

    expect(screen.getByRole('button', { name: /模型：/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /比例：/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /质量：/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /格式：/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /立即生成/ })).toHaveClass('image-generation-primary-action');
    expect(screen.queryByRole('button', { name: '参数' })).toBeNull();
    expect(screen.queryByText(/输出分辨率/)).toBeNull();
    expect(screen.queryByText(/算力执行引擎/)).toBeNull();
  });

  it('opens the ratio list as a three-column, upward picker', () => {
    render(<ToastProvider><ReactFlowProvider><ImageNode id={node.id} data={node.data} selected /></ReactFlowProvider></ToastProvider>);
    fireEvent.click(screen.getByRole('button', { name: /比例：/ }));
    const list = screen.getByRole('listbox', { name: '图片比例' });
    const grid = list.querySelector('.node-param-grid--three');
    expect(grid).toBeTruthy();
    expect(grid?.children.length).toBe(9);
    expect(list.className).toContain('node-param-popover');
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

  it('shows model-declared formats and qualities and persists selections', () => {
    const view = render(<ToastProvider><ReactFlowProvider><ImageNode id={node.id} data={node.data} selected /></ReactFlowProvider></ToastProvider>);

    fireEvent.click(screen.getByRole('button', { name: /质量：/ }));
    const mediumOption = screen.getByRole('option', { name: 'MEDIUM' });
    expect(mediumOption).toBeTruthy();
    fireEvent.click(mediumOption);
    expect(useCanvasStore.getState().nodes.find((item) => item.id === node.id)?.data.params.quality).toBe('medium');

    fireEvent.click(screen.getByRole('button', { name: /格式：/ }));
    const avifOption = screen.getByRole('option', { name: 'AVIF' });
    expect(avifOption).toBeTruthy();
    const formatList = screen.getByRole('listbox', { name: '图片格式' });
    const grid = formatList.querySelector('.node-param-grid') as HTMLElement;
    expect(grid.style.gridTemplateColumns).toMatch(/^repeat\(3,\s*minmax\(0(?:px)?,\s*1fr\)\)$/);
    fireEvent.click(avifOption);

    const updated = useCanvasStore.getState().nodes.find((item) => item.id === node.id);
    view.rerender(<ToastProvider><ReactFlowProvider><ImageNode id={node.id} data={updated!.data} selected /></ReactFlowProvider></ToastProvider>);
    expect(screen.getByRole('button', { name: /格式：AVIF/ })).toBeTruthy();
    expect(updated?.data.params.outputFormat).toBe('avif');
  });
});
