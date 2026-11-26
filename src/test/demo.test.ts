import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { useProjectStore } from '../store/projectStore';
import { db } from '../db';
import { NativeBackendBridge } from '../services/nativeBackendBridge';
import { DesktopAdapter } from '../services/desktopAdapter';

describe('Project hall sample cleanup and lifecycle', () => {
  afterEach(() => vi.restoreAllMocks());

  beforeEach(async () => {
    await db.projectCards.clear();
    useProjectStore.setState({ projects: [], activeProjectId: null, activeProject: null });
  });

  it('does not populate bundled sample projects on a fresh database', async () => {
    vi.spyOn(db.projects, 'toArray').mockResolvedValueOnce([]);
    const bulkAddSpy = vi.spyOn(db.projects, 'bulkAdd');
    await useProjectStore.getState().loadProjects();
    expect(useProjectStore.getState().projects).toEqual([]);
    expect(bulkAddSpy).not.toHaveBeenCalled();
  });

  it('removes only retired bundled sample ids and preserves user projects', async () => {
    const projects: any[] = [
      { id: 'proj-starter-demo', name: 'Bundled sample', nodes: [], edges: [], updatedAt: 1 },
      { id: 'proj-solarpunk', name: 'Bundled sample two', nodes: [], edges: [], updatedAt: 2 },
      { id: 'proj-user-kept', name: 'My work', nodes: [], edges: [], updatedAt: 3 },
    ];
    vi.spyOn(db.projects, 'toArray').mockResolvedValueOnce(projects);
    const bulkDeleteSpy = vi.spyOn(db.projects, 'bulkDelete').mockResolvedValueOnce(undefined as any);
    vi.spyOn(DesktopAdapter, 'isDesktop', 'get').mockReturnValue(true);
    const sqliteDeleteSpy = vi.spyOn(NativeBackendBridge, 'deleteSqliteProject').mockResolvedValue({ success: true, message: 'removed' });
    await useProjectStore.getState().loadProjects();
    expect(bulkDeleteSpy).toHaveBeenCalledWith(['proj-starter-demo', 'proj-solarpunk']);
    expect(sqliteDeleteSpy).toHaveBeenCalledWith('proj-starter-demo');
    expect(sqliteDeleteSpy).toHaveBeenCalledWith('proj-solarpunk');
    expect(useProjectStore.getState().projects.map((project) => project.id)).toEqual(['proj-user-kept']);
  });

  it('deletes a project from IndexedDB and its desktop SQLite mirror only on desktop', async () => {
    const project = { id: 'project-delete', name: 'Delete me', nodes: [], edges: [], createdAt: 1, updatedAt: 2 } as any;
    const deleteDb = vi.spyOn(db.projects, 'delete').mockResolvedValue(undefined as any);
    const deleteSqlite = vi.spyOn(NativeBackendBridge, 'deleteSqliteProject').mockResolvedValue({ success: true, message: 'removed' });
    vi.spyOn(DesktopAdapter, 'isDesktop', 'get').mockReturnValue(true);
    useProjectStore.setState({ projects: [project], activeProjectId: project.id, activeProject: project });

    await useProjectStore.getState().deleteProject(project.id);

    expect(deleteDb).toHaveBeenCalledWith(project.id);
    expect(deleteSqlite).toHaveBeenCalledWith(project.id);
    expect(useProjectStore.getState().projects).toEqual([]);
    expect(useProjectStore.getState().activeProject).toBeNull();
  });
  it('keeps large node graphs out of dashboard project metadata', async () => {
    const heavyProject: any = {
      id: 'proj-heavy', name: 'Heavy project', nodeCount: 1, createdAt: 1, updatedAt: 2,
      viewport: { x: 0, y: 0, zoom: 1 }, thumbnailUrl: '',
      nodes: [{ id: 'large-image', type: 'imageNode', data: { resultImageUrl: 'data:image/png;base64,' + 'a'.repeat(1000) } }],
      edges: [],
    };
    vi.spyOn(db.projects, 'toArray').mockResolvedValueOnce([heavyProject]);
    await useProjectStore.getState().loadProjects();

    expect(useProjectStore.getState().projects[0]).toMatchObject({ id: heavyProject.id, name: heavyProject.name });
    expect(useProjectStore.getState().projects[0]).not.toHaveProperty('nodes');
    expect(useProjectStore.getState().projects[0]).not.toHaveProperty('edges');
  });

  it('migrates legacy projects to lightweight cards once and avoids full graph reads on later launches', async () => {
    const project: any = {
      id: 'proj-card-migration', name: 'Card migration', description: 'metadata-only hall',
      thumbnailUrl: '', thumbnailSource: 'auto', nodeCount: 2, createdAt: 1, updatedAt: 2,
      viewport: { x: 0, y: 0, zoom: 1 }, nodes: [{ id: 'large-node', type: 'imageNode', data: { prompt: 'legacy' } }], edges: [],
    };
    await db.projects.clear();
    await db.projectCards.clear();
    await db.projects.add(project);
    const fullGraphRead = vi.spyOn(db.projects, 'toArray');

    await useProjectStore.getState().loadProjects();
    expect(fullGraphRead).toHaveBeenCalledTimes(1);
    expect(useProjectStore.getState().projects[0]).toMatchObject({ id: project.id, name: project.name });
    expect(useProjectStore.getState().projects[0]).not.toHaveProperty('nodes');
    expect(await db.projectCards.get(project.id)).toMatchObject({ id: project.id, nodeCount: 2 });

    await useProjectStore.getState().loadProjects();
    expect(fullGraphRead).toHaveBeenCalledTimes(1);
    expect(useProjectStore.getState().projects[0]).not.toHaveProperty('nodes');
  });

  it('always starts in the project hall instead of restoring a previously open canvas', async () => {
    const project: any = { id: 'proj-previous', name: 'Previous canvas', nodeCount: 0, createdAt: 1, updatedAt: 2, nodes: [], edges: [] };
    vi.spyOn(db.projects, 'toArray').mockResolvedValueOnce([project]);
    localStorage.setItem('last_active_project_id', project.id);

    await useProjectStore.getState().loadProjects();

    expect(useProjectStore.getState().activeProjectId).toBeNull();
    expect(useProjectStore.getState().activeProject).toBeNull();
    expect(localStorage.getItem('last_active_project_id')).toBeNull();
  });

  it('should open and close projects cleanly', async () => {
    const mockProj: any = {
      id: 'proj-test',
      name: 'Test Project',
      nodes: [],
      edges: [],
      viewport: { x: 0, y: 0, zoom: 1 },
    };

    vi.spyOn(db.projects, 'get').mockResolvedValueOnce(mockProj);

    await useProjectStore.getState().openProject('proj-test');
    expect(useProjectStore.getState().activeProjectId).toBe('proj-test');
    expect(useProjectStore.getState().activeProject?.name).toBe('Test Project');

    useProjectStore.getState().closeProject();
    expect(useProjectStore.getState().activeProjectId).toBeNull();
    expect(useProjectStore.getState().activeProject).toBeNull();
  });

});
