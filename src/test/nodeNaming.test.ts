import { beforeEach, describe, expect, it } from 'vitest';
import { useCanvasStore } from '../store/canvasStore';

/**
 * 未指定名称时的默认命名：图片节点 1 / 文本节点 1 ……，
 * 例如从图片节点拖线新建的节点会得到「图片节点 2」这样的序号。
 */
describe('Default node naming', () => {
  beforeEach(() => {
    useCanvasStore.setState({ nodes: [], edges: [], selectedNodeIds: [] });
  });

  it('numbers image nodes sequentially', () => {
    const first = useCanvasStore.getState().addNode({ x: 0, y: 0 });
    const second = useCanvasStore.getState().addNode({ x: 200, y: 0 });
    const nodes = useCanvasStore.getState().nodes;
    expect(nodes.find((n) => n.id === first)?.data.title).toBe('图片节点 1');
    expect(nodes.find((n) => n.id === second)?.data.title).toBe('图片节点 2');
  });

  it('numbers text nodes independently from image nodes', () => {
    useCanvasStore.getState().addNode({ x: 0, y: 0 });
    const textA = useCanvasStore.getState().addTextNode({ x: 0, y: 400 });
    const textB = useCanvasStore.getState().addTextNode({ x: 200, y: 400 });
    const nodes = useCanvasStore.getState().nodes;
    expect(nodes.find((n) => n.id === textA)?.data.title).toBe('文本节点 1');
    expect(nodes.find((n) => n.id === textB)?.data.title).toBe('文本节点 2');
  });

  it('keeps an explicitly provided name instead of numbering', () => {
    const id = useCanvasStore.getState().addNode({ x: 0, y: 0, title: '香水瓶 · 主视觉' });
    expect(useCanvasStore.getState().nodes.find((n) => n.id === id)?.data.title).toBe('香水瓶 · 主视觉');
  });

  it('fills the first free index after deletions', () => {
    const first = useCanvasStore.getState().addNode({ x: 0, y: 0 });
    useCanvasStore.getState().addNode({ x: 200, y: 0 });
    useCanvasStore.getState().deleteNode(first);
    const third = useCanvasStore.getState().addNode({ x: 400, y: 0 });
    expect(useCanvasStore.getState().nodes.find((n) => n.id === third)?.data.title).toBe('图片节点 1');
  });
});
