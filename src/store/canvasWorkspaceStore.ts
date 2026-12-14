import { create } from 'zustand';
import { useAgentStore } from './agentStore';
import { useCanvasStore } from './canvasStore';

export type PanelDockMode = 'docked' | 'floating';

export interface ProjectWorkspaceSnapshot {
  isSidecarOpen: boolean;
  sidecarMode: PanelDockMode;
  sidecarWidth: number;
  floatingPosition: { x: number; y: number };
  floatingSize: { width: number; height: number };
  activeSessionId: string | null;

  isGalleryOpen: boolean;
  galleryMode: PanelDockMode;
  galleryWidth: number;
  galleryHeight: number;
  galleryPosition: { x: number; y: number };
  galleryScope: string;
  gallerySearchQuery: string;
  galleryOnlyFavorites: boolean;

  selectedNodeId: string | null;
  selectedNodeIds: string[];
}

const WORKSPACE_STORAGE_KEY = 'yx_canvas_workspaces_v1';

const getDefaultFloatingPosition = () => ({
  x: typeof window !== 'undefined' ? Math.max(20, window.innerWidth - 440) : 900,
  y: 72,
});

export const createDefaultProjectWorkspaceSnapshot = (): ProjectWorkspaceSnapshot => ({
  isSidecarOpen: false,
  sidecarMode: 'docked',
  sidecarWidth: 380,
  floatingPosition: getDefaultFloatingPosition(),
  floatingSize: { width: 420, height: 620 },
  activeSessionId: null,

  isGalleryOpen: false,
  galleryMode: 'docked',
  galleryWidth: 480,
  galleryHeight: 680,
  galleryPosition: { x: 12, y: 64 },
  galleryScope: 'current',
  gallerySearchQuery: '',
  galleryOnlyFavorites: false,

  selectedNodeId: null,
  selectedNodeIds: [],
});

const loadPersistedWorkspaces = (): Record<string, ProjectWorkspaceSnapshot> => {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Partial<ProjectWorkspaceSnapshot>>;
    if (!parsed || typeof parsed !== 'object') return {};
    const result: Record<string, ProjectWorkspaceSnapshot> = {};
    for (const [projectId, entry] of Object.entries(parsed)) {
      if (!projectId || !entry || typeof entry !== 'object') continue;
      const defaults = createDefaultProjectWorkspaceSnapshot();
      result[projectId] = {
        ...defaults,
        ...entry,
        isSidecarOpen: Boolean(entry.isSidecarOpen),
        isGalleryOpen: Boolean(entry.isGalleryOpen),
        sidecarMode: entry.sidecarMode === 'floating' ? 'floating' : 'docked',
        galleryMode: entry.galleryMode === 'floating' ? 'floating' : 'docked',
        floatingPosition:
          entry.floatingPosition && typeof entry.floatingPosition.x === 'number' && typeof entry.floatingPosition.y === 'number'
            ? entry.floatingPosition
            : defaults.floatingPosition,
        floatingSize:
          entry.floatingSize && typeof entry.floatingSize.width === 'number' && typeof entry.floatingSize.height === 'number'
            ? entry.floatingSize
            : defaults.floatingSize,
        galleryPosition:
          entry.galleryPosition && typeof entry.galleryPosition.x === 'number' && typeof entry.galleryPosition.y === 'number'
            ? entry.galleryPosition
            : defaults.galleryPosition,
        selectedNodeIds: Array.isArray(entry.selectedNodeIds) ? entry.selectedNodeIds : [],
        selectedNodeId: typeof entry.selectedNodeId === 'string' ? entry.selectedNodeId : null,
      };
    }
    return result;
  } catch {
    return {};
  }
};

const persistWorkspaces = (workspaces: Record<string, ProjectWorkspaceSnapshot>) => {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(workspaces));
  } catch {
    // Ignore quota or storage restriction errors
  }
};

interface CanvasWorkspaceState {
  workspacesByProject: Record<string, ProjectWorkspaceSnapshot>;
  pendingRestoreSelection: {
    projectId: string;
    selectedNodeId: string | null;
    selectedNodeIds: string[];
  } | null;

