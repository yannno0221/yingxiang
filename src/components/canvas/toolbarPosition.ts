export interface ToolbarPoint {
  x: number;
  y: number;
}

export interface ToolbarSize {
  width: number;
  height: number;
}

export interface ScreenRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width?: number;
  height?: number;
}

/**
 * 画布节点浮动工具栏的位置夹取。
 *
 * 工具栏以 `translate(-50%, -100%)` 对齐到节点顶部中心，但它是 `position: fixed`
 * 且只有 `left/top`：浏览器按「可用宽度 = 容器宽 - left」做 shrink-to-fit，
 * 节点靠近右侧时可用宽度会塌缩，按钮被逐字换行（「扩图」「标注」竖排那种错乱）。
 * 这里把中心点夹进视口，配合容器 `width: max-content` 即可彻底避免。
 */
export const clampToolbarPosition = (
  point: ToolbarPoint,
  size: ToolbarSize,
  viewport: { width: number; height: number },
  edge = 12,
): ToolbarPoint => {
  if (!size.width || !size.height) return point;

  const halfWidth = size.width / 2;
  const minLeft = halfWidth + edge;
  const maxLeft = Math.max(minLeft, viewport.width - halfWidth - edge);

  return {
    x: Math.min(Math.max(point.x, minLeft), maxLeft),
    // 浮层底边贴着锚点，顶边不能跑到视口外
    y: Math.min(Math.max(point.y, size.height + edge), Math.max(size.height + edge, viewport.height - edge)),
  };
};

/**
 * 计算节点底部/顶部参数输入浮层的位置，确保在任何节点高度、视口尺寸或缩放比例下
 * 都不会与节点顶部的 ContextToolbar 功能框发生重叠。
 */
export const computeComposerPosition = ({
  nodeRect,
  composerSize,
  viewport,
  toolbarRect,
  edge = 12,
  safeTop = 52,
  nodeGap = 22,
  toolbarGap = 12,
}: {
  nodeRect: ScreenRect;
  composerSize: ToolbarSize;
  viewport: { width: number; height: number };
  toolbarRect?: ScreenRect | null;
  edge?: number;
  safeTop?: number;
  nodeGap?: number;
  toolbarGap?: number;
}): { left: number; top: number } => {
  const width = composerSize.width || 600;
  const height = composerSize.height || 260;
  const nodeWidth = nodeRect.width ?? Math.max(0, nodeRect.right - nodeRect.left);
  const left = Math.max(
    edge,
    Math.min(nodeRect.left + nodeWidth / 2 - width / 2, viewport.width - width - edge)
  );

  const hasToolbar = Boolean(
    toolbarRect && (toolbarRect.bottom > toolbarRect.top || toolbarRect.right > toolbarRect.left)
  );
  const toolbarTop = hasToolbar ? toolbarRect!.top : 0;
  const toolbarBottom = hasToolbar ? toolbarRect!.bottom : 0;

  // 1. 首选放在节点下方 +22px（若工具栏因节点顶出视口而下移，也保证在工具栏下方）
  const preferredBelow = Math.max(
    safeTop,
    nodeRect.bottom + nodeGap,
    hasToolbar ? toolbarBottom + toolbarGap : safeTop
  );
  if (preferredBelow + height <= viewport.height - edge) {
    return { left: Math.round(left), top: Math.round(preferredBelow) };
  }

  // 2. 下方空间不足时，尝试翻到节点与工具栏上方
  const aboveAnchorBottom = hasToolbar
    ? Math.min(nodeRect.top - nodeGap, toolbarTop - toolbarGap)
    : nodeRect.top - nodeGap;
  const preferredAbove = aboveAnchorBottom - height;
  if (preferredAbove >= safeTop) {
    return { left: Math.round(left), top: Math.round(preferredAbove) };
  }

  // 3. 大尺寸节点占满视口时：将输入框贴底悬浮，并严格避开顶部工具栏矩形
  const bottomClampedTop = Math.max(safeTop, viewport.height - edge - height);
  if (!hasToolbar) {
    return { left: Math.round(left), top: Math.round(bottomClampedTop) };
  }

  const belowToolbarTop = Math.max(bottomClampedTop, toolbarBottom + toolbarGap);
  const aboveToolbarTop = toolbarTop - toolbarGap - height;
  const spaceBelowToolbar = viewport.height - edge - (toolbarBottom + toolbarGap);
  const spaceAboveToolbar = toolbarTop - toolbarGap - safeTop;

  if (belowToolbarTop + height <= viewport.height - edge || spaceBelowToolbar >= spaceAboveToolbar) {
    return { left: Math.round(left), top: Math.round(belowToolbarTop) };
  }

  return { left: Math.round(left), top: Math.round(aboveToolbarTop) };
};
