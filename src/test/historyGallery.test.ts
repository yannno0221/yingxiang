import { describe, expect, it } from 'vitest';
import { collectHistoryGalleryAssets, parseHistoryGalleryDragPayload, removeHistoryAssetsFromNodes } from '../services/historyGallery';

describe('History gallery assets', () => {
  it('collects unique result, variation, and source images with stable drag-safe identity', () => {
    const assets = collectHistoryGalleryAssets([
      {
        id: 'node-a',
        data: {
          title: 'Root',
          resultImageUrl: 'data:image/png;base64,result',
          params: { prompt: 'A scene', model: 'model-a', sourceImageUrl: 'data:image/png;base64,source' },
          variations: [
            { id: 'var-1', imageUrl: 'data:image/png;base64,var', prompt: 'Variant', createdAt: 12 },
            { id: 'var-duplicate', imageUrl: 'data:image/png;base64,result', prompt: 'Duplicate active result', createdAt: 13 },
          ],
          createdAt: 1,
        },
      },
    ]);

    expect(assets.map((asset) => asset.kind)).toEqual(['variation', 'result', 'source']);
    expect(new Set(assets.map((asset) => asset.id)).size).toBe(assets.length);
    expect(assets.map((asset) => asset.url)).toHaveLength(3);
  });

  it('removes selected images from node results and variations while restoring the next available variation', () => {
    const original = {
      id: 'node-a',
      position: { x: 0, y: 0 },
      data: {
        status: 'success',
        resultImageUrl: 'result-2',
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
      activeVariationIndex: 0,
      variations: [{ id: 'v1', imageUrl: 'result-1' }],
      params: { sourceImageUrl: undefined, referenceImages: [] },
    });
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
