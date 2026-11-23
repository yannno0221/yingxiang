export const HISTORY_GALLERY_DRAG_TYPE = 'application/x-ai-canvas-history-asset';

export interface HistoryGalleryDragPayload {
  url: string;
  prompt: string;
  title: string;
}

export function parseHistoryGalleryDragPayload(value: string): HistoryGalleryDragPayload | null {
  if (!value) return null;
  try {
    const payload = JSON.parse(value) as Partial<HistoryGalleryDragPayload>;
    if (typeof payload.url !== 'string' || !payload.url) return null;
    return { url: payload.url, prompt: typeof payload.prompt === 'string' ? payload.prompt : '', title: typeof payload.title === 'string' ? payload.title : '历史图片' };
  } catch {
    return null;
  }
}

export type HistoryAssetKind = 'result' | 'variation' | 'source' | 'output';

export interface GeneratedOutputImage {
  filename: string;
  relativePath: string;
  url: string;
  mtime: number;
  size: number;
  absolutePath?: string;
}

export interface HistoryGalleryAsset {
  id: string;
  url: string;
  prompt: string;
  nodeTitle: string;
  nodeId: string;
  model?: string;
  timestamp: number;
  isFavorite?: boolean;
  kind: HistoryAssetKind;
  variationId?: string;
  outputRelativePath?: string;
  localPath?: string;
}

type GalleryNode = { id: string; data?: Record<string, any> };

