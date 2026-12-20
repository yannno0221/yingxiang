import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { clampToolbarPosition, computeComposerPosition } from '../components/canvas/toolbarPosition';

/**
 * 回归：节点浮动工具栏是 position:fixed + left/top + translate(-50%,-100%)。
 * 浏览器按「可用宽度 = 容器宽 - left」做 shrink-to-fit，节点靠近右侧时
 * 可用宽度塌缩，按钮文字被逐字换行（「扩图」「标注」竖排）。
 */
describe('Node context toolbar placement', () => {
  const viewport = { width: 1440, height: 900 };
  const size = { width: 720, height: 44 };

  it('keeps a centred toolbar exactly where the node is', () => {
    expect(clampToolbarPosition({ x: 600, y: 400 }, size, viewport)).toEqual({ x: 600, y: 400 });
  });

  it('pulls the toolbar back inside when the node sits near the right edge', () => {
    const placed = clampToolbarPosition({ x: 1430, y: 400 }, size, viewport);
    // 720 宽 → 半宽 360，右侧至少留 12px
    expect(placed.x).toBe(1440 - 360 - 12);
    expect(placed.x).toBeLessThan(1430);
  });

  it('pulls the toolbar back inside when the node sits near the left edge', () => {
    expect(clampToolbarPosition({ x: 8, y: 400 }, size, viewport).x).toBe(360 + 12);
  });

  it('pushes the toolbar down so it cannot render above the viewport', () => {
    expect(clampToolbarPosition({ x: 600, y: 20 }, size, viewport).y).toBe(44 + 12);
  });

  it('passes the anchor through until the toolbar has been measured', () => {
    expect(clampToolbarPosition({ x: 1430, y: 20 }, { width: 0, height: 0 }, viewport)).toEqual({ x: 1430, y: 20 });
  });

  it('never squeezes the toolbar into a wrapping column', () => {
    const source = fs.readFileSync('src/components/canvas/ContextToolbar.tsx', 'utf8');
    expect(source).toContain('w-max');
    expect(source).toContain('clampToolbarPosition');
    const styles = fs.readFileSync('src/index.css', 'utf8');
    // 按钮不参与收缩 + 中文不换行
    expect(styles).toMatch(/\.studio-node-toolbar > button[\s\S]{0,80}flex: 0 0 auto/);
    expect(styles).toMatch(/\.studio-node-toolbar > button \{ white-space: nowrap; \}/);
  });

  it('never overlaps the ContextToolbar and node-composer across edge and tall-node cases', () => {
    const composerSize = { width: 560, height: 260 };
    const toolbarHeight = 44;

    const assertNoVerticalOverlap = (
      nodeRect: { left: number; top: number; right: number; bottom: number; width: number; height: number },
      vp: { width: number; height: number }
    ) => {
      const toolbarAnchor = clampToolbarPosition(
        { x: nodeRect.left + nodeRect.width / 2, y: nodeRect.top - 12 },
        { width: 620, height: toolbarHeight },
        vp
      );
      const toolbarBottom = Math.max(toolbarAnchor.y, Math.min(toolbarHeight + 52, vp.height - 12));
      const toolbarRect = {
        left: toolbarAnchor.x - 310,
        right: toolbarAnchor.x + 310,
        top: toolbarBottom - toolbarHeight,
        bottom: toolbarBottom,
      };
      const composer = computeComposerPosition({
        nodeRect,
        composerSize,
        viewport: vp,
        toolbarRect,
      });
      const composerRect = {
        top: composer.top,
        bottom: composer.top + composerSize.height,
      };
      const overlaps = !(composerRect.bottom <= toolbarRect.top || composerRect.top >= toolbarRect.bottom);
      expect(overlaps).toBe(false);
      return { toolbarRect, composerRect };
    };

    // 1. Bottom-edge node: composer flips strictly ABOVE toolbar, not onto it
    const bottomCase = assertNoVerticalOverlap({ left: 400, top: 680, right: 820, bottom: 860, width: 420, height: 180 }, viewport);
    expect(bottomCase.composerRect.bottom).toBeLessThanOrEqual(bottomCase.toolbarRect.top - 12);

    // 2. Tall node spanning most of viewport (previously both landed at top ~ 48px and collided)
    const tallCase = assertNoVerticalOverlap({ left: 400, top: 96, right: 820, bottom: 720, width: 420, height: 624 }, viewport);
    expect(tallCase.composerRect.top).toBeGreaterThanOrEqual(tallCase.toolbarRect.bottom + 12);

    // 3. Node panned off the top edge
    assertNoVerticalOverlap({ left: 400, top: -220, right: 820, bottom: 20, width: 420, height: 240 }, viewport);

    // 4. Tight viewport height
    assertNoVerticalOverlap({ left: 300, top: 180, right: 720, bottom: 480, width: 420, height: 300 }, { width: 1280, height: 520 });
  });
});
