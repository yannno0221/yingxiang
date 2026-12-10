export const HISTORY_GALLERY_DRAG_TYPE = 'application/x-ai-canvas-history-asset';
export const BATCH_IMAGE_DRAG_TYPE = 'application/x-ai-canvas-batch-image';

export interface BatchImageDragPayload {
  sourceNodeId: string;
  batchIndex: number;
  imageUrl: string;
  prompt?: string;
}

export function parseBatchImageDragPayload(value: string): BatchImageDragPayload | null {
  if (!value) return null;
  try {
    const payload = JSON.parse(value) as Partial<BatchImageDragPayload>;
    if (typeof payload.sourceNodeId !== 'string' || !payload.sourceNodeId) return null;
    if (typeof payload.batchIndex !== 'number' || !Number.isInteger(payload.batchIndex) || payload.batchIndex < 0) return null;
    if (typeof payload.imageUrl !== 'string' || !payload.imageUrl) return null;
    return {
      sourceNodeId: payload.sourceNodeId,
      batchIndex: payload.batchIndex,
      imageUrl: payload.imageUrl,
      prompt: typeof payload.prompt === 'string' ? payload.prompt : undefined,
    };
  } catch {
    return null;
  }
}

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
  projectId?: string;
  projectName?: string;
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

export function collectHistoryGalleryAssets(nodes: GalleryNode[], project?: { id: string; name: string }): HistoryGalleryAsset[] {
  const assets: HistoryGalleryAsset[] = [];
  const seenUrls = new Set<string>();

  const add = (asset: Omit<HistoryGalleryAsset, 'id'>) => {
    if (!asset.url || seenUrls.has(asset.url)) return;
    seenUrls.add(asset.url);
    const identity = `${asset.nodeId}:${asset.kind}:${asset.variationId || ''}:${stableHash(asset.url)}`;
    assets.push({ ...asset, id: identity, ...(project ? { projectId: project.id, projectName: project.name } : {}) });
  };

  nodes.forEach((node) => {
    const data = node.data;
    if (!data) return;

    // The gallery lists generated results/variations, not source references or annotation drafts.
    const resultUrl = data.resultImageUrl;
    const variations = Array.isArray(data.variations) ? data.variations : [];
    const activeVariation = variations[data.activeVariationIndex ?? variations.length - 1];
    const resultPrompt = data.resultPrompt || activeVariation?.prompt ||
      variations.find((variation: any) => variation.imageUrl === resultUrl)?.prompt ||
      (typeof data.params?.prompt === 'string' && !data.params.prompt.startsWith('Imported: ') ? data.params.prompt : '');

    add({
      url: resultUrl,
      prompt: resultPrompt,
      nodeTitle: data.title || '生图节点',
      nodeId: node.id,
      model: data.params?.model,
      timestamp: data.completedAt || data.createdAt || 0,
      isFavorite: Boolean(data.isFavorite),
      kind: 'result',
      localPath: data.localPath,
    });

    if (Array.isArray(data.batchImages)) {
      data.batchImages.forEach((item: any, index: number) => {
        const variationId = String(item.id || `batch-${index}`);
        add({
          url: item.imageUrl,
          prompt: item.prompt || data.params?.prompt || '',
          nodeTitle: `${data.title || '生图节点'} (#${index + 1})`,
          nodeId: node.id,
          model: data.params?.model,
          timestamp: item.createdAt || data.completedAt || 0,
          isFavorite: Boolean(data.isFavorite),
          kind: 'variation',
          variationId,
          localPath: item.localPath,
        });
      });
    }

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

  });

  return assets.sort((left, right) => right.timestamp - left.timestamp);
}

export function mergeHistoryGalleryAssets(projectAssets: HistoryGalleryAsset[], outputImages: GeneratedOutputImage[]): HistoryGalleryAsset[] {
  const normalizePath = (value: string) => value.replace(/\\/g, '/').replace(/\/+$/, '').toLocaleLowerCase();
  const outputsByUrl = new Map(outputImages.filter((image) => image.url && image.relativePath).map((image) => [image.url, image]));
  const outputsByPath = new Map(outputImages.filter((image) => image.absolutePath && image.relativePath).map((image) => [normalizePath(image.absolutePath!), image]));
  const linkedOutputPaths = new Set<string>();
  const linkedProjectAssets = projectAssets.map((asset) => {
    const output = outputsByUrl.get(asset.url) || (asset.localPath ? outputsByPath.get(normalizePath(asset.localPath)) : undefined);
    if (!output) return asset;
    linkedOutputPaths.add(output.relativePath);
    return { ...asset, outputRelativePath: output.relativePath, localPath: output.absolutePath || asset.localPath };
  });
  const unlinkedOutputs: HistoryGalleryAsset[] = outputImages
    .filter((image) => Boolean(image.url && image.relativePath) && !linkedOutputPaths.has(image.relativePath))
    .map((image) => ({
      id: 'output:' + stableHash(image.relativePath),
      url: image.url,
      prompt: '',
      nodeTitle: image.filename,
      nodeId: 'output:' + image.relativePath,
      timestamp: image.mtime,
      kind: 'output',
      outputRelativePath: image.relativePath,
      localPath: image.absolutePath,
    }));
  return [...linkedProjectAssets, ...unlinkedOutputs].sort((left, right) => right.timestamp - left.timestamp);
}

