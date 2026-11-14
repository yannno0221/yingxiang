import { create } from 'zustand';
import { ProjectData, ProjectMetadata } from '../types';
import { db } from '../db';
import { SAMPLE_ARTWORKS } from '../assets/presets';

interface ProjectState {
  projects: ProjectMetadata[];
  activeProjectId: string | null;
  activeProject: ProjectData | null;
  isLoading: boolean;

  loadProjects: () => Promise<void>;
  createProject: (name: string, description?: string) => Promise<string>;
  openProject: (id: string) => Promise<void>;
  closeProject: () => void;
  deleteProject: (id: string) => Promise<void>;
  updateProjectMeta: (id: string, partial: Partial<ProjectMetadata>) => Promise<void>;
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  projects: [],
  activeProjectId: null,
  activeProject: null,
  isLoading: true,

  loadProjects: async () => {
    set({ isLoading: true });
    try {
      let list = await db.projects.toArray();
      
      // If fresh database, create an inspiring sample starter canvas project
      if (list.length === 0) {
        const starterProject: ProjectData = {
          id: 'proj-starter-demo',
          name: 'AI 赛博视觉探索工作台',
          description: '包含文生图、图生图演化血统连线与抠图特性的初始示例画布',
          thumbnailUrl: SAMPLE_ARTWORKS[0].url,
          nodeCount: 2,
          createdAt: Date.now() - 3600000,
          updatedAt: Date.now(),
          viewport: { x: 120, y: 100, zoom: 0.85 },
          nodes: [
            {
              id: 'node-root-1',
              type: 'imageNode',
              position: { x: 100, y: 120 },
              data: {
                title: '主体概念设计 (Root)',
                status: 'success',
                resultImageUrl: SAMPLE_ARTWORKS[0].url,
                width: 420,
                height: 480,
                createdAt: Date.now() - 3600000,
                params: {
                  prompt: SAMPLE_ARTWORKS[0].prompt,
                  aspectRatio: '16:9',
                  quality: 'hd',
                  model: 'dall-e-3',
                },
              },
            },
            {
              id: 'node-evolve-2',
              type: 'imageNode',
              position: { x: 620, y: 120 },
              data: {
                title: '光影变体演化 (Child)',
                status: 'success',
                resultImageUrl: SAMPLE_ARTWORKS[1].url,
                width: 420,
                height: 480,
                createdAt: Date.now() - 1800000,
                parentId: 'node-root-1',
                params: {
                  prompt: 'Evolved version with ethereal volumetric starlight, masterwork digital painting',
                  aspectRatio: '1:1',
                  quality: 'hd',
                  model: 'dall-e-3',
                  sourceImageUrl: SAMPLE_ARTWORKS[0].url,
                  denoisingStrength: 0.65,
                },
              },
            },
          ],
          edges: [
            {
              id: 'edge-1-2',
              source: 'node-root-1',
              target: 'node-evolve-2',
              type: 'smoothstep',
              animated: true,
              style: { stroke: '#6366f1', strokeWidth: 3 },
            },
          ],
        };

        await db.projects.add(starterProject);
        list = [starterProject];
      }

      set({
        projects: list.sort((a, b) => b.updatedAt - a.updatedAt),
        isLoading: false,
      });
    } catch (e) {
      console.error('Failed to load projects from DB:', e);
      set({ isLoading: false });
    }
  },

  createProject: async (name: string, description?: string) => {
    const newId = `proj-${Date.now()}`;
    const newProject: ProjectData = {
      id: newId,
      name: name.trim() || '未命名无限画布',
      description: description || '新创建的 AI 空间化创作画布',
      thumbnailUrl: '',
      nodeCount: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      viewport: { x: 250, y: 150, zoom: 1 },
      nodes: [],
      edges: [],
    };

    await db.projects.add(newProject);
    set((state) => ({
      projects: [newProject, ...state.projects],
      activeProjectId: newId,
      activeProject: newProject,
    }));

    return newId;
  },

  openProject: async (id: string) => {
    set({ isLoading: true });
    try {
      const proj = await db.projects.get(id);
      if (proj) {
        set({
          activeProjectId: id,
          activeProject: proj,
          isLoading: false,
        });
      }
    } catch (e) {
      console.error('Failed to open project:', e);
      set({ isLoading: false });
    }
  },

  closeProject: () => {
    set({ activeProjectId: null, activeProject: null });
  },

  deleteProject: async (id: string) => {
    await db.projects.delete(id);
    set((state) => {
      const remaining = state.projects.filter((p) => p.id !== id);
      return {
        projects: remaining,
        activeProjectId: state.activeProjectId === id ? null : state.activeProjectId,
        activeProject: state.activeProject?.id === id ? null : state.activeProject,
      };
    });
  },

  updateProjectMeta: async (id: string, partial: Partial<ProjectMetadata>) => {
    await db.projects.update(id, { ...partial, updatedAt: Date.now() });
    set((state) => ({
      projects: state.projects.map((p) =>
        p.id === id ? { ...p, ...partial, updatedAt: Date.now() } : p
      ),
      activeProject:
        state.activeProject?.id === id
          ? { ...state.activeProject, ...partial, updatedAt: Date.now() }
          : state.activeProject,
    }));
  },
}));
