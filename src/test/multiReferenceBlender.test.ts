import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useCanvasStore } from '../store/canvasStore';
import { ComfyUIService } from '../services/comfyuiService';
import { AIService } from '../services/api';
import { ImageCacheService } from '../services/imageCache';
import { NativeBackendBridge } from '../services/nativeBackendBridge';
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

  it('assigns ordered image inputs and clean edges onConnect', () => {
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
    expect(targetNode.data.params.referenceImages?.[0].order).toBe(1);
    expect(targetNode.data.params.referenceImages?.[0].imageUrl).toBe('https://images.unsplash.com/style-neon.jpg');

    let edges = useCanvasStore.getState().edges;
    const styleEdge = edges.find((e) => e.source === styleSourceId && e.target === targetNodeId);
    expect(styleEdge?.label).toBeUndefined();
    expect(styleEdge?.style?.stroke).toBe('var(--color-edge)');

    // 4. Connect Second Reference (Composition)
    useCanvasStore.getState().onConnect({
      source: compSourceId,
      target: targetNodeId,
      sourceHandle: 'source',
      targetHandle: 'target',
    });

    targetNode = useCanvasStore.getState().nodes.find((n) => n.id === targetNodeId)!;
    expect(targetNode.data.params.referenceImages?.length).toBe(2);
    expect(targetNode.data.params.referenceImages?.[1].order).toBe(2);
    expect(targetNode.data.params.referenceImages?.[1].imageUrl).toBe('https://images.unsplash.com/comp-geometry.jpg');

    edges = useCanvasStore.getState().edges;
    const compEdge = edges.find((e) => e.source === compSourceId && e.target === targetNodeId);
    expect(compEdge?.label).toBeUndefined();
  });

  it('accepts three or more image references without capping at two', () => {
    const sourceIds = [0, 1, 2].map((index) => useCanvasStore.getState().addNode({ title: '参考 ' + index, resultImageUrl: 'https://images.example/ref-' + index + '.png' }));
    const target = useCanvasStore.getState().addNode({ title: '无限参考源' });
    for (const source of sourceIds) useCanvasStore.getState().onConnect({ source, target, sourceHandle: 'source', targetHandle: 'target' });
    const result = useCanvasStore.getState().nodes.find((node) => node.id === target)!;
    expect(result.data.params.referenceImages).toHaveLength(3);
    expect(result.data.params.referenceImages?.[2].sourceNodeId).toBe(sourceIds[2]);
    expect(useCanvasStore.getState().edges).toHaveLength(3);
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
    // Reference weights are removed from the interface; both inputs receive equal influence.
    expect(workflow['14'].inputs.blend_factor).toBe(0.5);

    // KSampler should take input from LatentBlend (14)
    expect(workflow['3'].inputs.latent_image).toEqual(['14', 0]);
  });

  it('connects every reference in a three-image ComfyUI latent blend', () => {
    const workflow = ComfyUIService.buildMultiReferenceWorkflow({
      prompt: 'Blend all reference inputs',
      referenceItems: [
        { fileName: 'first.png', order: 1 },
        { fileName: 'second.png', order: 2 },
        { fileName: 'third.png', order: 3 },
      ],
      ratio: '1:1',
      seed: 42,
    });

    expect(workflow['10']).toMatchObject({ class_type: 'LoadImage', inputs: { image: 'first.png' } });
    expect(workflow['12']).toMatchObject({ class_type: 'LoadImage', inputs: { image: 'second.png' } });
    expect(workflow['14']).toMatchObject({ class_type: 'LoadImage', inputs: { image: 'third.png' } });
    expect(workflow['16']).toMatchObject({
      class_type: 'LatentBlend',
      inputs: { samples1: ['11', 0], samples2: ['13', 0], blend_factor: 0.5 },
    });
    expect(workflow['17']).toMatchObject({
      class_type: 'LatentBlend',
      inputs: { samples1: ['16', 0], samples2: ['15', 0], blend_factor: 1 / 3 },
    });
    expect(workflow['3'].inputs.latent_image).toEqual(['17', 0]);
    expect(workflow['6'].inputs.text).toContain('image 3 (图3)');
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

  it('syncs and generates cleanly when one upstream node fans out to multiple downstream nodes', async () => {
    const store = useCanvasStore.getState();
    const upstreamId = store.addNode({ title: 'Upstream Source', prompt: 'Clean studio camera' });
    const downstreamA = store.addNode({ title: 'Downstream A', prompt: 'Variant in daylight' });
    const downstreamB = store.addNode({ title: 'Downstream B', prompt: 'Variant at dusk' });

    // Wire A -> B and A -> C before upstream finishes generating
    store.onConnect({ source: upstreamId, target: downstreamA, sourceHandle: 'source', targetHandle: 'target' });
    store.onConnect({ source: upstreamId, target: downstreamB, sourceHandle: 'source', targetHandle: 'target' });

    const cacheSpy = vi.spyOn(ImageCacheService, 'cacheImage').mockImplementation(async (_key, url) => url);
    const nativeSpy = vi.spyOn(NativeBackendBridge, 'saveImageToDisk').mockResolvedValue(null);
    const genSpy = vi.spyOn(AIService, 'generateImage').mockImplementation(async (params) => ({
      imageUrl: `data:image/png;base64,${Buffer.from(params.prompt).toString('base64')}`,
      effectiveRatio: '1:1',
      effectiveQuality: 'high',
      effectiveFormat: 'png',
      effectiveResolution: '1K',
      format: 'png',
      promptOverrides: {},
    }));

    try {
      // 1. Generate upstream first
      await useCanvasStore.getState().triggerGeneration(upstreamId);
      const finishedUpstream = useCanvasStore.getState().nodes.find((n) => n.id === upstreamId)!;
      const upstreamUrl = finishedUpstream.data.resultImageUrl!;
      expect(upstreamUrl).toBeTruthy();

      // Downstream nodes should immediately receive the synced upstream image
      const syncedA = useCanvasStore.getState().nodes.find((n) => n.id === downstreamA)!;
      const syncedB = useCanvasStore.getState().nodes.find((n) => n.id === downstreamB)!;
      expect(syncedA.data.params.sourceImageUrl).toBe(upstreamUrl);
      expect(syncedB.data.params.sourceImageUrl).toBe(upstreamUrl);

      // 2. Generate both downstream branches concurrently
      await Promise.all([
        useCanvasStore.getState().triggerGeneration(downstreamA),
        useCanvasStore.getState().triggerGeneration(downstreamB),
      ]);

      const finalA = useCanvasStore.getState().nodes.find((n) => n.id === downstreamA)!;
      const finalB = useCanvasStore.getState().nodes.find((n) => n.id === downstreamB)!;
      expect(finalA.data.status).toBe('success');
      expect(finalB.data.status).toBe('success');
      expect(finalA.data.params.referenceImages?.[0]?.imageUrl).toBe(upstreamUrl);
      expect(finalB.data.params.referenceImages?.[0]?.imageUrl).toBe(upstreamUrl);
      expect(genSpy).toHaveBeenCalledTimes(3);

      // Evolving downstream preserves clean prompt without boilerplate prefix
      const evolvedId = useCanvasStore.getState().evolveFromNode(downstreamA);
      const evolvedNode = useCanvasStore.getState().nodes.find((n) => n.id === evolvedId)!;
      expect(evolvedNode.data.params.prompt).toBe('Variant in daylight');

      // 3. Fan-in from 3 generated children into a composite node, then delete one child cleanly
      const downstreamC = useCanvasStore.getState().addNode({ title: 'Downstream C', prompt: 'Variant at midnight' });
      useCanvasStore.getState().onConnect({ source: upstreamId, target: downstreamC, sourceHandle: 'source', targetHandle: 'target' });
      await useCanvasStore.getState().triggerGeneration(downstreamC);

      const mergeId = useCanvasStore.getState().addNode({ title: 'Merge Composite', prompt: 'Combine all three' });
      useCanvasStore.getState().onConnect({ source: downstreamA, target: mergeId, sourceHandle: 'source', targetHandle: 'target' });
      useCanvasStore.getState().onConnect({ source: downstreamB, target: mergeId, sourceHandle: 'source', targetHandle: 'target' });
      useCanvasStore.getState().onConnect({ source: downstreamC, target: mergeId, sourceHandle: 'source', targetHandle: 'target' });

      await useCanvasStore.getState().triggerGeneration(mergeId);
      const mergeNode = useCanvasStore.getState().nodes.find((n) => n.id === mergeId)!;
      expect(mergeNode.data.status).toBe('success');
      expect(mergeNode.data.params.referenceImages).toHaveLength(3);

      // Deleting one upstream node prunes its stale reference from mergeNode
      useCanvasStore.getState().deleteNode(downstreamB);
      const mergeAfterDelete = useCanvasStore.getState().nodes.find((n) => n.id === mergeId)!;
      expect(mergeAfterDelete.data.params.referenceImages).toHaveLength(2);

      // Reordering reference images updates order and preserves sequence during generation
      const mergeNodeBefore = useCanvasStore.getState().nodes.find((n) => n.id === mergeId)!;
      const firstIdBefore = mergeNodeBefore.data.params.referenceImages![0].sourceNodeId;
      const secondIdBefore = mergeNodeBefore.data.params.referenceImages![1].sourceNodeId;
      useCanvasStore.getState().reorderReferenceImages(mergeId, 0, 1);
      await useCanvasStore.getState().triggerGeneration(mergeId);
      const mergeAfterReorder = useCanvasStore.getState().nodes.find((n) => n.id === mergeId)!;
      expect(mergeAfterReorder.data.params.referenceImages![0].sourceNodeId).toBe(secondIdBefore);
      expect(mergeAfterReorder.data.params.referenceImages![1].sourceNodeId).toBe(firstIdBefore);

      // Upstream node retains its own image untouched after generating multiple children
      const upstreamCheck = useCanvasStore.getState().nodes.find((n) => n.id === upstreamId)!;
      expect(upstreamCheck.data.resultImageUrl).toBe(upstreamUrl);
      expect(upstreamCheck.data.params.sourceImageUrl).toBeUndefined();
    } finally {
      genSpy.mockRestore();
      cacheSpy.mockRestore();
      nativeSpy.mockRestore();
    }
  });
});
