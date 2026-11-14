import { WorkflowMacro, WorkflowMacroNode, WorkflowMacroEdge } from '../types';

export const BUILTIN_WORKFLOW_MACROS: WorkflowMacro[] = [
  {
    id: 'macro-ecommerce-pipeline',
    name: '🛍️ 电商爆款商品全流程出海管线',
    description: '标准商业级出图链路：纯净主体打底 -> 智能透明抠图 -> 质感重绘精化 -> 16:9 商业营销海报外扩延展。',
    category: 'preset',
    tags: ['商业设计', '电商爆款', '透明抠图', '画幅外扩'],
    nodes: [
      {
        id: 'node-ecom-1',
        position: { x: 0, y: 0 },
        data: {
          title: '阶段 1: 纯白底商品主体生成',
          status: 'idle',
          width: 420,
          height: 480,
          params: {
            prompt: 'High-end luxury cosmetic perfume bottle, minimalist studio lighting, clean white background, 8k resolution, product photography',
            aspectRatio: '1:1',
            quality: 'high',
            outputFormat: 'png',
            model: 'dall-e-3',
          },
        },
      },
      {
        id: 'node-ecom-2',
        position: { x: 540, y: -60 },
        data: {
          title: '阶段 2: 智能透明通道抠图',
          status: 'idle',
          width: 420,
          height: 480,
          params: {
            prompt: 'Isolated subject with crisp clean edges, transparent background alpha channel, pure product cutout',
            aspectRatio: '1:1',
            quality: 'high',
            outputFormat: 'png',
            model: 'dall-e-3',
          },
        },
      },
      {
        id: 'node-ecom-3',
        position: { x: 540, y: 460 },
        data: {
          title: '阶段 3: 材质与光泽质感重绘',
          status: 'idle',
          width: 420,
          height: 480,
          params: {
            prompt: 'Enhanced iridescent glass reflections, exquisite volumetric lighting, sparkling water droplets on surface',
            aspectRatio: '1:1',
            quality: 'high',
            outputFormat: 'png',
            model: 'dall-e-3',
          },
        },
      },
      {
        id: 'node-ecom-4',
        position: { x: 1080, y: 180 },
        data: {
          title: '阶段 4: 16:9 商业主图场景延展',
          status: 'idle',
          width: 420,
          height: 480,
          params: {
            prompt: 'Commercial advertising banner, luxurious marble pedestal background with soft morning sunbeams, 16:9 aspect ratio, award-winning composition',
            aspectRatio: '16:9',
            quality: 'high',
            outputFormat: 'webp',
            model: 'dall-e-3',
          },
        },
      },
    ],
    edges: [
      { id: 'edge-ecom-1-2', source: 'node-ecom-1', target: 'node-ecom-2' },
      { id: 'edge-ecom-1-3', source: 'node-ecom-1', target: 'node-ecom-3' },
      { id: 'edge-ecom-2-4', source: 'node-ecom-2', target: 'node-ecom-4' },
      { id: 'edge-ecom-3-4', source: 'node-ecom-3', target: 'node-ecom-4' },
    ],
  },
  {
    id: 'macro-concept-art-pipeline',
    name: '🎨 游戏/电影概念原画分步精化管线',
    description: '从低显存快速草模探索构图，到宽屏电影级光影深化，最终输出 8K 院线级杰作终稿。',
    category: 'preset',
    tags: ['概念原画', '电影视效', '阶段递进', '8K杰作'],
    nodes: [
      {
        id: 'node-concept-1',
        position: { x: 0, y: 0 },
        data: {
          title: '步骤 1: 概念草图与动态构图打底',
          status: 'idle',
          width: 420,
          height: 480,
          params: {
            prompt: 'Rough concept sketch of a colossal floating citadel over neon clouds, dynamic atmospheric perspective, draft art',
            aspectRatio: '3:4',
            quality: 'low',
            outputFormat: 'png',
            model: 'dall-e-3',
          },
        },
      },
      {
        id: 'node-concept-2',
        position: { x: 540, y: 0 },
        data: {
          title: '步骤 2: 16:9 宽屏光影深化与体积感',
          status: 'idle',
          width: 420,
          height: 480,
          params: {
            prompt: 'Cinematic widescreen matte painting, epic sunset god-rays piercing through cyber mist, volumetric clouds, 16:9 composition',
            aspectRatio: '16:9',
            quality: 'standard',
            outputFormat: 'png',
            model: 'dall-e-3',
          },
        },
      },
      {
        id: 'node-concept-3',
        position: { x: 1080, y: 0 },
        data: {
          title: '步骤 3: 8K 超清杰作与微观细节终稿',
          status: 'idle',
          width: 420,
          height: 480,
          params: {
            prompt: 'Masterpiece 8k resolution, ultra-detailed architectural textures, octane render, unreal engine 5 cinematics, sharp focus, award-winning illustration',
            aspectRatio: '16:9',
            quality: 'high',
            outputFormat: 'png',
            model: 'dall-e-3',
          },
        },
      },
    ],
    edges: [
      { id: 'edge-concept-1-2', source: 'node-concept-1', target: 'node-concept-2' },
      { id: 'edge-concept-2-3', source: 'node-concept-2', target: 'node-concept-3' },
    ],
  },
  {
    id: 'macro-character-turnaround-pipeline',
    name: '👤 角色立绘多视角与表情变体管线',
    description: '创建原创角色定妆原画后，横向衍生侧视/背视动态，并同步拉出多维情绪表情与特写分支。',
    category: 'preset',
    tags: ['角色设计', '三视图', '表情包', '二次元/3D'],
    nodes: [
      {
        id: 'node-char-1',
        position: { x: 0, y: 150 },
        data: {
          title: '主图: 原创角色全身立绘定妆',
          status: 'idle',
          width: 420,
          height: 480,
          params: {
            prompt: 'Original cyberpunk cyber-samurai hero standing pose, futuristic mechanical armor, intricate glowing circuit inlays, 3:4 portrait, highly detailed',
            aspectRatio: '3:4',
            quality: 'high',
            outputFormat: 'png',
            model: 'dall-e-3',
          },
        },
      },
      {
        id: 'node-char-2',
        position: { x: 540, y: -60 },
        data: {
          title: '分支 A: 45度侧视多视角衍生',
          status: 'idle',
          width: 420,
          height: 480,
          params: {
            prompt: 'Three-quarter dynamic profile view of the same cyber-samurai character, maintaining consistent clothing and armor design, combat stance',
            aspectRatio: '3:4',
            quality: 'high',
            outputFormat: 'png',
            model: 'dall-e-3',
          },
        },
      },
      {
        id: 'node-char-3',
        position: { x: 540, y: 460 },
        data: {
          title: '分支 B: 面部情绪特写变体 (欢笑/坚毅)',
          status: 'idle',
          width: 420,
          height: 480,
          params: {
            prompt: 'Close-up facial portrait of the same character with a confident heroic smile, intense glowing cybernetic eyes, cinematic portrait lighting',
            aspectRatio: '1:1',
            quality: 'high',
            outputFormat: 'png',
            model: 'dall-e-3',
          },
        },
      },
    ],
    edges: [
      { id: 'edge-char-1-2', source: 'node-char-1', target: 'node-char-2' },
      { id: 'edge-char-1-3', source: 'node-char-1', target: 'node-char-3' },
    ],
  },
];

