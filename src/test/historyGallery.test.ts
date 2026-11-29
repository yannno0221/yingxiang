import { describe, expect, it } from 'vitest';
import { collectHistoryGalleryAssets, mergeHistoryGalleryAssets, parseHistoryGalleryDragPayload, removeHistoryAssetsFromNodes } from '../services/historyGallery';

describe('History gallery assets', () => {
  it('collects generated results and variations but excludes source references', () => {
    const assets = collectHistoryGalleryAssets([
      {
        id: 'node-a',
        data: {
          title: 'Root',
          resultImageUrl: 'data:image/png;base64,result',
          annotationPreviewUrl: 'data:image/png;base64,annotation-draft',
          params: { prompt: 'A scene', model: 'model-a', sourceImageUrl: 'data:image/png;base64,source' },
          variations: [
            { id: 'var-1', imageUrl: 'data:image/png;base64,var', prompt: 'Variant', createdAt: 12 },
            { id: 'var-duplicate', imageUrl: 'data:image/png;base64,result', prompt: 'Duplicate active result', createdAt: 13 },
          ],
          createdAt: 1,
        },
      },
    ]);

    expect(assets.map((asset) => asset.kind)).toEqual(['variation', 'result']);
    expect(new Set(assets.map((asset) => asset.id)).size).toBe(assets.length);
    expect(assets.map((asset) => asset.url)).toEqual(['data:image/png;base64,var', 'data:image/png;base64,result']);
  });

  it('keeps the prompt snapshot associated with a result after the node prompt changes and across project reloads', () => {
    const reopenedNode = { id: 'reopened-node', data: { title: 'Generated portrait', resultImageUrl: 'asset-result', resultPrompt: 'Prompt used for this image', params: { prompt: 'A later draft prompt' } } };
    const assets = collectHistoryGalleryAssets([reopenedNode]);
    expect(assets[0].prompt).toBe('Prompt used for this image');
    const imported = collectHistoryGalleryAssets([{ id: 'imported', data: { title: 'photo.jpg', resultImageUrl: 'asset-imported', params: { prompt: 'Imported: photo' } } }]);
    expect(imported[0].prompt).toBe('');
  });

  it('removes selected images from node results and variations while restoring the next available variation', () => {
    const original = {
      id: 'node-a',
      position: { x: 0, y: 0 },
      data: {
        status: 'success',
        resultImageUrl: 'result-2',
        localPath: 'D:/outputs/result-2.png',
        activeVariationIndex: 1,
        variations: [
          { id: 'v1', imageUrl: 'result-1' },
          { id: 'v2', imageUrl: 'result-2' },
        ],
        params: { prompt: 'A prompt', sourceImageUrl: 'source-1', referenceImages: [{ id: 'ref', imageUrl: 'source-1' }] },
      },
    };

    const result = removeHistoryAssetsFromNodes([original], ['result-2', 'source-1']);
    expect(result.removedCount).toBe(2);
    expect(result.nodes[0].data).toMatchObject({
      status: 'success',
      resultImageUrl: 'result-1',
      localPath: undefined,
      activeVariationIndex: 0,
      variations: [{ id: 'v1', imageUrl: 'result-1' }],
      params: { sourceImageUrl: undefined, referenceImages: [] },
    });
  });

  it('merges disk outputs with project history and deduplicates images already referenced by nodes', () => {
    const project = collectHistoryGalleryAssets([{ id: 'node-a', data: { title: 'Saved in canvas', resultImageUrl: 'https://cdn.example/saved.png', localPath: 'D:/outputs/saved.png', params: { prompt: 'A saved prompt' } } }]);
    const merged = mergeHistoryGalleryAssets(project, [
      { filename: 'saved.png', relativePath: 'saved.png', absolutePath: 'd:\\outputs\\saved.png', url: '/outputs/saved.png', mtime: 5, size: 10 },
      { filename: 'disk-only.png', relativePath: 'nested/disk-only.png', url: '/outputs/nested/disk-only.png', mtime: 20, size: 12 },
    ]);
    expect(merged).toHaveLength(2);
    expect(merged[0]).toMatchObject({ kind: 'output', nodeTitle: 'disk-only.png', outputRelativePath: 'nested/disk-only.png' });
    expect(merged[1]).toMatchObject({ kind: 'result', prompt: 'A saved prompt', outputRelativePath: 'saved.png' });
  });

  it('parses gallery drag payloads and rejects malformed or empty values', () => {
    expect(parseHistoryGalleryDragPayload(JSON.stringify({ url: 'image-url', prompt: 'Use this', title: 'Concept' })))
      .toEqual({ url: 'image-url', prompt: 'Use this', title: 'Concept' });
    expect(parseHistoryGalleryDragPayload(JSON.stringify({ url: 'image-url' })))
      .toEqual({ url: 'image-url', prompt: '', title: '历史图片' });
    expect(parseHistoryGalleryDragPayload('{bad json')).toBeNull();
    expect(parseHistoryGalleryDragPayload(JSON.stringify({ url: '' }))).toBeNull();
  });
});
