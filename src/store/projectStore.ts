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
  cloneProject: (id: string) => Promise<string | null>;
  renameProject: (id: string, newName: string, description?: string) => Promise<void>;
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
      
      // If fresh database, populate inspiring sample demo projects
      if (list.length === 0) {
        const starterProject: ProjectData = {
          id: 'proj-starter-demo',
          name: 'AI 赛博视觉探索工作台',
          description: '包含文生图、图生图演化血统连线、局部重绘与抠图特性的初始示例画布',
          thumbnailUrl: SAMPLE_ARTWORKS[0].url,
          nodeCount: 4,
          createdAt: Date.now() - 3600000 * 2,
          updatedAt: Date.now(),
          viewport: { x: 80, y: 80, zoom: 0.75 },
          nodes: [
            {
              id: 'frame-sample-1',
              type: 'groupFrameNode',
              position: { x: 590, y: 40 },
              style: { width: 1060, height: 580, zIndex: -1 },
              data: {
                title: '光影变体与重绘演化编组 (Frame)',
                color: 'purple',
                width: 1060,
                height: 580,
                isCollapsed: false,
                childNodeIds: ['node-evolve-2', 'node-inpaint-3'],
                createdAt: Date.now() - 1000000,
              },
            },
            {
              id: 'node-root-1',
              type: 'imageNode',
              position: { x: 100, y: 180 },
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
              position: { x: 640, y: 100 },
              data: {
                title: '光影变体演化 (Child)',
                status: 'success',
                resultImageUrl: SAMPLE_ARTWORKS[1].url,
                width: 420,
                height: 480,
                createdAt: Date.now() - 1800000,
                parentId: 'node-root-1',
                frameId: 'frame-sample-1',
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
            {
              id: 'node-inpaint-3',
              type: 'imageNode',
              position: { x: 1180, y: 100 },
              data: {
                title: '局部重绘分支 (Inpainted)',
                status: 'success',
                resultImageUrl: SAMPLE_ARTWORKS[3].url,
                width: 420,
                height: 480,
                createdAt: Date.now() - 900000,
                parentId: 'node-evolve-2',
                frameId: 'frame-sample-1',
                params: {
                  prompt: 'Wearing glowing cybernetic gold visor goggles with crystalline reflections',
                  aspectRatio: '1:1',
                  quality: 'hd',
                  model: 'dall-e-3',
                  sourceImageUrl: SAMPLE_ARTWORKS[1].url,
                  denoisingStrength: 0.8,
                },
              },
            },
            {
              id: 'node-outpaint-4',
              type: 'imageNode',
              position: { x: 640, y: 640 },
              data: {
                title: '画幅向右外扩分支 (Outpainted)',
                status: 'success',
                resultImageUrl: SAMPLE_ARTWORKS[2].url,
                width: 420,
                height: 480,
                createdAt: Date.now() - 500000,
                parentId: 'node-root-1',
                params: {
                  prompt: 'Panoramic wide solarpunk vertical floating city horizon at sunset',
                  aspectRatio: '16:9',
                  quality: 'hd',
                  model: 'dall-e-3',
                  sourceImageUrl: SAMPLE_ARTWORKS[0].url,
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
            {
              id: 'edge-2-3',
              source: 'node-evolve-2',
              target: 'node-inpaint-3',
              type: 'smoothstep',
              animated: true,
              style: { stroke: '#ec4899', strokeWidth: 3 },
            },
            {
              id: 'edge-1-4',
              source: 'node-root-1',
              target: 'node-outpaint-4',
              type: 'smoothstep',
              animated: true,
              style: { stroke: '#0ea5e9', strokeWidth: 3 },
            },
          ],
        };

        const project2: ProjectData = {
          id: 'proj-solarpunk',
          name: '索拉朋克生态浮空城概念',
          description: '建筑透视与自然光合作用装置视觉探索',
          thumbnailUrl: SAMPLE_ARTWORKS[2].url,
          nodeCount: 2,
          createdAt: Date.now() - 86400000,
          updatedAt: Date.now() - 3600000,
          viewport: { x: 100, y: 100, zoom: 0.9 },
          nodes: [
            {
              id: 'sp-1',
              type: 'imageNode',
              position: { x: 100, y: 120 },
              data: {
                title: '浮空城全景 (Scene)',
                status: 'success',
                resultImageUrl: SAMPLE_ARTWORKS[2].url,
                width: 420,
                height: 480,
                createdAt: Date.now() - 86400000,
                params: {
                  prompt: SAMPLE_ARTWORKS[2].prompt,
                  aspectRatio: '16:9',
                  quality: 'hd',
                  model: 'dall-e-3',
                },
              },
            },
          ],
          edges: [],
        };

        const project3: ProjectData = {
          id: 'proj-ecommerce',
          name: '智能穿戴硬件与极简场景演化',
          description: '包含白底抠图与生活化场景演变的分支动线',
          thumbnailUrl: SAMPLE_ARTWORKS[3].url,
          nodeCount: 2,
          createdAt: Date.now() - 86400000 * 2,
          updatedAt: Date.now() - 7200000,
          viewport: { x: 100, y: 100, zoom: 0.9 },
          nodes: [
            {
              id: 'ec-1',
              type: 'imageNode',
              position: { x: 100, y: 120 },
              data: {
                title: '极简产品三维渲染 (Studio)',
                status: 'success',
                resultImageUrl: SAMPLE_ARTWORKS[3].url,
                width: 420,
                height: 480,
                createdAt: Date.now() - 86400000 * 2,
                params: {
                  prompt: SAMPLE_ARTWORKS[3].prompt,
                  aspectRatio: '1:1',
                  quality: 'hd',
                  model: 'dall-e-3',
                },
              },
            },
          ],
          edges: [],
        };

        await db.projects.bulkAdd([starterProject, project2, project3]);
        list = [starterProject, project2, project3];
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

  cloneProject: async (id: string) => {
    try {
      const source = await db.projects.get(id);
      if (!source) return null;

      const newId = `proj-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
      const clonedProject: ProjectData = {
        ...source,
        id: newId,
        name: `${source.name} (副本)`,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      await db.projects.add(clonedProject);
      set((state) => ({
        projects: [
          {
            id: clonedProject.id,
            name: clonedProject.name,
            description: clonedProject.description,
            thumbnailUrl: clonedProject.thumbnailUrl,
            nodeCount: clonedProject.nodeCount,
            createdAt: clonedProject.createdAt,
            updatedAt: clonedProject.updatedAt,
            viewport: clonedProject.viewport,
          },
          ...state.projects,
        ],
      }));
      return newId;
    } catch (e) {
      console.error('Failed to clone project:', e);
      return null;
    }
  },

  renameProject: async (id: string, newName: string, description?: string) => {
    const updatePayload: Partial<ProjectMetadata> = {
      name: newName.trim(),
      updatedAt: Date.now(),
    };
    if (description !== undefined) {
      updatePayload.description = description.trim();
    }
    await get().updateProjectMeta(id, updatePayload);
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
