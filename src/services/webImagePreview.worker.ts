/// <reference lib="webworker" />

interface PreviewRequest {
  id: number;
  blob: Blob;
  maxEdge: number;
  quality: number;
}

self.onmessage = async (event: MessageEvent<PreviewRequest>) => {
  const { id, blob, maxEdge, quality } = event.data;
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(blob);
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    if (scale >= 1) {
      self.postMessage({ id, previewBlob: blob });
      return;
    }
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('无法创建图片预览画布');
    context.drawImage(bitmap, 0, 0, width, height);
    const previewBlob = await canvas.convertToBlob({ type: 'image/webp', quality });
    self.postMessage({ id, previewBlob });
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  } finally {
    bitmap?.close();
  }
};
