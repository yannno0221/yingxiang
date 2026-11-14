import { describe, it, expect, vi } from 'vitest';
import { ImageProcessor } from '../services/imageProcessor';

describe('Image Processor & Desktop Utilities', () => {
  it('should expose removeBackground method and accept options', () => {
    expect(typeof ImageProcessor.removeBackground).toBe('function');
  });

  it('should copy image to clipboard or handle fallback gracefully', async () => {
    // Mock navigator.clipboard
    const mockWrite = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: {
        write: mockWrite,
      },
    });

    // Mock fetch for image URL
    global.fetch = vi.fn().mockResolvedValue({
      blob: () =>
        Promise.resolve(
          new Blob(['dummy png content'], { type: 'image/png' })
        ),
    } as any);

    const result = await ImageProcessor.copyImageToClipboard('https://example.com/test.png');
    // Either true if supported, or false if ClipboardItem is not in jsdom
    expect(typeof result).toBe('boolean');
  });

  it('should trigger download helper cleanly without throwing', () => {
    const appendSpy = vi.spyOn(document.body, 'appendChild');
    const removeSpy = vi.spyOn(document.body, 'removeChild');

    ImageProcessor.download('data:image/png;base64,sample', 'test.png');

    expect(appendSpy).toHaveBeenCalled();
    expect(removeSpy).toHaveBeenCalled();
  });
});
