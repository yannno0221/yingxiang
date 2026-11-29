import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import { db } from '../db';
import { getLatestProjectCover, inferProjectThumbnailSource, collectProjectCoverChoices } from '../services/projectCovers';
import { ImageCacheService } from '../services/imageCache';
import { useProjectStore } from '../store/projectStore';

describe('Project cover selection and automatic cover flow', () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    await db.projectCards.clear();
    useProjectStore.setState({ projects: [], activeProjectId: null, activeProject: null });
  });

  it('selects the latest successful result or variation as the automatic cover', () => {
    const project = {
      nodes: [
        { id: 'old', type: 'imageNode', data: { title: '旧图', status: 'success', createdAt: 10, completedAt: 20, resultImageUrl: 'data:image/png;base64,old' } },
        { id: 'new', type: 'imageNode', data: { title: '新图', status: 'success', createdAt: 30, completedAt: 40, resultImageUrl: 'data:image/png;base64,new', variations: [{ id: 'v2', imageUrl: 'data:image/png;base64,latest', createdAt: 50 }] } },
        { id: 'imported', type: 'imageNode', data: { title: '导入参考图', status: 'success', createdAt: 90, resultImageUrl: 'data:image/png;base64,imported' } },
      ],
    };
    expect(getLatestProjectCover(project)?.imageUrl).toBe('data:image/png;base64,latest');
    expect(collectProjectCoverChoices(project).map((choice) => choice.imageUrl)).toEqual([
      'data:image/png;base64,imported',
      'data:image/png;base64,latest',
      'data:image/png;base64,new',
      'data:image/png;base64,old',
    ]);
    expect(inferProjectThumbnailSource({ nodes: project.nodes, thumbnailUrl: '' })).toBe('auto');
    expect(inferProjectThumbnailSource({ nodes: project.nodes, thumbnailUrl: 'https://example.com/manual.jpg' })).toBe('manual');
    expect(inferProjectThumbnailSource({ id: 'proj-user-saved-copy', nodes: project.nodes, thumbnailUrl: 'https://images.example/cover.png' })).toBe('manual');
  });

  it('fills an existing user project cover from its latest generated result', async () => {
    const project: any = {
      id: 'proj-existing-user', name: 'Existing canvas', thumbnailUrl: '', nodeCount: 2, createdAt: 1, updatedAt: 2,
      viewport: { x: 0, y: 0, zoom: 1 }, edges: [], nodes: [
        { id: 'older', type: 'imageNode', data: { title: 'Older', status: 'success', resultImageUrl: 'data:image/png;base64,older', completedAt: 10 } },
        { id: 'newer', type: 'imageNode', data: { title: 'Newer', status: 'success', resultImageUrl: 'data:image/png;base64,newer', completedAt: 20 } },
      ],
    };
    vi.spyOn(db.projects, 'toArray').mockResolvedValueOnce([project]);
    vi.spyOn(ImageCacheService, 'restoreProjectNodes').mockResolvedValue(project.nodes.map((node: any) => ({
      ...node, data: { ...node.data, resultImageUrl: `web-image://${node.id}` },
    })) as any);
    const updateSpy = vi.spyOn(db.projects, 'update').mockResolvedValue(1 as any);

    await useProjectStore.getState().loadProjects();

    expect(useProjectStore.getState().projects[0]).toMatchObject({ thumbnailUrl: 'web-image://newer', thumbnailSource: 'auto' });
    expect(updateSpy).toHaveBeenCalledWith(project.id, expect.objectContaining({ thumbnailUrl: 'web-image://newer', thumbnailSource: 'auto' }));
  });

  it('restores the most recent project image when automatic cover mode is selected', async () => {
    const project: any = {
      id: 'proj-auto-reset', name: 'Reset cover', thumbnailUrl: 'https://example.com/manual.png', thumbnailSource: 'manual',
      nodeCount: 1, createdAt: 1, updatedAt: 2, viewport: { x: 0, y: 0, zoom: 1 }, edges: [],
      nodes: [{ id: 'last', type: 'imageNode', data: { title: 'Latest', status: 'success', resultImageUrl: 'data:image/png;base64,latest', completedAt: 88 } }],
    };
    vi.spyOn(db.projects, 'get').mockResolvedValueOnce(project);
    const updateSpy = vi.spyOn(db.projects, 'update').mockResolvedValue(1 as any);
    useProjectStore.setState({ projects: [{ ...project, nodes: undefined }], activeProjectId: null, activeProject: null });

    await useProjectStore.getState().resetProjectThumbnailToAuto(project.id);

    expect(updateSpy).toHaveBeenCalledWith(project.id, expect.objectContaining({ thumbnailUrl: 'data:image/png;base64,latest', thumbnailSource: 'auto' }));
    expect(useProjectStore.getState().projects[0]).toMatchObject({ thumbnailUrl: 'data:image/png;base64,latest', thumbnailSource: 'auto' });
  });

  it('updates automatic covers but never overwrites a manual cover', async () => {
    const updateSpy = vi.spyOn(db.projects, 'update').mockResolvedValue(1 as any);
    const project = { id: 'proj-cover', name: '封面测试', thumbnailSource: 'auto' as const, thumbnailUrl: '', nodeCount: 0, createdAt: 1, updatedAt: 1, viewport: { x: 0, y: 0, zoom: 1 } };
    useProjectStore.setState({ projects: [project], activeProjectId: project.id, activeProject: { ...project, nodes: [], edges: [] } });

    await useProjectStore.getState().updateAutomaticProjectThumbnail(project.id, 'data:image/png;base64,auto');
    expect(updateSpy).toHaveBeenCalledWith(project.id, expect.objectContaining({ thumbnailUrl: 'data:image/png;base64,auto', thumbnailSource: 'auto' }));

    useProjectStore.setState({ projects: [{ ...project, thumbnailSource: 'manual', thumbnailUrl: 'data:image/png;base64,manual' }], activeProjectId: project.id, activeProject: { ...project, thumbnailSource: 'manual', thumbnailUrl: 'data:image/png;base64,manual', nodes: [], edges: [] } });
    updateSpy.mockClear();
    await useProjectStore.getState().updateAutomaticProjectThumbnail(project.id, 'data:image/png;base64,ignored');
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('exposes project cover controls in the dashboard', () => {
    const dashboard = fs.readFileSync('src/components/dashboard/ProjectDashboard.tsx', 'utf8');
    expect(dashboard).toContain('设置封面');
    expect(dashboard).toContain('accept="image/*"');
    expect(dashboard).toContain("thumbnailSource: 'manual'");
    expect(dashboard).toContain('使用最近生成图');
  });
});
