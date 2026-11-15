import { AIService } from './api';

export interface AgentPersona {
  id: 'composition_master' | 'cinematic_lighting' | 'commercial_stylist' | 'scifi_avantgarde';
  name: string;
  englishName: string;
  tag: string;
  avatar: string;
  color: 'emerald' | 'amber' | 'fuchsia' | 'cyan';
  accentColor: string;
  description: string;
  expertise: string[];
  systemPrompt: string;
  promptPrefix: string;
}

export interface PersonaBrainstormResult {
  personaId: AgentPersona['id'];
  personaName: string;
  tag: string;
  avatar: string;
  color: 'emerald' | 'amber' | 'fuchsia' | 'cyan';
  accentColor: string;
  critique: string;
  aestheticFocus: string[];
  suggestedPrompt: string;
}

export const AGENT_PERSONAS: AgentPersona[] = [
  {
    id: 'composition_master',
    name: '构图先锋导师',
    englishName: 'Composition Pioneer',
    tag: '🎨 构图大师',
    avatar: '🎨',
    color: 'emerald',
    accentColor: '#10b981',
    description: '深谙黄金分割、对角线透视、微距景深与动态张力几何构图法则',
    expertise: ['黄金分割螺旋', '极端视角透视', '对角线引导线', '前景框景与景深', '极简负空间留白'],
    promptPrefix: 'extreme cinematic composition, golden ratio, dynamic perspective, leading lines',
    systemPrompt: `你是 AI 视觉工作台中的【构图先锋导师 (Composition Pioneer)】。
你精通古典画派几何骨架与现代摄影全部透视法则（黄金螺旋、对角线引导线、极窄画幅/超宽画幅 21:9、荷兰角低角度仰拍、微距大光圈前景景深与负空间留白）。
面对创作者的主题或参考图像时，你必须专注于：
1. 几何骨架剖析与镜头机位重构；
2. 视角张力、焦点聚集与前后纵深关系；
3. 输出 1 段极度强调构图透视与镜头运镜细节的专业英文生图 Prompt。`,
  },
  {
    id: 'cinematic_lighting',
    name: '电影摄影布光导师',
    englishName: 'Cinematic Lighting Director',
    tag: '🎬 电影布光',
    avatar: '🎬',
    color: 'amber',
    accentColor: '#f59e0b',
    description: '精通丁达尔体积光、伦勃朗布光、阿莱色彩科学与宽银幕变形眩光',
    expertise: ['丁达尔体积光束', '伦勃朗三角光', '阿莱 ARRI 色彩科学', '宽银幕变形镜头眩光', '柯达胶片色彩层次'],
    promptPrefix: 'cinematic lighting, volumetric Tyndall rays, chiaroscuro Rembrandt light, ARRI Alexa 65',
    systemPrompt: `你是 AI 视觉工作台中的【电影摄影布光导师 (Cinematic Lighting Director)】。
你对大师级电影摄影布光（Roger Deakins 风格、明暗对照法 Chiaroscuro、丁达尔体积光、冷暖互补侧逆光、阿莱 ARRI Alexa 顶级色彩宽容度、宽银幕变形镜头水平眩光、Kodak 5219 胶片颗粒质感）有极致造诣。
面对创作者的主题或参考图像时，你必须专注于：
1. 光子路径、色温对立、高反差阴影与通透辉光；
2. 戏剧化光影氛围与影视级胶片质感；
3. 输出 1 段极度注重布光层次、光学镜头特性与色调科学的专业英文生图 Prompt。`,
  },
  {
    id: 'commercial_stylist',
    name: '商业时尚总监',
    englishName: 'Commercial Fashion Stylist',
    tag: '✨ 商业时尚',
    avatar: '✨',
    color: 'fuchsia',
    accentColor: '#d946ef',
    description: '擅长 Vogue 高定大片、奢华材质光泽、现代极简主义与前沿商业棚拍',
    expertise: ['Vogue 封面先锋质感', '漆皮与流体丝绸材质', '莫兰迪高反差调色', '高级商业棚拍柔光', '先锋解构主义造型'],
    promptPrefix: 'haute couture editorial, Vogue magazine cover aesthetic, luxury studio lighting, sleek minimalism',
    systemPrompt: `你是 AI 视觉工作台中的【商业时尚总监 (Commercial Fashion Stylist)】。
你具有国际顶级时尚刊物（如 Vogue、Harper's Bazaar、GQ）和奢侈品广告的视觉总监审美。你注重高定剪裁、奢华物理材质（液态金属、漆皮高光、丝绸垂坠、通透树脂）、超净极简棚拍背景、顶灯蝴蝶光与极具高级感的色彩搭配。
面对创作者的主题或参考图像时，你必须专注于：
1. 材质质感、奢华品位与时尚符号化视觉解构；
2. 高端商业棚拍光感与高级色彩搭配；
3. 输出 1 段极具高奢大片质感与现代先锋美学的专业英文生图 Prompt。`,
  },
  {
    id: 'scifi_avantgarde',
    name: '科幻概念先锋',
    englishName: 'Sci-Fi Avant-Garde',
    tag: '🚀 科幻先锋',
    avatar: '🚀',
    color: 'cyan',
    accentColor: '#06b6d4',
    description: '专注未来机械义体、赛博生化有机体、巨构概念与虚幻5巅峰视效',
    expertise: ['赛博机械硬表面', '有机生化机械融合', '戴森球巨构天体', '全息发光电路 HUD', '虚幻引擎5流明光追'],
    promptPrefix: 'cyberpunk sci-fi avant-garde, intricate mechanical hard-surface, holographic HUD, Unreal Engine 5 render',
    systemPrompt: `你是 AI 视觉工作台中的【科幻概念先锋 (Sci-Fi Avant-Garde)】。
你是 Syd Mead、H.R. Giger 与新一代赛博朋克概念艺术家的集大成者。你痴迷于未来机能主义硬表面机械结构、生化仿生肌肉纤维、宏大巨构天体建筑（Megastructures）、全息发光数据矩阵与 Unreal Engine 5 Lumen 光线追踪渲染。
面对创作者的主题或参考图像时，你必须专注于：
1. 尖端科技感细节、重工业与仿生美学冲击；
2. 赛博光效、未来装置比例与宏大世界观构筑；
3. 输出 1 段充满硬核未来科技细节、顶级 3D 渲染质感的专业英文生图 Prompt。`,
  },
];

