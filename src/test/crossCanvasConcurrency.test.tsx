import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ReactFlowProvider } from '@xyflow/react';
import { db } from '../db';
import { AIService } from '../services/api';
import { ImageNode } from '../components/canvas/ImageNode';
import { BatchActionBar } from '../components/canvas/BatchActionBar';
import { AppWindowTopbar } from '../components/common/AppWindowTopbar';
import { ToastProvider } from '../components/common/Toast';
import { useCanvasStore, cancelAllGenerationTasks } from '../store/canvasStore';
import { useProjectStore } from '../store/projectStore';
import { useSettingsStore } from '../store/settingsStore';
import { NativeBackendBridge } from '../services/nativeBackendBridge';
import { ImageCacheService } from '../services/imageCache';

describe('Cross-canvas concurrent image generation and cancellation', () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    cancelAllGenerationTasks();
    await db.projects.clear();
    await db.projectCards.clear();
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
      imageModel: 'dall-e-3',
    });
    vi.spyOn(NativeBackendBridge, 'saveImageToDisk').mockResolvedValue(null);
    vi.spyOn(NativeBackendBridge, 'syncToSqlite').mockResolvedValue({ success: true } as any);
    vi.spyOn(ImageCacheService, 'cacheImage').mockImplementation(async (_key, url) => url);
  });

  afterEach(() => {
    cancelAllGenerationTasks();
    vi.restoreAllMocks();
  });

  it('runs multiple concurrent generations across two canvases without aborting or dropping results on tab switches', async () => {
    const pendingRequests = new Map<
      string,
      {
        signal?: AbortSignal;
        onProgress?: (progress: number, statusText: string) => void;
        resolve: (value: any) => void;
        reject: (reason?: any) => void;
      }
    >();

    vi.spyOn(AIService, 'generateImage').mockImplementation((params, _config, onProgress, signal) => {
      return new Promise((resolve, reject) => {
        pendingRequests.set(params.prompt, { signal, onProgress, resolve, reject });
        signal?.addEventListener(
          'abort',
          () => reject(new DOMException('The operation was aborted', 'AbortError')),
          { once: true }
        );
      });
    });

    const projectA = await useProjectStore.getState().createProject('画布 A');
    useCanvasStore.getState().initCanvas([], [], { x: 0, y: 0, zoom: 1 }, projectA);
    const a1 = useCanvasStore.getState().addNode({ prompt: 'canvas-a-1' });
    const a2 = useCanvasStore.getState().addNode({ prompt: 'canvas-a-2' });
    const a3 = useCanvasStore.getState().addNode({ prompt: 'canvas-a-3' });
    await useCanvasStore.getState().flushAutoSave(projectA);

    const genA1 = useCanvasStore.getState().triggerGeneration(a1);
    const genA2 = useCanvasStore.getState().triggerGeneration(a2);
    const genA3 = useCanvasStore.getState().triggerGeneration(a3);

    expect(pendingRequests.get('canvas-a-1')?.signal?.aborted).toBe(false);
    expect(pendingRequests.get('canvas-a-2')?.signal?.aborted).toBe(false);
    expect(pendingRequests.get('canvas-a-3')?.signal?.aborted).toBe(false);

    // Switch to Canvas B while Canvas A's 3 tasks are actively running
    const projectB = await useProjectStore.getState().createProject('画布 B');
    useCanvasStore.getState().initCanvas([], [], { x: 0, y: 0, zoom: 1 }, projectB);
    const b1 = useCanvasStore.getState().addNode({ prompt: 'canvas-b-1' });
    const b2 = useCanvasStore.getState().addNode({ prompt: 'canvas-b-2' });
    const b3 = useCanvasStore.getState().addNode({ prompt: 'canvas-b-3' });
    await useCanvasStore.getState().flushAutoSave(projectB);

    const genB1 = useCanvasStore.getState().triggerGeneration(b1);
    const genB2 = useCanvasStore.getState().triggerGeneration(b2);
    const genB3 = useCanvasStore.getState().triggerGeneration(b3);

    // None of the 6 tasks across the 2 canvases should have been aborted
    expect(pendingRequests.size).toBe(6);
    for (const req of pendingRequests.values()) {
      expect(req.signal?.aborted).toBe(false);
    }

    // Complete Canvas A's 3 tasks in the background while user is viewing Canvas B
    pendingRequests.get('canvas-a-1')!.resolve({
      imageUrl: 'https://example.com/a1.png',
      effectiveRatio: '1:1',
      effectiveQuality: 'high',
      effectiveFormat: 'png',
      format: 'png',
    });
    pendingRequests.get('canvas-a-2')!.resolve({
      imageUrl: 'https://example.com/a2.png',
      effectiveRatio: '1:1',
      effectiveQuality: 'high',
      effectiveFormat: 'png',
      format: 'png',
    });
    pendingRequests.get('canvas-a-3')!.resolve({
      imageUrl: 'https://example.com/a3.png',
      effectiveRatio: '1:1',
      effectiveQuality: 'high',
      effectiveFormat: 'png',
      format: 'png',
    });
    await Promise.all([genA1, genA2, genA3]);

    // Canvas B's foreground nodes must still be intact and generating
    expect(useCanvasStore.getState().nodes.map((n) => n.id)).toEqual([b1, b2, b3]);
    expect(useCanvasStore.getState().nodes.every((n) => n.data.status === 'generating')).toBe(true);

    // Complete Canvas B's 3 tasks
    pendingRequests.get('canvas-b-1')!.resolve({
      imageUrl: 'https://example.com/b1.png',
      effectiveRatio: '1:1',
      effectiveQuality: 'high',
      effectiveFormat: 'png',
      format: 'png',
    });
    pendingRequests.get('canvas-b-2')!.resolve({
      imageUrl: 'https://example.com/b2.png',
      effectiveRatio: '1:1',
      effectiveQuality: 'high',
      effectiveFormat: 'png',
      format: 'png',
    });
    pendingRequests.get('canvas-b-3')!.resolve({
      imageUrl: 'https://example.com/b3.png',
      effectiveRatio: '1:1',
      effectiveQuality: 'high',
      effectiveFormat: 'png',
      format: 'png',
    });
    await Promise.all([genB1, genB2, genB3]);

    expect(useCanvasStore.getState().nodes.map((n) => n.data.resultImageUrl)).toEqual([
      'https://example.com/b1.png',
      'https://example.com/b2.png',
      'https://example.com/b3.png',
    ]);

    // Switch back to Canvas A and verify all 3 background-completed images are persisted and loaded
    await useProjectStore.getState().switchProjectTab(projectA);
    const reloadedA = useProjectStore.getState().activeProject!;
    useCanvasStore.getState().initCanvas(reloadedA.nodes, reloadedA.edges, reloadedA.viewport, projectA);

    expect(useCanvasStore.getState().nodes.map((n) => n.data.status)).toEqual(['success', 'success', 'success']);
    expect(useCanvasStore.getState().nodes.map((n) => n.data.resultImageUrl)).toEqual([
      'https://example.com/a1.png',
      'https://example.com/a2.png',
      'https://example.com/a3.png',
    ]);
  });

  it('preserves live generating progress when switching back to a canvas and allows cancelling directly', async () => {
    const pendingRequests = new Map<
      string,
      {
        signal?: AbortSignal;
        onProgress?: (progress: number, statusText: string) => void;
        resolve: (value: any) => void;
        reject: (reason?: any) => void;
      }
    >();

    vi.spyOn(AIService, 'generateImage').mockImplementation((params, _config, onProgress, signal) => {
      return new Promise((resolve, reject) => {
        pendingRequests.set(params.prompt, { signal, onProgress, resolve, reject });
        signal?.addEventListener(
          'abort',
          () => reject(new DOMException('The operation was aborted', 'AbortError')),
          { once: true }
        );
      });
    });

    const projectA = await useProjectStore.getState().createProject('画布 A');
    useCanvasStore.getState().initCanvas([], [], { x: 0, y: 0, zoom: 1 }, projectA);
    const a1 = useCanvasStore.getState().addNode({ prompt: 'keep-running' });
    const a2 = useCanvasStore.getState().addNode({ prompt: 'to-cancel' });
    await useCanvasStore.getState().flushAutoSave(projectA);

    const genA1 = useCanvasStore.getState().triggerGeneration(a1);
    const genA2 = useCanvasStore.getState().triggerGeneration(a2);

    // Switch to Project B, then switch back to Project A while tasks are still running
    const projectB = await useProjectStore.getState().createProject('画布 B');
    useCanvasStore.getState().initCanvas([], [], { x: 0, y: 0, zoom: 1 }, projectB);
    pendingRequests.get('keep-running')?.onProgress?.(64, '采样中 64%');

    await useProjectStore.getState().switchProjectTab(projectA);
    const reopenedA = useProjectStore.getState().activeProject!;
    useCanvasStore.getState().initCanvas(reopenedA.nodes, reopenedA.edges, reopenedA.viewport, projectA);

    const nodeA1 = useCanvasStore.getState().nodes.find((n) => n.id === a1)!;
    const nodeA2 = useCanvasStore.getState().nodes.find((n) => n.id === a2)!;
    expect(nodeA1.data.status).toBe('generating');
    expect(nodeA1.data.progress).toBe(64);
    expect(nodeA2.data.status).toBe('generating');

    // Render unselected generating card and click its built-in stop button
    render(
      <ToastProvider>
        <ReactFlowProvider>
          <ImageNode id={a2} data={nodeA2.data} selected={false} />
        </ReactFlowProvider>
      </ToastProvider>
    );
    fireEvent.click(screen.getByTestId('node-card-cancel-generation'));

    expect(pendingRequests.get('to-cancel')?.signal?.aborted).toBe(true);
    expect(pendingRequests.get('keep-running')?.signal?.aborted).toBe(false);
    expect(useCanvasStore.getState().nodes.find((n) => n.id === a2)?.data.status).toBe('idle');

    pendingRequests.get('keep-running')!.resolve({
      imageUrl: 'https://example.com/kept.png',
      effectiveRatio: '1:1',
      effectiveQuality: 'high',
      effectiveFormat: 'png',
      format: 'png',
    });
    await Promise.all([genA1, genA2]);

    expect(useCanvasStore.getState().nodes.find((n) => n.id === a1)?.data.status).toBe('success');
    expect(useCanvasStore.getState().nodes.find((n) => n.id === a1)?.data.resultImageUrl).toBe('https://example.com/kept.png');
  });

  it('never leaves zombie generating status persisted on disk or after restart, and cancels orphaned generating nodes', async () => {
    // 1. Persisting while a task is generating must sanitize status on disk
    vi.spyOn(AIService, 'generateImage').mockImplementation(
      (_params, _config, _onProgress, signal) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener(
            'abort',
            () => reject(new DOMException('The operation was aborted', 'AbortError')),
            { once: true }
          );
        })
    );

    const projectId = await useProjectStore.getState().createProject('持久化测试');
    useCanvasStore.getState().initCanvas([], [], { x: 0, y: 0, zoom: 1 }, projectId);
    const nodeId = useCanvasStore.getState().addNode({ prompt: 'persist-sanitize' });
    void useCanvasStore.getState().triggerGeneration(nodeId);

    // Trigger an unrelated autosave while node is generating
    useCanvasStore.getState().updateNodeParams(nodeId, { prompt: 'persist-sanitize-updated' });
    await useCanvasStore.getState().flushAutoSave(projectId);

    const stored = await db.projects.get(projectId);
    expect(stored?.nodes[0].data.status).toBe('idle');
    expect(useCanvasStore.getState().nodes[0].data.status).toBe('generating');

    // 2. Simulate legacy database state containing a stale 'generating' node on restart
    cancelAllGenerationTasks();
    await db.projects.update(projectId, {
      nodes: [
        {
          id: 'stale-blank',
          type: 'imageNode',
          position: { x: 0, y: 0 },
          data: { title: '遗留节点1', status: 'generating', progress: 30, statusText: '卡住中', params: { prompt: 'x' } },
        },
        {
          id: 'stale-with-img',
          type: 'imageNode',
          position: { x: 100, y: 0 },
          data: { title: '遗留节点2', status: 'generating', resultImageUrl: '/outputs/prev.png', params: { prompt: 'y' } },
        },
      ] as any,
    });

    await useProjectStore.getState().openProject(projectId);
    const reopenedNodes = useProjectStore.getState().activeProject!.nodes;
    expect(reopenedNodes[0].data.status).toBe('idle');
    expect(reopenedNodes[0].data.progress).toBeUndefined();
    expect(reopenedNodes[1].data.status).toBe('success');

    // 3. Even if an orphaned node enters 'generating' in memory without a task, cancelGeneration must recover it
    useCanvasStore.getState().initCanvas(
      [
        {
          id: 'orphan-node',
          type: 'imageNode',
          position: { x: 0, y: 0 },
          data: { title: '孤儿节点', status: 'generating', progress: 50, params: { prompt: 'z' } },
        },
      ] as any,
      [],
      { x: 0, y: 0, zoom: 1 },
      projectId
    );
    // Simulate out-of-band state mutation leaving status='generating' without task entry
    useCanvasStore.setState((state) => ({
      nodes: state.nodes.map((n) => ({ ...n, data: { ...n.data, status: 'generating' } })),
    }));
    expect(useCanvasStore.getState().cancelGeneration('orphan-node')).toBe(true);
    expect(useCanvasStore.getState().nodes[0].data.status).toBe('idle');
  });

  it('isolates generation tasks by (projectId, nodeId) even when cloned canvases share identical node IDs', async () => {
    const signals: Record<string, AbortSignal | undefined> = {};
    const resolvers: Record<string, (val: any) => void> = {};
    vi.spyOn(AIService, 'generateImage').mockImplementation((params, _config, _onProgress, signal) => {
      signals[params.prompt] = signal;
      return new Promise((resolve, reject) => {
        resolvers[params.prompt] = resolve;
        signal?.addEventListener(
          'abort',
          () => reject(new DOMException('The operation was aborted', 'AbortError')),
          { once: true }
        );
      });
    });

    const projectA = await useProjectStore.getState().createProject('母版');
    useCanvasStore.getState().initCanvas([], [], { x: 0, y: 0, zoom: 1 }, projectA);
    const sharedNodeId = useCanvasStore.getState().addNode({ prompt: 'run-in-A' });
    await useCanvasStore.getState().flushAutoSave(projectA);

    const clonedB = (await useProjectStore.getState().cloneProject(projectA))!;
    const genA = useCanvasStore.getState().triggerGeneration(sharedNodeId);

    await useProjectStore.getState().switchProjectTab(clonedB);
    const projBData = useProjectStore.getState().activeProject!;
    useCanvasStore.getState().initCanvas(projBData.nodes, projBData.edges, projBData.viewport, clonedB);
    useCanvasStore.getState().updateNodeParams(sharedNodeId, { prompt: 'run-in-B' });
    const genB = useCanvasStore.getState().triggerGeneration(sharedNodeId);

    expect(signals['run-in-A']?.aborted).toBe(false);
    expect(signals['run-in-B']?.aborted).toBe(false);

    // Cancelling the node in Canvas B must not abort Canvas A's node with the same node.id
    expect(useCanvasStore.getState().cancelGeneration(sharedNodeId)).toBe(true);
    expect(signals['run-in-B']?.aborted).toBe(true);
    expect(signals['run-in-A']?.aborted).toBe(false);

    resolvers['run-in-A']({
      imageUrl: 'https://example.com/from-A.png',
      effectiveRatio: '1:1',
      effectiveQuality: 'high',
      effectiveFormat: 'png',
      format: 'png',
    });
    await Promise.all([genA, genB]);

    const storedA = await db.projects.get(projectA);
    expect(storedA?.nodes.find((n) => n.id === sharedNodeId)?.data.resultImageUrl).toBe('https://example.com/from-A.png');
  });

  it('aborts running TextNode reverse-prompt tasks cleanly via cancelGeneration', async () => {
    let textSignal: AbortSignal | undefined;
    vi.spyOn(AIService, 'reversePromptFromImage').mockImplementation((_url, config) => {
      textSignal = config?.signal;
      return new Promise((_resolve, reject) => {
        config?.signal?.addEventListener(
          'abort',
          () => reject(new DOMException('The operation was aborted', 'AbortError')),
          { once: true }
        );
      });
    });

    const projectId = await useProjectStore.getState().createProject('文本反推测试');
    useCanvasStore.getState().initCanvas([], [], { x: 0, y: 0, zoom: 1 }, projectId);
    const imgId = useCanvasStore.getState().addNode({ resultImageUrl: 'https://example.com/src.png' });
    const textId = useCanvasStore.getState().addTextNode({ parentId: imgId });

    const runPromise = useCanvasStore.getState().triggerTextGeneration(textId);
    expect(useCanvasStore.getState().nodes.find((n) => n.id === textId)?.data.status).toBe('generating');
    expect(textSignal?.aborted).toBe(false);

    expect(useCanvasStore.getState().cancelGeneration(textId)).toBe(true);
    expect(textSignal?.aborted).toBe(true);
    await runPromise;

    expect(useCanvasStore.getState().nodes.find((n) => n.id === textId)?.data.status).toBe('idle');
  });

  it('supports high concurrency across 3 canvases, exposes background tab progress indicator, and batch-cancels selected nodes', async () => {
    const resolvers = new Map<string, (value: any) => void>();
    const signals = new Map<string, AbortSignal | undefined>();

    vi.spyOn(AIService, 'generateImage').mockImplementation((params, _config, _onProgress, signal) => {
      signals.set(params.prompt, signal);
      return new Promise((resolve, reject) => {
        resolvers.set(params.prompt, resolve);
        signal?.addEventListener(
          'abort',
          () => reject(new DOMException('The operation was aborted', 'AbortError')),
          { once: true }
        );
      });
    });

    const projectIds: string[] = [];
    const nodeIdsByProject = new Map<string, string[]>();
    const promises: Promise<void>[] = [];

    for (let c = 0; c < 3; c++) {
      const pid = await useProjectStore.getState().createProject(`画布 ${c + 1}`);
      projectIds.push(pid);
      useCanvasStore.getState().initCanvas([], [], { x: 0, y: 0, zoom: 1 }, pid);
      const ids: string[] = [];
      for (let i = 0; i < 3; i++) {
        const nid = useCanvasStore.getState().addNode({ prompt: `c${c}-n${i}` });
        ids.push(nid);
      }
      nodeIdsByProject.set(pid, ids);
      await useCanvasStore.getState().flushAutoSave(pid);
      for (const nid of ids) {
        promises.push(useCanvasStore.getState().triggerGeneration(nid));
      }
    }

    expect(resolvers.size).toBe(9);
    for (const sig of signals.values()) expect(sig?.aborted).toBe(false);

    // Topbar indicates background tasks on Project 1 & 2 while Project 3 is active
    render(
      <ToastProvider>
        <AppWindowTopbar />
        <BatchActionBar />
      </ToastProvider>
    );
    expect(screen.getAllByLabelText('正在生成 3 项').length).toBe(3);

    // Select two nodes on Canvas 3 and click batch cancel
    const c3Ids = nodeIdsByProject.get(projectIds[2])!;
    useCanvasStore.getState().setSelectedNodeIds([c3Ids[0], c3Ids[1]]);
    const stopBatchBtn = await screen.findByRole('button', { name: /终止生成 \(2\)/ });
    fireEvent.click(stopBatchBtn);

    expect(signals.get('c2-n0')?.aborted).toBe(true);
    expect(signals.get('c2-n1')?.aborted).toBe(true);
    expect(signals.get('c2-n2')?.aborted).toBe(false);
    expect(signals.get('c0-n0')?.aborted).toBe(false);

    // Resolve all remaining 7 concurrent tasks across the 3 canvases
    for (const [prompt, resolve] of resolvers.entries()) {
      if (!signals.get(prompt)?.aborted) {
        resolve({
          imageUrl: `https://example.com/${prompt}.png`,
          effectiveRatio: '1:1',
          effectiveQuality: 'high',
          effectiveFormat: 'png',
          format: 'png',
        });
      }
    }
    await Promise.all(promises);

    // Verify background canvases 1 and 2 received all 3 images each
    for (const c of [0, 1]) {
      const stored = await db.projects.get(projectIds[c]);
      expect(stored?.nodes.every((n: any) => n.data.status === 'success')).toBe(true);
      expect(stored?.nodes.map((n: any) => n.data.resultImageUrl)).toEqual([
        `https://example.com/c${c}-n0.png`,
        `https://example.com/c${c}-n1.png`,
        `https://example.com/c${c}-n2.png`,
      ]);
    }

    // Canvas 3 kept 2 cancelled idle nodes and 1 completed node
    const c3Nodes = useCanvasStore.getState().nodes;
    expect(c3Nodes.find((n) => n.id === c3Ids[0])?.data.status).toBe('idle');
    expect(c3Nodes.find((n) => n.id === c3Ids[1])?.data.status).toBe('idle');
    expect(c3Nodes.find((n) => n.id === c3Ids[2])?.data.resultImageUrl).toBe('https://example.com/c2-n2.png');
  });
});
