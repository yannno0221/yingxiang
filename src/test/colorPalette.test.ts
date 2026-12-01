import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ColorPaletteService } from '../services/colorPalette';
import { useCanvasStore } from '../store/canvasStore';
import { ColorPaletteItem } from '../types';

vi.mock('../db', () => ({
  db: {
    projects: {
      update: vi.fn().mockResolvedValue(1),
    },
    chatSessions: {
      toArray: vi.fn().mockResolvedValue([]),
      add: vi.fn().mockResolvedValue('id'),
      put: vi.fn().mockResolvedValue('id'),
      get: vi.fn().mockResolvedValue(null),
      delete: vi.fn().mockResolvedValue(undefined),
    },
    settings: {
      toArray: vi.fn().mockResolvedValue([]),
      put: vi.fn().mockResolvedValue('key'),
    },
    workflowMacros: {
      put: vi.fn().mockResolvedValue('macro-id'),
    },
  },
}));

describe('Color Palette Extractor & Harmony Generator (Direction G)', () => {
  beforeEach(() => {
    useCanvasStore.getState().initCanvas([], [], { x: 0, y: 0, zoom: 1 });
  });

  describe('Color Math & Name Quantization', () => {
    it('should convert RGB to HEX correctly', () => {
      expect(ColorPaletteService.rgbToHex(30, 41, 59)).toBe('#1e293b');
      expect(ColorPaletteService.rgbToHex(255, 255, 255)).toBe('#ffffff');
      expect(ColorPaletteService.rgbToHex(0, 0, 0)).toBe('#000000');
    });

    it('should convert HEX to RGB correctly with 6-digit and 3-digit support', () => {
      expect(ColorPaletteService.hexToRgb('#1e293b')).toEqual({ r: 30, g: 41, b: 59 });
      expect(ColorPaletteService.hexToRgb('#f00')).toEqual({ r: 255, g: 0, b: 0 });
    });

    it('should convert RGB to HSL and back to RGB with minimal quantization error', () => {
      const original = { r: 245, g: 158, b: 11 }; // Amber
      const hsl = ColorPaletteService.rgbToHsl(original.r, original.g, original.b);
      const converted = ColorPaletteService.hslToRgb(hsl.h, hsl.s, hsl.l);

      expect(Math.abs(converted.r - original.r)).toBeLessThanOrEqual(2);
      expect(Math.abs(converted.g - original.g)).toBeLessThanOrEqual(2);
      expect(Math.abs(converted.b - original.b)).toBeLessThanOrEqual(2);
    });

    it('should correctly evaluate luminance isDark', () => {
      expect(ColorPaletteService.isDark(15, 23, 42)).toBe(true);
      expect(ColorPaletteService.isDark(248, 250, 252)).toBe(false);
    });

    it('should match nearest evocative artistic color names', () => {
      const amberName = ColorPaletteService.findNearestColorName(245, 155, 15);
      expect(amberName).toBe('熔金暖珀');

      const slateName = ColorPaletteService.findNearestColorName(30, 40, 58);
      expect(slateName).toBe('赛博钛青');
    });
  });

  describe('Dominant Extraction & Harmonies', () => {
    it('should extract dominant colors with valid percentages and structures', async () => {
      const colors = await ColorPaletteService.extractDominantColors('https://example.com/test-artwork.png', 6);
      expect(colors.length).toBe(6);

      colors.forEach((c) => {
        expect(c.hex.startsWith('#')).toBe(true);
        expect(c.rgb).toBeDefined();
        expect(c.hsl).toBeDefined();
        expect(c.name).toBeTruthy();
        expect(c.percentage).toBeGreaterThan(0);
        expect(typeof c.isDark).toBe('boolean');
      });

      const totalPct = colors.reduce((acc, c) => acc + c.percentage, 0);
      expect(totalPct).toBeGreaterThanOrEqual(95);
      expect(totalPct).toBeLessThanOrEqual(105);
    });

    it('should generate 5 classical color harmonies from base dominant color', () => {
      const baseColor: ColorPaletteItem = {
        hex: '#06b6d4', // Cyan (Hue approx 188)
        rgb: { r: 6, g: 182, b: 212 },
        hsl: { h: 188, s: 95, l: 43 },
        percentage: 45.0,
        name: '赛博荧青',
        isDark: false,
      };

      const groups = ColorPaletteService.generateHarmonies(baseColor, [baseColor]);
      expect(groups.length).toBe(5);

      const types = groups.map((g) => g.type);
      expect(types).toContain('dominant');
      expect(types).toContain('complementary');
      expect(types).toContain('analogous');
      expect(types).toContain('triadic');
      expect(types).toContain('monochromatic');

      // Complementary check: opposite hue around 188 + 180 = 368 % 360 = 8
      const compGroup = groups.find((g) => g.type === 'complementary')!;
      expect(compGroup.colors.length).toBe(4);
      const complement = compGroup.colors[1];
      expect(Math.abs(complement.hsl.h - 8)).toBeLessThanOrEqual(5);

      // Monochromatic check: 5 levels
      const monoGroup = groups.find((g) => g.type === 'monochromatic')!;
      expect(monoGroup.colors.length).toBe(5);
      expect(monoGroup.colors[0].hsl.l).toBeGreaterThan(monoGroup.colors[4].hsl.l);
    });

    it('should format palette prompt spec correctly with color names and HEX list', () => {
      const colors: ColorPaletteItem[] = [
        {
          hex: '#1e293b',
          rgb: { r: 30, g: 41, b: 59 },
          hsl: { h: 217, s: 33, l: 17 },
          percentage: 50.0,
          name: '赛博钛青',
          isDark: true,
        },
        {
          hex: '#f59e0b',
          rgb: { r: 245, g: 158, b: 11 },
          hsl: { h: 38, s: 92, l: 50 },
          percentage: 30.0,
          name: '熔金暖珀',
          isDark: false,
        },
      ];

      const prompt = ColorPaletteService.formatPalettePrompt(colors, 'complementary', 'A cyberpunk samurai warrior');
      expect(prompt).toContain('A cyberpunk samurai warrior');
      expect(prompt).toContain('[Color Grading:');
      expect(prompt).toContain('high-contrast complementary dual-tone');
      expect(prompt).toContain('#1e293b, #f59e0b');
      expect(prompt).toContain('赛博钛青与熔金暖珀');
    });
  });

  describe('Canvas Store Integration (Sticky Notes & Evolved Nodes)', () => {
    it('should create palette sticky note connected to source node with color code lines', () => {
      // 1. Create source image node
      const sourceId = useCanvasStore.getState().addNode({
        x: 100,
        y: 100,
        title: '赛博都市原图',
        resultImageUrl: 'https://example.com/cyber.png',
      });

      const mockPalette: ColorPaletteItem[] = [
        {
          hex: '#06b6d4',
          rgb: { r: 6, g: 182, b: 212 },
          hsl: { h: 188, s: 95, l: 43 },
          percentage: 42.0,
          name: '赛博荧青',
          isDark: false,
        },
        {
          hex: '#f59e0b',
          rgb: { r: 245, g: 158, b: 11 },
          hsl: { h: 38, s: 92, l: 50 },
          percentage: 28.0,
          name: '熔金暖珀',
          isDark: false,
        },
      ];

      // 2. Call createPaletteStickyNote
      const noteId = useCanvasStore.getState().createPaletteStickyNote(sourceId, mockPalette);
      expect(noteId).toBeTruthy();

      const nodes = useCanvasStore.getState().nodes;
      const noteNode = nodes.find((n) => n.id === noteId)!;
      expect(noteNode).toBeDefined();
      expect(noteNode.type).toBe('stickyNoteNode');
      expect(noteNode.data.title).toContain('色彩基准');
      expect(noteNode.data.palette).toEqual(mockPalette);
      expect(noteNode.data.content).toContain('• 赛博荧青: #06b6d4 (42%)');

      // 3. Verify edge connection
      const edges = useCanvasStore.getState().edges;
      const paletteEdge = edges.find((e) => e.source === sourceId && e.target === noteId);
      expect(paletteEdge).toBeDefined();
      expect(paletteEdge?.label).toBeUndefined();
      expect(paletteEdge?.style?.stroke).toBe('var(--color-edge)');
    });

    it('should evolve new node with color palette prompt and inheritance from source node', () => {
      const sourceId = useCanvasStore.getState().addNode({
        x: 200,
        y: 200,
        title: '未来概念飞船',
        prompt: 'Futuristic spacecraft floating in deep space',
        resultImageUrl: 'https://example.com/spacecraft.png',
      });

      const mockPalette: ColorPaletteItem[] = [
        {
          hex: '#10b981',
          rgb: { r: 16, g: 185, b: 129 },
          hsl: { h: 160, s: 84, l: 39 },
          percentage: 60.0,
          name: '翡翠深森',
          isDark: false,
        },
      ];

      const childId = useCanvasStore.getState().evolveWithPalette(sourceId, mockPalette);
      expect(childId).toBeTruthy();

      const nodes = useCanvasStore.getState().nodes;
      const childNode = nodes.find((n) => n.id === childId)!;
      expect(childNode).toBeDefined();
      expect(childNode.data.title).toMatch(/^图片节点 \d+$/);
      expect(childNode.data.params.prompt).toContain('[Color Grading:');
      expect(childNode.data.params.prompt).toContain('#10b981');
      expect(childNode.data.params.sourceImageUrl).toBe('https://example.com/spacecraft.png');

      const edges = useCanvasStore.getState().edges;
      const evolveEdge = edges.find((e) => e.source === sourceId && e.target === childId);
      expect(evolveEdge).toBeDefined();
      expect(evolveEdge?.label).toBeUndefined();
      expect(evolveEdge?.style?.stroke).toBe('var(--color-edge)');
    });
  });
});