function stableHash(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function collectHistoryGalleryAssets(nodes: GalleryNode[]): HistoryGalleryAsset[] {
  const assets: HistoryGalleryAsset[] = [];
  const seenUrls = new Set<string>();

  const add = (asset: Omit<HistoryGalleryAsset, 'id'>) => {
    if (!asset.url || seenUrls.has(asset.url)) return;
    seenUrls.add(asset.url);
    const identity = `${asset.nodeId}:${asset.kind}:${asset.variationId || ''}:${stableHash(asset.url)}`;
    assets.push({ ...asset, id: identity });
  };

  nodes.forEach((node) => {
    const data = node.data;
    if (!data) return;

    add({
      url: data.resultImageUrl || data.annotationPreviewUrl,
      prompt: data.params?.prompt || data.title || '',
      nodeTitle: data.title || '生图节点',
      nodeId: node.id,
      model: data.params?.model,
      timestamp: data.completedAt || data.createdAt || 0,
      isFavorite: Boolean(data.isFavorite),
      kind: 'result',
      localPath: data.localPath,
    });

    if (Array.isArray(data.variations)) {
      data.variations.forEach((variation: any, index: number) => {
        const variationId = String(variation.id || `index-${index}`);
        add({
          url: variation.imageUrl,
          prompt: variation.prompt || data.params?.prompt || '',
          nodeTitle: `${data.title || '生图节点'} (变体 V${index + 1})`,
          nodeId: node.id,
          model: data.params?.model,
          timestamp: variation.createdAt || 0,
          isFavorite: Boolean(data.isFavorite),
          kind: 'variation',
          variationId,
        });
      });
    }

    add({
      url: data.params?.sourceImageUrl,
      prompt: data.params?.prompt || '上游源图参考',
      nodeTitle: `${data.title || '生图节点'} (源图参考)`,
      nodeId: node.id,
      timestamp: data.createdAt || 0,
      kind: 'source',
    });
  });

  return assets.sort((left, right) => right.timestamp - left.timestamp);
}

export function mergeHistoryGalleryAssets(projectAssets: HistoryGalleryAsset[], outputImages: GeneratedOutputImage[]): HistoryGalleryAsset[] {
  const merged = [...projectAssets];
  const indexesByUrl = new Map(merged.map((asset, index) => [asset.url, index]));
  const normalizePath = (value: string) => value.replace(/\\/g, '/').replace(/\/+$/, '').toLocaleLowerCase();
  const indexesByLocalPath = new Map(merged.flatMap((asset, index) => asset.localPath ? [[normalizePath(asset.localPath), index] as const] : []));

  outputImages.forEach((image) => {
    if (!image.url || !image.relativePath) return;
    const existingIndex = indexesByUrl.get(image.url) ?? (image.absolutePath ? indexesByLocalPath.get(normalizePath(image.absolutePath)) : undefined);
    if (existingIndex !== undefined) {
      merged[existingIndex] = { ...merged[existingIndex], outputRelativePath: image.relativePath, localPath: image.absolutePath || merged[existingIndex].localPath };
      indexesByUrl.set(image.url, existingIndex);
      return;
    }
    indexesByUrl.set(image.url, merged.length);
    merged.push({
      id: 'output:' + stableHash(image.relativePath),
      url: image.url,
      prompt: '',
      nodeTitle: image.filename,
      nodeId: 'output:' + image.relativePath,
      timestamp: image.mtime,
      kind: 'output',
      outputRelativePath: image.relativePath,
      localPath: image.absolutePath,
    });
  });

  return merged.sort((left, right) => right.timestamp - left.timestamp);
}

export function removeHistoryAssetsFromNodes<T extends GalleryNode>(
  nodes: T[],
  assetUrls: string[]
): { nodes: T[]; removedCount: number; removedUrls: string[] } {
  const selectedUrls = new Set(assetUrls.filter(Boolean));
  const removedUrls = new Set<string>();

  const nextNodes = nodes.map((node) => {
    if (!node.data) return node;
    const data = { ...node.data };
    const oldVariations = Array.isArray(data.variations) ? data.variations : [];
    const oldActiveIndex = data.activeVariationIndex ?? Math.max(0, oldVariations.length - 1);
    const activeVariation = oldVariations[oldActiveIndex];
    const displayedImageUrl = data.resultImageUrl || data.annotationPreviewUrl;
    const removedResult = Boolean(displayedImageUrl && selectedUrls.has(displayedImageUrl));
    const removedActiveVariation = Boolean(activeVariation?.imageUrl && selectedUrls.has(activeVariation.imageUrl));
    let changed = false;

    if (removedResult) {
      removedUrls.add(displayedImageUrl);
      if (data.resultImageUrl === displayedImageUrl) data.resultImageUrl = undefined;
      data.localPath = undefined;
      const removedAnnotationPreview = data.annotationPreviewUrl === displayedImageUrl;
      if (removedAnnotationPreview) {
        data.annotationPreviewUrl = undefined;
        data.annotationMaskDataUrl = undefined;
        data.annotationSourceImageUrl = undefined;
      }
      changed = true;
    }

    const variations = oldVariations.filter((variation: any) => {
      if (!variation.imageUrl || !selectedUrls.has(variation.imageUrl)) return true;
      removedUrls.add(variation.imageUrl);
      changed = true;
      return false;
    });

    const sourceUrl = data.params?.sourceImageUrl;
    const removedSource = Boolean(sourceUrl && selectedUrls.has(sourceUrl));
    if (removedSource) {
      removedUrls.add(sourceUrl);
      changed = true;
    }

    if (data.annotationSourceImageUrl && selectedUrls.has(data.annotationSourceImageUrl)) {
      removedUrls.add(data.annotationSourceImageUrl);
      data.annotationSourceImageUrl = undefined;
      data.annotationMaskDataUrl = undefined;
      changed = true;
    }

    const referenceImages = Array.isArray(data.params?.referenceImages)
      ? data.params.referenceImages.filter((ref: any) => {
          if (!ref.imageUrl || !selectedUrls.has(ref.imageUrl)) return true;
          removedUrls.add(ref.imageUrl);
          changed = true;
          return false;
        })
      : data.params?.referenceImages;

    if (!changed) return node;

    const nextActiveIndex = variations.length
      ? Math.max(0, Math.min(oldActiveIndex - oldVariations.slice(0, oldActiveIndex).filter((v: any) => selectedUrls.has(v.imageUrl)).length, variations.length - 1))
      : undefined;
    data.variations = variations;
    data.activeVariationIndex = nextActiveIndex;
    data.params = {
      ...data.params,
      sourceImageUrl: removedSource ? undefined : data.params?.sourceImageUrl,
      referenceImages,
    };

    if (removedResult || removedActiveVariation) {
      data.resultImageUrl = variations[nextActiveIndex ?? 0]?.imageUrl;
    }

    if (!data.resultImageUrl && data.mediaType !== 'video') {
      data.status = 'idle';
      data.progress = undefined;
      data.statusText = undefined;
    } else if (data.resultImageUrl) {
      data.status = 'success';
    }

    return { ...node, data } as T;
  });

  return { nodes: nextNodes, removedCount: removedUrls.size, removedUrls: [...removedUrls] };
}