  // Active canvas history gallery UI state
  isGalleryOpen: boolean;
  galleryMode: PanelDockMode;
  galleryWidth: number;
  galleryHeight: number;
  galleryPosition: { x: number; y: number };
  galleryScope: string;
  gallerySearchQuery: string;
  galleryOnlyFavorites: boolean;

  setGalleryOpen: (open: boolean) => void;
  toggleGallery: () => void;
  setGalleryMode: (mode: PanelDockMode) => void;
  setGalleryWidth: (width: number) => void;
  setGalleryHeight: (height: number) => void;
  setGalleryPosition: (pos: { x: number; y: number }) => void;
  setGalleryScope: (scope: string) => void;
  setGallerySearchQuery: (query: string) => void;
  setGalleryOnlyFavorites: (only: boolean | ((current: boolean) => boolean)) => void;

  captureProjectWorkspace: (projectId: string | null | undefined) => void;
  activateProjectWorkspace: (nextProjectId: string | null) => Promise<void>;
  updateProjectActiveSessionId: (projectId: string | null | undefined, sessionId: string | null) => void;
  consumePendingSelection: (
    projectId: string | null | undefined,
  ) => { selectedNodeId: string | null; selectedNodeIds: string[] } | null;
  deleteProjectWorkspace: (projectId: string) => void;
  resetWorkspaceState: () => void;
}

const initialDefaults = createDefaultProjectWorkspaceSnapshot();

