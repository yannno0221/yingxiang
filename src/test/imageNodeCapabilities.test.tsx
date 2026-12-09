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

  it('exposes model selector, unified image-params control, and icon-only generate action', () => {
    const { container } = render(<ToastProvider><ReactFlowProvider><ImageNode id={node.id} data={node.data} selected /></ReactFlowProvider></ToastProvider>);
    expect(fs.readFileSync('src/components/canvas/ImageNode.tsx', 'utf8')).toContain('studio-node--selected');
    expect(container.firstElementChild).toHaveClass('studio-node--selected');

    expect(screen.getByRole('button', { name: /vendor\/image-preview/ })).toBeTruthy();
    expect(screen.getByTestId('image-params-trigger')).toBeTruthy();
    expect(screen.getByRole('button', { name: /立即生成/ })).toHaveClass('image-generation-primary-action');
    expect(screen.getByRole('button', { name: '翻译提示词' })).toBeTruthy();
    expect(screen.queryByText(/算力执行引擎/)).toBeNull();
  });

  it('opens the unified image-params popover with three-column ratio grid and other params', () => {
    render(<ToastProvider><ReactFlowProvider><ImageNode id={node.id} data={node.data} selected /></ReactFlowProvider></ToastProvider>);
    fireEvent.click(screen.getByTestId('image-params-trigger'));
    const popover = screen.getByTestId('image-params-popover');
    const list = screen.getByRole('listbox', { name: '图片比例' });
    const grid = list.querySelector('.node-param-grid--three');
    expect(grid).toBeTruthy();
    expect(grid?.children.length).toBe(9);
    expect(popover.className).toContain('node-param-popover');
  });

  it('loads finished full-resolution images lazily and decodes them asynchronously', () => {
    const imageData = { ...node.data, status: 'success', resultImageUrl: 'data:image/png;base64,aW1hZ2U=' };
    render(<ToastProvider><ReactFlowProvider><ImageNode id={node.id} data={imageData} selected /></ReactFlowProvider></ToastProvider>);
    const image = screen.getByRole('img', { name: 'test prompt' });
    expect(image).toHaveAttribute('loading', 'lazy');
    expect(image).toHaveAttribute('decoding', 'async');
  });

  it('shows ordered compact reference thumbnails without text labels or unverified role controls', () => {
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
    expect(screen.getByText('1')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
    expect(screen.queryByText('图一')).toBeNull();
    expect(screen.queryByText('主体图')).toBeNull();
    expect(screen.queryByText(/角色:/)).toBeNull();
    expect(document.querySelector('input[type="range"]')).toBeNull();
  });

  it('shows model-declared formats and qualities inside image-params popover and persists selections', () => {
    const view = render(<ToastProvider><ReactFlowProvider><ImageNode id={node.id} data={node.data} selected /></ReactFlowProvider></ToastProvider>);

    fireEvent.click(screen.getByTestId('image-params-trigger'));
    const mediumOption = screen.getByRole('option', { name: 'MEDIUM' });
    expect(mediumOption).toBeTruthy();
    fireEvent.click(mediumOption);
    expect(useCanvasStore.getState().nodes.find((item) => item.id === node.id)?.data.params.quality).toBe('medium');

    const avifOption = screen.getByRole('option', { name: 'AVIF' });
    expect(avifOption).toBeTruthy();
    const formatList = screen.getByRole('listbox', { name: '图片格式' });
    const grid = formatList.querySelector('.node-param-grid') as HTMLElement;
    expect(grid.style.gridTemplateColumns).toMatch(/^repeat\(3,\s*minmax\(0(?:px)?,\s*1fr\)\)$/);
    fireEvent.click(avifOption);

    const updated = useCanvasStore.getState().nodes.find((item) => item.id === node.id);
    view.rerender(<ToastProvider><ReactFlowProvider><ImageNode id={node.id} data={updated!.data} selected /></ReactFlowProvider></ToastProvider>);
    expect(screen.getByTestId('image-params-trigger').textContent).toContain('AVIF');
    expect(updated?.data.params.outputFormat).toBe('avif');
  });
});