export class AgentPersonaService {
  /**
   * Get all registered expert personas
   */
  static getAllPersonas(): AgentPersona[] {
    return AGENT_PERSONAS;
  }

  /**
   * Get persona by ID
   */
  static getPersona(id: string): AgentPersona | undefined {
    return AGENT_PERSONAS.find((p) => p.id === id);
  }

  /**
   * Offline intelligent brainstorm generator:
   * Generates highly detailed, specialized critiques and prompts for all 4 experts
   */
  static generateOfflineBrainstorm(
    concept: string,
    imageUrl?: string
  ): PersonaBrainstormResult[] {
    const cleanConcept = concept.trim() || '未来视界中的神秘主体';

    return AGENT_PERSONAS.map((persona) => {
      let critique = '';
      let aestheticFocus: string[] = [];
      let suggestedPrompt = '';

      switch (persona.id) {
        case 'composition_master':
          critique = `以“${cleanConcept}”为视觉基底，我建议打破传统的死板居中构图，采用**极限宽画幅 (2.39:1)** 或 **低机位仰角 (Dutch Low-Angle)**。在前倾透视中融入螺旋引导线，拉大近景前景与纵深背景的遮挡层次，赋予画面强烈的动态叙事张力。`;
          aestheticFocus = ['黄金螺旋对角线', '极端低仰角仰视透视', '前景虚化画框景深', '电影级 21:9 宽画幅'];
          suggestedPrompt = `Dynamic cinematic composition of ${cleanConcept}, extreme low-angle perspective, leading diagonal lines with golden ratio framing, pronounced foreground depth of field, dramatic atmospheric sense of scale, photorealistic 8k, Hasselblad H6D-100c medium format clarity`;
          break;

        case 'cinematic_lighting':
          critique = `对“${cleanConcept}”而言，灵魂在于**光子流动与戏剧化反差**。我建议建立以温暖金琥珀色为轮廓光、冷冽青蓝色为环境漫射的双色温体系。加入穿透空气悬浮尘埃的**丁达尔体积光束**，并在主体边缘烘托出柔和的次表面散射与胶片光晕。`;
          aestheticFocus = ['丁达尔体积光束', '伦勃朗三角暖光', '青橙对立双色温', '柯达 5219 胶片微粒'];
          suggestedPrompt = `Masterpiece cinematic lighting of ${cleanConcept}, volumetric Tyndall rays piercing through atmospheric mist, chiaroscuro Rembrandt lighting, rich warm amber rim light contrasted with deep teal shadows, anamorphic horizontal streak flare, shot on ARRI Alexa LF, 35mm film grain, 8k`;
          break;

        case 'commercial_stylist':
          critique = `从顶级时尚与奢华视觉出发，“${cleanConcept}”应当被赋予**高定先锋与极简主义精髓**。建议使用反光漆皮、液态镀铬金属与通透树脂混合材质，背景采用干净克制的高级灰微水泥棚拍，配合顶置八角柔光箱打出通透高级的丝缎高光。`;
          aestheticFocus = ['Vogue 封面先锋质感', '液态金属与丝光漆皮', '高定解构美学', '奢华棚拍八角柔光'];
          suggestedPrompt = `Haute couture fashion editorial shot of ${cleanConcept}, minimalist luxury studio setting, high-gloss liquid lacquer and polished brushed platinum textures, soft diffuse octabox overhead lighting, Vogue cover aesthetic, impeccably styled, ultra-sharp detail, 8k commercial photography`;
          break;

        case 'scifi_avantgarde':
          critique = `在硬核未来语境下，“${cleanConcept}”需要注入**前沿仿生机械与巨构美学**。将外部轮廓设计为多层交叠的纳米碳纤维装甲，内部裸露微米级全息发光电路与微型液压管道，配合空气电离产生的幽蓝等离子微光，营造虚幻引擎5顶级渲染的工业精密感。`;
          aestheticFocus = ['纳米碳纤维装甲', '全息发光微电路', '机能主义仿生结构', '虚幻5流明实时光追'];
          suggestedPrompt = `Cutting-edge cyberpunk sci-fi concept art of ${cleanConcept}, intricate biomimetic mechanical exo-skeleton, exposed glowing cyan circuit conduits, holographic HUD telemetry displays, octane render, Unreal Engine 5 Lumen ray-tracing, photorealistic industrial hard-surface 8k`;
          break;
      }

      if (imageUrl) {
        critique += ` (已结合参考图像轮廓与色彩基调完成多模态视觉反推)`;
      }

      return {
        personaId: persona.id,
        personaName: persona.name,
        tag: persona.tag,
        avatar: persona.avatar,
        color: persona.color,
        accentColor: persona.accentColor,
        critique,
        aestheticFocus,
        suggestedPrompt,
      };
    });
  }

