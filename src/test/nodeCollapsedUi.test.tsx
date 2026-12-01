import React from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ReactFlowProvider } from '@xyflow/react';
import { ImageNode } from '../components/canvas/ImageNode';
import { ToastProvider } from '../components/common/Toast';
import { useCanvasStore } from '../store/canvasStore';
import { useSettingsStore } from '../store/settingsStore';

/**
 * 节点新形态：画布上只保留「图片 + 名称」；
 * 双击名称可改名；点击（选中）后下方才弹出提示词与参数模块。
 */
describe('Collapsed node surface', () => {
  const node = {
    id: 'collapsed-node',
    type: 'imageNode',
    position: { x: 0, y: 0 },
    data: {
      title: '画面 01 · 瓶体',
      status: 'idle',
      width: 420,
      params: { prompt: '', model: 'vendor/image-preview', aspectRatio: '1:1', quality: 'high', outputFormat: 'auto', resolution: '1K' },
    },
  } as any;

  const renderNode = (selected: boolean) =>
    render(
      <ToastProvider>
        <ReactFlowProvider>
          <ImageNode id={node.id} data={node.data} selected={selected} />
        </ReactFlowProvider>
      </ToastProvider>,
    );

  beforeEach(() => {
    useSettingsStore.setState({
      imageModel: 'vendor/image-preview',
      engineMode: 'cloud',
      availableImageModels: ['vendor/image-preview'],
      availableImageModelCapabilities: {},
    });
    useCanvasStore.setState({ nodes: [JSON.parse(JSON.stringify(node))], edges: [], selectedNodeId: null, selectedNodeIds: [] });
  });

  it('shows only the name, ratio and image while the node is not selected', () => {
    const { container } = renderNode(false);
    expect(screen.getByText('画面 01 · 瓶体')).toBeTruthy();
    expect(screen.getByText('1:1')).toBeTruthy();
    expect(container.querySelector('.node-header-pill')).toBeTruthy();
    // 未选中时不应出现提示词与参数模块
    expect(document.querySelector('textarea')).toBeNull();
    expect(screen.queryByRole('button', { name: /模型：/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /立即生成/ })).toBeNull();
  });

  it('reveals the prompt composer and the four parameter modules once selected', () => {
    renderNode(true);
    const textarea = screen.getByLabelText('提示词');
    expect(textarea).toBeTruthy();
    expect(textarea.className).toContain('node-composer__prompt');
    expect(screen.getByRole('button', { name: /模型：/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /比例：/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /质量：/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /格式：/ })).toBeTruthy();
    // 旧的「参数」抽屉与云端/本地算力切换不再出现在节点浮层
    expect(screen.queryByRole('button', { name: '参数' })).toBeNull();
    expect(screen.queryByText(/算力执行引擎/)).toBeNull();
    expect(screen.getByRole('button', { name: /立即生成/ })).toBeTruthy();
  });

  it('renames the node by double-clicking its name', () => {
    renderNode(false);
    const title = screen.getByText('画面 01 · 瓶体');
    fireEvent.doubleClick(title);
    const input = screen.getByLabelText('节点名称') as HTMLInputElement;
    expect(input.value).toBe('画面 01 · 瓶体');
    fireEvent.change(input, { target: { value: '香水瓶 · 主视觉' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(useCanvasStore.getState().nodes[0].data.title).toBe('香水瓶 · 主视觉');
  });

  it('keeps the original name when the rename is cancelled', () => {
    renderNode(false);
    fireEvent.doubleClick(screen.getByText('画面 01 · 瓶体'));
    const input = screen.getByLabelText('节点名称') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '不要保存' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(useCanvasStore.getState().nodes[0].data.title).toBe('画面 01 · 瓶体');
  });
});
