import { afterEach, describe, expect, it, vi } from 'vitest';
import { db } from '../db';
import { ImageCacheService } from '../services/imageCache';
import { useCanvasStore } from '../store/canvasStore';
import { useProjectStore } from '../store/projectStore';

const project: any = {
  id: 'web-save-safety-project', name: 'Web save safety', nodes: [], edges: [],
  createdAt: 1, updatedAt: 1, viewport: { x: 0, y: 0, zoom: 1 },
};

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  delete window.__IS_DESKTOP__;
});

describe('Web image persistence safety', () => {
  it('does not serialize inline originals into the project when IndexedDB asset storage fails', async () => {
    vi.useFakeTimers();
    window.__IS_DESKTOP__ = false;
    const node: any = {
      id: 'web-save-safety-node', type: 'imageNode', position: { x: 0, y: 0 },
      data: { title: 'Large image', status: 'success', params: {}, variations: [] },
    };
    useCanvasStore.setState({ nodes: [node], edges: [], viewport: project.viewport, isSaving: false, saveStatusText: '已与本地同步' });
    useProjectStore.setState({ activeProjectId: project.id, activeProject: project, projects: [project] } as any);
    const saveProject = vi.spyOn(db.projects, 'update');
    vi.spyOn(ImageCacheService, 'persistNodeImages').mockRejectedValue(new Error('QuotaExceededError'));
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    useCanvasStore.getState().updateNodeData(node.id, { resultImageUrl: 'data:image/png;base64,very-large-image' });
    await Promise.resolve();
    await Promise.resolve();
    useCanvasStore.getState().triggerAutoSave();
    await vi.advanceTimersByTimeAsync(700);

    expect(saveProject).not.toHaveBeenCalled();
    expect(useCanvasStore.getState().nodes[0].data.resultImageUrl).toMatch(/^data:image\/png;base64,/);
    expect(useCanvasStore.getState().saveStatusText).toBe('图片仍未安全存储，已暂停工程同步');
  });
});