/**
 * Instantiates a macro into canvas nodes and edges, remapping IDs and offsetting coordinates.
 */
export function instantiateWorkflowMacro(
  macro: WorkflowMacro,
  origin: { x: number; y: number } = { x: 200, y: 150 }
): { nodes: any[]; edges: any[] } {
  const timestamp = Date.now();
  const idMap = new Map<string, string>();

  // Find bounding box origin of the macro nodes
  let minX = Infinity;
  let minY = Infinity;
  macro.nodes.forEach((n) => {
    if (n.position.x < minX) minX = n.position.x;
    if (n.position.y < minY) minY = n.position.y;
  });
  if (minX === Infinity) minX = 0;
  if (minY === Infinity) minY = 0;

  // Generate new IDs for each node
  macro.nodes.forEach((node, idx) => {
    const newId = `node-macro-${timestamp}-${idx}-${Math.floor(Math.random() * 1000)}`;
    idMap.set(node.id, newId);
  });

  const nodes = macro.nodes.map((node) => {
    const newId = idMap.get(node.id)!;
    const offsetX = node.position.x - minX;
    const offsetY = node.position.y - minY;

    return {
      id: newId,
      type: 'imageNode',
      position: {
        x: origin.x + offsetX,
        y: origin.y + offsetY,
      },
      data: {
        ...node.data,
        createdAt: timestamp,
        status: 'idle',
        width: node.data.width || 420,
        height: node.data.height || 480,
        parentId: node.data.parentId ? idMap.get(node.data.parentId) : undefined,
      },
    };
  });

  const edges = macro.edges.map((edge, idx) => {
    const newSource = idMap.get(edge.source) || edge.source;
    const newTarget = idMap.get(edge.target) || edge.target;

    return {
      id: `edge-macro-${timestamp}-${idx}`,
      source: newSource,
      target: newTarget,
      type: 'smoothstep',
      animated: true,
      style: { stroke: '#6366f1', strokeWidth: 3 },
    };
  });

  return { nodes, edges };
}
