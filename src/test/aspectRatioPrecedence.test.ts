import { describe, it, expect } from 'vitest';
import { AIService } from '../services/api';
import { AspectRatio, ImageFormat, Quality } from '../types';

describe('Prompt Primary, Setting Secondary: Aspect Ratio, Quality, and Format Precedence', () => {
  describe('Aspect Ratio Precedence & "模型自定" (auto)', () => {
    it('should prioritize Chinese prompt ratio (e.g. 3比4) over UI fallback ratio', () => {
      const prompt = '赛博朋克城市雨夜，一个三比四的构图，霓虹反光';
      const fallbackRatio: AspectRatio = '1:1';
      const effective = AIService.resolveEffectiveAspectRatio(prompt, fallbackRatio);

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

    it('should handle "模型自定" (auto): resolve to prompt ratio if specified', () => {
      const prompt = '商业海报设计，二比三构图';
      const effective = AIService.resolveEffectiveAspectRatio(prompt, 'auto');
      expect(effective).toBe('2:3');
    });

    it('should handle "模型自定" (auto): default to 1:1 if prompt has no ratio keywords', () => {
      const prompt = '一片静谧的森林，晨雾与阳光穿透树叶';
      const effective = AIService.resolveEffectiveAspectRatio(prompt, 'auto');
      expect(effective).toBe('1:1');
    });

    it('should fall back to UI dropdown ratio when prompt does NOT contain ratio keywords', () => {
      const prompt = '一片静谧的森林，晨雾与阳光穿透树叶';
      expect(AIService.resolveEffectiveAspectRatio(prompt, '1:1')).toBe('1:1');
      expect(AIService.resolveEffectiveAspectRatio(prompt, '16:9')).toBe('16:9');
      expect(AIService.resolveEffectiveAspectRatio(prompt, '3:4')).toBe('3:4');
      expect(AIService.resolveEffectiveAspectRatio(prompt, '21:9')).toBe('21:9');
    });
  });

  describe('Image Quality Precedence (Prompt Primary > UI Secondary)', () => {
    it('should prioritize high quality keywords in prompt over UI setting', () => {
      const prompt = '未来都市，8k高清细节，杰作';
      const fallbackQuality: Quality = 'low'; // UI was set to low
      const effective = AIService.resolveEffectiveQuality(prompt, fallbackQuality);

      expect(effective).toBe('high');
    });

    it('should prioritize low quality / draft keywords in prompt over UI setting', () => {
      const prompt = '概念速写，黑白草图，粗糙风格草稿';
      const fallbackQuality: Quality = 'high'; // UI was set to high
      const effective = AIService.resolveEffectiveQuality(prompt, fallbackQuality);

      expect(effective).toBe('low');
    });

    it('should prioritize standard quality keywords in prompt over UI setting', () => {
      const prompt = '日常纪实摄影，标清普通画质';
      const fallbackQuality: Quality = 'high';
      const effective = AIService.resolveEffectiveQuality(prompt, fallbackQuality);

      expect(effective).toBe('standard');
    });

    it('should fall back to UI quality setting when prompt does not mention quality', () => {
      const prompt = '一个红色的苹果放在桌子上';
      expect(AIService.resolveEffectiveQuality(prompt, 'low')).toBe('low');
      expect(AIService.resolveEffectiveQuality(prompt, 'standard')).toBe('standard');
      expect(AIService.resolveEffectiveQuality(prompt, 'high')).toBe('high');
    });
  });

  describe('Image Format Precedence (Prompt Primary > UI Secondary)', () => {
    it('should prioritize SVG keywords in prompt over UI setting', () => {
      const prompt = '现代科技公司 App Logo，极简扁平，矢量SVG格式';
      const fallbackFormat: ImageFormat = 'png';
      const effective = AIService.resolveEffectiveFormat(prompt, fallbackFormat);

      expect(effective).toBe('svg');
    });

    it('should prioritize WebP keywords in prompt over UI setting', () => {
      const prompt = '网站首屏横幅背景，webp格式输出';
      const fallbackFormat: ImageFormat = 'jpeg';
      const effective = AIService.resolveEffectiveFormat(prompt, fallbackFormat);

      expect(effective).toBe('webp');
    });

    it('should prioritize JPG/JPEG keywords in prompt over UI setting', () => {
      const prompt = '胶片质感老照片，jpg图片';
      const fallbackFormat: ImageFormat = 'png';
      const effective = AIService.resolveEffectiveFormat(prompt, fallbackFormat);

      expect(effective).toBe('jpeg');
    });

    it('should prioritize PNG keywords in prompt over UI setting', () => {
      const prompt = '游戏UI道具图标，透明底png';
      const fallbackFormat: ImageFormat = 'svg';
      const effective = AIService.resolveEffectiveFormat(prompt, fallbackFormat);

      expect(effective).toBe('png');
    });

    it('should fall back to UI format setting when prompt does not mention format', () => {
      const prompt = '纯粹的风景插画，山峦与星空';
      expect(AIService.resolveEffectiveFormat(prompt, 'png')).toBe('png');
      expect(AIService.resolveEffectiveFormat(prompt, 'webp')).toBe('webp');
      expect(AIService.resolveEffectiveFormat(prompt, 'jpeg')).toBe('jpeg');
      expect(AIService.resolveEffectiveFormat(prompt, 'svg')).toBe('svg');
    });
  });

  describe('Unified Parameter Resolution: AIService.resolveEffectiveParameters', () => {
    it('should resolve all parameters with prompt taking complete precedence', () => {
      const result = AIService.resolveEffectiveParameters({
        prompt: '超高清的极简矢量SVG图标，三比四的构图，霓虹微光',
        aspectRatio: '1:1',      // UI says 1:1
        quality: 'low',          // UI says low
        outputFormat: 'jpeg',    // UI says jpeg
      });

      expect(result.effectiveRatio).toBe('3:4');
      expect(result.effectiveQuality).toBe('high');
      expect(result.effectiveFormat).toBe('svg');

      // Check detected overrides object
      expect(result.promptOverrides.ratio).toBe('3:4');
      expect(result.promptOverrides.quality).toBe('high');
      expect(result.promptOverrides.format).toBe('svg');
    });

    it('should respect UI secondary parameters when prompt has no conflicting instructions', () => {
      const result = AIService.resolveEffectiveParameters({
        prompt: '宁静的湖畔木屋，秋叶飘落',
        aspectRatio: '16:9',
        quality: 'standard',
        outputFormat: 'webp',
      });

      expect(result.effectiveRatio).toBe('16:9');
      expect(result.effectiveQuality).toBe('standard');
      expect(result.effectiveFormat).toBe('webp');

      expect(result.promptOverrides.ratio).toBeUndefined();
      expect(result.promptOverrides.quality).toBeUndefined();
      expect(result.promptOverrides.format).toBeUndefined();
    });

    it('should generate image with resolved parameters and return promptOverrides metadata', async () => {
      const result = await AIService.generateImage({
        prompt: '赛博朋克摩托车，高质量渲染，9:16手机壁纸，webp格式',
        aspectRatio: 'auto',
        quality: 'low',
        outputFormat: 'png',
        model: 'vendor/format-preview',
      }, { modelCapabilities: { formats: ['png', 'webp'], source: 'provider' } });

      expect(result.imageUrl).toBeDefined();
      expect(result.effectiveRatio).toBe('9:16');
      expect(result.effectiveQuality).toBe('high');
      expect(result.effectiveFormat).toBe('webp');
      expect(result.format).toBe('webp');
      expect(result.promptOverrides?.ratio).toBe('9:16');
      expect(result.promptOverrides?.quality).toBe('high');
      expect(result.promptOverrides?.format).toBe('webp');
    });
  });
});
