import { ProjectData, ProjectMetadata } from '../types';

export interface ProjectCoverChoice {
  id: string;
  title: string;
  imageUrl: string;
  createdAt: number;
}

type ProjectCoverSource = { id?: string; nodes?: any[]; thumbnailUrl?: string; thumbnailSource?: ProjectMetadata['thumbnailSource'] };

export const collectProjectCoverChoices = (project: { nodes?: any[] }, options: { generatedOnly?: boolean } = {}): ProjectCoverChoice[] => {
  const byUrl = new Map<string, ProjectCoverChoice>();
  for (const node of project.nodes || []) {
    if (node?.type !== 'imageNode') continue;
    const data = node.data || {};
    if (options.generatedOnly && !data.completedAt && !data.variations?.length) continue;
    const timestamp = Number(data.completedAt || data.createdAt || node.createdAt || 0);
    const candidates: ProjectCoverChoice[] = [];
    if (typeof data.resultImageUrl === 'string' && data.resultImageUrl) {
      candidates.push({ id: `${node.id}:result`, title: data.title || '生成图片', imageUrl: data.resultImageUrl, createdAt: timestamp });
    }
    if (Array.isArray(data.variations)) {
      data.variations.forEach((variation: any, index: number) => {
        if (typeof variation?.imageUrl !== 'string' || !variation.imageUrl) return;
        candidates.push({
          id: `${node.id}:variation:${variation.id || index}`,
          title: `${data.title || '生成图片'} · 变体 ${index + 1}`,
          imageUrl: variation.imageUrl,
          createdAt: Number(variation.createdAt || timestamp),
        });
      });
    }
    for (const candidate of candidates) {
      const existing = byUrl.get(candidate.imageUrl);
      if (!existing || candidate.createdAt >= existing.createdAt) byUrl.set(candidate.imageUrl, candidate);
    }
  }
  return [...byUrl.values()].sort((a, b) => b.createdAt - a.createdAt);
};

export const getLatestProjectCover = (project: { nodes?: any[] }): ProjectCoverChoice | null =>
  collectProjectCoverChoices(project, { generatedOnly: true })[0] || null;

export const inferProjectThumbnailSource = (project: ProjectCoverSource): ProjectMetadata['thumbnailSource'] => {
  if (project.thumbnailSource) return project.thumbnailSource;
  if (project.id === 'proj-starter-demo' || project.id === 'proj-solarpunk' || project.id === 'proj-ecommerce') return 'manual';
  const choices = collectProjectCoverChoices(project);
  if (project.thumbnailUrl && choices.some((choice) => choice.imageUrl === project.thumbnailUrl)) return 'auto';
  if (project.thumbnailUrl?.startsWith('data:image/') || project.thumbnailUrl?.startsWith('/outputs/')) return 'auto';
  return project.thumbnailUrl ? 'manual' : 'auto';
};
