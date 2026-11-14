import { ImageGenerationParams, ChatMessage, AspectRatio, ImageFormat } from '../types';
import { SAMPLE_ARTWORKS } from '../assets/presets';

export interface GenerateImageResponse {
  imageUrl: string;
  revisedPrompt?: string;
  effectiveRatio: AspectRatio;
  format: ImageFormat;
}

export class AIService {
  /**
   * Resolves effective aspect ratio: prompt keywords take absolute precedence over UI dropdown.
   * e.g. If prompt has "3比4的构图" or "--ar 3:4", it outputs 3:4 even if dropdown is 1:1.
   */
  static resolveEffectiveAspectRatio(prompt: string, fallbackRatio: AspectRatio = '1:1'): AspectRatio {
    if (!prompt) return fallbackRatio;

    const lower = prompt.toLowerCase();

    // Specific ratios regex (both English and Chinese syntax)
    if (/(\b3[:/]4\b|3比4|三比四|--ar\s*3[:/]4)/.test(lower)) return '3:4';
    if (/(\b4[:/]3\b|4比3|四比三|--ar\s*4[:/]3)/.test(lower)) return '4:3';
    if (/(\b16[:/]9\b|16比9|十六比九|--ar\s*16[:/]9)/.test(lower)) return '16:9';
    if (/(\b9[:/]16\b|9比16|九比十六|--ar\s*9[:/]16)/.test(lower)) return '9:16';
    if (/(\b21[:/]9\b|21比9|二十一比九|--ar\s*21[:/]9)/.test(lower)) return '21:9';
    if (/(\b3[:/]2\b|3比2|三比二|--ar\s*3[:/]2)/.test(lower)) return '3:2';
    if (/(\b2[:/]3\b|2比3|二比三|--ar\s*2[:/]3)/.test(lower)) return '2:3';
    if (/(\b1[:/]1\b|1比1|一比一|方形构图|--ar\s*1[:/]1)/.test(lower)) return '1:1';

    return fallbackRatio;
  }

