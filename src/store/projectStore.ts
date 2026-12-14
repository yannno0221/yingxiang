import { create } from 'zustand';
import { ProjectData, ProjectMetadata } from '../types';
import { db } from '../db';
import { ImageCacheService } from '../services/imageCache';
import { isWebImageAssetRef } from '../services/webImageAssets';
import { getLatestProjectCover, inferProjectThumbnailSource } from '../services/projectCovers';
import { NativeBackendBridge } from '../services/nativeBackendBridge';
import { DesktopAdapter } from '../services/desktopAdapter';
import {
  cancelGenerationTasksForProject,
  flushActiveCanvasSave,
  notifyActiveCanvasClosed,
  reconcileLoadedNodesWithTasks,
  sanitizeNodesForPersistence,
  waitForProjectMutations,
} from './generationRegistry';
import { useCanvasWorkspaceStore } from './canvasWorkspaceStore';
import { useAgentStore } from './agentStore';

interface ProjectState {
  projects: ProjectMetadata[];
  openProjectIds: string[];
  activeProjectId: string | null;
  activeProject: ProjectData | null;
  isLoading: boolean;

  loadProjects: () => Promise<void>;
  createProject: (name: string, description?: string) => Promise<string>;
  openProject: (id: string) => Promise<void>;
  switchProjectTab: (id: string | null) => Promise<void>;
  closeProjectTab: (id: string) => Promise<void>;
  closeProject: () => void;
  deleteProject: (id: string) => Promise<void>;
  cloneProject: (id: string) => Promise<string | null>;
  renameProject: (id: string, newName: string, description?: string) => Promise<void>;
  updateProjectMeta: (id: string, partial: Partial<ProjectMetadata>) => Promise<void>;
  updateAutomaticProjectThumbnail: (id: string, imageUrl: string) => Promise<void>;
  resetProjectThumbnailToAuto: (id: string) => Promise<void>;
}

const BUILTIN_SAMPLE_PROJECT_IDS = new Set(['proj-starter-demo', 'proj-solarpunk', 'proj-ecommerce']);

const toProjectMetadata = (project: Partial<ProjectData> & { id: string; name: string }): ProjectMetadata => ({
  id: project.id,
  name: project.name,
  description: project.description,
  thumbnailUrl: project.thumbnailUrl || '',
  thumbnailSource: project.thumbnailSource || 'auto',
  nodeCount: project.nodeCount || 0,
  createdAt: project.createdAt || Date.now(),
  updatedAt: project.updatedAt || Date.now(),
  viewport: project.viewport || { x: 0, y: 0, zoom: 1 },
});