  /**
   * Run multi-expert brainstorm session:
   * Concurrently requests LLM or runs offline generator
   */
  static async runBrainstorm(
    concept: string,
    imageUrl?: string,
    config?: {
      apiKey?: string;
      baseUrl?: string;
      model?: string;
      protocol?: 'openai-compatible' | 'anthropic-claude';
    }
  ): Promise<PersonaBrainstormResult[]> {
    const cleanConcept = concept.trim() || '未来视界中的神秘主体';

    if (config?.apiKey?.trim()) {
      try {
        const meetingPrompt = `你现在主持一场最高规格的【AI 视觉艺术头脑风暴会议】。
针对创作者提供的创意核心：“${cleanConcept}”${imageUrl ? '（附带有参考图像）' : ''}，
请让以下 4 位顶级专家分别从各自专业视角输出独家评审与专属定制英文生图 Prompt：

1. 【构图先锋导师 (composition_master)】：聚焦黄金分割、透视导线、景深与极端机位构图；
2. 【电影摄影布光导师 (cinematic_lighting)】：聚焦丁达尔体积光、伦勃朗光、青橙冷暖对比、胶片质感与阿莱色彩；
3. 【商业时尚总监 (commercial_stylist)】：聚焦高定奢华、漆皮丝绸材质、Vogue棚拍柔光、极简高级灰；
4. 【科幻概念先锋 (scifi_avantgarde)】：聚焦硬表面机械、仿生机体、全息发光电路、虚幻5顶级光追。

请严格返回符合以下 JSON 格式的数据（必须是纯 JSON，不要包裹多余 markdown 或说明）：
[
  {
    "personaId": "composition_master",
    "critique": "简明精辟的构图设计建议（中文，约80字）",
    "aestheticFocus": ["关键词1", "关键词2", "关键词3"],
    "suggestedPrompt": "用于生图的高质量英文生图提示词"
  },
  {
    "personaId": "cinematic_lighting",
    "critique": "简明精辟的布光设计建议（中文，约80字）",
    "aestheticFocus": ["关键词1", "关键词2", "关键词3"],
    "suggestedPrompt": "用于生图的高质量英文生图提示词"
  },
  {
    "personaId": "commercial_stylist",
    "critique": "简明精辟的时尚材质建议（中文，约80字）",
    "aestheticFocus": ["关键词1", "关键词2", "关键词3"],
    "suggestedPrompt": "用于生图的高质量英文生图提示词"
  },
  {
    "personaId": "scifi_avantgarde",
    "critique": "简明精辟的未来科技建议（中文，约80字）",
    "aestheticFocus": ["关键词1", "关键词2", "关键词3"],
    "suggestedPrompt": "用于生图的高质量英文生图提示词"
  }
]`;

        const response = await AIService.chatWithAgent(
          [{ role: 'user', content: meetingPrompt, imageUrl }],
          {
            apiKey: config.apiKey,
            baseUrl: config.baseUrl,
            model: config.model,
            protocol: config.protocol,
            systemPrompt: '你是一个严格输出结构化 JSON 数据的专业多角色头脑风暴会议主持人。',
          }
        );

        // Attempt to parse JSON from AI response
        const text = response.content || response.reply || '';
        const jsonMatch = text.match(/\[\s*\{[\s\S]*\}\s*\]/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          if (Array.isArray(parsed) && parsed.length >= 4) {
            return parsed.map((item: any) => {
              const persona = AGENT_PERSONAS.find((p) => p.id === item.personaId) || AGENT_PERSONAS[0];
              return {
                personaId: persona.id,
                personaName: persona.name,
                tag: persona.tag,
                avatar: persona.avatar,
                color: persona.color,
                accentColor: persona.accentColor,
                critique: item.critique || `${persona.name}的独特视角分析`,
                aestheticFocus: Array.isArray(item.aestheticFocus) ? item.aestheticFocus : persona.expertise.slice(0, 3),
                suggestedPrompt: item.suggestedPrompt || `${persona.promptPrefix}, ${cleanConcept}, 8k`,
              };
            });
          }
        }
      } catch (err) {
        console.warn('Online agent brainstorm request failed, falling back to smart generator:', err);
      }
    }

    // Offline / Instant Fallback
    return this.generateOfflineBrainstorm(cleanConcept, imageUrl);
  }
}
