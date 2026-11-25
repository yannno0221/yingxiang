export interface ResponsiveScaleOptions {
  baseViewportWidth?: number;
  minScale?: number;
}

export function getStudioUiScale(
  viewportWidth: number,
  options: ResponsiveScaleOptions = {},
): number {
  const baseViewportWidth = options.baseViewportWidth ?? 1440;
  const minScale = options.minScale ?? 0.72;
  const logicalWidth = Math.max(1, viewportWidth);
  return Math.min(1, Math.max(minScale, logicalWidth / baseViewportWidth));
}
