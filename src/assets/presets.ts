export interface WallpaperPreset {
  id: string;
  name: string;
  url: string;
}

export const WALLPAPER_PRESETS: WallpaperPreset[] = [
  {
    id: 'cyberpunk-dark',
    name: '赛博深空 (Cyber Dark)',
    url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=2564&auto=format&fit=crop',
  },
  {
    id: 'cosmic-nebula',
    name: '星云渐变 (Nebula Glow)',
    url: 'https://images.unsplash.com/photo-1506703719100-a0f3a48c0f86?q=80&w=2600&auto=format&fit=crop',
  },
  {
    id: 'abstract-fluid',
    name: '流体极简 (Fluid Minimal)',
    url: 'https://images.unsplash.com/photo-1634017839464-5c339ebe3cb4?q=80&w=2600&auto=format&fit=crop',
  },
  {
    id: 'glass-geometry',
    name: '几何晶体 (Glass Geometry)',
    url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=2564&auto=format&fit=crop',
  },
  {
    id: 'pure-dark',
    name: '沉浸纯黑 (Pure Dark Studio)',
    url: '', // Empty means gradient fallback
  },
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
