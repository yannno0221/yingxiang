import { afterEach, describe, expect, it, vi } from 'vitest';
import { db } from '../db';
import { ImageCacheService } from '../services/imageCache';
import { DesktopAdapter } from '../services/desktopAdapter';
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


  it('prevents desktop SQLite sync when Blob storage cannot persist an inline original', async () => {
    window.__IS_DESKTOP__ = true;
    const desktopProject: any = { ...project, id: 'desktop-save-safety-project' };
    const node: any = {
      id: 'desktop-save-safety-node', type: 'imageNode', position: { x: 0, y: 0 },
      data: { title: 'Large desktop image', status: 'success', params: {}, variations: [] },
    };
    await db.projects.clear();
    await db.projects.put({ ...desktopProject, nodes: [node] });
    await db.projectCards.put({ id: desktopProject.id, name: desktopProject.name, nodeCount: 1, createdAt: 1, updatedAt: 1, viewport: project.viewport });
    useCanvasStore.setState({ nodes: [node], edges: [], viewport: project.viewport, isSaving: false, saveStatusText: '已与本地同步' });
    useProjectStore.setState({ activeProjectId: desktopProject.id, activeProject: desktopProject, projects: [desktopProject] } as any);
    const saveProject = vi.spyOn(db.projects, 'update');
    const syncSqlite = vi.spyOn(NativeBackendBridge, 'syncToSqlite').mockResolvedValue({ success: true } as any);
    vi.spyOn(ImageCacheService, 'persistNodeImages').mockRejectedValue(new Error('QuotaExceededError'));
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    useCanvasStore.getState().updateNodeData(node.id, { resultImageUrl: 'data:image/png;base64,very-large-image' });
    await Promise.resolve();
    await Promise.resolve();
    useCanvasStore.getState().triggerAutoSave();
    await new Promise((resolve) => setTimeout(resolve, 700));

    expect(saveProject).not.toHaveBeenCalled();
    expect(syncSqlite).not.toHaveBeenCalled();
    expect(useCanvasStore.getState().nodes[0].data.resultImageUrl).toMatch(/^data:image\/png;base64,/);
    expect(useCanvasStore.getState().saveStatusText).toBe('图片仍未安全存储，已暂停工程同步');
  });

  it('persists desktop legacy image fields to Blob refs and SQLite during project restore', async () => {
    window.__IS_DESKTOP__ = true;
    const inline = 'data:image/png;base64,aGVsbG8=';
    const node: any = {
      id: 'desktop-legacy-asset-node', type: 'imageNode', position: { x: 1, y: 2 },
      data: { title: 'Legacy assets', status: 'idle', sourceImageUrl: inline, inputImageUrl: inline, sketchDataUrl: inline, params: {}, variations: [] },
    };
    const desktopProject: any = { ...project, id: 'desktop-legacy-asset-project', thumbnailUrl: inline, thumbnailSource: 'manual', nodes: [node], edges: [], nodeCount: 1 };
    await db.projects.put(desktopProject);
    await db.projectCards.put({ id: desktopProject.id, name: desktopProject.name, thumbnailUrl: inline, nodeCount: 1, createdAt: 1, updatedAt: 1, viewport: project.viewport });
    const syncSqlite = vi.spyOn(NativeBackendBridge, 'syncToSqlite').mockResolvedValue({ success: true } as any);

    expect(DesktopAdapter.isDesktop).toBe(true);
    await useProjectStore.getState().openProject(desktopProject.id);
    await Promise.resolve();

    const savedProject = (await db.projects.get(desktopProject.id))!;
    const savedNode = savedProject.nodes[0];
    expect(savedProject.thumbnailUrl).toMatch(/^web-image:\/\//);
    expect((await db.projectCards.get(desktopProject.id))?.thumbnailUrl).toMatch(/^web-image:\/\//);
    expect(savedNode.data.sourceImageUrl).toMatch(/^web-image:\/\//);
    expect(savedNode.data.inputImageUrl).toMatch(/^web-image:\/\//);
    expect(savedNode.data.sketchDataUrl).toMatch(/^web-image:\/\//);
    expect(syncSqlite).toHaveBeenCalledWith(expect.objectContaining({ nodes: [savedNode] }));
  });

  it('does not persist a desktop image node before its Blob asset is ready', async () => {
    window.__IS_DESKTOP__ = true;
    const persistImages = vi.spyOn(ImageCacheService, 'persistNodeImages').mockRejectedValue(new Error('QuotaExceededError'));
    const syncSqlite = vi.spyOn(NativeBackendBridge, 'syncToSqlite').mockResolvedValue({ success: true } as any);
    const triggerAutoSave = vi.spyOn(useCanvasStore.getState(), 'triggerAutoSave');
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    const nodeId = useCanvasStore.getState().addNode({ resultImageUrl: 'data:image/png;base64,very-large-image' });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(persistImages).toHaveBeenCalled();
    expect(triggerAutoSave).not.toHaveBeenCalled();
    expect(syncSqlite).not.toHaveBeenCalled();
    expect(useCanvasStore.getState().nodes.find((node) => node.id === nodeId)?.data.resultImageUrl).toMatch(/^data:image\/png;base64,/);
    expect(useCanvasStore.getState().saveStatusText).toBe('图片存储失败，画布工程暂未保存');
  });

  it('does not write a partially migrated desktop project when one inline asset fails', async () => {
    window.__IS_DESKTOP__ = true;
    const result = 'data:image/png;base64,b2s=';
    const source = 'data:image/png;base64,ZmFpbA==';
    const node: any = { id: 'partial-open-node', type: 'imageNode', position: { x: 0, y: 0 }, data: { resultImageUrl: result, sourceImageUrl: source, params: {}, variations: [] } };
    const desktopProject: any = { ...project, id: 'partial-open-project', nodes: [node], edges: [], nodeCount: 1 };
    await db.projects.put(desktopProject);
    await db.projectCards.put({ id: desktopProject.id, name: desktopProject.name, nodeCount: 1, createdAt: 1, updatedAt: 1, viewport: project.viewport });
    const updateProject = vi.spyOn(db.projects, 'update');
    const syncSqlite = vi.spyOn(NativeBackendBridge, 'syncToSqlite').mockResolvedValue({ success: true } as any);
    vi.spyOn(ImageCacheService, 'cacheImage').mockImplementation(async (_key, url) => {
      if (url === result) return 'web-image://stored-result';
      throw new Error('QuotaExceededError');
    });
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    await useProjectStore.getState().openProject(desktopProject.id);

    expect(updateProject).not.toHaveBeenCalled();
    expect(syncSqlite).not.toHaveBeenCalled();
    expect((await db.projects.get(desktopProject.id))?.nodes[0].data).toMatchObject({ resultImageUrl: result, sourceImageUrl: source });
  });

  it('does not mirror partially migrated first-run legacy projects into cards or SQLite', async () => {
    window.__IS_DESKTOP__ = true;
    const result = 'data:image/png;base64,b2s=';
    const source = 'data:image/png;base64,ZmFpbA==';
    const node: any = { id: 'partial-legacy-node', type: 'imageNode', position: { x: 0, y: 0 }, data: { resultImageUrl: result, sourceImageUrl: source, params: {}, variations: [] } };
    const legacyProject: any = { ...project, id: 'partial-legacy-project', nodes: [node], edges: [], nodeCount: 1 };
    await db.projectCards.clear();
    await db.projects.clear();
    await db.projects.put(legacyProject);
    const updateProject = vi.spyOn(db.projects, 'update');
    const putCards = vi.spyOn(db.projectCards, 'bulkPut');
    const syncSqlite = vi.spyOn(NativeBackendBridge, 'syncToSqlite').mockResolvedValue({ success: true } as any);
    vi.spyOn(ImageCacheService, 'cacheImage').mockImplementation(async (_key, url) => {
      if (url === result) return 'web-image://stored-result';
      throw new Error('QuotaExceededError');
    });
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    await useProjectStore.getState().loadProjects();

    expect(updateProject).not.toHaveBeenCalled();
    expect(putCards).toHaveBeenCalledWith([expect.objectContaining({ id: legacyProject.id, thumbnailUrl: '' })]);
    expect(syncSqlite).not.toHaveBeenCalled();
    expect((await db.projects.get(legacyProject.id))?.nodes[0].data).toMatchObject({ resultImageUrl: result, sourceImageUrl: source });
  });

  it('pauses desktop persistence while a legacy project cover is still inline', async () => {
    window.__IS_DESKTOP__ = true;
    const coverProject: any = { ...project, id: 'inline-cover-safety-project', thumbnailUrl: 'data:image/png;base64,very-large-cover' };
    await db.projects.clear();
    await db.projects.put(coverProject);
    await db.projectCards.put({ id: coverProject.id, name: coverProject.name, thumbnailUrl: coverProject.thumbnailUrl, nodeCount: 0, createdAt: 1, updatedAt: 1, viewport: project.viewport });
    useCanvasStore.setState({ nodes: [], edges: [], viewport: project.viewport, isSaving: false, saveStatusText: '已与本地同步' });
    useProjectStore.setState({ activeProjectId: coverProject.id, activeProject: coverProject, projects: [coverProject] } as any);
    const updateProject = vi.spyOn(db.projects, 'update');
    const syncSqlite = vi.spyOn(NativeBackendBridge, 'syncToSqlite').mockResolvedValue({ success: true } as any);
    vi.useFakeTimers();

    useCanvasStore.getState().triggerAutoSave();
    await vi.advanceTimersByTimeAsync(700);

    expect(updateProject).not.toHaveBeenCalled();
    expect(syncSqlite).not.toHaveBeenCalled();
    expect(useCanvasStore.getState().saveStatusText).toBe('图片仍未安全存储，已暂停工程同步');
  });
});
