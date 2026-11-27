import { afterEach, describe, expect, it, vi } from 'vitest';
import { db } from '../db';
import { ImageCacheService } from '../services/imageCache';
import { NativeBackendBridge } from '../services/nativeBackendBridge';
import { collectHistoryGalleryAssets } from '../services/historyGallery';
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
  it('saves the result prompt snapshot and restores it when the canvas is reopened', async () => {
    window.__IS_DESKTOP__ = false;
    const node: any = {
      id: 'prompt-reopen-node', type: 'imageNode', position: { x: 0, y: 0 },
      data: { title: 'Saved artwork', status: 'success', resultImageUrl: 'web-image://saved-asset', resultPrompt: 'The prompt used for this artwork', params: { prompt: 'Later prompt edit' }, createdAt: 1, completedAt: 2, width: 420, height: 480 },
    };
    const projectWithNode: any = { ...project, id: 'prompt-reopen-project', name: 'Prompt persistence', nodes: [node], nodeCount: 1 };
    await db.projects.put(projectWithNode);
    await db.projectCards.put({ id: projectWithNode.id, name: projectWithNode.name, nodeCount: 1, createdAt: 1, updatedAt: 2, viewport: project.viewport });
    useProjectStore.setState({ activeProjectId: projectWithNode.id, activeProject: projectWithNode, projects: [projectWithNode] } as any);
    useCanvasStore.setState({ nodes: [node], edges: [], viewport: project.viewport, isSaving: false, saveStatusText: '已与本地同步' });
    vi.spyOn(NativeBackendBridge, 'syncToSqlite').mockResolvedValue({ success: true } as any);

    useCanvasStore.getState().triggerAutoSave();
    await new Promise((resolve) => setTimeout(resolve, 750));
    expect((await db.projects.get(projectWithNode.id))?.nodes[0].data.resultPrompt).toBe('The prompt used for this artwork');
    useProjectStore.getState().closeProject();
    await useProjectStore.getState().openProject(projectWithNode.id);

    const reopened = useProjectStore.getState().activeProject!.nodes[0];
    expect(reopened.data.resultPrompt).toBe('The prompt used for this artwork');
    expect(collectHistoryGalleryAssets([reopened])[0].prompt).toBe('The prompt used for this artwork');
  });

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