export const useCanvasWorkspaceStore = create<CanvasWorkspaceState>((set, get) => ({
  workspacesByProject: loadPersistedWorkspaces(),
  pendingRestoreSelection: null,

  isGalleryOpen: initialDefaults.isGalleryOpen,
  galleryMode: initialDefaults.galleryMode,
  galleryWidth: initialDefaults.galleryWidth,
  galleryHeight: initialDefaults.galleryHeight,
  galleryPosition: initialDefaults.galleryPosition,
  galleryScope: initialDefaults.galleryScope,
  gallerySearchQuery: initialDefaults.gallerySearchQuery,
  galleryOnlyFavorites: initialDefaults.galleryOnlyFavorites,

  setGalleryOpen: (open) => set({ isGalleryOpen: open }),
  toggleGallery: () => set((state) => ({ isGalleryOpen: !state.isGalleryOpen })),
  setGalleryMode: (mode) => set({ galleryMode: mode }),
  setGalleryWidth: (width) => set({ galleryWidth: width }),
  setGalleryHeight: (height) => set({ galleryHeight: height }),
  setGalleryPosition: (pos) => set({ galleryPosition: pos }),
  setGalleryScope: (scope) => set({ galleryScope: scope }),
  setGallerySearchQuery: (query) => set({ gallerySearchQuery: query }),
  setGalleryOnlyFavorites: (only) =>
    set((state) => ({
      galleryOnlyFavorites: typeof only === 'function' ? only(state.galleryOnlyFavorites) : only,
    })),

  captureProjectWorkspace: (projectId) => {
    if (!projectId) return;
    const agent = useAgentStore.getState();
    const gallery = get();
    const canvas = useCanvasStore.getState();
    const canvasMatchesProject = canvas.loadedProjectId === projectId;
    const existing = gallery.workspacesByProject[projectId] || createDefaultProjectWorkspaceSnapshot();

    const snapshot: ProjectWorkspaceSnapshot = {
      isSidecarOpen: agent.isSidecarOpen,
      sidecarMode: agent.sidecarMode,
      sidecarWidth: agent.sidecarWidth,
      floatingPosition: { ...agent.floatingPosition },
      floatingSize: { ...agent.floatingSize },
      activeSessionId: agent.activeSessionId,

      isGalleryOpen: gallery.isGalleryOpen,
      galleryMode: gallery.galleryMode,
      galleryWidth: gallery.galleryWidth,
      galleryHeight: gallery.galleryHeight,
      galleryPosition: { ...gallery.galleryPosition },
      galleryScope: gallery.galleryScope,
      gallerySearchQuery: gallery.gallerySearchQuery,
      galleryOnlyFavorites: gallery.galleryOnlyFavorites,

      selectedNodeId: canvasMatchesProject ? canvas.selectedNodeId : existing.selectedNodeId,
      selectedNodeIds: canvasMatchesProject ? [...canvas.selectedNodeIds] : [...existing.selectedNodeIds],
    };

    const nextMap = { ...gallery.workspacesByProject, [projectId]: snapshot };
    set({ workspacesByProject: nextMap });
    persistWorkspaces(nextMap);
  },

  activateProjectWorkspace: async (nextProjectId) => {
    if (!nextProjectId) {
      const defaults = createDefaultProjectWorkspaceSnapshot();
      set({
        isGalleryOpen: false,
        galleryMode: defaults.galleryMode,
        galleryWidth: defaults.galleryWidth,
        galleryHeight: defaults.galleryHeight,
        galleryPosition: defaults.galleryPosition,
        galleryScope: defaults.galleryScope,
        gallerySearchQuery: defaults.gallerySearchQuery,
        galleryOnlyFavorites: defaults.galleryOnlyFavorites,
        pendingRestoreSelection: null,
      });
      await useAgentStore.getState().applyProjectWorkspace(null, defaults);
      return;
    }

    const saved = get().workspacesByProject[nextProjectId] || createDefaultProjectWorkspaceSnapshot();
    set({
      isGalleryOpen: saved.isGalleryOpen,
      galleryMode: saved.galleryMode,
      galleryWidth: saved.galleryWidth,
      galleryHeight: saved.galleryHeight,
      galleryPosition: { ...saved.galleryPosition },
      galleryScope: saved.galleryScope,
      gallerySearchQuery: saved.gallerySearchQuery,
      galleryOnlyFavorites: saved.galleryOnlyFavorites,
      pendingRestoreSelection: {
        projectId: nextProjectId,
        selectedNodeId: saved.selectedNodeId,
        selectedNodeIds: [...saved.selectedNodeIds],
      },
    });
    await useAgentStore.getState().applyProjectWorkspace(nextProjectId, saved);
  },

  updateProjectActiveSessionId: (projectId, sessionId) => {
    if (!projectId) return;
    const state = get();
    const existing = state.workspacesByProject[projectId] || createDefaultProjectWorkspaceSnapshot();
    if (existing.activeSessionId === sessionId) return;
    const nextMap = {
      ...state.workspacesByProject,
      [projectId]: { ...existing, activeSessionId: sessionId },
    };
    set({ workspacesByProject: nextMap });
    persistWorkspaces(nextMap);
  },

  consumePendingSelection: (projectId) => {
    if (!projectId) return null;
    const pending = get().pendingRestoreSelection;
    if (!pending || pending.projectId !== projectId) return null;
    set({ pendingRestoreSelection: null });
    return {
      selectedNodeId: pending.selectedNodeId,
      selectedNodeIds: [...pending.selectedNodeIds],
    };
  },

  deleteProjectWorkspace: (projectId) => {
    const state = get();
    if (!(projectId in state.workspacesByProject)) return;
    const nextMap = { ...state.workspacesByProject };
    delete nextMap[projectId];
    set({ workspacesByProject: nextMap });
    persistWorkspaces(nextMap);
  },

  resetWorkspaceState: () => {
    const defaults = createDefaultProjectWorkspaceSnapshot();
    set({
      workspacesByProject: {},
      pendingRestoreSelection: null,
      isGalleryOpen: defaults.isGalleryOpen,
      galleryMode: defaults.galleryMode,
      galleryWidth: defaults.galleryWidth,
      galleryHeight: defaults.galleryHeight,
      galleryPosition: defaults.galleryPosition,
      galleryScope: defaults.galleryScope,
      gallerySearchQuery: defaults.gallerySearchQuery,
      galleryOnlyFavorites: defaults.galleryOnlyFavorites,
    });
  },
}));
