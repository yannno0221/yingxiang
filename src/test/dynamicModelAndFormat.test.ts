import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AIService } from '../services/api';
import { useSettingsStore } from '../store/settingsStore';

describe('Dynamic Model & Output Format Adaptation System', () => {
  describe('AIService.getSupportedFormatsForModel', () => {
    it('detects DALL-E 3 models and returns PNG/WEBP/JPEG with PNG default', () => {
      const result = AIService.getSupportedFormatsForModel('dall-e-3');
      expect(result.formats).toEqual(['png', 'webp', 'jpeg']);
      expect(result.defaultFormat).toBe('png');
      expect(result.formats).not.toContain('svg');
    });

    it('detects FLUX models and favors WEBP as modern high performance default', () => {
      const result1 = AIService.getSupportedFormatsForModel('black-forest-labs/FLUX.1-schnell');
      expect(result1.formats).toContain('webp');
      expect(result1.formats).toContain('png');
      expect(result1.formats).toContain('jpeg');
      expect(result1.defaultFormat).toBe('webp');

      const result2 = AIService.getSupportedFormatsForModel('flux-dev');
      expect(result2.defaultFormat).toBe('webp');
    });

    it('detects Vector and SVG models and returns SVG with SVG default', () => {
      const result1 = AIService.getSupportedFormatsForModel('recraft-v3');
      expect(result1.formats).toContain('svg');
      expect(result1.formats).toContain('png');
      expect(result1.defaultFormat).toBe('svg');

      const result2 = AIService.getSupportedFormatsForModel('vector-illustration-svg');
      expect(result2.formats).toContain('svg');
      expect(result2.defaultFormat).toBe('svg');
    });

    it('detects Stable Diffusion models and ComfyUI checkpoints', () => {
      const result = AIService.getSupportedFormatsForModel('stabilityai/stable-diffusion-3.5-large');
      expect(result.formats).toContain('png');
      expect(result.formats).toContain('jpeg');
      expect(result.defaultFormat).toBe('png');
    });

    it('falls back gracefully to standard formats for unknown custom models', () => {
      const result = AIService.getSupportedFormatsForModel('custom-gen-model-x');
      expect(result.formats).toEqual(['png', 'webp', 'jpeg']);
      expect(result.defaultFormat).toBe('png');
    });
  });

  describe('AIService.resolveEffectiveParameters with Model Constraints', () => {
    it('adjusts incompatible format (e.g. svg on dall-e-3) to model defaultFormat (png)', () => {
      const res = AIService.resolveEffectiveParameters({
        prompt: 'a majestic mountain landscape',
        outputFormat: 'svg',
        model: 'dall-e-3',
      });
      // DALL-E 3 doesn't support svg, so it safely adapts to png
      expect(res.effectiveFormat).toBe('png');
    });

    it('preserves svg format when the model natively supports svg', () => {
      const res = AIService.resolveEffectiveParameters({
        prompt: 'minimalist tech startup logo',
        outputFormat: 'svg',
        model: 'recraft-v3',
      });
      expect(res.effectiveFormat).toBe('svg');
    });

    it('honors prompt ratio and quality while respecting model format capabilities', () => {
      const res = AIService.resolveEffectiveParameters({
        prompt: '16:9 宽屏 超高清 概念跑车',
        aspectRatio: '1:1',
        quality: 'low',
        outputFormat: 'jpeg',
        model: 'black-forest-labs/FLUX.1-schnell',
      });
      expect(res.effectiveRatio).toBe('16:9');
      expect(res.effectiveQuality).toBe('high');
      expect(res.effectiveFormat).toBe('jpeg');
      expect(res.promptOverrides.ratio).toBe('16:9');
      expect(res.promptOverrides.quality).toBe('high');
    });
  });

  describe('Model Selection State in Store', () => {
    beforeEach(() => {
      useSettingsStore.setState({
        imageModel: 'dall-e-3',
        availableImageModels: [],
        agentModel: 'gpt-4o',
        availableAgentModels: [],
      });
    });

    it('updates imageModel and agentModel correctly in settingsStore', async () => {
      const store = useSettingsStore.getState();
      await store.updateSettings({
        imageModel: 'black-forest-labs/FLUX.1-schnell',
        availableImageModels: ['dall-e-3', 'black-forest-labs/FLUX.1-schnell', 'recraft-v3'],
      });

      expect(useSettingsStore.getState().imageModel).toBe('black-forest-labs/FLUX.1-schnell');
      expect(useSettingsStore.getState().availableImageModels).toHaveLength(3);

      await store.updateSettings({
        agentModel: 'deepseek-reasoner',
        availableAgentModels: ['gpt-4o', 'deepseek-chat', 'deepseek-reasoner'],
      });

      expect(useSettingsStore.getState().agentModel).toBe('deepseek-reasoner');
      expect(useSettingsStore.getState().availableAgentModels).toContain('deepseek-reasoner');
    });
  });
});
