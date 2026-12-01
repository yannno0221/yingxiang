export interface ToolbarPoint {
  x: number;
  y: number;
}

export interface ToolbarSize {
  width: number;
  height: number;
}

/**
 * 画布节点浮动工具栏的位置夹取。
 *
 * 工具栏以 `translate(-50%, -100%)` 对齐到节点顶部中心，但它是 `position: fixed`
 * 且只有 `left/top`：浏览器按「可用宽度 = 容器宽 - left」做 shrink-to-fit，
 * 节点靠近右侧时可用宽度会塌成几像素，按钮被逐字换行（「扩图」竖排那种错乱）。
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
    y: Math.max(point.y, size.height + edge),
  };
};
