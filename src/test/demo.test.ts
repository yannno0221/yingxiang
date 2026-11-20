import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useProjectStore } from '../store/projectStore';
import { db } from '../db';
import { SAMPLE_ARTWORKS } from '../assets/presets';

describe('Interactive Demo Suite & Starter Canvas Topology', () => {
  beforeEach(() => {
    useProjectStore.setState({ projects: [], activeProjectId: null, activeProject: null });
  });

  it('should initialize rich demo starter projects if database is empty', async () => {
    // Mock db.projects.toArray returning empty array
    vi.spyOn(db.projects, 'toArray').mockResolvedValueOnce([]);
    const bulkAddSpy = vi.spyOn(db.projects, 'bulkAdd').mockResolvedValueOnce([] as any);

    await useProjectStore.getState().loadProjects();

    const { projects } = useProjectStore.getState();
    expect(projects.length).toBe(3);

    // Project 1: AI Cyber workbench with full suite of advanced features
    const cyberProject = projects.find((p) => p.id === 'proj-starter-demo') as any;
    expect(cyberProject).toBeDefined();
    expect(cyberProject?.nodes.length).toBe(7);
    expect(cyberProject?.edges.length).toBe(4);

    // Verify sample sticky note node
    const welcomeNote = cyberProject?.nodes.find((n: any) => n.id === 'node-note-welcome');
    expect(welcomeNote).toBeDefined();
    expect(welcomeNote?.type).toBe('stickyNoteNode');
    expect(welcomeNote?.data.color).toBe('amber');

    // Verify sample frame node
    const sampleFrame = cyberProject?.nodes.find((n: any) => n.id === 'frame-sample-1');
    expect(sampleFrame).toBeDefined();
    expect(sampleFrame?.type).toBe('groupFrameNode');
    expect(sampleFrame?.data.childNodeIds).toEqual(['node-evolve-2', 'node-inpaint-3']);

    // Verify root node with variations and favorite star
    const rootNode = cyberProject?.nodes.find((n: any) => n.id === 'node-root-1');
    expect(rootNode).toBeDefined();
    expect(rootNode?.data.isFavorite).toBe(true);
    expect(rootNode?.data.variations.length).toBe(3);

    // Verify parent-child lineage connections
    const evolveNode = cyberProject?.nodes.find((n: any) => n.id === 'node-evolve-2');
    const inpaintNode = cyberProject?.nodes.find((n: any) => n.id === 'node-inpaint-3');
    const outpaintNode = cyberProject?.nodes.find((n: any) => n.id === 'node-outpaint-4');
    const upscaleNode = cyberProject?.nodes.find((n: any) => n.id === 'node-upscale-5');

    expect(evolveNode?.data.parentId).toBe('node-root-1');
    expect(inpaintNode?.data.parentId).toBe('node-evolve-2');
    expect(outpaintNode?.data.parentId).toBe('node-root-1');
    expect(upscaleNode?.data.parentId).toBe('node-root-1');

    // Verify edge relationship labels
    expect(cyberProject.edges[0].label).toBe('🌿 图生图衍生');
    expect(cyberProject.edges[1].label).toBe('🖌️ 局部重绘');
    expect(cyberProject.edges[2].label).toBe('↔️ 画幅外扩');
    expect(cyberProject.edges[3].label).toBe('🔍 2x 细节放大');

    // Project 2 & 3
    expect(projects.find((p) => p.id === 'proj-solarpunk')).toBeDefined();
    expect(projects.find((p) => p.id === 'proj-ecommerce')).toBeDefined();
  });

  it('should auto-migrate existing demo project if it lacks variations or sticky note', async () => {
    // Old demo lacking variations & sticky note
    const oldDemo: any = {
      id: 'proj-starter-demo',
      name: 'Old Demo',
      nodes: [
        {
          id: 'node-root-1',
          type: 'imageNode',
          data: { title: 'Old Root' }, // No variations
        },
      ],
      edges: [],
    };

    vi.spyOn(db.projects, 'toArray').mockResolvedValueOnce([oldDemo]);
    const putSpy = vi.spyOn(db.projects, 'put').mockResolvedValueOnce('proj-starter-demo' as any);

    await useProjectStore.getState().loadProjects();

    expect(putSpy).toHaveBeenCalled();
    const demo = useProjectStore.getState().projects.find((p) => p.id === 'proj-starter-demo');
    expect(demo?.name).toContain('全功能示范');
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

  it('should open demo project and ensure it is updated to latest template', async () => {
    const putSpy = vi.spyOn(db.projects, 'put').mockResolvedValueOnce('proj-starter-demo' as any);

    await useProjectStore.getState().openDemoProject();
    expect(putSpy).toHaveBeenCalled();
    expect(useProjectStore.getState().activeProjectId).toBe('proj-starter-demo');
    expect(useProjectStore.getState().activeProject?.nodes.length).toBe(7);
  });
});