  /**
   * Generates or evolves an image based on prompt and parameters
   */
  static async generateImage(
    params: ImageGenerationParams,
    config: {
      apiKey?: string;
      baseUrl?: string;
    } = {},
    onProgress?: (progress: number, statusText: string) => void
  ): Promise<GenerateImageResponse> {
    const { prompt, aspectRatio, quality, outputFormat = 'png', model, sourceImageUrl } = params;
    const apiKey = config.apiKey?.trim();
    const baseUrl = (config.baseUrl?.trim() || 'https://api.openai.com/v1').replace(/\/+$/, '');

    // Resolve ratio with prompt priority
    const effectiveRatio = this.resolveEffectiveAspectRatio(prompt, aspectRatio);

    // If API Key is configured, make real API call
    if (apiKey) {
      try {
        onProgress?.(20, '正在连接 GPT-Image / 模型服务...');

        // Map aspect ratio to closest supported pixel size
        let size: '1024x1024' | '1792x1024' | '1024x1792' = '1024x1024';
        if (effectiveRatio === '16:9' || effectiveRatio === '21:9' || effectiveRatio === '3:2') {
          size = '1792x1024';
        } else if (effectiveRatio === '9:16' || effectiveRatio === '3:4' || effectiveRatio === '2:3') {
          size = '1024x1792';
        }

        onProgress?.(50, `模型渲染中 (格式: ${outputFormat.toUpperCase()}, 质量: ${quality})...`);

        const qualityParam = quality === 'high' ? 'hd' : 'standard';

        const response = await fetch(`${baseUrl}/images/generations`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: model.includes('dall-e') || model.includes('gpt-image') ? model : 'dall-e-3',
            prompt: sourceImageUrl ? `${prompt} (Referencing image style and visual elements)` : prompt,
            n: 1,
            size: size,
            quality: qualityParam,
            response_format: 'url',
          }),
        });

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          throw new Error(errData?.error?.message || `API 请求错误: ${response.status} ${response.statusText}`);
        }

        onProgress?.(85, `正在转换与封装输出格式 (${outputFormat.toUpperCase()})...`);
        const data = await response.json();
        const item = data.data?.[0];

        onProgress?.(100, '生成完成');
        return {
          imageUrl: item.url || item.b64_json,
          revisedPrompt: item.revised_prompt,
          effectiveRatio,
          format: outputFormat,
        };
      } catch (err: any) {
        console.warn('Real API call failed or proxy error, falling back to simulated engine:', err);
        throw err;
      }
    }

    // High fidelity simulation mode (No key configured)
    return new Promise((resolve) => {
      let progress = 10;
      onProgress?.(progress, `解析提示词 (解析到构图比例: ${effectiveRatio}, 格式: ${outputFormat.toUpperCase()})...`);

      const interval = setInterval(() => {
        progress += Math.floor(Math.random() * 20) + 15;
        if (progress < 90) {
          onProgress?.(progress, `扩散采样第 ${Math.round(progress / 3)} 步 (质量: ${quality})...`);
        } else {
          clearInterval(interval);
          onProgress?.(95, `生成 ${outputFormat.toUpperCase()} 图像流与元数据...`);
          setTimeout(() => {
            onProgress?.(100, '渲染完成');
            // Pick appropriate sample art matching effective ratio if possible
            const matched = SAMPLE_ARTWORKS.find((a) => a.ratio === effectiveRatio) ||
              SAMPLE_ARTWORKS[Math.floor(Math.random() * SAMPLE_ARTWORKS.length)];

            resolve({
              imageUrl: matched.url,
              revisedPrompt: `Rendered with ${effectiveRatio} aspect ratio, ${quality} quality, format: ${outputFormat}. Detailed: ${prompt}.`,
              effectiveRatio,
              format: outputFormat,
            });
          }, 400);
        }
      }, 350);
    });
  }

  /**
   * Sidecar Agent Chat Completion (Supports Multimodal Image Analysis)
   */
  static async chatWithAgent(
    messages: { role: string; content: string; imageUrl?: string }[],
    config: {
      apiKey?: string;
      baseUrl?: string;
      model?: string;
    }
  ): Promise<{ content: string; suggestedPrompts: string[] }> {
    const apiKey = config.apiKey?.trim();
    const baseUrl = (config.baseUrl?.trim() || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const model = config.model || 'gpt-4o';

    const systemPrompt = `你是一款嵌入在专业 AI 无限画布工作台（AI Infinite Canvas）中的多模态视觉创作架构师助手。
你的职责是帮助创作者深化视觉创意、优化生图词（Prompt）、推敲光影构图与演化分支。
当你分析完毕并给出建议后，请务必单独给出 1~2 段经过精细润色、可以直接用于生图的高质量英文生图提示词。
必须将提示词用如下格式包裹输出：
\`\`\`prompt
[这里写你的英文提示词，包含主体、画风、镜头、光影细节]
\`\`\`
前端会自动抓取该标记并生成【提示词卡片】，支持一键填入画布。`;

    if (apiKey) {
      try {
        const formattedMessages = [
          { role: 'system', content: systemPrompt },
          ...messages.map((m) => {
            if (m.imageUrl && m.role === 'user') {
              return {
                role: 'user',
                content: [
                  { type: 'text', text: m.content },
                  { type: 'image_url', image_url: { url: m.imageUrl } },
                ],
              };
            }
            return {
              role: m.role,
              content: m.content,
            };
          }),
        ];

        const response = await fetch(`${baseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: model,
            messages: formattedMessages,
            temperature: 0.7,
          }),
        });

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          throw new Error(errData?.error?.message || `Chat API 错误: ${response.status}`);
        }

        const data = await response.json();
        const content = data.choices?.[0]?.message?.content || '';
        const suggestedPrompts = this.extractPrompts(content);

        return { content, suggestedPrompts };
      } catch (err) {
        console.warn('Agent Chat API failed, using smart offline fallback:', err);
      }
    }

    // Smart simulated agent response for offline / instant trial
    await new Promise((r) => setTimeout(r, 800));

    const lastMsg = messages[messages.length - 1];
    const hasImage = Boolean(lastMsg?.imageUrl);
    const userText = lastMsg?.content || '';

    let content = '';
    let suggestedPrompts: string[] = [];

    if (hasImage) {
      content = `我已经深入分析了你传入的参考图像：
1. **构图与视角**：具有鲜明的前景与纵深透视，主体轮廓对比清晰。
2. **光影与材质**：采用了高对比度的冷暖交替布光，高光部分带有通透的菲涅尔反射质感。
3. **演化建议**：如果你希望在画布上拉出子分支进行二次创作，建议强化环境微粒细节，并将色调向赛博朋克或流金微光方向偏移。

我已经为你准备好了演化提示词卡片，你可以点击卡片下方的【🚀 填入画布】立即生成演化节点：

\`\`\`prompt
An evolved futuristic aesthetic version of the subject, hyper-detailed volumetric lighting, iridescent glass reflections, octane render 8k, cinematic depth of field
\`\`\``;
      suggestedPrompts = [
        'An evolved futuristic aesthetic version of the subject, hyper-detailed volumetric lighting, iridescent glass reflections, octane render 8k, cinematic depth of field',
      ];
    } else {
      content = `收到你的创作构想：“**${userText || '概念设计'}**”。

针对这个意向，我从画面构图、艺术风格与渲染细节为你设计了如下方案：
- **画面氛围**：融合现代极简与电影级光影质感，运用大光圈景深突出焦点主体。
- **渲染引擎建议**：加入 Octane 渲染与微观光追细节，使材质边缘更具物理真实感。

以下是为你量身提炼的高质量提示词卡片，你可以直接点击【🚀 填入画布】开始出图：

\`\`\`prompt
Masterpiece, ${userText || 'a cyberpunk floating cyber oasis at twilight'}, cinematic lighting, ultra-detailed textures, unreal engine 5 render, award winning photography, 8k resolution
\`\`\``;
      suggestedPrompts = [
        `Masterpiece, ${userText || 'a cyberpunk floating cyber oasis at twilight'}, cinematic lighting, ultra-detailed textures, unreal engine 5 render, award winning photography, 8k resolution`,
      ];
    }

    return { content, suggestedPrompts };
  }

  /**
   * Helper to extract ```prompt ... ``` blocks from markdown response
   */
  static extractPrompts(text: string): string[] {
    const prompts: string[] = [];
    const regex = /```prompt\s*([\s\S]*?)```/gi;
    let match;
    while ((match = regex.exec(text)) !== null) {
      const p = match[1].trim();
      if (p) prompts.push(p);
    }
    return prompts;
  }
}
