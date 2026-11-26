import { SmartGuideLine } from '../types';

export interface DraggingNodeBox {
  id: string;
  position: { x: number; y: number };
  width?: number;
  height?: number;
}

export interface TargetNodeBox {
  id: string;
  position: { x: number; y: number };
  width?: number;
  height?: number;
  hidden?: boolean;
  data?: { width?: number; height?: number };
  measured?: { width?: number; height?: number };
}

export interface SnapCalculationResult {
  snappedPosition: { x: number; y: number };
  guideLines: SmartGuideLine[];
}

export class SmartGuidesEngine {
  /**
   * Computes snapped position and alignment guide lines for the currently dragging node.
   */
  static calculateSnap(
    dragging: DraggingNodeBox,
    allNodes: TargetNodeBox[],
    options: {
      snapThreshold?: number;
      enabled?: boolean;
    } = {}
  ): SnapCalculationResult {
    const { snapThreshold = 8, enabled = true } = options;

    if (!enabled) {
      return { snappedPosition: { ...dragging.position }, guideLines: [] };
    }

    const dWidth = dragging.width || 420;
    const dHeight = dragging.height || 480;
    const dLeft = dragging.position.x;
    const dCenterX = dLeft + dWidth / 2;
    const dRight = dLeft + dWidth;
    const dTop = dragging.position.y;
    const dCenterY = dTop + dHeight / 2;
    const dBottom = dTop + dHeight;

    let closestXAbs = Infinity;
    let snappedX = dLeft;
    let activeVGuide: SmartGuideLine | null = null;
    let closestYAbs = Infinity;
    let snappedY = dTop;
    let activeHGuide: SmartGuideLine | null = null;

    const checkX = (otherId: string, otherTop: number, otherBottom: number, diff: number, target: number, guide: number, label: string) => {
      const absDiff = Math.abs(diff);
      if (absDiff > snapThreshold || absDiff >= closestXAbs) return;
      closestXAbs = absDiff;
      snappedX = target;
      activeVGuide = {
        id: 'v-guide-' + otherId + '-' + label,
        type: 'vertical',
        position: guide,
        label,
        start: Math.min(dTop, otherTop) - 40,
        end: Math.max(dBottom, otherBottom) + 40,
      };
    };

    const checkY = (otherId: string, otherLeft: number, otherRight: number, diff: number, target: number, guide: number, label: string) => {
      const absDiff = Math.abs(diff);
      if (absDiff > snapThreshold || absDiff >= closestYAbs) return;
      closestYAbs = absDiff;
      snappedY = target;
      activeHGuide = {
        id: 'h-guide-' + otherId + '-' + label,
        type: 'horizontal',
        position: guide,
        label,
        start: Math.min(dLeft, otherLeft) - 40,
        end: Math.max(dRight, otherRight) + 40,
      };
    };

    // Iterate React Flow nodes directly: avoid a filtered copy, per-node
    // candidate arrays, and ten temporary check objects on every pointer move.
    for (const other of allNodes) {
      if (other.id === dragging.id || other.hidden) continue;
      const oWidth = other.data?.width || other.measured?.width || other.width || 420;
      const oHeight = other.data?.height || other.measured?.height || other.height || 480;
      const oLeft = other.position.x;
      const oCenterX = oLeft + oWidth / 2;
      const oRight = oLeft + oWidth;
      const oTop = other.position.y;
      const oCenterY = oTop + oHeight / 2;
      const oBottom = oTop + oHeight;

      checkX(other.id, oTop, oBottom, oCenterX - dCenterX, oCenterX - dWidth / 2, oCenterX, '水平居中对齐');
      checkX(other.id, oTop, oBottom, oLeft - dLeft, oLeft, oLeft, '左侧对齐');
      checkX(other.id, oTop, oBottom, oRight - dRight, oRight - dWidth, oRight, '右侧对齐');
      checkX(other.id, oTop, oBottom, oRight - dLeft, oRight, oRight, '邻侧对齐');
      checkX(other.id, oTop, oBottom, oLeft - dRight, oLeft - dWidth, oLeft, '邻侧对齐');

      checkY(other.id, oLeft, oRight, oCenterY - dCenterY, oCenterY - dHeight / 2, oCenterY, '垂直居中对齐');
      checkY(other.id, oLeft, oRight, oTop - dTop, oTop, oTop, '顶部对齐');
      checkY(other.id, oLeft, oRight, oBottom - dBottom, oBottom - dHeight, oBottom, '底部对齐');
      checkY(other.id, oLeft, oRight, oBottom - dTop, oBottom, oBottom, '上下相接吸附');
      checkY(other.id, oLeft, oRight, oTop - dBottom, oTop - dHeight, oTop, '上下相接吸附');
    }

    const guideLines: SmartGuideLine[] = [];
    if (activeVGuide) guideLines.push(activeVGuide);
    if (activeHGuide) guideLines.push(activeHGuide);
    return {
      snappedPosition: { x: Math.round(snappedX), y: Math.round(snappedY) },
      guideLines,
    };
  }
}
