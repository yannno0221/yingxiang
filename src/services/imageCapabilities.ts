import { ImageFormat, ImageModelCapabilities, ImageResolution, Quality, AspectRatio } from '../types';

const FORMAT_PATTERN = /^[a-z0-9][a-z0-9._+-]{0,31}$/i;
const QUALITY_VALUES = new Set<Quality>(['low', 'standard', 'medium', 'high', 'xhigh', 'max', 'auto']);

function strings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((entry) => typeof entry === 'string' ? entry : typeof entry === 'object' && entry && 'name' in entry ? String((entry as { name: unknown }).name) : '').filter(Boolean);
}

function firstArray(object: Record<string, unknown>, keys: string[]): string[] {
  for (const key of keys) {
    const result = strings(object[key]);
    if (result.length) return result;
  }
  return [];
}

export function parseProviderImageCapabilities(model: unknown): ImageModelCapabilities | undefined {
  if (!model || typeof model !== 'object') return undefined;
  const record = model as Record<string, unknown>;
  const capabilities = record.capabilities && typeof record.capabilities === 'object'
    ? record.capabilities as Record<string, unknown>
    : {};
  const parameters = record.parameters && typeof record.parameters === 'object'
    ? record.parameters as Record<string, unknown>
    : {};
  const parameterNames = Array.isArray(record.parameters) ? strings(record.parameters) : Object.keys(parameters);
  const parameterFormats = strings((parameters.output_format as Record<string, unknown> | undefined)?.enum || (parameters.format as Record<string, unknown> | undefined)?.enum);
  const formats = firstArray(record, ['supported_output_formats', 'output_formats', 'image_formats', 'supported_formats'])
    .concat(firstArray(capabilities, ['output_formats', 'image_formats', 'formats']), parameterFormats)
    .map((item) => item.toLowerCase().replace(/^image\//, '').replace('jpg', 'jpeg'))
    .filter((item, index, all) => FORMAT_PATTERN.test(item) && all.indexOf(item) === index);
  const sizeEnum = strings(
    (parameters.resolution as Record<string, unknown> | undefined)?.enum
    || (parameters.size as Record<string, unknown> | undefined)?.enum
    || (parameters.image_size as Record<string, unknown> | undefined)?.enum
  );
  const rawResolutions = firstArray(record, ['supported_resolutions', 'resolutions', 'image_sizes', 'sizes'])
    .concat(firstArray(capabilities, ['resolutions', 'image_sizes', 'sizes']), sizeEnum);
  const resolutions = rawResolutions.map((value) => {
    const upper = value.toUpperCase();
    if (/\b4K\b/i.test(upper) || /(?:3840|4096)x|x(?:3840|4096)/i.test(upper)) return '4K';
    if (/\b2K\b/i.test(upper) || /(?:1920|2048)x|x(?:1920|2048)/i.test(upper)) return '2K';
    if (/\b1K\b/i.test(upper) || /1024x|x1024/i.test(upper)) return '1K';
    return null;
  }).filter((value): value is Exclude<ImageResolution, 'auto'> => Boolean(value));
  const qualityEnum = strings((parameters.quality as Record<string, unknown> | undefined)?.enum);
  const rawQualities = firstArray(record, ['supported_qualities', 'qualities'])
    .concat(firstArray(capabilities, ['qualities']), qualityEnum);
  const qualities = rawQualities.map((item) => item.toLowerCase()).filter((item): item is Quality => QUALITY_VALUES.has(item as Quality));
  const resolutionParameter = typeof record.resolution_parameter === 'string' ? record.resolution_parameter : typeof record.size_parameter === 'string' ? record.size_parameter : sizeEnum.length ? (parameters.image_size ? 'image_size' : 'size') : undefined;
  const rawResolutionValues = (record.resolution_values || record.size_values) as Record<string, unknown> | undefined;
  const resolutionValues = rawResolutionValues && typeof rawResolutionValues === 'object' ? Object.fromEntries(Object.entries(rawResolutionValues).filter((entry): entry is [string, string] => typeof entry[1] === 'string')) as Partial<Record<ImageResolution, string>> : undefined;
  const enumResolutionValues = sizeEnum.reduce<Partial<Record<ImageResolution, string>>>((result, value) => {
    const upper = value.toUpperCase();
    const tier = /\b4K\b|(?:3840|4096)x|x(?:3840|4096)/i.test(upper) ? '4K' : /\b2K\b|(?:1920|2048)x|x(?:1920|2048)/i.test(upper) ? '2K' : /\b1K\b|1024x|x1024/i.test(upper) ? '1K' : null;
    if (tier) result[tier] = value;
    return result;
  }, {});
  const resolvedValues = resolutionValues || (Object.keys(enumResolutionValues).length ? enumResolutionValues : undefined);
  const rawParameters = firstArray(record, ['supported_parameters'])
    .concat(firstArray(capabilities, ['supported_parameters']), parameterNames, firstArray(parameters, ['supported', 'properties']));
  const multiImageFlag =
    capabilities.multi_image === true ||
    record.supports_multi_image === true ||
    (parameters.image as Record<string, unknown> | undefined)?.type === 'array';
  if (multiImageFlag && !rawParameters.some((item) => ['input_images', 'images', 'image[]'].includes(item))) {
    rawParameters.push('image[]');
  }
  if (!formats.length && !resolutions.length && !qualities.length && !rawParameters.length && !resolutionParameter && !resolvedValues) return undefined;
  return {
    ...(formats.length ? { formats: Array.from(new Set(formats)) } : {}),
    ...(resolutions.length ? { resolutions: Array.from(new Set(resolutions)) } : {}),
    ...(qualities.length ? { qualities: Array.from(new Set(qualities)) } : {}),
    ...(rawParameters.length ? { parameters: Array.from(new Set(rawParameters)) } : {}),
    ...(resolutionParameter ? { resolutionParameter } : {}),
    ...(resolvedValues && Object.keys(resolvedValues).length ? { resolutionValues: resolvedValues } : {}),
    source: 'provider',
  };
}

export function knownImageModelCapabilities(modelName: string): ImageModelCapabilities | undefined {
  const model = modelName.toLowerCase().replace(/^openai\//, '');
  if (/^gpt-image-2\.6-(sunburst|flare)(?:-2026-11-04)?$/.test(model)) {
    return {
      formats: ['png', 'jpeg', 'webp', 'gif', 'svg'],
      resolutions: ['1K', '2K', '4K'],
      qualities: ['low', 'medium', 'high', 'xhigh', 'max', 'auto'],
      parameters: ['size', 'quality', 'output_format', 'output_compression', 'background', 'moderation', 'n', 'complexity', 'frame_count', 'frame_duration_ms', 'image[]'],
      source: 'known-model',
    };
  }
  if (/^gpt-image-2\.5-(sunburst|flare)(?:-2026-09-08)?$/.test(model)) {
    return {
      formats: ['png', 'jpeg', 'webp', 'gif', 'svg'],
      resolutions: ['1K', '2K', '4K'],
      qualities: ['low', 'medium', 'high', 'xhigh', 'max', 'auto'],
      parameters: ['size', 'quality', 'output_format', 'output_compression', 'background', 'moderation', 'n', 'complexity', 'frame_count', 'frame_duration_ms', 'image[]'],
      source: 'known-model',
    };
  }
  if (/^gpt-image-2(?:-2026-04-21)?$/.test(model)) {
    return {
      formats: ['png', 'jpeg', 'webp'],
      resolutions: ['1K', '2K', '4K'],
      qualities: ['low', 'medium', 'high', 'auto'],
      parameters: ['size', 'quality', 'output_format', 'output_compression', 'background', 'n', 'moderation', 'image[]'],
      source: 'known-model',
    };
  }
  if (/^gpt-image-1\.5$|^gpt-image-1-mini$/.test(model)) {
    return { formats: ['png', 'jpeg', 'webp'], qualities: ['low', 'medium', 'high', 'auto'], parameters: ['size', 'quality', 'output_format', 'image[]'], source: 'known-model' };
  }
  if (/^dall-e-3$|^dall-e-2$/.test(model)) {
    return { formats: ['png'], resolutions: ['1K'], qualities: ['standard', 'high'], parameters: ['size', 'quality'], source: 'known-model' };
  }
  return undefined;
}

const RESOLUTION_LONG_EDGE: Record<Exclude<ImageResolution, 'auto'>, number> = { '1K': 1024, '2K': 2048, '4K': 3840 };
const FLOOR_MULTIPLE = 8;
const MIN_PIXELS = 655_360;
const MAX_PIXELS = 8_294_400;
const MAX_EDGE = 3840;
const RATIO_VALUES: Record<AspectRatio, number> = {
  auto: 1, '1:1': 1, '16:9': 16 / 9, '9:16': 9 / 16, '4:3': 4 / 3,
  '3:4': 3 / 4, '3:2': 3 / 2, '2:3': 2 / 3, '21:9': 21 / 9,
};

export function dimensionsForResolution(ratio: AspectRatio, resolution: ImageResolution = '1K'): { width: number; height: number } {
  const longEdge = RESOLUTION_LONG_EDGE[resolution === 'auto' ? '1K' : resolution];
  const ratioValue = RATIO_VALUES[ratio] || 1;
  let width = ratioValue >= 1 ? longEdge : Math.floor(longEdge * ratioValue / FLOOR_MULTIPLE) * FLOOR_MULTIPLE;
  let height = ratioValue >= 1 ? Math.floor(longEdge / ratioValue / FLOOR_MULTIPLE) * FLOOR_MULTIPLE : longEdge;
  const maxScale = Math.min(Math.sqrt(MAX_PIXELS / (width * height)), MAX_EDGE / width, MAX_EDGE / height, 1);
  if (maxScale < 1) {
    width = Math.floor(width * maxScale / FLOOR_MULTIPLE) * FLOOR_MULTIPLE;
    height = Math.floor(height * maxScale / FLOOR_MULTIPLE) * FLOOR_MULTIPLE;
  }
  if (width * height < MIN_PIXELS) {
    const minScale = Math.sqrt(MIN_PIXELS / (width * height));
    width = Math.ceil(width * minScale / FLOOR_MULTIPLE) * FLOOR_MULTIPLE;
    height = Math.ceil(height * minScale / FLOOR_MULTIPLE) * FLOOR_MULTIPLE;
  }
  return { width, height };
}

export function parseAvailableImageModels(data: unknown): { models: string[]; capabilities: Record<string, ImageModelCapabilities> } {
  const record = data && typeof data === 'object' ? data as Record<string, unknown> : {};
  const rawModels = Array.isArray(record.data) ? record.data : Array.isArray(record.models) ? record.models : [];
  const models: string[] = [];
  const capabilities: Record<string, ImageModelCapabilities> = {};
  for (const rawModel of rawModels) {
    const modelRecord = typeof rawModel === 'string' ? { id: rawModel } : rawModel as Record<string, unknown>;
    const id = typeof modelRecord?.id === 'string' ? modelRecord.id : typeof modelRecord?.name === 'string' ? modelRecord.name : '';
    if (!id) continue;
    models.push(id);
    const detected = parseProviderImageCapabilities(modelRecord);
    if (detected) capabilities[id] = detected;
  }
  return { models: Array.from(new Set(models)).sort((a, b) => a.localeCompare(b)), capabilities };
}