export function removeHistoryGalleryAssetsFromNodes<T extends GalleryNode>(
  nodes: T[],
  selectedAssets: HistoryGalleryAsset[],
): { nodes: T[]; removedCount: number; removedIdentities: string[]; removedConnections: Array<{ targetNodeId: string; sourceNodeId: string }> } {
  const selectionsByNode = new Map<string, HistoryGalleryAsset[]>();
  for (const asset of selectedAssets) {
    if (!asset.projectId || asset.kind === 'output' || !asset.nodeId) continue;
    const list = selectionsByNode.get(asset.nodeId) || [];
    list.push(asset);
    selectionsByNode.set(asset.nodeId, list);
  }
  const removedIdentities = new Set<string>();
  const removedConnections: Array<{ targetNodeId: string; sourceNodeId: string }> = [];
  const nextNodes = nodes.map((node) => {
    const selected = selectionsByNode.get(node.id);
    if (!selected?.length || !node.data) return node;
    const data = { ...node.data };
    const params = data.params ? { ...data.params } : undefined;
    const oldVariations = Array.isArray(data.variations) ? data.variations : [];
    const oldActiveIndex = data.activeVariationIndex ?? Math.max(0, oldVariations.length - 1);
    const removedVariationKeys = new Set<string>();
    let removedDisplayedResult = false;
    let removedSource = false;
    let changed = false;

    for (const asset of selected) {
      if (asset.kind === 'result' && (data.resultImageUrl === asset.url || (!data.resultImageUrl && data.annotationPreviewUrl === asset.url))) {
        removedDisplayedResult = true;
        removedIdentities.add(asset.id);
        changed = true;
        if (data.annotationPreviewUrl === asset.url) {
          data.annotationPreviewUrl = undefined;
          data.annotationMaskDataUrl = undefined;
          data.annotationSourceImageUrl = undefined;
        }
      } else if (asset.kind === 'variation' && asset.variationId) {
        const index = oldVariations.findIndex((item: any, variationIndex: number) => String(item.id ?? ('index-' + variationIndex)) === asset.variationId && item.imageUrl === asset.url);
        if (index >= 0) {
          removedVariationKeys.add(String(oldVariations[index].id ?? ('index-' + index)));
          removedIdentities.add(asset.id);
          changed = true;
        }
      } else if (asset.kind === 'source' && params?.sourceImageUrl === asset.url) {
        removedSource = true;
        removedIdentities.add(asset.id);
        changed = true;
      }
    }

    if (data.annotationSourceImageUrl && selected.some((asset) => asset.kind === 'source' && asset.url === data.annotationSourceImageUrl)) {
      data.annotationSourceImageUrl = undefined;
      data.annotationMaskDataUrl = undefined;
      changed = true;
    }
    const oldReferences = Array.isArray(params?.referenceImages) ? params.referenceImages : [];
    const references = oldReferences.filter((reference: any) => {
      const matching = selected.find((asset) => asset.kind === 'source' && asset.url === reference.imageUrl);
      if (!matching) return true;
      removedIdentities.add(matching.id);
      if (reference.sourceNodeId) removedConnections.push({ targetNodeId: node.id, sourceNodeId: reference.sourceNodeId });
      changed = true;
      return false;
    }).map((reference: any, index: number) => ({ ...reference, order: index + 1 }));
    if (!changed) return node;

    const variations = oldVariations.filter((variation: any, index: number) => !removedVariationKeys.has(String(variation.id ?? ('index-' + index))));
    const removedBeforeActive = oldVariations.slice(0, oldActiveIndex).filter((variation: any, index: number) => removedVariationKeys.has(String(variation.id ?? ('index-' + index)))).length;
    const nextActiveIndex = variations.length ? Math.max(0, Math.min(oldActiveIndex - removedBeforeActive, variations.length - 1)) : undefined;
    data.variations = variations;
    data.activeVariationIndex = nextActiveIndex;
    if (params) {
      params.referenceImages = references;
      if (removedSource) params.sourceImageUrl = references[0]?.imageUrl;
      data.params = params;
      if (removedSource) data.parentId = references[0]?.sourceNodeId;
    }

    const activeVariation = oldVariations[oldActiveIndex];
    if (removedDisplayedResult || (activeVariation && removedVariationKeys.has(String(activeVariation.id ?? ('index-' + oldActiveIndex))))) {
      data.resultImageUrl = variations[nextActiveIndex ?? 0]?.imageUrl;
      data.localPath = undefined;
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
  return { nodes: nextNodes, removedCount: removedIdentities.size, removedIdentities: [...removedIdentities], removedConnections };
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
