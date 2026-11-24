import { create } from 'zustand';
import { ProjectData, ProjectMetadata } from '../types';
import { db } from '../db';
import { SAMPLE_ARTWORKS } from '../assets/presets';
import { ImageCacheService } from '../services/imageCache';
import { getLatestProjectCover, inferProjectThumbnailSource } from '../services/projectCovers';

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
  resetStarterProject: () => Promise<void>;
  openDemoProject: () => Promise<void>;
}

export const STARTER_PROJECT_TEMPLATE: ProjectData = {
  id: 'proj-starter-demo',
  name: 'AI 赛博视觉探索工作台 (全功能示范)',
  description: '内置历史变体轮播时光机、灵感便签、智能画框编组、血统演化徽章与 2x 细节放大',
  thumbnailUrl: SAMPLE_ARTWORKS[0].url,
  thumbnailSource: 'manual',
  nodeCount: 6,
  createdAt: Date.now() - 3600000 * 2,
  updatedAt: Date.now(),
  viewport: { x: 80, y: 120, zoom: 0.72 },
  nodes: [
    // 1. 灵感便签注释节点 (Sticky Note)
    {
      id: 'node-note-welcome',
      type: 'stickyNoteNode',
      position: { x: 80, y: -220 },
      data: {
        title: '💡 欢迎体验 AI 无限画布 Pro (最新功能指引)',
        content:
          '✨ 本演示画布已为你预装全量特性，直接体验：\n' +
          '1. 🎞️【变体轮播】：看下方主图卡片，点击 < V1/3 > 左右切换历史版本，点「分叉」另存新节点！\n' +
          '2. ⭐️【星标收藏】：点击卡片左上角金色星标，或按 Ctrl+F 开启全局分类搜索\n' +
          '3. 📦【智能画框】：右侧已编组紫色智能画框，支持拉伸、折叠与批量出图\n' +
          '4. 🖼️【全画布海报导出】：点击顶栏【🖼️ 导出海报】，体验 2x 印刷级清晰度与彩带粒子特效！\n' +
          '5. 🎬【动态视频壁纸】：点击右上角【换肤与设置】上传本地 MP4/WebM 视频背景',
        color: 'amber',
        width: 440,
        height: 250,
        createdAt: Date.now() - 3600000,
      },
    },
    // 2. 根节点 (预置 3 个变体并点亮金色星标)
    {
      id: 'node-root-1',
      type: 'imageNode',
      position: { x: 80, y: 80 },
      data: {
        title: '主体概念设计 (Root · 3个历史变体)',
        status: 'success',
        resultImageUrl: SAMPLE_ARTWORKS[0].url,
        width: 420,
        height: 480,
        createdAt: Date.now() - 3600000,
        isFavorite: true,
        currentVariationIndex: 0,
        variations: [
          {
            id: 'var-1',
            imageUrl: SAMPLE_ARTWORKS[0].url,
            prompt: SAMPLE_ARTWORKS[0].prompt,
            aspectRatio: '16:9',
            createdAt: Date.now() - 3600000,
          },
          {
            id: 'var-2',
            imageUrl: SAMPLE_ARTWORKS[4].url,
            prompt: 'Cyberpunk street vendor stall with glowing steam, rainy reflective neon pavement',
            aspectRatio: '16:9',
            createdAt: Date.now() - 2400000,
          },
          {
            id: 'var-3',
            imageUrl: SAMPLE_ARTWORKS[1].url,
            prompt: 'Portrait of an ethereal spirit goddess surrounded by golden lotus petals',
            aspectRatio: '16:9',
            createdAt: Date.now() - 1200000,
          },
        ],
        params: {
          prompt: SAMPLE_ARTWORKS[0].prompt,
          aspectRatio: '16:9',
          quality: 'high',
          outputFormat: 'png',
          model: 'dall-e-3',
        },
      },
    },
    // 3. 智能画框容器 (Group Frame)
    {
      id: 'frame-sample-1',
      type: 'groupFrameNode',
      position: { x: 620, y: 40 },
      style: { width: 1080, height: 580, zIndex: -1 },
      data: {
        title: '光影变体与重绘演化编组 (Frame)',
        color: 'purple',
        width: 1080,
        height: 580,
        isCollapsed: false,
        childNodeIds: ['node-evolve-2', 'node-inpaint-3'],
        createdAt: Date.now() - 1000000,
      },
    },
    // 4. 演化子节点 (Child)
    {
      id: 'node-evolve-2',
      type: 'imageNode',
      position: { x: 670, y: 100 },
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
          quality: 'high',
          outputFormat: 'png',
          model: 'dall-e-3',
          sourceImageUrl: SAMPLE_ARTWORKS[0].url,
          denoisingStrength: 0.65,
        },
      },
    },
    // 5. 区域标注节点
    {
      id: 'node-inpaint-3',
      type: 'imageNode',
      position: { x: 1220, y: 100 },
      data: {
        title: '区域标注分支',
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
          quality: 'high',
          outputFormat: 'png',
          model: 'dall-e-3',
          sourceImageUrl: SAMPLE_ARTWORKS[1].url,
          denoisingStrength: 0.8,
        },
      },
    },
    // 6. 画幅外扩节点 (Outpainted)
    {
      id: 'node-outpaint-4',
      type: 'imageNode',
      position: { x: 670, y: 660 },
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
          quality: 'high',
          outputFormat: 'png',
          model: 'dall-e-3',
          sourceImageUrl: SAMPLE_ARTWORKS[0].url,
        },
      },
    },
    // 7. 2x 超分辨率高清放大节点 (Upscaled)
    {
      id: 'node-upscale-5',
      type: 'imageNode',
      position: { x: 80, y: 660 },
      data: {
        title: '2x 超分辨率超清细节放大',
        status: 'success',
        resultImageUrl: SAMPLE_ARTWORKS[0].url,
        width: 420,
        height: 480,
        createdAt: Date.now() - 300000,
        parentId: 'node-root-1',
        params: {
          prompt: '2x Super-Resolution Enhanced Detail with sharp edges',
          aspectRatio: '16:9',
          quality: 'high',
          outputFormat: 'png',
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
      label: '🌿 图生图衍生',
      labelStyle: { fill: '#c7d2fe', fontSize: 11, fontWeight: 600 },
      labelBgStyle: { fill: '#1e1b4b', fillOpacity: 0.95, rx: 6, ry: 6 },
      labelBgPadding: [8, 4],
    },
    {
      id: 'edge-2-3',
      source: 'node-evolve-2',
      target: 'node-inpaint-3',
      type: 'smoothstep',
      animated: true,
      style: { stroke: '#6366f1', strokeWidth: 3 },
      label: '🖍️ 区域标注',
      labelStyle: { fill: '#c7d2fe', fontSize: 11, fontWeight: 600 },
      labelBgStyle: { fill: '#1e1b4b', fillOpacity: 0.95, rx: 6, ry: 6 },
      labelBgPadding: [8, 4],
    },
    {
      id: 'edge-1-4',
      source: 'node-root-1',
      target: 'node-outpaint-4',
      type: 'smoothstep',
      animated: true,
      style: { stroke: '#6366f1', strokeWidth: 3 },
      label: '↔️ 画幅外扩',
      labelStyle: { fill: '#c7d2fe', fontSize: 11, fontWeight: 600 },
      labelBgStyle: { fill: '#1e1b4b', fillOpacity: 0.95, rx: 6, ry: 6 },
      labelBgPadding: [8, 4],
    },
    {
      id: 'edge-1-5',
      source: 'node-root-1',
      target: 'node-upscale-5',
      type: 'smoothstep',
      animated: true,
      style: { stroke: '#6366f1', strokeWidth: 3 },
      label: '🔍 2x 细节放大',
      labelStyle: { fill: '#c7d2fe', fontSize: 11, fontWeight: 600 },
      labelBgStyle: { fill: '#1e1b4b', fillOpacity: 0.95, rx: 6, ry: 6 },
      labelBgPadding: [8, 4],
    },
  ],
};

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
        const starterProject = STARTER_PROJECT_TEMPLATE;

        const project2: ProjectData = {
          id: 'proj-solarpunk',
          name: '索拉朋克生态浮空城概念',
          description: '建筑透视与自然光合作用装置视觉探索',
          thumbnailUrl: SAMPLE_ARTWORKS[2].url,
          thumbnailSource: 'manual',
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
                  quality: 'high',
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
          thumbnailSource: 'manual',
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
                  quality: 'high',
                  model: 'dall-e-3',
                },
              },
            },
          ],
          edges: [],
        };

        await db.projects.bulkAdd([starterProject, project2, project3]);
        list = [starterProject, project2, project3];
      } else {
        // Automatic hot-migration for existing demo project to ensure latest features are visible
        const demoIdx = list.findIndex((p) => p.id === 'proj-starter-demo');
        if (demoIdx >= 0) {
          const curDemo = list[demoIdx];
          const hasVariations = curDemo.nodes?.some(
            (n) => n.data?.variations && n.data.variations.length > 1
          );
          const hasStickyNote = curDemo.nodes?.some(
            (n) => n.type === 'stickyNoteNode'
          );

          if (!hasVariations || !hasStickyNote) {
            // Upgrade existing demo in place
            await db.projects.put(STARTER_PROJECT_TEMPLATE);
            list[demoIdx] = STARTER_PROJECT_TEMPLATE;
          }
        }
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

  resetStarterProject: async () => {
    await db.projects.put(STARTER_PROJECT_TEMPLATE);
    const currentActiveId = get().activeProjectId;
    set((state) => ({
      projects: [
        STARTER_PROJECT_TEMPLATE,
        ...state.projects.filter((p) => p.id !== STARTER_PROJECT_TEMPLATE.id),
      ],
      activeProject:
        currentActiveId === STARTER_PROJECT_TEMPLATE.id
          ? STARTER_PROJECT_TEMPLATE
          : state.activeProject,
    }));
  },

  openDemoProject: async () => {
    await db.projects.put(STARTER_PROJECT_TEMPLATE);
    set((state) => ({
      projects: [
        STARTER_PROJECT_TEMPLATE,
        ...state.projects.filter((p) => p.id !== STARTER_PROJECT_TEMPLATE.id),
      ],
      activeProjectId: STARTER_PROJECT_TEMPLATE.id,
      activeProject: STARTER_PROJECT_TEMPLATE,
      isLoading: false,
    }));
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
