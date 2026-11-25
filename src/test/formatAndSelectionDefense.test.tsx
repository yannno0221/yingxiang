import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen } from '@testing-library/react';
import { ReactFlowProvider } from '@xyflow/react';
import fs from 'fs';
import path from 'path';
import { PlaceholderGenerator } from '../services/placeholderGenerator';
import { FileService } from '../server/fileService';
import { ImageProcessor } from '../services/imageProcessor';
import { AIService } from '../services/api';
import { ImageNode } from '../components/canvas/ImageNode';
import { TextNode } from '../components/canvas/TextNode';
import { StickyNoteNode } from '../components/canvas/StickyNoteNode';
import { ToastProvider } from '../components/common/Toast';

describe('Format and Selection Defense System', () => {
  const testOutputDir = path.resolve(process.cwd(), 'outputs', 'test_defense');

  beforeEach(() => {
    FileService.setOutputDir(testOutputDir);
  });

  afterEach(() => {
    try {
      if (fs.existsSync(testOutputDir)) {
        fs.rmSync(testOutputDir, { recursive: true, force: true });
      }
    } catch {
      // Ignore cleanup error
    }
  });

  describe('PlaceholderGenerator', () => {
    it('creates standard-compliant GIF89a multi-frame animated GIF Data URI', () => {
      const gifUri = PlaceholderGenerator.createAnimatedGif('cyberpunk runner', '16:9');
      expect(gifUri).toMatch(/^data:image\/gif;base64,/);

      const base64Data = gifUri.replace(/^data:image\/gif;base64,/, '');
      const buffer = Buffer.from(base64Data, 'base64');

      // Verify GIF89a magic header
      expect(buffer.slice(0, 6).toString('ascii')).toBe('GIF89a');
      // Verify Netscape 2.0 loop extension presence
      expect(buffer.toString('binary')).toContain('NETSCAPE2.0');
    });

    it('creates valid resolution-independent SVG vector Data URI', () => {
      const svgUri = PlaceholderGenerator.createSvg('holographic blueprints', '1:1');
      expect(svgUri).toMatch(/^data:image\/svg\+xml;utf8,/);

      const decoded = decodeURIComponent(svgUri.replace(/^data:image\/svg\+xml;utf8,/, ''));
      expect(decoded).toContain('<svg');
      expect(decoded).toContain('VECTOR SVG');
      expect(decoded).toContain('holographic blueprints');
    });

    it('dispatches the correct generator based on ImageFormat', () => {
      const gif = PlaceholderGenerator.getFallbackForFormat('gif', 'testing gif');
      expect(gif).toMatch(/^data:image\/gif;base64,/);

      const svg = PlaceholderGenerator.getFallbackForFormat('svg', 'testing svg');
      expect(svg).toMatch(/^data:image\/svg\+xml;/);

      const png = PlaceholderGenerator.getFallbackForFormat('png', 'testing png');
      expect(png).toMatch(/^data:image\/svg\+xml;/);
    });
  });

  describe('FileService GIF and Image Saving', () => {
    it('saves animated GIF Data URI directly to physical disk with .gif extension', async () => {
      const gifUri = PlaceholderGenerator.createAnimatedGif('motion orb');
      const res = await FileService.saveImage({
        dataUrlOrBase64: gifUri,
        nodeId: 'test_gif_node',
        format: 'gif',
      });

      expect(res.success).toBe(true);
      expect(res.filename).toMatch(/\.gif$/);
      expect(fs.existsSync(res.absolutePath)).toBe(true);

      const savedBytes = fs.readFileSync(res.absolutePath);
      expect(savedBytes.slice(0, 6).toString('ascii')).toBe('GIF89a');
    });

    it('handles remote HTTP URLs gracefully without saving raw URL string as corrupt base64', async () => {
      // Mock global fetch to return dummy image binary
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'image/gif' }),
        arrayBuffer: async () => {
          const gifUri = PlaceholderGenerator.createAnimatedGif('remote gif');
          return Buffer.from(gifUri.replace(/^data:image\/gif;base64,/, ''), 'base64');
        },
      });
      vi.stubGlobal('fetch', mockFetch);

      const res = await FileService.saveImage({
        dataUrlOrBase64: 'https://example.com/generated-motion.gif',
        nodeId: 'test_http_node',
        format: 'gif',
      });

      expect(res.success).toBe(true);
      expect(res.filename).toMatch(/\.gif$/);
      expect(fs.existsSync(res.absolutePath)).toBe(true);

      const savedBytes = fs.readFileSync(res.absolutePath);
      expect(savedBytes.slice(0, 6).toString('ascii')).toBe('GIF89a');

      vi.unstubAllGlobals();
    });
  });

  describe('ImageProcessor download extension preservation', () => {
    it('automatically ensures GIF URL downloads as .gif even if .png was passed as default', () => {
      const appendChildSpy = vi.spyOn(document.body, 'appendChild').mockImplementation(() => null as any);
      const removeChildSpy = vi.spyOn(document.body, 'removeChild').mockImplementation(() => null as any);

      let capturedDownload = '';
      const origCreateElement = document.createElement.bind(document);
      vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
        const el = origCreateElement(tagName);
        if (tagName === 'a') {
          Object.defineProperty(el, 'download', {
            set: (val: string) => {
              capturedDownload = val;
            },
            get: () => capturedDownload,
          });
          el.click = vi.fn();
        }
        return el;
      });

      ImageProcessor.download('data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'my_render.png');
      expect(capturedDownload).toBe('my_render.gif');

      ImageProcessor.download('data:image/svg+xml;utf8,<svg></svg>', 'vector.png');
      expect(capturedDownload).toBe('vector.svg');

      ImageProcessor.download('data:image/webp;base64,UklGRkAAAABXRUJQVlA4WAoAAAAQAAAAAQAA', 'modern.png');
      expect(capturedDownload).toBe('modern.webp');

      appendChildSpy.mockRestore();
      removeChildSpy.mockRestore();
    });
  });

  describe('AIService Format Precedence & GIF Support', () => {
    it('preserves prompt-directed GIF format even with standard dall-e-3 model', () => {
      const res = AIService.resolveEffectiveParameters({
        prompt: '请生成一张动态GIF霓虹光影循环动图',
        model: 'gpt-image-2.6-sunburst',
        modelCapabilities: { formats: ['png', 'gif'], source: 'provider' },
      });

      expect(res.effectiveFormat).toBe('gif');
      expect(res.promptOverrides.format).toBe('gif');
    });

    it('generates genuine animated GIF in simulation mode when format is gif', async () => {
      const res = await AIService.generateImage({
        prompt: '动态跑步的机械狗 --format gif',
        aspectRatio: '1:1',
        quality: 'high',
        outputFormat: 'gif',
        model: 'custom-image-model',
      });

      expect(res.effectiveFormat).toBe('gif');
      expect(res.imageUrl).toMatch(/^data:image\/gif;base64,/);

      const buf = Buffer.from(res.imageUrl.replace(/^data:image\/gif;base64,/, ''), 'base64');
      expect(buf.slice(0, 6).toString('ascii')).toBe('GIF89a');
    });

    it('generates genuine SVG in simulation mode when format is svg', async () => {
      const res = await AIService.generateImage({
        prompt: '极简矢量几何图标 svg格式',
        aspectRatio: '1:1',
        quality: 'high',
        outputFormat: 'svg',
        model: 'custom-image-model',
      });

      expect(res.effectiveFormat).toBe('svg');
      expect(res.imageUrl).toMatch(/^data:image\/svg\+xml;/);
    });

    it('identifies gpt-image-2.6 as supporting GIF, SVG, WEBP, and PNG natively', () => {
      const meta = AIService.getSupportedFormatsForModel('gpt-image-2.6-sunburst', { formats: ['png', 'jpeg', 'webp', 'svg', 'gif'], source: 'provider' });
      expect(meta.formats).toContain('gif');
      expect(meta.formats).toContain('svg');
      expect(meta.formats).toContain('png');
      expect(meta.formats).toContain('webp');
      expect(meta.formats).toContain('jpeg');
    });

    it('correctly detects raw GIF Base64 magic bytes (R0lGOD) and injects output_format to API request', async () => {
      // Mock fetch to simulate real API returning raw GIF base64
      let capturedBody: any = null;
      const fakeGifBase64 = 'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'; // Valid 1x1 transparent GIF89a

      const mockFetch = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
        if (init?.body) {
          capturedBody = JSON.parse(init.body as string);
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: [
              {
                b64_json: fakeGifBase64,
                revised_prompt: 'A generated animated GIF',
              },
            ],
          }),
        };
      });
      vi.stubGlobal('fetch', mockFetch);

      const res = await AIService.generateImage(
        {
          prompt: '生成一个可爱的小猫GIF动图',
          aspectRatio: '1:1',
          quality: 'high',
          outputFormat: 'gif',
          model: 'gpt-image-2.6-sunburst',
        },
        {
          apiKey: 'sk-test-mock-key',
          modelCapabilities: { formats: ['png', 'jpeg', 'webp', 'svg', 'gif'], parameters: ['output_format', 'format'], source: 'provider' },
          baseUrl: 'https://api.openai.com/v1',
        }
      );

      // Verify request payload contains format and output_format
      expect(capturedBody).not.toBeNull();
      expect(capturedBody.model).toBe('gpt-image-2.6-sunburst');
      expect(capturedBody.output_format).toBe('gif');
      expect(capturedBody.format).toBe('gif');

      // Verify output contains correct data URI and detected format
      expect(res.effectiveFormat).toBe('gif');
      expect(res.imageUrl).toBe(`data:image/gif;base64,${fakeGifBase64}`);
    });

    it('robustly sanitizes and normalizes raw SVG XML, Markdown code fences, and Base64 SVGs', () => {
      const rawMarkdownSvg = '```xml\n<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#38bdf8"/></svg>\n```';
      const normalizedUri = AIService.normalizeSvgToDataUri(rawMarkdownSvg);

      expect(normalizedUri).toMatch(/^data:image\/svg\+xml;base64,/);
      const base64Data = normalizedUri.replace(/^data:image\/svg\+xml;base64,/, '');
      const decodedXml = Buffer.from(base64Data, 'base64').toString('utf-8');

      // Must have injected xmlns="http://www.w3.org/2000/svg"
      expect(decodedXml).toContain('xmlns="http://www.w3.org/2000/svg"');
      expect(decodedXml).toContain('<circle cx="50" cy="50" r="40"');
      expect(decodedXml).not.toContain('```xml');
    });

    it('normalizeImagePayload seamlessly handles PNG, JPEG, WebP, GIF, SVG, and HTTP URLs', () => {
      // 1. PNG magic bytes
      const pngPayload = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
      const pngRes = AIService.normalizeImagePayload(pngPayload, 'png');
      expect(pngRes.format).toBe('png');
      expect(pngRes.imageUrl).toBe(`data:image/png;base64,${pngPayload}`);

      // 2. JPEG magic bytes
      const jpegPayload = '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
      const jpegRes = AIService.normalizeImagePayload(jpegPayload, 'jpeg');
      expect(jpegRes.format).toBe('jpeg');
      expect(jpegRes.imageUrl).toBe(`data:image/jpeg;base64,${jpegPayload}`);

      // 3. WebP magic bytes
      const webpPayload = 'UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
      const webpRes = AIService.normalizeImagePayload(webpPayload, 'webp');
      expect(webpRes.format).toBe('webp');
      expect(webpRes.imageUrl).toBe(`data:image/webp;base64,${webpPayload}`);

      // 4. Raw SVG string
      const rawSvg = '<svg><rect width="10" height="10" fill="red"/></svg>';
      const svgRes = AIService.normalizeImagePayload(rawSvg, 'svg');
      expect(svgRes.format).toBe('svg');
      expect(svgRes.imageUrl).toMatch(/^data:image\/svg\+xml;base64,/);

      // 5. Remote HTTP URL
      const httpUrl = 'https://images.unsplash.com/photo-test.webp?w=800';
      const httpRes = AIService.normalizeImagePayload(httpUrl, 'png');
      expect(httpRes.format).toBe('webp');
      expect(httpRes.imageUrl).toBe(httpUrl);
    });

    it('handles real API returning raw SVG XML in response and formats it cleanly', async () => {
      const apiSvgXml = '<svg viewBox="0 0 200 200"><polygon points="100,10 40,198 190,78 10,78 160,198" fill="gold"/></svg>';

      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          data: [
            {
              url: apiSvgXml,
              revised_prompt: 'A golden star vector graphic',
            },
          ],
        }),
      });
      vi.stubGlobal('fetch', mockFetch);

      const res = await AIService.generateImage(
        {
          prompt: '金色五角星 svg矢量图',
          aspectRatio: '1:1',
          quality: 'high',
          outputFormat: 'svg',
          model: 'recraft-v3',
        },
        {
          apiKey: 'sk-test-key',
          baseUrl: 'https://api.openai.com/v1',
        }
      );

      expect(res.effectiveFormat).toBe('svg');
      expect(res.imageUrl).toMatch(/^data:image\/svg\+xml;base64,/);
      const decoded = Buffer.from(res.imageUrl.replace(/^data:image\/svg\+xml;base64,/, ''), 'base64').toString('utf-8');
      expect(decoded).toContain('xmlns="http://www.w3.org/2000/svg"');
      expect(decoded).toContain('<polygon points="100,10');
    });
  });

  describe('Node Input and Textarea Selection Dragging Defense', () => {
    it('ImageNode prompt textarea contains nodrag, nopan, and select-text', () => {
      const mockData = {
        title: '生图节点 1',
        status: 'idle',
        params: {
          prompt: '高精度赛博朋克城市',
          aspectRatio: '1:1',
          quality: 'high',
          outputFormat: 'png',
        },
      };

      const { container } = render(
        <ReactFlowProvider>
          <ToastProvider>
            <ImageNode id="img-node-1" data={mockData} selected={false} />
          </ToastProvider>
        </ReactFlowProvider>
      );

      const textarea = container.querySelector('textarea');
      expect(textarea).not.toBeNull();
      expect(textarea?.className).toContain('nodrag');
      expect(textarea?.className).toContain('nopan');
      expect(textarea?.className).toContain('select-text');
    });

    it('TextNode extracted prompt textarea contains nodrag, nopan, and select-text', () => {
      const mockData = {
        title: '反推提示词节点',
        status: 'idle',
        inputImageUrl: 'data:image/png;base64,example',
        extractedPrompt: 'A beautiful futuristic landscape',
        extractedPromptZh: '美丽的未来景观',
      };

      const { container } = render(
        <ReactFlowProvider>
          <ToastProvider>
            <TextNode id="text-node-1" data={mockData} selected={false} />
          </ToastProvider>
        </ReactFlowProvider>
      );

      const textarea = screen.getByRole('textbox', { name: '英文生图提示词' });
      expect(textarea).not.toBeNull();
      expect(textarea.className).toContain('nodrag');
      expect(textarea.className).toContain('nopan');
      expect(textarea.className).toContain('select-text');
      expect(screen.getByRole('textbox', { name: '中文提示词译本' })).toHaveValue('美丽的未来景观');
      expect(screen.getByRole('button', { name: '反推提示词 (Reverse Prompt)' })).toHaveClass('text-node-primary-action');
      const styles = fs.readFileSync('src/index.css', 'utf8');
      expect(styles).toContain('.text-node-primary-action { min-height: 42px; color: var(--color-accent-ink); background: var(--color-accent);');
      expect(screen.getByRole('button', { name: '复制英文提示词' })).toBeEnabled();
    });

    it('StickyNoteNode title and content contains nodrag, nopan, and select-text', () => {
      const mockData = {
        title: '灵感便签',
        content: '配色采用黑白灰高对比冷调，辅以青色微光',
        color: 'sky',
      };

      const { container } = render(
        <ReactFlowProvider>
          <ToastProvider>
            <StickyNoteNode {...({ id: 'note-1', data: mockData, selected: false } as any)} />
          </ToastProvider>
        </ReactFlowProvider>
      );

      const titleInput = container.querySelector('input[type="text"]');
      expect(titleInput).not.toBeNull();
      expect(titleInput?.className).toContain('nodrag');
      expect(titleInput?.className).toContain('nopan');
      expect(titleInput?.className).toContain('select-text');

      const textarea = container.querySelector('textarea');
      expect(textarea).not.toBeNull();
      expect(textarea?.className).toContain('nodrag');
      expect(textarea?.className).toContain('nopan');
      expect(textarea?.className).toContain('select-text');
    });

    it('ImageNode hides multi-reference shelf when isOutpaint is true and shows outpaint controls', () => {
      const mockOutpaintData = {
        title: '扩图节点',
        status: 'idle',
        params: {
          prompt: '全画幅延展',
          aspectRatio: '1:1',
          quality: 'high',
          isOutpaint: true,
          outpaintDirection: 'all',
          outpaintScale: '1.5x',
          sourceImageUrl: 'https://example.com/source.png',
          referenceImages: [
            { id: 'ref-1', imageUrl: 'https://example.com/ref.png', weight: 0.8, role: 'style' },
          ],
        },
      };

      const { container, queryByText } = render(
        <ReactFlowProvider>
          <ToastProvider>
            <ImageNode id="img-node-outpaint" data={mockOutpaintData} selected={true} />
          </ToastProvider>
        </ReactFlowProvider>
      );

      // Multi-reference shelf should be hidden in outpaint mode
      expect(queryByText('多参考源融合')).toBeNull();

      // Outpainting control panel should be present
      expect(queryByText('画幅外扩设置 (Outpainting)')).not.toBeNull();
      expect(queryByText('全向 ↔️↕️')).not.toBeNull();
      expect(queryByText('1.5x (标准)')).not.toBeNull();
    });

    it('ImageNode model selector dropdown has nowheel nodrag nopan to prevent canvas zooming', () => {
      const mockData = {
        title: '生图节点',
        status: 'idle',
        params: {
          prompt: '测试模型选择',
          aspectRatio: '1:1',
          quality: 'high',
        },
      };

      const { container } = render(
        <ReactFlowProvider>
          <ToastProvider>
            <ImageNode id="img-node-model" data={mockData} selected={true} />
          </ToastProvider>
        </ReactFlowProvider>
      );

      // Click model button to open dropdown
      const modelButton = container.querySelector('button[title*="当前节点生图模型"]');
      expect(modelButton).not.toBeNull();
      modelButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));

      // Dropdown menu should have nowheel class to prevent scroll bubbling
      const dropdown = container.querySelector('.nowheel');
      expect(dropdown).not.toBeNull();
    });
  });
});
