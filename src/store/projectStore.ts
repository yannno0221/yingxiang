import { create } from 'zustand';
import { ProjectData, ProjectMetadata } from '../types';
import { db } from '../db';
import { ImageCacheService } from '../services/imageCache';
import { getLatestProjectCover, inferProjectThumbnailSource } from '../services/projectCovers';
import { NativeBackendBridge } from '../services/nativeBackendBridge';
import { DesktopAdapter } from '../services/desktopAdapter';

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
  updateAutomaticProjectThumbnail: (id: string, imageUrl: string) => Promise<void>;
  resetProjectThumbnailToAuto: (id: string) => Promise<void>;
}

const BUILTIN_SAMPLE_PROJECT_IDS = new Set(['proj-starter-demo', 'proj-solarpunk', 'proj-ecommerce']);

export const useProjectStore = create<ProjectState>((set, get) => ({
  projects: [],
  activeProjectId: null,
  activeProject: null,
  isLoading: true,

  loadProjects: async () => {
    set({ isLoading: true });
    try {
      let list = await db.projects.toArray();

      // Remove only the three retired bundled examples. User-created projects remain untouched.
      const retiredSamples = list.filter((project) => BUILTIN_SAMPLE_PROJECT_IDS.has(project.id)).map((project) => project.id);
      if (retiredSamples.length) {
        await db.projects.bulkDelete(retiredSamples);
        if (DesktopAdapter.isDesktop) {
          await Promise.allSettled(retiredSamples.map((projectId) => NativeBackendBridge.deleteSqliteProject(projectId)));
        }
        list = list.filter((project) => !BUILTIN_SAMPLE_PROJECT_IDS.has(project.id));
      }

      // Backfill automatic covers for existing user projects that have generated images.
      list = await Promise.all(list.map(async (project) => {
        const thumbnailSource = inferProjectThumbnailSource(project);
        const latestCover = thumbnailSource === 'auto' ? getLatestProjectCover(project) : null;
        const thumbnailUrl = latestCover?.imageUrl || project.thumbnailUrl || '';
        const needsSourceMigration = project.thumbnailSource !== thumbnailSource;
        const needsCoverUpdate = thumbnailSource === 'auto' && Boolean(latestCover) && project.thumbnailUrl !== thumbnailUrl;
        if (needsSourceMigration || needsCoverUpdate) {
          await db.projects.update(project.id, {
            ...(needsSourceMigration ? { thumbnailSource } : {}),
            ...(needsCoverUpdate ? { thumbnailUrl } : {}),
          });
          return { ...project, thumbnailSource, thumbnailUrl };
        }
        return project;
      }));

      // Every fresh launch starts in the project hall. The last project is never
      // silently reopened; users choose a project explicitly from the dashboard.
      try { localStorage.removeItem('last_active_project_id'); } catch {}

      set({
        projects: list.sort((a, b) => b.updatedAt - a.updatedAt),
        activeProjectId: null,
        activeProject: null,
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
      thumbnailSource: 'auto',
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
      const storedProject = await db.projects.get(id);
      if (storedProject) {
        // Resolve cached generated/reference/variation assets before mounting the canvas.
        const proj = { ...storedProject, nodes: await ImageCacheService.restoreProjectNodes(storedProject.nodes || []) };
        try { localStorage.setItem('last_active_project_id', id); } catch {}
        set({ activeProjectId: id, activeProject: proj, isLoading: false });


      }
    } catch (e) {
      console.error('Failed to open project:', e);
      set({ isLoading: false });
    }
  },

  closeProject: () => {
    try {
      localStorage.removeItem('last_active_project_id');
    } catch {}
    set({ activeProjectId: null, activeProject: null });
  },

  deleteProject: async (id: string) => {
    try {
      if (get().activeProjectId === id) {
        localStorage.removeItem('last_active_project_id');
      }
    } catch {}
    await db.projects.delete(id);
    if (DesktopAdapter.isDesktop) await NativeBackendBridge.deleteSqliteProject(id);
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
            thumbnailSource: clonedProject.thumbnailSource,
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

  updateAutomaticProjectThumbnail: async (id: string, imageUrl: string) => {
    const state = get();
    const project = state.projects.find((item) => item.id === id) || (state.activeProject?.id === id ? state.activeProject : null);
    if (!project || inferProjectThumbnailSource(project) === 'manual') return;
    await get().updateProjectMeta(id, { thumbnailUrl: imageUrl, thumbnailSource: 'auto' });
  },

  resetProjectThumbnailToAuto: async (id: string) => {
    const project = await db.projects.get(id);
    if (!project) return;
    const latestCover = getLatestProjectCover(project);
    await get().updateProjectMeta(id, {
      thumbnailUrl: latestCover?.imageUrl || '',
      thumbnailSource: 'auto',
    });
  },
}));
