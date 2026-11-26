export interface ResponsiveScaleOptions {
  minScale?: number;
}

export function getStudioUiScale(
  availableWidth: number,
  contentWidth: number,
  options: ResponsiveScaleOptions = {},
): number {
  const minScale = options.minScale ?? 0.48;
  const available = Math.max(1, availableWidth);
  const content = Math.max(1, contentWidth);
  return Math.min(1, Math.max(minScale, available / content));
}
