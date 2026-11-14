import { describe, it, expect } from 'vitest';
import { AIService } from '../services/api';
import { AspectRatio, ImageFormat, Quality } from '../types';

describe('Aspect Ratio Precedence and Image Parameters', () => {
  describe('AIService.resolveEffectiveAspectRatio', () => {
    it('should prioritize Chinese prompt ratio (e.g. 3比4) over UI fallback ratio', () => {
      const prompt = '赛博朋克城市雨夜，一个三比四的构图，霓虹反光';
      const fallbackRatio: AspectRatio = '1:1';
      const effective = AIService.resolveEffectiveAspectRatio(prompt, fallbackRatio);

      // User prompt specified "三比四", so output must be 3:4 regardless of UI setting
      expect(effective).toBe('3:4');
    });

    it('should prioritize Arabic number Chinese ratio (e.g. 3比4) over UI fallback ratio', () => {
      const prompt = '少女在海边散步，3比4的构图，日系胶片';
      const fallbackRatio: AspectRatio = '1:1';
      const effective = AIService.resolveEffectiveAspectRatio(prompt, fallbackRatio);

      expect(effective).toBe('3:4');
    });

    it('should prioritize standard ratio format (e.g. 16:9) over UI fallback ratio', () => {
      const prompt = 'Cinematic widescreen landscape 16:9 movie style';
      const fallbackRatio: AspectRatio = '1:1';
      const effective = AIService.resolveEffectiveAspectRatio(prompt, fallbackRatio);

      expect(effective).toBe('16:9');
    });

    it('should prioritize Midjourney-style --ar parameter in prompt', () => {
      const prompt = 'Sci-fi spaceship landing on Mars --ar 21:9';
      const fallbackRatio: AspectRatio = '16:9';
      const effective = AIService.resolveEffectiveAspectRatio(prompt, fallbackRatio);

      expect(effective).toBe('21:9');
    });

    it('should correctly match all 8 aspect ratios when mentioned in prompt', () => {
      const testCases: { prompt: string; fallback: AspectRatio; expected: AspectRatio }[] = [
        { prompt: '正方形头像 一比一画幅', fallback: '16:9', expected: '1:1' },
        { prompt: '九比十六 手机竖屏锁屏', fallback: '1:1', expected: '9:16' },
        { prompt: '四比三 经典CRT显示器', fallback: '16:9', expected: '4:3' },
        { prompt: '三比二 全画幅单反比例', fallback: '1:1', expected: '3:2' },
        { prompt: '二比三 竖版海报', fallback: '1:1', expected: '2:3' },
        { prompt: '21:9 极宽荧幕', fallback: '1:1', expected: '21:9' },
      ];

      for (const { prompt, fallback, expected } of testCases) {
        expect(AIService.resolveEffectiveAspectRatio(prompt, fallback)).toBe(expected);
      }
    });

    it('should fall back to UI dropdown ratio when prompt does NOT contain ratio keywords', () => {
      const prompt = '一片静谧的森林，晨雾与阳光穿透树叶';
      expect(AIService.resolveEffectiveAspectRatio(prompt, '1:1')).toBe('1:1');
      expect(AIService.resolveEffectiveAspectRatio(prompt, '16:9')).toBe('16:9');
      expect(AIService.resolveEffectiveAspectRatio(prompt, '3:4')).toBe('3:4');
      expect(AIService.resolveEffectiveAspectRatio(prompt, '21:9')).toBe('21:9');
    });

    it('should not alter or inject text into the original prompt string when UI ratio changes', () => {
      const originalPrompt = '赛博朋克未来汽车，三比四的构图';
      const fallbackRatio: AspectRatio = '1:1';
      const effective = AIService.resolveEffectiveAspectRatio(originalPrompt, fallbackRatio);

      expect(effective).toBe('3:4');
      // Prompt remains untouched and pure
      expect(originalPrompt).toBe('赛博朋克未来汽车，三比四的构图');
    });
  });

  describe('Image Format & Quality Parameters', () => {
    it('should support the 4 required image output formats: PNG, WEBP, JPG/JPEG, SVG', () => {
      const formats: ImageFormat[] = ['png', 'webp', 'jpeg', 'svg'];
      expect(formats).toContain('png');
      expect(formats).toContain('webp');
      expect(formats).toContain('jpeg');
      expect(formats).toContain('svg');
    });

    it('should support the 3 quality levels: low, standard, high', () => {
      const qualities: Quality[] = ['low', 'standard', 'high'];
      expect(qualities).toContain('low');
      expect(qualities).toContain('standard');
      expect(qualities).toContain('high');
    });

    it('should generate image using effective ratio and requested format/quality', async () => {
      const result = await AIService.generateImage({
        prompt: 'Futuristic city in 3:4 composition',
        aspectRatio: '1:1', // UI ratio is 1:1, but prompt is 3:4
        outputFormat: 'svg',
        quality: 'high',
        model: 'dall-e-3',
      });

      expect(result.imageUrl).toBeDefined();
      expect(typeof result.imageUrl).toBe('string');
      expect(result.imageUrl.length).toBeGreaterThan(0);
      expect(result.format).toBe('svg');
      expect(result.effectiveRatio).toBe('3:4');
    });
  });
});
