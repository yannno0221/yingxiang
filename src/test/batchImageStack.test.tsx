import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ReactFlowProvider } from '@xyflow/react';
import { ImageNode } from '../components/canvas/ImageNode';
import { InfiniteCanvas } from '../components/canvas/InfiniteCanvas';
import { ToastProvider } from '../components/common/Toast';
import { AIService } from '../services/api';
import { ImageCacheService } from '../services/imageCache';
import { NativeBackendBridge } from '../services/nativeBackendBridge';
import { BATCH_IMAGE_DRAG_TYPE, collectHistoryGalleryAssets } from '../services/historyGallery';
import { useCanvasStore, cancelAllGenerationTasks } from '../store/canvasStore';
import { useProjectStore } from '../store/projectStore';
import { useSettingsStore } from '../store/settingsStore';

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', ResizeObserverMock);

describe('Multi-image batch generation, stacked deck UI, grid expand, and drag-out', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    cancelAllGenerationTasks();
    useProjectStore.setState({
      projects: [],
      openProjectIds: [],
      activeProjectId: null,
      activeProject: null,
      isLoading: false,
    });
    useCanvasStore.getState().initCanvas([], [], { x: 0, y: 0, zoom: 1 }, null);
    useSettingsStore.setState({
      engineMode: 'cloud',
      imageModel: 'gpt-image-2',
      availableImageModels: ['gpt-image-2'],
    });
    vi.spyOn(NativeBackendBridge, 'saveImageToDisk').mockResolvedValue(null);
    vi.spyOn(ImageCacheService, 'cacheImage').mockImplementation(async (_key, url) => url);
  });

  afterEach(() => {
    cancelAllGenerationTasks();
    vi.restoreAllMocks();
  });

  const renderNode = (nodeId: string, selected = false) => {
    const node = useCanvasStore.getState().nodes.find((n) => n.id === nodeId)!;
    return render(
      <ToastProvider>
        <ReactFlowProvider>
          <ImageNode id={nodeId} data={node.data} selected={selected} />
        </ReactFlowProvider>
      </ToastProvider>
    );
  };

  it('exposes 1/2/3/4 batch count selector in image parameters popover', () => {
    const nodeId = useCanvasStore.getState().addNode({ prompt: 'stacked test' });
    const view = renderNode(nodeId, true);

    const trigger = screen.getByTestId('image-params-trigger');
    fireEvent.click(trigger);

    const countGroup = screen.getByRole('listbox', { name: '生成数量' });
    expect(countGroup).toBeTruthy();
    for (const label of ['1张', '2张', '3张', '4张']) {
      expect(screen.getByRole('option', { name: label })).toBeTruthy();
    }

    fireEvent.click(screen.getByRole('option', { name: '4张' }));
    const updated = useCanvasStore.getState().nodes[0];
    expect(updated.data.params.batchSize).toBe(4);
    view.rerender(
      <ToastProvider>
        <ReactFlowProvider>
          <ImageNode id={nodeId} data={updated.data} selected />
        </ReactFlowProvider>
      </ToastProvider>
    );
    expect(screen.getByTestId('image-params-trigger').textContent).toContain('4张');
  });

  it('generates 4 images concurrently in parallel, stores batchImages, and aborts all 4 on cancel', async () => {
    const pending: Array<{
      signal?: AbortSignal;
      resolve: (val: any) => void;
    }> = [];

    vi.spyOn(AIService, 'generateImage').mockImplementation((_params, _config, _onProgress, signal) => {
      return new Promise((resolve, reject) => {
        pending.push({ signal, resolve });
        signal?.addEventListener(
          'abort',
          () => reject(new DOMException('The operation was aborted', 'AbortError')),
          { once: true }
        );
      });
    });

    const nodeId = useCanvasStore.getState().addNode({ prompt: 'four concurrent images' });
    useCanvasStore.getState().updateNodeParams(nodeId, { batchSize: 4 });

    const genPromise = useCanvasStore.getState().triggerGeneration(nodeId);
    // All 4 concurrent requests must be launched immediately in parallel
    expect(pending).toHaveLength(4);
    expect(pending.every((item) => item.signal?.aborted === false)).toBe(true);

    pending.forEach((item, idx) => {
      item.resolve({
        imageUrl: `https://example.com/batch-${idx + 1}.png`,
        effectiveRatio: '1:1',
        effectiveQuality: 'high',
        effectiveFormat: 'png',
        format: 'png',
      });
    });
    await genPromise;

    const updated = useCanvasStore.getState().nodes.find((n) => n.id === nodeId)!;
    expect(updated.data.status).toBe('success');
    expect(updated.data.batchImages).toHaveLength(4);
    expect(updated.data.batchImages.map((item: any) => item.imageUrl)).toEqual([
      'https://example.com/batch-1.png',
      'https://example.com/batch-2.png',
      'https://example.com/batch-3.png',
      'https://example.com/batch-4.png',
    ]);
    expect(updated.data.resultImageUrl).toBe('https://example.com/batch-1.png');
    expect(updated.data.isBatchExpanded).toBe(false);

    // History gallery collects all 4 batch results
    const galleryAssets = collectHistoryGalleryAssets([updated]);
    expect(galleryAssets).toHaveLength(4);

    // Triggering another batch of 3 and cancelling must abort all 3 concurrent signals
    pending.length = 0;
    useCanvasStore.getState().updateNodeParams(nodeId, { batchSize: 3 });
    const secondGen = useCanvasStore.getState().triggerGeneration(nodeId);
    expect(pending).toHaveLength(3);
    expect(useCanvasStore.getState().cancelGeneration(nodeId)).toBe(true);
    expect(pending.every((item) => item.signal?.aborted === true)).toBe(true);
    await secondGen;
  });

  it('renders rotated stacked cards (1x/2x/3x angle) with top-right expand icon, expands into 1x2 / 1x3 / 2x2 grids, and selects tiles', () => {
    const nodeId = useCanvasStore.getState().addNode({
      prompt: 'deck test',
      resultImageUrl: 'https://example.com/img-1.png',
    });
    useCanvasStore.getState().updateNodeData(nodeId, {
      batchImages: [
        { id: 'b1', imageUrl: 'https://example.com/img-1.png', createdAt: 1 },
        { id: 'b2', imageUrl: 'https://example.com/img-2.png', createdAt: 2 },
        { id: 'b3', imageUrl: 'https://example.com/img-3.png', createdAt: 3 },
        { id: 'b4', imageUrl: 'https://example.com/img-4.png', createdAt: 4 },
      ],
      activeBatchIndex: 0,
      isBatchExpanded: false,
    });

    const view = renderNode(nodeId, false);
    expect(screen.getByTestId('batch-stack-front')).toBeTruthy();
    expect(screen.getByTestId('batch-stack-card-1').getAttribute('data-stack-angle')).toBe('3');
    expect(screen.getByTestId('batch-stack-card-2').getAttribute('data-stack-angle')).toBe('6');
    expect(screen.getByTestId('batch-stack-card-3').getAttribute('data-stack-angle')).toBe('9');

    const expandBtn = screen.getByTestId('batch-expand-button');
    expect(expandBtn.textContent).toContain('4张');
    fireEvent.click(expandBtn);

    let updated = useCanvasStore.getState().nodes.find((n) => n.id === nodeId)!;
    expect(updated.data.isBatchExpanded).toBe(true);

    view.rerender(
      <ToastProvider>
        <ReactFlowProvider>
          <ImageNode id={nodeId} data={updated.data} selected={false} />
        </ReactFlowProvider>
      </ToastProvider>
    );

    const expandedGrid = screen.getByTestId('batch-expanded-grid');
    expect(expandedGrid.querySelector('[data-columns="2"]')).toBeTruthy();
    expect(screen.getByTestId('batch-grid-item-0')).toBeTruthy();
    expect(screen.getByTestId('batch-grid-item-3')).toBeTruthy();

    // Selecting tile #2 updates node's active image inside the same node
    fireEvent.click(screen.getByTestId('batch-grid-item-2'));
    updated = useCanvasStore.getState().nodes.find((n) => n.id === nodeId)!;
    expect(updated.data.activeBatchIndex).toBe(2);
    expect(updated.data.resultImageUrl).toBe('https://example.com/img-3.png');
    expect(useCanvasStore.getState().nodes).toHaveLength(1);

    // 3 images layout -> 1 row x 3 columns (data-columns="3")
    useCanvasStore.getState().updateNodeData(nodeId, {
      batchImages: [
        { id: 'b1', imageUrl: 'https://example.com/img-1.png', createdAt: 1 },
        { id: 'b2', imageUrl: 'https://example.com/img-2.png', createdAt: 2 },
        { id: 'b3', imageUrl: 'https://example.com/img-3.png', createdAt: 3 },
      ],
      activeBatchIndex: 0,
    });
    updated = useCanvasStore.getState().nodes.find((n) => n.id === nodeId)!;
    view.rerender(
      <ToastProvider>
        <ReactFlowProvider>
          <ImageNode id={nodeId} data={updated.data} selected={false} />
        </ReactFlowProvider>
      </ToastProvider>
    );
    expect(screen.getByTestId('batch-expanded-grid').querySelector('[data-columns="3"]')).toBeTruthy();

    // 2 images layout -> 1 row x 2 columns (data-columns="2")
    useCanvasStore.getState().updateNodeData(nodeId, {
      batchImages: [
        { id: 'b1', imageUrl: 'https://example.com/img-1.png', createdAt: 1 },
        { id: 'b2', imageUrl: 'https://example.com/img-2.png', createdAt: 2 },
      ],
      activeBatchIndex: 0,
    });
    updated = useCanvasStore.getState().nodes.find((n) => n.id === nodeId)!;
    view.rerender(
      <ToastProvider>
        <ReactFlowProvider>
          <ImageNode id={nodeId} data={updated.data} selected={false} />
        </ReactFlowProvider>
      </ToastProvider>
    );
    expect(screen.getByTestId('batch-expanded-grid').querySelector('[data-columns="2"]')).toBeTruthy();

    // Collapse back to stacked deck
    fireEvent.click(screen.getByTestId('batch-collapse-button'));
    expect(useCanvasStore.getState().nodes.find((n) => n.id === nodeId)?.data.isBatchExpanded).toBe(false);
  });

  it('spawns an independent new image node when dragging an expanded tile onto the canvas', () => {
    const project = {
      id: 'proj-batch-drag',
      name: 'Batch Drag Test',
      nodes: [],
      edges: [],
      createdAt: 1,
      updatedAt: 1,
      viewport: { x: 0, y: 0, zoom: 1 },
      nodeCount: 0,
    };
    useProjectStore.setState({ activeProjectId: project.id, activeProject: project, projects: [project] });

    const sourceId = useCanvasStore.getState().addNode({
      x: 100,
      y: 100,
      prompt: 'multi-item prompt',
      resultImageUrl: 'https://example.com/img-1.png',
    });
    useCanvasStore.getState().updateNodeData(sourceId, {
      batchImages: [
        { id: 'b1', imageUrl: 'https://example.com/img-1.png', prompt: 'multi-item prompt', createdAt: 1 },
        { id: 'b2', imageUrl: 'https://example.com/img-2.png', prompt: 'multi-item prompt', createdAt: 2 },
      ],
      activeBatchIndex: 0,
      isBatchExpanded: true,
    });
    useProjectStore.setState({
      activeProject: { ...project, nodes: useCanvasStore.getState().nodes },
    });

    const { container } = render(
      <ToastProvider>
        <InfiniteCanvas />
      </ToastProvider>
    );

    const dropSurface = container.firstElementChild as HTMLElement;
    const payload = JSON.stringify({
      sourceNodeId: sourceId,
      batchIndex: 1,
      imageUrl: 'https://example.com/img-2.png',
      prompt: 'multi-item prompt',
    });

    fireEvent.drop(dropSurface, {
      clientX: 700,
      clientY: 400,
      dataTransfer: {
        getData: (type: string) => (type === BATCH_IMAGE_DRAG_TYPE ? payload : ''),
        files: [],
      },
    });

    const nodes = useCanvasStore.getState().nodes;
    expect(nodes).toHaveLength(2);
    const extracted = nodes.find((n) => n.id !== sourceId)!;
    expect(extracted.data.resultImageUrl).toBe('https://example.com/img-2.png');
    expect(extracted.data.params.batchSize).toBe(1);
    expect(extracted.data.parentId).toBeUndefined();
    expect(useCanvasStore.getState().edges).toHaveLength(0);
  });
});
