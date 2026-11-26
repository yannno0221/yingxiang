import 'fake-indexeddb/auto';
import '@testing-library/jest-dom';
import { vi } from 'vitest';

// Polyfill minimal browser APIs for Vitest jsdom environment
if (typeof window !== 'undefined' && typeof (window as any).PointerEvent === 'undefined') {
  class TestPointerEvent extends MouseEvent {
    pointerId: number;
    pointerType: string;
    isPrimary: boolean;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 1;
      this.pointerType = init.pointerType ?? 'mouse';
      this.isPrimary = init.isPrimary ?? true;
    }
  }
  Object.defineProperty(window, 'PointerEvent', { configurable: true, value: TestPointerEvent });
}
if (typeof window !== 'undefined') {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }),
  });

  // Mock ClipboardItem and clipboard API
  if (typeof ClipboardItem === 'undefined') {
    (globalThis as any).ClipboardItem = class ClipboardItem {
      data: any;
      constructor(data: any) {
        this.data = data;
      }
    };
  }

  if (!navigator.clipboard) {
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockResolvedValue(undefined),
        write: vi.fn().mockResolvedValue(undefined),
      },
    });
  } else {
    navigator.clipboard.write = vi.fn().mockResolvedValue(undefined);
    navigator.clipboard.writeText = vi.fn().mockResolvedValue(undefined);
  }
}