export const useProjectStore = create<ProjectState>((set, get) => ({
  projects: [],
  openProjectIds: [],
  activeProjectId: null,
  activeProject: null,
  isLoading: true,

  loadProjects: async () => {
    set({ isLoading: true });
    try {
      let cards = await db.projectCards.toArray();
      let legacyProjects: ProjectData[] = [];
      if (cards.length === 0) {
        // One-time v5 migration: old projects contain full image graphs. Only
        // deserialize them while the lightweight card table is empty.
        legacyProjects = await db.projects.toArray();
      } else {
        const projectIds = await db.projects.toCollection().primaryKeys();
        const cardIds = new Set(await db.projectCards.toCollection().primaryKeys());
        const missingIds = projectIds.filter((id) => !cardIds.has(id as string));
        legacyProjects = (await Promise.all(missingIds.map((id) => db.projects.get(id)))).filter(Boolean) as ProjectData[];
      }

      const retiredIds = new Set(legacyProjects.filter((project) => BUILTIN_SAMPLE_PROJECT_IDS.has(project.id)).map((project) => project.id));
      if (cards.length) {
        const retiredCardIds = cards.filter((project) => BUILTIN_SAMPLE_PROJECT_IDS.has(project.id)).map((project) => project.id);
        retiredCardIds.forEach((id) => retiredIds.add(id));
      }
      if (retiredIds.size) {
        const ids = [...retiredIds];
        await Promise.all([db.projects.bulkDelete(ids), db.projectCards.bulkDelete(ids)]);
        if (DesktopAdapter.isDesktop) {
          await Promise.allSettled(ids.map((projectId) => NativeBackendBridge.deleteSqliteProject(projectId)));
        }
      }

      if (legacyProjects.length) {
        const migratedCards = await Promise.all(legacyProjects
          .filter((project) => !retiredIds.has(project.id))
          .map(async (project) => {
            const nodes = await ImageCacheService.restoreProjectNodes(project.nodes || []);
            const imageUrlsChanged = nodes.some((node, index) => {
              const previous = project.nodes?.[index]?.data || {};
              const current = node.data || {};
              if (['resultImageUrl', 'sourceImageUrl', 'inputImageUrl', 'sketchDataUrl', 'originalImageUrl', 'annotationPreviewUrl', 'annotationMaskDataUrl', 'annotationSourceImageUrl'].some((key) => previous[key] !== current[key])) return true;
              if (previous.params?.sourceImageUrl !== current.params?.sourceImageUrl) return true;
              const oldRefs = previous.params?.referenceImages || [];
              if ((current.params?.referenceImages || []).some((ref: any, refIndex: number) => ref.imageUrl !== oldRefs[refIndex]?.imageUrl)) return true;
              const oldVariations = previous.variations || [];
              return (current.variations || []).some((variation: any, variationIndex: number) =>
                variation.imageUrl !== oldVariations[variationIndex]?.imageUrl,
              );
            });
            const thumbnailSource = inferProjectThumbnailSource(project);
            const latestCover = thumbnailSource === 'auto' ? getLatestProjectCover({ nodes }) : null;
            let thumbnailUrl = latestCover?.imageUrl || project.thumbnailUrl || '';
            if (latestCover?.imageUrl?.startsWith('data:image/')) {
              const coverNode = nodes.find((node: any) => node?.data?.resultImageUrl === latestCover.imageUrl);
              if (coverNode?.data?.resultImageUrl?.startsWith('/outputs/') || isWebImageAssetRef(coverNode?.data?.resultImageUrl)) {
                thumbnailUrl = coverNode.data.resultImageUrl;
              }
            }
            if (thumbnailUrl.startsWith('data:image/') || /^https?:\/\//i.test(thumbnailUrl)) {
              try { thumbnailUrl = await ImageCacheService.cacheImage('project-cover::' + project.id, thumbnailUrl); } catch {}
            }
            const hasUnstoredImages = nodes.some((node) => ImageCacheService.hasInlineImageData(node.data)) || thumbnailUrl.startsWith('data:image/');
            const updatedAt = Date.now();
            const metadata = toProjectMetadata({ ...project, thumbnailSource, thumbnailUrl: hasUnstoredImages ? '' : thumbnailUrl });
            const patch: Partial<ProjectMetadata> = {};
            if (project.thumbnailSource !== thumbnailSource) patch.thumbnailSource = thumbnailSource;
            if (project.thumbnailUrl !== metadata.thumbnailUrl) patch.thumbnailUrl = metadata.thumbnailUrl;
            if (!hasUnstoredImages) {
              await db.projects.update(project.id, {
                ...(imageUrlsChanged ? { nodes } : {}),
                ...patch,
                ...(imageUrlsChanged || Object.keys(patch).length ? { updatedAt } : {}),
              });
            }
            if (imageUrlsChanged && !hasUnstoredImages && DesktopAdapter.isDesktop) {
              void NativeBackendBridge.syncToSqlite({
                project: {
                  id: project.id,
                  title: project.name,
                  description: project.description,
                  viewport: project.viewport,
                  createdAt: project.createdAt,
                  updatedAt,
                },
                nodes,
                edges: project.edges || [],
              });
            }
            await ImageCacheService.pruneOutputBackedCaches(nodes);
            return metadata;
          }));
        if (migratedCards.length) await db.projectCards.bulkPut(migratedCards);
      }

      cards = await db.projectCards.toArray();
      cards = await Promise.all(cards.map(async (card) => {
        if (!card.thumbnailUrl?.startsWith('data:image/')) return card;
        try {
          const thumbnailUrl = await ImageCacheService.cacheImage('project-cover::' + card.id, card.thumbnailUrl);
          await db.projectCards.update(card.id, { thumbnailUrl });
          await db.projects.update(card.id, { thumbnailUrl });
          return { ...card, thumbnailUrl };
        } catch (error) {
          console.warn('Could not move project cover into Blob storage:', error);
          return { ...card, thumbnailUrl: '' };
        }
      }));
      try { localStorage.removeItem('last_active_project_id'); } catch {}
      set((state) => {
        const sorted = cards.sort((a, b) => b.updatedAt - a.updatedAt);
        const validIds = new Set(sorted.map((item) => item.id));
        return {
          projects: sorted,
          openProjectIds: state.openProjectIds.filter((id) => validIds.has(id)),
          activeProjectId: null,
          activeProject: null,
          isLoading: false,
        };
      });
    } catch (error) {
      console.error('Failed to load projects from DB:', error);
      set({ isLoading: false });
    }
  },

  createProject: async (name: string, description?: string) => {
    const previousActiveId = get().activeProjectId;
    if (previousActiveId) {
      useCanvasWorkspaceStore.getState().captureProjectWorkspace(previousActiveId);
      await flushActiveCanvasSave(previousActiveId);
    }
    const newId = `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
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

    const { nodes: _nodes, edges: _edges, ...metadata } = newProject;
    await db.transaction('rw', db.projects, db.projectCards, async () => {
      await db.projects.add(newProject);
      await db.projectCards.put(metadata);
    });
    set((state) => ({
      projects: [metadata, ...state.projects],
      openProjectIds: state.openProjectIds.includes(newId) ? state.openProjectIds : [...state.openProjectIds, newId],
      activeProjectId: newId,
      activeProject: newProject,
    }));
    await useCanvasWorkspaceStore.getState().activateProjectWorkspace(newId);

    return newId;
  },

  openProject: async (id: string) => {
    const previousActiveId = get().activeProjectId;
    if (previousActiveId && previousActiveId !== id) {
      useCanvasWorkspaceStore.getState().captureProjectWorkspace(previousActiveId);
      await flushActiveCanvasSave(previousActiveId);
    }
    set({ isLoading: true });
    try {
      await waitForProjectMutations(id);
      const storedProject = await db.projects.get(id);
      if (storedProject) {
        const sourceNodes = storedProject.nodes || [];
        // Prefer validated local output files over large inline Base64 payloads.
        const restoredNodes = await ImageCacheService.restoreProjectNodes(sourceNodes);
        const nodes = reconcileLoadedNodesWithTasks(restoredNodes, id);
        const staleGeneratingCleaned = restoredNodes.some(
          (node, index) => node?.data?.status === 'generating' && nodes[index]?.data?.status !== 'generating'
        );
        const imageUrlsChanged = nodes.some((node, index) => {
          const previous = sourceNodes[index]?.data || {};
          const current = node.data || {};
          if (['resultImageUrl', 'originalImageUrl', 'sourceImageUrl', 'inputImageUrl', 'sketchDataUrl', 'annotationPreviewUrl', 'annotationMaskDataUrl', 'annotationSourceImageUrl'].some((key) => previous[key] !== current[key])) return true;
          if (previous.params?.sourceImageUrl !== current.params?.sourceImageUrl) return true;
          const previousRefs = previous.params?.referenceImages || [];
          if ((current.params?.referenceImages || []).some((reference: any, referenceIndex: number) => reference.imageUrl !== previousRefs[referenceIndex]?.imageUrl)) return true;
          const previousVariations = previous.variations || [];
          const currentVariations = current.variations || [];
          const variationsChanged = currentVariations.some((variation: any, variationIndex: number) =>
            variation.imageUrl !== previousVariations[variationIndex]?.imageUrl,
          );
          if (variationsChanged) return true;
          const previousBatch = previous.batchImages || [];
          return (current.batchImages || []).some((item: any, batchIndex: number) => item.imageUrl !== previousBatch[batchIndex]?.imageUrl);
        });
        let thumbnailUrl = storedProject.thumbnailUrl;
        if (storedProject.thumbnailSource === 'auto' && (thumbnailUrl?.startsWith('data:image/') || isWebImageAssetRef(thumbnailUrl))) {
          const coverIndex = sourceNodes.findIndex((node: any) => node?.data?.resultImageUrl === thumbnailUrl);
          const restoredCover = coverIndex >= 0 ? nodes[coverIndex]?.data?.resultImageUrl : undefined;
          if (restoredCover && (restoredCover.startsWith('/outputs/') || isWebImageAssetRef(restoredCover))) thumbnailUrl = restoredCover;
        }
        if (thumbnailUrl && (thumbnailUrl.startsWith('data:image/') || /^https?:\/\//i.test(thumbnailUrl))) {
          try { thumbnailUrl = await ImageCacheService.cacheImage('project-cover::' + id, thumbnailUrl); } catch {}
        }
        const proj = { ...storedProject, nodes, thumbnailUrl };
        const hasUnstoredImages = nodes.some((node) => ImageCacheService.hasInlineImageData(node.data)) || Boolean(thumbnailUrl?.startsWith('data:image/'));
        if ((imageUrlsChanged || staleGeneratingCleaned || thumbnailUrl !== storedProject.thumbnailUrl) && !hasUnstoredImages) {
          const updatedAt = Date.now();
          const persistedNodes = sanitizeNodesForPersistence(nodes, id);
          await db.transaction('rw', db.projects, db.projectCards, async () => {
            await db.projects.update(id, {
              nodes: persistedNodes,
              thumbnailUrl,
              nodeCount: persistedNodes.length,
              updatedAt,
            });
            await db.projectCards.update(id, { thumbnailUrl, nodeCount: persistedNodes.length, updatedAt });
          });
          if (DesktopAdapter.isDesktop) {
            void NativeBackendBridge.syncToSqlite({
              project: {
                id,
                title: proj.name,
                description: proj.description,
                viewport: proj.viewport,
                createdAt: proj.createdAt,
                updatedAt: Date.now(),
              },
              nodes: persistedNodes,
              edges: proj.edges || [],
            });
          }
          await ImageCacheService.pruneOutputBackedCaches(persistedNodes);
          set((state) => ({
            projects: state.projects.map((project) => project.id === id
              ? { ...project, thumbnailUrl, nodeCount: persistedNodes.length, updatedAt: Date.now() }
              : project),
          }));
        }
        try { localStorage.setItem('last_active_project_id', id); } catch {}
        set((state) => ({
          openProjectIds: state.openProjectIds.includes(id) ? state.openProjectIds : [...state.openProjectIds, id],
          activeProjectId: id,
          activeProject: proj,
          isLoading: false,
        }));
        await useCanvasWorkspaceStore.getState().activateProjectWorkspace(id);
      }
    } catch (e) {
      console.error('Failed to open project:', e);
      set({ isLoading: false });
    }
  },

  switchProjectTab: async (id: string | null) => {
    if (!id) {
      get().closeProject();
      return;
    }
    if (get().activeProjectId === id) return;
    await get().openProject(id);
  },

  closeProjectTab: async (id: string) => {
    const state = get();
    const index = state.openProjectIds.indexOf(id);
    const nextOpenIds = state.openProjectIds.filter((openId) => openId !== id);
    if (state.activeProjectId !== id) {
      set({ openProjectIds: nextOpenIds });
      return;
    }
    const nextActiveId = nextOpenIds[index] || nextOpenIds[index - 1] || null;
    set({ openProjectIds: nextOpenIds });
    if (nextActiveId) {
      await get().openProject(nextActiveId);
    } else {
      get().closeProject();
    }
  },

  closeProject: () => {
    const previousActiveId = get().activeProjectId;
    if (previousActiveId) {
      useCanvasWorkspaceStore.getState().captureProjectWorkspace(previousActiveId);
      void flushActiveCanvasSave(previousActiveId);
    }
    try {
      localStorage.removeItem('last_active_project_id');
    } catch {}
    notifyActiveCanvasClosed();
    set({ activeProjectId: null, activeProject: null });
    void useCanvasWorkspaceStore.getState().activateProjectWorkspace(null);
  },

  deleteProject: async (id: string) => {
    cancelGenerationTasksForProject(id);
    await waitForProjectMutations(id);
    try {
      if (get().activeProjectId === id) {
        localStorage.removeItem('last_active_project_id');
      }
    } catch {}
    await db.transaction('rw', db.projects, db.projectCards, async () => {
      await db.projects.delete(id);
      await db.projectCards.delete(id);
    });
    if (DesktopAdapter.isDesktop) await NativeBackendBridge.deleteSqliteProject(id);
    useCanvasWorkspaceStore.getState().deleteProjectWorkspace(id);
    void useAgentStore.getState().deleteSessionsForProject(id);
    const wasActive = get().activeProjectId === id;
    set((state) => {
      const remaining = state.projects.filter((p) => p.id !== id);
      return {
        projects: remaining,
        openProjectIds: state.openProjectIds.filter((openId) => openId !== id),
        activeProjectId: state.activeProjectId === id ? null : state.activeProjectId,
        activeProject: state.activeProject?.id === id ? null : state.activeProject,
      };
    });
    if (wasActive) {
      void useCanvasWorkspaceStore.getState().activateProjectWorkspace(null);
    }
  },

  cloneProject: async (id: string) => {
    try {
      const source = await db.projects.get(id);
      if (!source) return null;

      const clonedNodes = await ImageCacheService.restoreProjectNodes(source.nodes || []);
      const newId = `proj-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
      const clonedProject: ProjectData = {
        ...source,
        id: newId,
        name: `${source.name} (副本)`,
        nodes: clonedNodes,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      if (source.thumbnailSource === 'auto' && source.thumbnailUrl?.startsWith('data:image/')) {
        const coverNode = clonedNodes.find((node: any) => node?.data?.resultImageUrl?.startsWith('/outputs/'));
        if (coverNode && source.nodes?.some((node: any) => node?.id === coverNode.id && node?.data?.resultImageUrl === source.thumbnailUrl)) {
          clonedProject.thumbnailUrl = coverNode.data.resultImageUrl;
        }
      }

      const { nodes: _nodes, edges: _edges, ...clonedMetadata } = clonedProject;
      await db.transaction('rw', db.projects, db.projectCards, async () => {
        await db.projects.add(clonedProject);
        await db.projectCards.put(clonedMetadata);
      });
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
    const updatedAt = Date.now();
    const currentCard = get().projects.find((project) => project.id === id);
    const storedProject = currentCard ? null : await db.projects.get(id);
    const cardBase = currentCard ? toProjectMetadata(currentCard) : (storedProject ? toProjectMetadata(storedProject) : null);
    await db.transaction('rw', db.projects, db.projectCards, async () => {
      await db.projects.update(id, { ...partial, updatedAt });
      if (cardBase) await db.projectCards.put({ ...cardBase, ...partial, updatedAt });
    });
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
