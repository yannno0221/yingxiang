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

    // Project 1: AI Cyber workbench with multi-branch evolution tree and group frame
    const cyberProject = projects.find((p) => p.id === 'proj-starter-demo') as any;
    expect(cyberProject).toBeDefined();
    expect(cyberProject?.nodes.length).toBe(5);
    expect(cyberProject?.edges.length).toBe(3);

    // Verify sample frame node
    const sampleFrame = cyberProject?.nodes.find((n: any) => n.id === 'frame-sample-1');
    expect(sampleFrame).toBeDefined();
    expect(sampleFrame?.type).toBe('groupFrameNode');
    expect(sampleFrame?.data.childNodeIds).toEqual(['node-evolve-2', 'node-inpaint-3']);

    // Verify parent-child lineage connections
    const rootNode = cyberProject?.nodes.find((n: any) => n.id === 'node-root-1');
    const evolveNode = cyberProject?.nodes.find((n: any) => n.id === 'node-evolve-2');
    const inpaintNode = cyberProject?.nodes.find((n: any) => n.id === 'node-inpaint-3');
    const outpaintNode = cyberProject?.nodes.find((n: any) => n.id === 'node-outpaint-4');

    expect(rootNode).toBeDefined();
    expect(evolveNode?.data.parentId).toBe('node-root-1');
    expect(inpaintNode?.data.parentId).toBe('node-evolve-2');
    expect(outpaintNode?.data.parentId).toBe('node-root-1');

    // Project 2 & 3
    expect(projects.find((p) => p.id === 'proj-solarpunk')).toBeDefined();
    expect(projects.find((p) => p.id === 'proj-ecommerce')).toBeDefined();
  });

  it('should open and close projects cleanly', async () => {
    const mockProj: any = {
      id: 'test-p',
      name: '测试画板',
      nodes: [],
      edges: [],
      viewport: { x: 0, y: 0, zoom: 1 },
      updatedAt: Date.now(),
    };
    vi.spyOn(db.projects, 'get').mockResolvedValueOnce(mockProj);

    await useProjectStore.getState().openProject('test-p');
    expect(useProjectStore.getState().activeProjectId).toBe('test-p');
    expect(useProjectStore.getState().activeProject?.name).toBe('测试画板');

    useProjectStore.getState().closeProject();
    expect(useProjectStore.getState().activeProjectId).toBeNull();
    expect(useProjectStore.getState().activeProject).toBeNull();
  });
});
