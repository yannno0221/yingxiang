import { describe, expect, it, beforeEach } from 'vitest';
import { useCanvasStore } from '../store/canvasStore';

/**
 * 回归：旧实现用 `Date.now() + 0..999 随机数` 生成节点 ID，
 * 同一毫秒批量建节点（矩阵展开、批量复制）时会撞号，
 * 表现为 React Flow 身份冲突与画框自动排版把两个节点放到同一坐标。
 */
describe('Canvas entity id uniqueness', () => {
  beforeEach(() => {
    useCanvasStore.setState({ nodes: [], edges: [], selectedNodeIds: [] });
  });

  it('keeps every rapidly-created node id unique inside the same millisecond', () => {
    const ids = new Set<string>();
    for (let index = 0; index < 300; index += 1) {
      ids.add(useCanvasStore.getState().addNode({ x: index, y: 0, title: `Node ${index}` }));
    }
    expect(ids.size).toBe(300);
    expect(useCanvasStore.getState().nodes).toHaveLength(300);
  });

  it('keeps note and text node ids unique as well', () => {
    const ids = new Set<string>();
    for (let index = 0; index < 60; index += 1) {
      ids.add(useCanvasStore.getState().addStickyNote({ x: index, y: 0, content: `note ${index}` }));
      ids.add(useCanvasStore.getState().addTextNode({ x: index, y: 40 }));
    }
    expect(ids.size).toBe(120);
  });
});
