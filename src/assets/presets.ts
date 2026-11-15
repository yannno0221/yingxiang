export interface WallpaperPreset {
  id: string;
  name: string;
  url: string;
  type?: 'image' | 'video';
  gradient?: string;
}

export const WALLPAPER_PRESETS: WallpaperPreset[] = [
  {
    id: 'cyberpunk-dark',
    name: '赛博深空 (Cyber Dark)',
    url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=2564&auto=format&fit=crop',
    gradient: 'from-indigo-950 via-purple-950/80 to-slate-950',
  },
  {
    id: 'cosmic-nebula',
    name: '星云渐变 (Nebula Glow)',
    url: 'https://images.unsplash.com/photo-1506703719100-a0f3a48c0f86?q=80&w=2600&auto=format&fit=crop',
    gradient: 'from-purple-950 via-pink-950/70 to-slate-950',
  },
  {
    id: 'abstract-fluid',
    name: '流体极简 (Fluid Minimal)',
    url: 'https://images.unsplash.com/photo-1634017839464-5c339ebe3cb4?q=80&w=2600&auto=format&fit=crop',
    gradient: 'from-slate-900 via-indigo-950/80 to-cyan-950/40',
  },
  {
    id: 'aurora-borealis',
    name: '极光幻境 (Aurora Glow)',
    url: 'https://images.unsplash.com/photo-1531366936337-7c912a4589a7?q=80&w=2600&auto=format&fit=crop',
    gradient: 'from-emerald-950 via-teal-950/80 to-slate-950',
  },
  {
    id: 'golden-cyber',
    name: '流金微光 (Golden Cyber)',
    url: 'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?q=80&w=2600&auto=format&fit=crop',
    gradient: 'from-amber-950/70 via-slate-950 to-orange-950/50',
  },
  {
    id: 'deep-forest-mist',
    name: '冷雾森林 (Midnight Mist)',
    url: 'https://images.unsplash.com/photo-1448375240586-882707db888b?q=80&w=2600&auto=format&fit=crop',
    gradient: 'from-emerald-950 via-teal-950/90 to-slate-950',
  },
  {
    id: 'glass-geometry',
    name: '晶体棱镜 (Glass Prism)',
    url: 'https://images.unsplash.com/photo-1550684848-fac1c5b4e853?q=80&w=2600&auto=format&fit=crop',
    gradient: 'from-blue-950/80 via-slate-950 to-indigo-950/60',
  },
  {
    id: 'pure-dark',
    name: '沉浸极夜 (Studio Pure Dark)',
    url: '', // Empty means pure dark fallback
    gradient: 'from-slate-950 via-black to-slate-950',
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
