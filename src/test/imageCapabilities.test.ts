import { describe, expect, it } from 'vitest';
import { dimensionsForResolution, parseAvailableImageModels, parseProviderImageCapabilities, knownImageModelCapabilities } from '../services/imageCapabilities';

describe('provider image capability detection and resolution mapping', () => {
  it('reads provider-reported output formats, size tiers and provider parameter mapping', () => {
    const detected = parseProviderImageCapabilities({
      id: 'vendor/vision-gen', supported_output_formats: ['image/png', 'image/webp', 'avif'],
      supported_resolutions: ['1K', '2K', '4K'], supported_qualities: ['medium', 'high'],
      resolution_parameter: 'image_size', resolution_values: { '1K': '1k', '2K': '2k', '4K': '4k' },
    });
    expect(detected).toMatchObject({
      formats: ['png', 'webp', 'avif'], resolutions: ['1K', '2K', '4K'],
      qualities: ['medium', 'high'], resolutionParameter: 'image_size',
      resolutionValues: { '1K': '1k', '2K': '2k', '4K': '4k' }, source: 'provider',
    });
  });

  it('reads image formats, sizes, and qualities from a model JSON Schema parameter map', () => {
    const detected = parseProviderImageCapabilities({ id: 'schema-model', parameters: {
      size: { enum: ['1024x1024', '2048x2048', '3840x3840'] },
      quality: { enum: ['low', 'high'] },
      output_format: { enum: ['png', 'avif'] },
      seed: { type: 'integer' },
    } });
    expect(detected).toMatchObject({
      formats: ['png', 'avif'], resolutions: ['1K', '2K', '4K'],
      resolutionParameter: 'size', resolutionValues: { '1K': '1024x1024', '2K': '2048x2048', '4K': '3840x3840' },
      qualities: ['low', 'high'], parameters: ['size', 'quality', 'output_format', 'seed'],
    });
  });

  it('preserves model metadata while parsing the supported-model catalogue', () => {
    expect(parseAvailableImageModels({ data: [
      { id: 'z-model' },
      { id: 'a-model', capabilities: { formats: ['png', 'avif'], resolutions: ['4K'] } },
    ] })).toMatchObject({
      models: ['a-model', 'z-model'],
      capabilities: { 'a-model': { formats: ['png', 'avif'], resolutions: ['4K'], source: 'provider' } },
    });
  });

  it('uses explicitly recognized model capabilities without inferring formats for other aliases', () => {
    expect(knownImageModelCapabilities('gpt-image-2.6-sunburst')).toMatchObject({ formats: ['png', 'jpeg', 'webp', 'gif', 'svg'], resolutions: ['1K', '2K', '4K'], source: 'known-model' });
    expect(knownImageModelCapabilities('gpt-image-custom-preview')).toBeUndefined();
    expect(knownImageModelCapabilities('gpt-image-1.5')).toMatchObject({ formats: ['png', 'jpeg', 'webp'] });
    expect(knownImageModelCapabilities('gpt-image-1.5')?.resolutions).toBeUndefined();
  });

  it('maps resolution and aspect ratio to aligned, actual pixel dimensions', () => {
    expect(dimensionsForResolution('1:1', '4K')).toEqual({ width: 2880, height: 2880 });
    expect(dimensionsForResolution('16:9', '4K')).toEqual({ width: 3840, height: 2160 });
    expect(dimensionsForResolution('9:16', '2K')).toEqual({ width: 1152, height: 2048 });
    expect(dimensionsForResolution('1:1', '2K')).toEqual({ width: 2048, height: 2048 });
  });
});
