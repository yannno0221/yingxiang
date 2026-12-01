import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useCanvasStore } from '../store/canvasStore';
import { useSettingsStore } from '../store/settingsStore';

describe('Image-to-Video Motion Animator & Frame Auto-Layout Engine', () => {
  beforeEach(() => {
    useCanvasStore.setState({
      nodes: [],
      edges: [],
      selectedNodeId: null,
      selectedNodeIds: [],
    });
  });

  it('should generate motion video child node with cinematic camera params and lineage edge', () => {
    // 1. Add source image node
    const sourceId = useCanvasStore.getState().addNode({
      x: 100,
      y: 100,
      prompt: 'Cyberpunk rainy futuristic vehicle',
      resultImageUrl: 'https://images.unsplash.com/photo-cyberpunk.jpg',
      title: '源图节点',
    });

    expect(sourceId).toBeDefined();

    // 2. Generate Motion Video
    const videoNodeId = useCanvasStore.getState().generateMotionVideo(sourceId, {
      cameraType: 'zoom_in',
      strength: 7,
      duration: 5,
      prompt: 'Raindrops falling, glowing neon trails',
    });

    expect(videoNodeId).toBeDefined();

    const { nodes, edges } = useCanvasStore.getState();
    const videoNode = nodes.find((n) => n.id === videoNodeId);
    expect(videoNode).toBeDefined();
    expect(videoNode?.data.mediaType).toBe('video');
    expect(videoNode?.data.resultVideoUrl).toContain('.mp4');
    expect(videoNode?.data.motionParams?.cameraType).toBe('zoom_in');
    expect(videoNode?.data.motionParams?.strength).toBe(7);
    expect(videoNode?.data.parentId).toBe(sourceId);
    expect(videoNode?.data.title).toMatch(/^图片节点 \d+$/);

    // 连线只保留干净的主题色线，不带文字徽章
    const edge = edges.find((e) => e.source === sourceId && e.target === videoNodeId);
    expect(edge).toBeDefined();
    expect(edge?.label).toBeUndefined();
  });

  it('should auto-layout frame nodes in horizontal row mode with automatic bounding box expansion', () => {
    // 1. Create two child nodes
    const n1 = useCanvasStore.getState().addNode({ x: 50, y: 50, title: 'Item 1' });
    const n2 = useCanvasStore.getState().addNode({ x: 100, y: 100, title: 'Item 2' });

    // 2. Create frame containing both nodes
    useCanvasStore.setState({ selectedNodeIds: [n1, n2] });
    const frameId = useCanvasStore.getState().createFrameFromSelection('测试排版画框')!;
    expect(frameId).toBeDefined();

    // 3. Trigger horizontal row layout
    useCanvasStore.getState().autoLayoutFrame(frameId, 'row');

    const { nodes } = useCanvasStore.getState();
    const node1 = nodes.find((n) => n.id === n1)!;
    const node2 = nodes.find((n) => n.id === n2)!;
    const frameNode = nodes.find((n) => n.id === frameId)!;

    // In row mode, both nodes share the same Y coordinate and node2 is to the right of node1
    expect(node1.position.y).toBe(node2.position.y);
    expect(node2.position.x).toBeGreaterThan(node1.position.x);
    expect(frameNode.data.layoutMode).toBe('row');
    expect((frameNode.style?.width as number)).toBeGreaterThan(800);
  });

  it('should auto-layout frame nodes in dual-column grid mode', () => {
    // 1. Create 4 child nodes
    const ids = [1, 2, 3, 4].map((i) =>
      useCanvasStore.getState().addNode({ x: i * 20, y: i * 20, title: `Node ${i}` })
    );

    useCanvasStore.setState({ selectedNodeIds: ids });
    const frameId = useCanvasStore.getState().createFrameFromSelection('Grid Frame')!;

    // 2. Trigger grid layout
    useCanvasStore.getState().autoLayoutFrame(frameId, 'grid');

    const { nodes } = useCanvasStore.getState();
    const childNodes = ids.map((id) => nodes.find((n) => n.id === id)!);

    // Row 0: child 0 and child 1 share same Y, child 1 is to the right
    expect(childNodes[0].position.y).toBe(childNodes[1].position.y);
    expect(childNodes[1].position.x).toBeGreaterThan(childNodes[0].position.x);

    // Row 1: child 2 and child 3 share same Y below row 0
    expect(childNodes[2].position.y).toBe(childNodes[3].position.y);
    expect(childNodes[2].position.y).toBeGreaterThan(childNodes[0].position.y);
  });

  it('should auto-layout frame nodes in vertical column mode', () => {
    const ids = [1, 2].map((i) =>
      useCanvasStore.getState().addNode({ x: i * 50, y: i * 50, title: `Item ${i}` })
    );

    useCanvasStore.setState({ selectedNodeIds: ids });
    const frameId = useCanvasStore.getState().createFrameFromSelection('Column Frame')!;

    useCanvasStore.getState().autoLayoutFrame(frameId, 'column');

    const { nodes } = useCanvasStore.getState();
    const n1 = nodes.find((n) => n.id === ids[0])!;
    const n2 = nodes.find((n) => n.id === ids[1])!;

    // In column mode, both nodes share same X, n2 is below n1
    expect(n1.position.x).toBe(n2.position.x);
    expect(n2.position.y).toBeGreaterThan(n1.position.y);
  });

  it('should support local ComfyUI/WebUI settings and connectivity test', async () => {
    useSettingsStore.getState().updateSettings({
      engineMode: 'local',
      localEngineType: 'comfyui',
      localEndpoint: 'http://127.0.0.1:8188',
    });

    const state = useSettingsStore.getState();
    expect(state.engineMode).toBe('local');
    expect(state.localEngineType).toBe('comfyui');
    expect(state.localEndpoint).toBe('http://127.0.0.1:8188');

    // Test connection method
    const res = await useSettingsStore.getState().testLocalConnection();
    expect(res).toHaveProperty('ok');
    expect(res).toHaveProperty('message');
  });
});
