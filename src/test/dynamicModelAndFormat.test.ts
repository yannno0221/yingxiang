import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AIService } from '../services/api';
import { useSettingsStore } from '../store/settingsStore';
import { ImageModelCapabilities } from '../types';

describe('Dynamic Model & Output Format Adaptation System', () => {
  describe('AIService.getSupportedFormatsForModel', () => {
    it('uses provider metadata instead of inferring formats from an arbitrary model name', () => {
      const result = AIService.getSupportedFormatsForModel('vendor/custom-gen', { formats: ['png', 'avif'], source: 'provider' });
      expect(result.formats).toEqual(['png', 'avif']);
      expect(result.defaultFormat).toBe('png');
    });

    it('uses a documented built-in PNG capability for DALL-E 3', () => {
      const result = AIService.getSupportedFormatsForModel('dall-e-3');
      expect(result.formats).toEqual(['png']);
      expect(result.defaultFormat).toBe('png');
    });

    it('does not claim formats when neither metadata nor a known model contract exists', () => {
      const result = AIService.getSupportedFormatsForModel('mystery-model');
      expect(result.formats).toEqual([]);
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
        modelCapabilities: { formats: ['svg', 'png', 'webp'], source: 'provider' },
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
        modelCapabilities: { formats: ['jpeg', 'png', 'webp'], source: 'provider' },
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

    it('stores capabilities returned by the image model catalogue for node controls', async () => {
      const capabilities: Record<string, ImageModelCapabilities> = { 'vendor/image-preview': { formats: ['png', 'avif'], resolutions: ['1K', '2K', '4K'], qualities: ['medium', 'high'], source: 'provider' } };
      const fetchSpy = vi.spyOn(AIService, 'fetchAvailableModels').mockResolvedValue({ ok: true, models: ['vendor/image-preview'], capabilities, message: 'capabilities detected' });
      useSettingsStore.setState({ imageApiKey: 'test-key', imageBaseUrl: 'https://images.vendor.test/v1', imageModel: 'vendor/image-preview' });
      const result = await useSettingsStore.getState().fetchImageModels();
      expect(result.ok).toBe(true);
      expect(useSettingsStore.getState().availableImageModelCapabilities?.['vendor/image-preview']).toEqual(capabilities['vendor/image-preview']);
      fetchSpy.mockRestore();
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
