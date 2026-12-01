import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

/**
 * 回归：未选中连线曾经写死 `rgba(255,255,255,0.25)` 再叠一层 `opacity: 0.65`，
 * 实际不透明度只剩约 0.16，浅色主题下几乎看不见；而内联样式又会压过 settle 在
 * CSS 里的兜底规则。现在统一改用主题令牌，并且不再降低整体不透明度。
 */
describe('Dormant edge visibility', () => {
  const canvas = fs.readFileSync('src/components/canvas/InfiniteCanvas.tsx', 'utf8');
  const tokens = fs.readFileSync('src/tokens.css', 'utf8');
  const styles = fs.readFileSync('src/index.css', 'utf8');

  it('drives dormant edges from theme tokens instead of hard-coded white', () => {
    const dormantBlock = canvas.slice(canvas.indexOf('edge-dormant-normal'), canvas.indexOf('edge-dormant-normal') + 420);
    expect(dormantBlock).toContain("stroke: 'var(--color-edge)'");
    expect(dormantBlock).toContain('opacity: 1');
    expect(canvas).not.toContain('rgba(255, 255, 255, 0.25)');
  });

  it('keeps the selected edge on the active token so light mode stays visible', () => {
    expect(canvas).toContain("stroke: 'var(--color-edge-active)'");
    expect(canvas).not.toContain("stroke: '#ffffff'");
  });

  it('keeps both theme tokens strong enough to read over photos', () => {
    const alphas = [...tokens.matchAll(/--color-edge:\s*oklch\([^)]*\/\s*([\d.]+)\)/g)].map((m) => Number(m[1]));
    expect(alphas.length).toBe(2);
    alphas.forEach((alpha) => expect(alpha).toBeGreaterThanOrEqual(0.7));
  });

  it('prevents inline opacity from overriding the CSS fallback', () => {
    expect(styles).toMatch(/\.react-flow__edge\.edge-dormant-normal \.react-flow__edge-path \{[^}]*opacity: 1 !important/);
  });
});
