import { describe, it, expect, beforeEach } from 'vitest';
import { useCanvasStore } from '../store/canvasStore';
import { ComfyUIService } from '../services/comfyuiService';
import { AIService } from '../services/api';
import { BUILTIN_WORKFLOW_MACROS, instantiateWorkflowMacro } from '../services/macroPresets';

describe('Multi-Reference Condition Node & Image Blender Pipeline', () => {
  beforeEach(() => {
    useCanvasStore.setState({
      nodes: [],
      edges: [],
      selectedNodeId: null,
      selectedNodeIds: [],
    });
  });

  it('should automatically assign multi-reference conditions with distinct roles and edge labels onConnect', () => {
    // 1. Create two upstream reference nodes
    const styleSourceId = useCanvasStore.getState().addNode({
      title: '赛博霓虹画风',
      resultImageUrl: 'https://images.unsplash.com/style-neon.jpg',
    });
    const compSourceId = useCanvasStore.getState().addNode({
      title: '透视几何线稿',
      resultImageUrl: 'https://images.unsplash.com/comp-geometry.jpg',
    });

    // 2. Create target blender node
    const targetNodeId = useCanvasStore.getState().addNode({
      title: '多源条件融合体',
      prompt: 'A grand futuristic palace in the clouds',
    });

    // 3. Connect First Reference (Style)
    useCanvasStore.getState().onConnect({
      source: styleSourceId,
      target: targetNodeId,
      sourceHandle: 'source',
      targetHandle: 'target',
    });

    let targetNode = useCanvasStore.getState().nodes.find((n) => n.id === targetNodeId)!;
    expect(targetNode.data.params.referenceImages).toBeDefined();
    expect(targetNode.data.params.referenceImages?.length).toBe(1);
    expect(targetNode.data.params.referenceImages?.[0].role).toBe('style');
    expect(targetNode.data.params.referenceImages?.[0].imageUrl).toBe('https://images.unsplash.com/style-neon.jpg');

    let edges = useCanvasStore.getState().edges;
    const styleEdge = edges.find((e) => e.source === styleSourceId && e.target === targetNodeId);
    expect(styleEdge?.label).toBe('🎨 风格参考');

    // 4. Connect Second Reference (Composition)
    useCanvasStore.getState().onConnect({
      source: compSourceId,
      target: targetNodeId,
      sourceHandle: 'source',
      targetHandle: 'target',
    });

    targetNode = useCanvasStore.getState().nodes.find((n) => n.id === targetNodeId)!;
    expect(targetNode.data.params.referenceImages?.length).toBe(2);
    expect(targetNode.data.params.referenceImages?.[1].role).toBe('composition');
    expect(targetNode.data.params.referenceImages?.[1].imageUrl).toBe('https://images.unsplash.com/comp-geometry.jpg');

    edges = useCanvasStore.getState().edges;
    const compEdge = edges.find((e) => e.source === compSourceId && e.target === targetNodeId);
    expect(compEdge?.label).toBe('📐 构图/线稿参考');
  });

  it('should dynamically synchronize edge label when reference role is updated via updateReferenceImage', () => {
    const srcId = useCanvasStore.getState().addNode({
      title: '人物面部肖像',
      resultImageUrl: 'https://images.unsplash.com/face.jpg',
    });
    const targetId = useCanvasStore.getState().addNode({ title: '融合节点' });

    useCanvasStore.getState().onConnect({
      source: srcId,
      target: targetId,
      sourceHandle: 'source',
      targetHandle: 'target',
    });

    // Update role to 'character' (角色一致性参考)
    useCanvasStore.getState().updateReferenceImage(targetId, `ref_${srcId}`, {
      role: 'character',
      weight: 0.9,
    });

    const targetNode = useCanvasStore.getState().nodes.find((n) => n.id === targetId)!;
    const refItem = targetNode.data.params.referenceImages?.[0];
    expect(refItem?.role).toBe('character');
    expect(refItem?.weight).toBe(0.9);

    const edge = useCanvasStore.getState().edges.find((e) => e.source === srcId && e.target === targetId);
    expect(edge?.label).toBe('👤 角色一致性参考');
  });

  it('should remove reference condition and disconnect edge when removeReferenceImage is invoked', () => {
    const src1 = useCanvasStore.getState().addNode({ resultImageUrl: 'https://img1.jpg' });
    const src2 = useCanvasStore.getState().addNode({ resultImageUrl: 'https://img2.jpg' });
    const target = useCanvasStore.getState().addNode({ title: 'Target' });

    useCanvasStore.getState().onConnect({ source: src1, target, sourceHandle: 's', targetHandle: 't' });
    useCanvasStore.getState().onConnect({ source: src2, target, sourceHandle: 's', targetHandle: 't' });

    expect(useCanvasStore.getState().edges.length).toBe(2);
    expect(useCanvasStore.getState().nodes.find((n) => n.id === target)!.data.params.referenceImages?.length).toBe(2);

    // Remove first reference
    useCanvasStore.getState().removeReferenceImage(target, `ref_${src1}`);

    const updatedTarget = useCanvasStore.getState().nodes.find((n) => n.id === target)!;
    expect(updatedTarget.data.params.referenceImages?.length).toBe(1);
    expect(updatedTarget.data.params.referenceImages?.[0].sourceNodeId).toBe(src2);

    // Remaining edge should only be src2 -> target
    expect(useCanvasStore.getState().edges.length).toBe(1);
    expect(useCanvasStore.getState().edges[0].source).toBe(src2);
  });

  it('should clean up reference item when edge is deleted in onEdgesChange', () => {
    const src = useCanvasStore.getState().addNode({ resultImageUrl: 'https://img.jpg' });
    const target = useCanvasStore.getState().addNode({ title: 'Target' });

    useCanvasStore.getState().onConnect({ source: src, target, sourceHandle: 's', targetHandle: 't' });

    const edge = useCanvasStore.getState().edges[0];
    expect(edge).toBeDefined();

    // Trigger edge removal
    useCanvasStore.getState().onEdgesChange([{ type: 'remove', id: edge.id }]);

    const targetNode = useCanvasStore.getState().nodes.find((n) => n.id === target)!;
    expect(targetNode.data.params.referenceImages?.length).toBe(0);
    expect(useCanvasStore.getState().edges.length).toBe(0);
  });

  it('should build valid LatentBlend ComfyUI multi-reference workflow graph', () => {
    const workflow = ComfyUIService.buildMultiReferenceWorkflow({
      prompt: 'Cyberpunk pagoda with sacred geometry',
      referenceItems: [
        { fileName: 'style_cyber.png', role: 'style', weight: 0.8 },
        { fileName: 'comp_geometry.png', role: 'composition', weight: 0.6 },
      ],
      ratio: '16:9',
      steps: 25,
      sampler: 'dpmpp_2m_karras',
    });

    // Check LoadImage for both references
    expect(workflow['10']).toBeDefined();
    expect(workflow['10'].class_type).toBe('LoadImage');
    expect(workflow['10'].inputs.image).toBe('style_cyber.png');

    expect(workflow['12']).toBeDefined();
    expect(workflow['12'].class_type).toBe('LoadImage');
    expect(workflow['12'].inputs.image).toBe('comp_geometry.png');

    // Check LatentBlend node
    expect(workflow['14']).toBeDefined();
    expect(workflow['14'].class_type).toBe('LatentBlend');
    expect(workflow['14'].inputs.samples1).toEqual(['11', 0]);
    expect(workflow['14'].inputs.samples2).toEqual(['13', 0]);
    // blend_factor = 0.6 / (0.8 + 0.6) ~ 0.4285
    expect(workflow['14'].inputs.blend_factor).toBeCloseTo(0.4285, 2);

    // KSampler should take input from LatentBlend (14)
    expect(workflow['3'].inputs.latent_image).toEqual(['14', 0]);
  });

  it('should instantiate multi-reference blender macro preset with properly linked reference IDs', () => {
    const blenderMacro = BUILTIN_WORKFLOW_MACROS.find((m) => m.id === 'macro-multi-reference-blender')!;
    expect(blenderMacro).toBeDefined();

    const instance = instantiateWorkflowMacro(blenderMacro, { x: 100, y: 100 });
    expect(instance.nodes.length).toBe(3);
    expect(instance.edges.length).toBe(2);

    const targetNode = instance.nodes.find((n) => n.data.title.includes('融合输出'))!;
    expect(targetNode).toBeDefined();
    expect(targetNode.data.params.referenceImages?.length).toBe(2);

    // Remapped reference IDs should point to the new node IDs
    const styleSource = instance.nodes.find((n) => n.data.title.includes('赛博流光'))!;
    const compSource = instance.nodes.find((n) => n.data.title.includes('建筑几何'))!;
    expect(targetNode.data.params.referenceImages[0].sourceNodeId).toBe(styleSource.id);
    expect(targetNode.data.params.referenceImages[1].sourceNodeId).toBe(compSource.id);
  });

  it('should augment prompt with multi-reference conditioning metadata in AIService.generateImage', async () => {
    const progressLogs: string[] = [];

    const res = await AIService.generateImage(
      {
        prompt: 'Futuristic temple',
        aspectRatio: '16:9',
        quality: 'high',
        outputFormat: 'png',
        model: 'dall-e-3',
        referenceImages: [
          {
            id: 'ref1',
            sourceNodeId: 'node1',
            imageUrl: 'https://style.jpg',
            role: 'style',
            weight: 0.85,
          },
          {
            id: 'ref2',
            sourceNodeId: 'node2',
            imageUrl: 'https://comp.jpg',
            role: 'composition',
            weight: 0.7,
          },
        ],
      },
      {},
      (p, text) => {
        progressLogs.push(text);
      }
    );

    expect(res).toBeDefined();
    expect(res.imageUrl).toBeDefined();
    expect(res.revisedPrompt).toContain('Blended from 2 references');
    expect(progressLogs.some((l) => l.includes('多源条件融合'))).toBe(true);
  });
});
