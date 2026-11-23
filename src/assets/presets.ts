export interface WallpaperPreset {
  id: string;
  name: string;
  description: string;
  pattern: 'dot-grid' | 'signal-flow' | 'orbit';
}

export const WALLPAPER_PRESETS: WallpaperPreset[] = [
  { id: 'dot-grid', name: '点阵画布', description: '细点网格与缓慢扫光', pattern: 'dot-grid' },
  { id: 'signal-flow', name: '信号路径', description: '节点连线感的流动网格', pattern: 'signal-flow' },
  { id: 'orbit', name: '轨道场', description: '克制的同心轨迹与光点', pattern: 'orbit' },
];

export const SAMPLE_ARTWORKS = [
  {
    id: 'art-1',
    prompt: 'A futuristic cybernetic laboratory with glowing holographic blueprints, octane render, 8k, cinematic lighting, hyper-detailed glass tubes and neon accents',
    url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=1200&auto=format&fit=crop',
    ratio: '16:9' as const,
  },
  {
    id: 'art-2',
    prompt: 'Portrait of an ethereal spirit goddess surrounded by golden lotus petals and soft volumetric starlight, masterwork digital painting',
    url: 'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?q=80&w=1000&auto=format&fit=crop',
    ratio: '1:1' as const,
  },
  {
    id: 'art-3',
    prompt: 'Concept art of a solarpunk vertical floating city at sunset, lush cascading sky gardens, sleek aerocrafts, warm golden hour ray tracing',
    url: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?q=80&w=1200&auto=format&fit=crop',
    ratio: '16:9' as const,
  },
  {
    id: 'art-4',
    prompt: 'Minimalist 3D isometric glass cube displaying miniature mountain ecosystem with flowing river and clouds, Blender render, pastel studio lighting',
    url: 'https://images.unsplash.com/photo-1634017839464-5c339ebe3cb4?q=80&w=1000&auto=format&fit=crop',
    ratio: '1:1' as const,
  },
  {
    id: 'art-5',
    prompt: 'Cyberpunk street vendor stall with glowing steam, rainy reflective neon pavement, cinematic depth of field, anime aesthetic',
    url: 'https://images.unsplash.com/photo-1542751371-adc38448a05e?q=80&w=1000&auto=format&fit=crop',
    ratio: '9:16' as const,
  }
];
