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
      return {
        snappedPosition: { ...dragging.position },
        guideLines: [],
      };
    }

    const dWidth = dragging.width || 420;
    const dHeight = dragging.height || 480;

    const dLeft = dragging.position.x;
    const dCenterX = dLeft + dWidth / 2;
    const dRight = dLeft + dWidth;

    const dTop = dragging.position.y;
    const dCenterY = dTop + dHeight / 2;
    const dBottom = dTop + dHeight;

    let closestXDiff = Infinity;
    let snappedX = dLeft;
    let activeVGuide: SmartGuideLine | null = null;

    let closestYDiff = Infinity;
    let snappedY = dTop;
    let activeHGuide: SmartGuideLine | null = null;

    // Filter candidate nodes (exclude self and hidden nodes)
    const candidates = allNodes.filter((n) => n.id !== dragging.id && !n.hidden);

    for (const other of candidates) {
      const oWidth = other.width || 420;
      const oHeight = other.height || 480;

      const oLeft = other.position.x;
      const oCenterX = oLeft + oWidth / 2;
      const oRight = oLeft + oWidth;

      const oTop = other.position.y;
      const oCenterY = oTop + oHeight / 2;
      const oBottom = oTop + oHeight;

      // 1. Evaluate Horizontal (X-Axis) Alignments
      const xChecks = [
        {
          diff: oCenterX - dCenterX,
          targetSnapX: oCenterX - dWidth / 2,
          guidePos: oCenterX,
          label: '水平居中对齐',
        },
        {
          diff: oLeft - dLeft,
          targetSnapX: oLeft,
          guidePos: oLeft,
          label: '左侧对齐',
        },
        {
          diff: oRight - dRight,
          targetSnapX: oRight - dWidth,
          guidePos: oRight,
          label: '右侧对齐',
        },
        {
          diff: oRight - dLeft,
          targetSnapX: oRight,
          guidePos: oRight,
          label: '邻侧对齐',
        },
        {
          diff: oLeft - dRight,
          targetSnapX: oLeft - dWidth,
          guidePos: oLeft,
          label: '邻侧对齐',
        },
      ];

      for (const check of xChecks) {
        const absDiff = Math.abs(check.diff);
        if (absDiff <= snapThreshold && absDiff < Math.abs(closestXDiff)) {
          closestXDiff = check.diff;
          snappedX = check.targetSnapX;
          const minY = Math.min(dTop, oTop) - 40;
          const maxY = Math.max(dBottom, oBottom) + 40;
          activeVGuide = {
            id: `v-guide-${other.id}-${check.label}`,
            type: 'vertical',
            position: check.guidePos,
            label: check.label,
            start: minY,
            end: maxY,
          };
        }
      }

      // 2. Evaluate Vertical (Y-Axis) Alignments
      const yChecks = [
        {
          diff: oCenterY - dCenterY,
          targetSnapY: oCenterY - dHeight / 2,
          guidePos: oCenterY,
          label: '垂直居中对齐',
        },
        {
          diff: oTop - dTop,
          targetSnapY: oTop,
          guidePos: oTop,
          label: '顶部对齐',
        },
        {
          diff: oBottom - dBottom,
          targetSnapY: oBottom - dHeight,
          guidePos: oBottom,
          label: '底部对齐',
        },
        {
          diff: oBottom - dTop,
          targetSnapY: oBottom,
          guidePos: oBottom,
          label: '上下相接吸附',
        },
        {
          diff: oTop - dBottom,
          targetSnapY: oTop - dHeight,
          guidePos: oTop,
          label: '上下相接吸附',
        },
      ];

      for (const check of yChecks) {
        const absDiff = Math.abs(check.diff);
        if (absDiff <= snapThreshold && absDiff < Math.abs(closestYDiff)) {
          closestYDiff = check.diff;
          snappedY = check.targetSnapY;
          const minX = Math.min(dLeft, oLeft) - 40;
          const maxX = Math.max(dRight, oRight) + 40;
          activeHGuide = {
            id: `h-guide-${other.id}-${check.label}`,
            type: 'horizontal',
            position: check.guidePos,
            label: check.label,
            start: minX,
            end: maxX,
          };
        }
      }
    }

    const guideLines: SmartGuideLine[] = [];
    if (activeVGuide) guideLines.push(activeVGuide);
    if (activeHGuide) guideLines.push(activeHGuide);

    return {
      snappedPosition: {
        x: Math.round(snappedX),
        y: Math.round(snappedY),
      },
      guideLines,
    };
  }
}
