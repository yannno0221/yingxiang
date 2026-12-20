import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { AIService } from '../services/api';
import { useSettingsStore } from '../store/settingsStore';
import { useAgentStore } from '../store/agentStore';

describe('Cloud AI Generation Pipeline & Connectivity Probing', () => {
  beforeEach(() => {
    useSettingsStore.getState().resetSettings();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('routes region annotations through multipart image edits with source image and mask', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ data: [{ url: 'https://example.test/edited.png' }] }),
    });
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(AIService as any, 'imageUrlToBlob').mockResolvedValue(new Blob(['source']));
    vi.spyOn(AIService as any, 'createOpaqueInpaintMask').mockResolvedValue(new Blob(['mask']));

    const result = await AIService.generateImage(
      {
        prompt: 'Add a small silver emblem in the marked area',
        aspectRatio: '1:1', quality: 'high', outputFormat: 'png', model: 'custom-edit-model',
        sourceImageUrl: 'data:image/png;base64,c291cmNl', maskDataUrl: 'data:image/png;base64,bWFzaw==',
      },
      { apiKey: 'test-key', baseUrl: 'https://api.example.test/v1' }
    );

    expect(fetchMock).toHaveBeenCalledWith('https://api.example.test/v1/images/edits', expect.objectContaining({ method: 'POST' }));
    const body = fetchMock.mock.calls[0][1].body as FormData;
    expect(body.get('model')).toBe('custom-edit-model');
    expect(body.get('prompt')).toContain('silver emblem');
    expect(body.get('image')).toBeInstanceOf(Blob);
    expect(body.get('mask')).toBeInstanceOf(Blob);
    expect(result.imageUrl).toBe('https://example.test/edited.png');
  });

  it('routes ordered reference images through multipart edits as 图一 then 图二', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ data: [{ url: 'https://example.test/blended.png' }] }) });
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(AIService as any, 'imageUrlToBlob')
      .mockResolvedValueOnce(new Blob(['image-one']))
      .mockResolvedValueOnce(new Blob(['image-two']));

    const result = await AIService.generateImage({
      prompt: 'Keep the subject from image one and the lighting from image two',
      aspectRatio: '1:1', quality: 'high', outputFormat: 'png', model: 'gpt-image-2',
      referenceImages: [
        { id: 'ref-one', sourceNodeId: 'node-one', imageUrl: 'data:image/png;base64,b25l', role: 'style', weight: 1, order: 1 },
        { id: 'ref-two', sourceNodeId: 'node-two', imageUrl: 'data:image/png;base64,dHdv', role: 'composition', weight: 1, order: 2 },
      ],
    }, { apiKey: 'test-key', baseUrl: 'https://api.example.test/v1', modelCapabilities: { formats: ['png'], parameters: ['input_images'], source: 'provider' } });

    expect(fetchMock).toHaveBeenCalledWith('https://api.example.test/v1/images/edits', expect.objectContaining({ method: 'POST' }));
    const body = fetchMock.mock.calls[0][1].body as FormData;
    expect(body.getAll('input_images[]')).toHaveLength(2);
    expect(body.getAll('image')).toHaveLength(0);
    expect(body.get('prompt')).toBe('Keep the subject from image one and the lighting from image two');
    expect(body.get('response_format')).toBeNull();
    expect(body.get('quality')).toBe('high');
    expect(result.imageUrl).toBe('https://example.test/blended.png');
  });

  it('uses the documented repeated image[] form field for an official GPT Image edit', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ data: [{ url: 'https://example.test/openai-edit.png' }] }) });
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(AIService as any, 'imageUrlToBlob').mockResolvedValueOnce(new Blob(['one'])).mockResolvedValueOnce(new Blob(['two']));
    await AIService.generateImage({
      prompt: 'Use image one for the object and image two for the scene', aspectRatio: '1:1', quality: 'high', outputFormat: 'png', model: 'gpt-image-2',
      referenceImages: [
        { id: 'one', sourceNodeId: 'one', imageUrl: 'data:image/png;base64,b25l', role: 'style', weight: 1, order: 1 },
        { id: 'two', sourceNodeId: 'two', imageUrl: 'data:image/png;base64,dHdv', role: 'style', weight: 1, order: 2 },
      ],
    }, { apiKey: 'key', baseUrl: 'https://api.openai.com/v1' });
    const body = fetchMock.mock.calls[0][1].body as FormData;
    expect(body.getAll('image[]')).toHaveLength(2);
    expect(body.get('prompt')).toBe('Use image one for the object and image two for the scene');
  });
  it('sends image[] for relay multi-image models and rejects legacy dall-e multi-image edits', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ data: [{ url: 'https://example.test/relay-edit.png' }] }) });
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(AIService as any, 'imageUrlToBlob').mockResolvedValue(new Blob(['image']));

    const relayResult = await AIService.generateImage({
      prompt: 'Combine image 1 and image 2', aspectRatio: '16:9', quality: 'high', outputFormat: 'png', model: 'gpt-image-2.6-sunburst',
      referenceImages: [
        { id: 'one', sourceNodeId: 'one', imageUrl: 'data:image/png;base64,b25l', role: 'style', weight: 1, order: 1 },
        { id: 'two', sourceNodeId: 'two', imageUrl: 'data:image/png;base64,dHdv', role: 'composition', weight: 1, order: 2 },
      ],
    }, { apiKey: 'key', baseUrl: 'https://api.example.test/v1' });
    expect(relayResult.imageUrl).toBe('https://example.test/relay-edit.png');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = fetchMock.mock.calls[0][1].body as FormData;
    expect(body.getAll('image[]')).toHaveLength(2);

    await expect(AIService.generateImage({
      prompt: 'Reference image one and image two', aspectRatio: '1:1', quality: 'high', outputFormat: 'png', model: 'dall-e-3',
      referenceImages: [
        { id: 'one', sourceNodeId: 'one', imageUrl: 'data:image/png;base64,b25l', role: 'style', weight: 1, order: 1 },
        { id: 'two', sourceNodeId: 'two', imageUrl: 'data:image/png;base64,dHdv', role: 'style', weight: 1, order: 2 },
      ],
    }, { apiKey: 'key', baseUrl: 'https://api.example.test/v1' })).rejects.toThrow(/不支持多图参考编辑/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps prompts clean and falls back to size=auto on 400 dimension rejections during /images/edits', async () => {
    const errPayload = JSON.stringify({ error: { message: 'Unsupported size parameter for this model' } });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        statusText: 'Bad Request',
        text: async () => errPayload,
        clone: () => ({ ok: false, status: 400, text: async () => errPayload }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ data: [{ url: 'https://example.test/retry-ok.png' }] }),
      });
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(AIService as any, 'imageUrlToBlob').mockResolvedValue(new Blob(['img']));

    const result = await AIService.generateImage({
      prompt: 'Minimal architectural poster',
      aspectRatio: '16:9',
      quality: 'high',
      outputFormat: 'auto',
      model: 'gemini-3.1-flash-image-preview',
      sourceImageUrl: 'data:image/png;base64,b25l',
    }, { apiKey: 'key', baseUrl: 'https://api.example.test/v1' });

    expect(result.imageUrl).toBe('https://example.test/retry-ok.png');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const firstBody = fetchMock.mock.calls[0][1].body as FormData;
    const retryBody = fetchMock.mock.calls[1][1].body as FormData;
    expect(firstBody.get('prompt')).toBe('Minimal architectural poster');
    expect(firstBody.get('response_format')).toBeNull();
    expect(firstBody.get('quality')).toBeNull();
    expect(retryBody.get('size')).toBe('auto');
  });

  it('automatically retries repeated image field and size=auto for multi-reference edits across gateways', async () => {
    const err1 = JSON.stringify({ error: { message: "Invalid value: '1080x608'. Supported values: 'auto'." } });
    const err2 = JSON.stringify({ error: { message: "Unexpected field 'image[]'. Expected repeated 'image' field." } });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        statusText: 'Bad Request',
        text: async () => err1,
        clone: () => ({ ok: false, status: 400, text: async () => err1 }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        statusText: 'Bad Request',
        text: async () => err2,
        clone: () => ({ ok: false, status: 400, text: async () => err2 }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ data: [{ url: 'https://example.test/multi-retry-ok.png' }] }),
      });
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(AIService as any, 'imageUrlToBlob').mockResolvedValue(new Blob(['img'], { type: 'image/png' }));

    const result = await AIService.generateImage({
      prompt: 'Blend three visual studies',
      aspectRatio: '16:9',
      quality: 'high',
      outputFormat: 'auto',
      model: 'gpt-image-2.6-sunburst',
      referenceImages: [
        { id: 'r1', sourceNodeId: 'n1', imageUrl: 'data:image/png;base64,MQ==', role: 'style', weight: 1, order: 1 },
        { id: 'r2', sourceNodeId: 'n2', imageUrl: 'data:image/png;base64,Mg==', role: 'composition', weight: 1, order: 2 },
        { id: 'r3', sourceNodeId: 'n3', imageUrl: 'data:image/png;base64,Mw==', role: 'style', weight: 1, order: 3 },
      ],
    }, { apiKey: 'key', baseUrl: 'https://relay.example.test/v1' });

    expect(result.imageUrl).toBe('https://example.test/multi-retry-ok.png');
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const finalBody = fetchMock.mock.calls[2][1].body as FormData;
    expect(finalBody.get('size')).toBe('auto');
    expect(finalBody.getAll('image')).toHaveLength(3);
    expect(finalBody.getAll('image[]')).toHaveLength(0);
  });

  it('surfaces relay-side failures from the reference-edit endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ error: { message: 'Upstream service temporarily unavailable' } }),
      { status: 502, statusText: 'Bad Gateway' }
    ));
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(AIService as any, 'imageUrlToBlob').mockResolvedValue(new Blob(['synthetic-reference'], { type: 'image/png' }));

    await expect(AIService.generateImage({
      prompt: 'Use both references',
      aspectRatio: '1:1', quality: 'low', outputFormat: 'auto', model: 'gpt-image-2.6',
      referenceImages: [
        { id: 'r1', sourceNodeId: 'n1', imageUrl: 'data:image/png;base64,MQ==', role: 'style', weight: 1, order: 1 },
        { id: 'r2', sourceNodeId: 'n2', imageUrl: 'data:image/png;base64,Mg==', role: 'composition', weight: 1, order: 2 },
      ],
    }, { apiKey: 'key', baseUrl: 'https://relay.example.test/v1' })).rejects.toThrow(
      /参考图编辑请求失败：目标端点 \/images\/edits 返回 HTTP 502.*请求包含 2 张参考图.*模型为 \[gpt-image-2\.6\].*上游错误：Upstream service temporarily unavailable/
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('explains upstream TLS certificate revocation for image generation errors', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: 'certificate revoked' } }), { status: 502, statusText: 'Bad Gateway' }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: 'certificate revoked' } }), { status: 502, statusText: 'Bad Gateway' }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(AIService.generateImage({
      prompt: 'Test generation failure detail',
      aspectRatio: '1:1', quality: 'low', outputFormat: 'auto', model: 'gpt-image-2.6',
    }, { apiKey: 'key', baseUrl: 'https://relay.example.test/v1' })).rejects.toThrow(
      /上游 TLS 证书已吊销（CERT_REVOKED）.*应用不会绕过证书校验/
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('retries once when proxy returns transient 502 socket hang up error', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 502,
        statusText: 'Bad Gateway',
        text: async () => JSON.stringify({ error: { message: 'socket hang up' } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ data: [{ url: 'https://example.test/recovered-502.png' }] }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const result = await AIService.generateImage({
      prompt: 'Studio light study',
      aspectRatio: '3:4',
      quality: 'high',
      outputFormat: 'auto',
      model: 'gpt-image-2.6-sunburst',
    }, { apiKey: 'key', baseUrl: 'https://relay.example.test/v1' });

    expect(result.imageUrl).toBe('https://example.test/recovered-502.png');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('recovers 3-reference edits when relay returns 502 on image[] by falling back to repeated image field', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      const form = init?.body as FormData;
      const repeatedImageParts = form.getAll('image');
      if (repeatedImageParts.length === 3) {
        return new Response(
          JSON.stringify({ data: [{ url: 'https://example.test/three-refs-ok.png' }] }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({ error: { message: 'certificate revoked on failover channel' } }),
        { status: 502, statusText: 'Bad Gateway' }
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(AIService as any, 'imageUrlToBlob').mockResolvedValue(new Blob(['img'], { type: 'image/png' }));

    const result = await AIService.generateImage({
      prompt: 'Blend three visual references seamlessly',
      aspectRatio: '1:1',
      quality: 'high',
      outputFormat: 'auto',
      model: 'gpt-image-2.6-sunburst',
      referenceImages: [
        { id: 'r1', sourceNodeId: 'n1', imageUrl: 'data:image/png;base64,MQ==', role: 'style', weight: 1, order: 1 },
        { id: 'r2', sourceNodeId: 'n2', imageUrl: 'data:image/png;base64,Mg==', role: 'composition', weight: 1, order: 2 },
        { id: 'r3', sourceNodeId: 'n3', imageUrl: 'data:image/png;base64,Mw==', role: 'style', weight: 1, order: 3 },
      ],
    }, { apiKey: 'key', baseUrl: 'https://relay.example.test/v1' });

    expect(result.imageUrl).toBe('https://example.test/three-refs-ok.png');
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const successBody = fetchMock.mock.calls[2][1]?.body as FormData;
    expect(successBody.getAll('image')).toHaveLength(3);
    expect(successBody.getAll('image[]')).toHaveLength(0);
  });

  it('ignores blank reference image URLs and exhausts multi-step parameter plus field fallbacks', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: "Invalid size '1080x608'" } }), { status: 400 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: 'Unsupported output_format' } }), { status: 400 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: 'Unsupported quality' } }), { status: 400 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: "Unexpected field 'image[]'" } }), { status: 422 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: "Unexpected field 'image'" } }), { status: 422 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [{ url: 'https://example.test/images-arr-ok.png' }] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const blobSpy = vi.spyOn(AIService as any, 'imageUrlToBlob').mockResolvedValue(new Blob(['img'], { type: 'image/png' }));

    const result = await AIService.generateImage({
      prompt: 'Combine three clean references',
      aspectRatio: '16:9',
      quality: 'high',
      outputFormat: 'png',
      model: 'gpt-image-2.6-sunburst',
      referenceImages: [
        { id: 'r1', sourceNodeId: 'n1', imageUrl: 'data:image/png;base64,MQ==', role: 'style', weight: 1, order: 1 },
        { id: 'empty', sourceNodeId: 'n-empty', imageUrl: '   ', role: 'style', weight: 1, order: 2 },
        { id: 'r2', sourceNodeId: 'n2', imageUrl: 'data:image/png;base64,Mg==', role: 'composition', weight: 1, order: 3 },
        { id: 'r3', sourceNodeId: 'n3', imageUrl: 'data:image/png;base64,Mw==', role: 'style', weight: 1, order: 4 },
      ],
    }, { apiKey: 'key', baseUrl: 'https://relay.example.test/v1' });

    expect(blobSpy).toHaveBeenCalledTimes(3);
    expect(result.imageUrl).toBe('https://example.test/images-arr-ok.png');
    expect(fetchMock).toHaveBeenCalledTimes(6);
    const finalBody = fetchMock.mock.calls[5][1]?.body as FormData;
    expect(finalBody.getAll('images[]')).toHaveLength(3);
    expect(finalBody.get('size')).toBe('auto');
  });

  it('falls back to annotated visual composite without mask when endpoint rejects mask field', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: 'Unsupported parameter: mask' } }), { status: 400 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [{ url: 'https://example.test/annotated-fallback.png' }] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(AIService as any, 'imageUrlToBlob').mockResolvedValue(new Blob(['img'], { type: 'image/png' }));
    vi.spyOn(AIService as any, 'createOpaqueInpaintMask').mockResolvedValue(new Blob(['mask'], { type: 'image/png' }));

    const result = await AIService.generateImage({
      prompt: 'Turn the marked region into a glowing lantern',
      aspectRatio: 'auto',
      quality: 'high',
      outputFormat: 'auto',
      model: 'gpt-image-2.6-sunburst',
      sourceImageUrl: 'data:image/png;base64,c291cmNl',
      maskDataUrl: 'data:image/png;base64,bWFzaw==',
      annotationPreviewUrl: 'data:image/png;base64,cHJldmlldw==',
    }, { apiKey: 'key', baseUrl: 'https://relay.example.test/v1' });

    expect(result.imageUrl).toBe('https://example.test/annotated-fallback.png');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const firstBody = fetchMock.mock.calls[0][1]?.body as FormData;
    const secondBody = fetchMock.mock.calls[1][1]?.body as FormData;
    expect(firstBody.get('mask')).toBeInstanceOf(Blob);
    expect(secondBody.get('mask')).toBeNull();
    expect(String(secondBody.get('prompt'))).toContain('highlighted annotated region');
  });

  describe('testImageApiConnection', () => {
    it('should return error when apiKey is empty', async () => {
      const res = await AIService.testImageApiConnection({ apiKey: '' });
      expect(res.ok).toBe(false);
      expect(res.message).toContain('未配置生图 API Key');
    });

    it('explains that a public Web deployment must explicitly allow the configured provider host', async () => {
      const robustFetch = vi.spyOn(AIService, 'robustFetch').mockResolvedValue(new Response(JSON.stringify({ error: { message: 'Target host is not in the proxy allowlist' } }), { status: 403 }));
      try {
        const result = await AIService.testImageApiConnection({ apiKey: 'test-key', baseUrl: 'https://www.sub-coco.com/v1', model: 'gpt-image-2' });
        expect(result.ok).toBe(false);
        expect(result.status).toBe(403);
        expect(result.message).toContain('www.sub-coco.com');
        expect(result.message).toContain('AI_PROXY_ALLOWED_HOSTS');
        expect(result.message).toContain('不限制端口');
      } finally { robustFetch.mockRestore(); }
    });

    it('should probe /models and state that image endpoints are not verified', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          data: [{ id: 'dall-e-3' }, { id: 'dall-e-2' }],
        }),
      });
      vi.stubGlobal('fetch', fetchMock);

      const res = await AIService.testImageApiConnection({
        apiKey: 'sk-test-valid-key',
        baseUrl: 'https://api.openai.com/v1',
        model: 'dall-e-3',
      });

      expect(fetchMock).toHaveBeenCalled();
      const calledUrl = fetchMock.mock.calls[0][0];
      expect(calledUrl).toBe('https://api.openai.com/v1/models');
      expect(res.ok).toBe(true);
      expect(res.status).toBe(200);
      expect(res.modelFound).toBe(true);
      expect(res.message).toContain('模型列表连通');
      expect(res.message).toContain('此检查未验证生图或参考图编辑端点');
    });

    it('preserves a custom HTTP port in the image API probe URL', async () => {
      const robustFetch = vi.spyOn(AIService, 'robustFetch').mockResolvedValue(new Response(JSON.stringify({ data: [{ id: 'port-image-model' }] }), { status: 200 }));
      try {
        const result = await AIService.testImageApiConnection({ apiKey: 'port-key', baseUrl: 'http://127.0.0.1:18765/v1/', model: 'port-image-model' });
        expect(result.ok).toBe(true);
        expect(robustFetch).toHaveBeenCalledWith('http://127.0.0.1:18765/v1/models', expect.objectContaining({ method: 'GET' }));
      } finally { robustFetch.mockRestore(); }
    });

    it('shows upstream certificate revocation detail instead of only a generic 502', async () => {
      const robustFetch = vi.spyOn(AIService, 'robustFetch').mockResolvedValue(new Response(JSON.stringify({ error: { message: 'certificate revoked' } }), { status: 502, statusText: 'Bad Gateway' }));
      try {
        const result = await AIService.testImageApiConnection({ apiKey: 'tls-key', baseUrl: 'https://www.sub-coco.com:9443/v1' });
        expect(result.ok).toBe(false);
        expect(result.status).toBe(502);
        expect(result.message).toContain('CERT_REVOKED');
        expect(result.message).toContain('不会绕过证书校验');
        expect(robustFetch).toHaveBeenCalledWith('https://www.sub-coco.com:9443/v1/models', expect.anything());
      } finally { robustFetch.mockRestore(); }
    });

    it('should report 401 when API Key is unauthorized', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        statusText: 'Unauthorized',
      });
      vi.stubGlobal('fetch', fetchMock);

      const res = await AIService.testImageApiConnection({
        apiKey: 'sk-invalid-key',
        baseUrl: 'https://api.openai.com/v1',
      });

      expect(res.ok).toBe(false);
      expect(res.status).toBe(401);
      expect(res.message).toContain('认证失败: API Key 无效');
    });

    it('should report 429 when quota is exceeded', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: false,
        status: 429,
        statusText: 'Too Many Requests',
      });
      vi.stubGlobal('fetch', fetchMock);

      const res = await AIService.testImageApiConnection({
        apiKey: 'sk-quota-exhausted',
        baseUrl: 'https://api.openai.com/v1',
      });

      expect(res.ok).toBe(false);
      expect(res.status).toBe(429);
      expect(res.message).toContain('请求受限: 账户配额耗尽');
    });

    it('should fallback to /images/generations when /models is 404', async () => {
      const fetchMock = vi.fn()
        .mockResolvedValueOnce({
          ok: false,
          status: 404,
          statusText: 'Not Found',
        })
        .mockResolvedValueOnce({
          ok: false,
          status: 400,
          statusText: 'Bad Request',
          json: async () => ({ error: { message: 'Missing prompt' } }),
        });
      vi.stubGlobal('fetch', fetchMock);

      const res = await AIService.testImageApiConnection({
        apiKey: 'sk-relay-key',
        baseUrl: 'https://private-relay.com/v1',
      });

      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(fetchMock.mock.calls[1][0]).toBe('https://private-relay.com/v1/images/generations');
      expect(res.ok).toBe(true);
      expect(res.message).toContain('生图端点校验通过');
    });
  });

  describe('testAgentApiConnection', () => {
    it('should return error when apiKey is empty', async () => {
      const res = await AIService.testAgentApiConnection({ apiKey: '' });
      expect(res.ok).toBe(false);
      expect(res.message).toContain('未配置 Agent API Key');
    });

    it('should probe OpenAI-compatible chat endpoint successfully', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          data: [{ id: 'gpt-4o' }],
        }),
      });
      vi.stubGlobal('fetch', fetchMock);

      const res = await AIService.testAgentApiConnection({
        apiKey: 'sk-openai-agent-key',
        baseUrl: 'https://api.openai.com/v1',
        model: 'gpt-4o',
        protocol: 'openai-compatible',
      });

      expect(res.ok).toBe(true);
      expect(res.message).toContain('OpenAI 兼容端点校验通过');
    });

    it('should probe Anthropic Claude protocol with /messages and x-api-key', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          id: 'msg_test_123',
          content: [{ type: 'text', text: 'pong' }],
        }),
      });
      vi.stubGlobal('fetch', fetchMock);

      const res = await AIService.testAgentApiConnection({
        apiKey: 'sk-ant-test-key',
        baseUrl: 'https://api.anthropic.com/v1',
        model: 'claude-3-5-sonnet-20241022',
        protocol: 'anthropic-claude',
      });

      expect(fetchMock).toHaveBeenCalled();
      const [calledUrl, requestInit] = fetchMock.mock.calls[0];
      expect(calledUrl).toBe('https://api.anthropic.com/v1/messages');
      expect(requestInit.headers['x-api-key']).toBe('sk-ant-test-key');
      expect(res.ok).toBe(true);
      expect(res.message).toContain('Claude 协议与 Key 鉴权通过');
    });

    it('should handle Claude 401 error', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        statusText: 'Unauthorized',
        json: async () => ({ error: { message: 'Invalid API Key' } }),
      });
      vi.stubGlobal('fetch', fetchMock);

      const res = await AIService.testAgentApiConnection({
        apiKey: 'sk-ant-wrong-key',
        baseUrl: 'https://api.anthropic.com/v1',
        protocol: 'anthropic-claude',
      });

      expect(res.ok).toBe(false);
      expect(res.status).toBe(401);
      expect(res.message).toContain('认证失败: Claude x-api-key 无效');
    });
  });

  describe('generateImage Multi-Vendor Support & Error Handling', () => {
    it('should parse standard OpenAI response format', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          data: [{ url: 'https://images.openai.com/generated-1.png', revised_prompt: 'revised artwork' }],
        }),
      });
      vi.stubGlobal('fetch', fetchMock);

      const res = await AIService.generateImage(
        {
          prompt: 'a cosmic nebula',
          model: 'dall-e-3',
          aspectRatio: '1:1',
          quality: 'high',
          outputFormat: 'png',
        },
        { apiKey: 'sk-key', baseUrl: 'https://api.openai.com/v1' }
      );

      expect(res.imageUrl).toBe('https://images.openai.com/generated-1.png');
      expect(res.revisedPrompt).toBe('revised artwork');
    });

    it('should parse raw base64 and auto-prefix data:image/png;base64,', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          data: [{ b64_json: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB' }],
        }),
      });
      vi.stubGlobal('fetch', fetchMock);

      const res = await AIService.generateImage(
        {
          prompt: 'minimal icon',
          outputFormat: 'png',
          aspectRatio: '1:1',
          quality: 'high',
          model: 'dall-e-3',
        },
        { apiKey: 'sk-key', baseUrl: 'https://api.openai.com/v1' }
      );

      expect(res.imageUrl).toBe('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB');
    });

    it('should parse SiliconFlow/SD images array and inject image_size', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          images: [{ url: 'https://siliconflow.cn/image/output.webp' }],
        }),
      });
      vi.stubGlobal('fetch', fetchMock);

      const res = await AIService.generateImage(
        {
          prompt: 'cyberpunk street',
          model: 'black-forest-labs/FLUX.1-schnell',
          aspectRatio: '16:9',
          quality: 'high',
          outputFormat: 'webp',
        },
        { apiKey: 'sk-siliconflow-key', baseUrl: 'https://api.siliconflow.cn/v1' }
      );

      expect(fetchMock).toHaveBeenCalled();
      const requestBody = JSON.parse(fetchMock.mock.calls[0][1].body);
      // image_size must be set for SiliconFlow / FLUX
      expect(requestBody.image_size).toBeDefined();
      expect(res.imageUrl).toBe('https://siliconflow.cn/image/output.webp');
    });

    it('should throw transparent error with API message when request fails', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        statusText: 'Bad Request',
        json: async () => ({
          error: { message: 'Billing hard limit has been reached' },
        }),
      });
      vi.stubGlobal('fetch', fetchMock);

      await expect(
        AIService.generateImage(
          {
            prompt: 'test',
            model: 'dall-e-3',
            aspectRatio: '1:1',
            quality: 'high',
            outputFormat: 'png',
          },
          { apiKey: 'sk-limit-reached', baseUrl: 'https://api.openai.com/v1' }
        )
      ).rejects.toThrow('Billing hard limit has been reached');
    });
  });

  describe('settingsStore Integration', () => {
    it('should delegate testImageApiConnection and testAgentApiConnection', async () => {
      const spyImage = vi.spyOn(AIService, 'testImageApiConnection').mockResolvedValueOnce({
        ok: true,
        latencyMs: 120,
        message: '连通正常 (120ms)',
      });
      const spyAgent = vi.spyOn(AIService, 'testAgentApiConnection').mockResolvedValueOnce({
        ok: true,
        latencyMs: 95,
        message: '连通正常 (95ms)',
      });

      const store = useSettingsStore.getState();
      await store.updateSettings({
        imageApiKey: 'sk-image-key',
        agentApiKey: 'sk-agent-key',
      });

      const resImage = await store.testImageApiConnection();
      expect(spyImage).toHaveBeenCalledWith({
        apiKey: 'sk-image-key',
        baseUrl: 'https://api.openai.com/v1',
        model: 'gpt-image-2',
      });
      expect(resImage.ok).toBe(true);

      const resAgent = await store.testAgentApiConnection();
      expect(spyAgent).toHaveBeenCalledWith({
        apiKey: 'sk-agent-key',
        baseUrl: 'https://api.openai.com/v1',
        model: 'gpt-4o',
        protocol: 'openai-compatible',
      });
      expect(resAgent.ok).toBe(true);
    });
  });

  describe('CC Switch Style Dynamic Model Fetching & Sidebar Default', () => {
    it('should return error when apiKey is empty in fetchAvailableModels', async () => {
      const res = await AIService.fetchAvailableModels({ apiKey: '' });
      expect(res.ok).toBe(false);
      expect(res.models).toEqual([]);
      expect(res.message).toContain('请先填写 API Key');
    });

    it('explains public proxy allowlist failures when fetching models from a custom provider', async () => {
      const robustFetch = vi.spyOn(AIService, 'robustFetch').mockResolvedValue(new Response(JSON.stringify({ error: { message: 'Target host is not in the proxy allowlist' } }), { status: 403 }));
      try {
        const result = await AIService.fetchAvailableModels({ apiKey: 'test-key', baseUrl: 'https://www.sub-coco.com/v1' });
        expect(result.ok).toBe(false);
        expect(result.message).toContain('www.sub-coco.com');
        expect(result.message).toContain('AI_PROXY_ALLOWED_HOSTS');
        expect(result.message).toContain('不限制端口');
      } finally { robustFetch.mockRestore(); }
    });

    it('should fetch and deduplicate model list from OpenAI-compatible endpoint', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            data: [
              { id: 'gpt-4o' },
              { id: 'dall-e-3' },
              { id: 'gpt-4o-mini' },
              { id: 'gpt-4o' }, // duplicate
            ],
          }),
      });
      vi.stubGlobal('fetch', fetchMock);

      const res = await AIService.fetchAvailableModels({
        apiKey: 'sk-test-key',
        baseUrl: 'https://api.openai.com/v1',
      });

      expect(res.ok).toBe(true);
      expect(res.models).toEqual(['dall-e-3', 'gpt-4o', 'gpt-4o-mini']);
      expect(res.message).toContain('成功拉取 3 个可用模型');
    });

    it('should handle fetchImageModels and fetchAgentModels in settingsStore', async () => {
      const spy = vi.spyOn(AIService, 'fetchAvailableModels').mockResolvedValueOnce({
        ok: true,
        models: ['dall-e-3', 'flux-schnell', 'flux-dev'],
        message: '成功拉取 3 个可用模型',
      });

      const store = useSettingsStore.getState();
      await store.updateSettings({ imageApiKey: 'sk-test' });

      const res = await store.fetchImageModels();
      expect(res.ok).toBe(true);
      expect(useSettingsStore.getState().availableImageModels).toEqual([
        'dall-e-3',
        'flux-schnell',
        'flux-dev',
      ]);
      expect(useSettingsStore.getState().imageModel).toBe('dall-e-3');
    });

    it('should default isSidecarOpen to false to prevent auto-popping on page load', () => {
      const agentState = useAgentStore.getState();
      expect(agentState.isSidecarOpen).toBe(false);
    });
  });
});
