import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ToastProvider } from '../components/common/Toast';
import { AgentSkillsModal } from '../components/sidecar/AgentSkillsModal';
import { buildAgentSystemPrompt, exportAgentSkillZip, importAgentSkillFiles, importAgentSkillZip, MAX_AGENT_SKILL_CONTEXT_CHARS, parseAgentSkillMarkdown, serializeAgentSkillMarkdown, matchAgentSkillCommand } from '../services/agentSkills';
import { AgentSkill } from '../types';
import { AIService } from '../services/api';
import { NativeBackendBridge } from '../services/nativeBackendBridge';
import { useSettingsStore } from '../store/settingsStore';

const sampleSkill: AgentSkill = {
  id: 'skill-1', name: 'composition-review', description: '分析画面构图', instructions: '先识别主体，再说明视线和留白。',
  enabled: true, createdAt: 10, updatedAt: 10,
};

describe('Agent skills', () => {
  beforeEach(() => {
    useSettingsStore.getState().resetSettings();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    delete (window as any).openAgentSkillSelection;
  });

  it('injects enabled skill context into direct API and desktop-agent conversations', async () => {
    const skill = { ...sampleSkill, instructions: 'Use a clear foreground and balanced negative space.' };
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ choices: [{ message: { content: 'ready' } }] }) });
    vi.stubGlobal('fetch', fetchMock);

    await AIService.chatWithAgent([{ role: 'user', content: 'Review this layout' }], {
      apiKey: 'test-key', baseUrl: 'https://api.example.test/v1', skills: [skill],
    });
    const apiBody = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(apiBody.messages[0].content).toContain('Use a clear foreground');

    vi.spyOn(NativeBackendBridge, 'callDesktopAgent').mockResolvedValue({ success: true, content: 'ready', agentName: 'CodeBuddy CLI', suggestedPrompts: [] });
    await AIService.chatWithAgent([{ role: 'user', content: 'Review this layout' }], {
      executionMode: 'desktop-agent', desktopAgentType: 'codebuddy-cli', skills: [skill],
    });
    expect(NativeBackendBridge.callDesktopAgent).toHaveBeenCalledWith(expect.objectContaining({ systemPrompt: expect.stringContaining('Use a clear foreground') }));
  });

  it('parses and serializes SKILL.md frontmatter and instructions', () => {
    const parsed = parseAgentSkillMarkdown('\uFEFF---\r\nname: "composition-review"\r\ndescription: |\r\n  Review the full frame.\r\n  Preserve its main subject.\r\ncompatibility: Works with image analysis\r\nallowed-tools: read_file\r\ndisplay_name: 构图审阅\r\ndescription_zh: 画面布局分析\r\nversion: 1.0.0\r\nauthor: Studio\r\n---\r\n# Composition Review\r\n\r\nCheck balance and negative space.', 123);
    expect(parsed).toMatchObject({ name: 'composition-review', description: 'Review the full frame.\nPreserve its main subject.', instructions: '# Composition Review\n\nCheck balance and negative space.', frontmatter: { allowedTools: 'read_file', custom: { display_name: '构图审阅', description_zh: '画面布局分析', version: '1.0.0', author: 'Studio' } }, enabled: true, createdAt: 123 });
    expect(serializeAgentSkillMarkdown(parsed)).toContain('name: composition-review');
    expect(serializeAgentSkillMarkdown(parsed)).toContain('display_name: 构图审阅');
    expect(parseAgentSkillMarkdown(serializeAgentSkillMarkdown(parsed))).toMatchObject({ name: parsed.name, description: parsed.description, instructions: parsed.instructions });
    expect(() => parseAgentSkillMarkdown('---\nname: empty\ndescription: test\n---\n')).toThrow('技能内容不能为空');
  });

  it('imports and exports a full skill folder including reference files and non-executable scripts', async () => {
    const imported = await importAgentSkillFiles([
      { path: 'image-review/SKILL.md', file: new File(['---\nname: image-review\ndescription: Inspect visual hierarchy\nlicense: MIT\n---\nDescribe the subject first.'], 'SKILL.md', { type: 'text/markdown' }) },
      { path: 'image-review/references/style.md', file: new File(['Use restrained grayscale tones.'], 'style.md', { type: 'text/markdown' }) },
      { path: 'image-review/scripts/check.py', file: new File(['print(1)'], 'check.py', { type: 'text/x-python' }) },
      { path: 'image-review/assets/pixel.bin', file: new File([new Uint8Array([0, 1, 2, 255])], 'pixel.bin', { type: 'application/octet-stream' }) },
      { path: 'image-review/scripts/config.json', file: new File(['{\"mode\":\"safe\"}'], 'config.json', { type: 'application/json' }) },
    ], 456);

    expect(imported).toMatchObject({ name: 'image-review', frontmatter: { license: 'MIT' }, createdAt: 456 });
    expect(imported.resources).toEqual(expect.arrayContaining([
      expect.objectContaining({ path: 'references/style.md', encoding: 'utf8', content: 'Use restrained grayscale tones.' }),
      expect.objectContaining({ path: 'scripts/check.py', encoding: 'utf8', content: 'print(1)' }),
      expect.objectContaining({ path: 'assets/pixel.bin', encoding: 'base64' }),
      expect.objectContaining({ path: 'scripts/config.json', encoding: 'utf8', content: '{\"mode\":\"safe\"}' }),
    ]));
    const context = buildAgentSystemPrompt('base', [imported]);
    expect(context).toContain('Use restrained grayscale tones.');
    expect(context).not.toContain('print(1)');

    const zip = await exportAgentSkillZip(imported);
    const roundTrip = await importAgentSkillZip(zip, 789);
    expect(roundTrip).toMatchObject({ name: 'image-review', description: 'Inspect visual hierarchy', instructions: 'Describe the subject first.' });
    expect(roundTrip.resources).toHaveLength(4);
  });

  it('imports a desktop-selected skill folder including nested JSON scripts and references', async () => {
    Object.defineProperty(window, 'openAgentSkillSelection', { configurable: true, value: vi.fn() });
    const encode = (text: string) => btoa(text);
    vi.spyOn(NativeBackendBridge, 'selectSkillFiles').mockResolvedValue([
      { path: 'composition-check/SKILL.md', base64: encode('---\nname: composition-check\ndescription: Check composition\n---\nInspect the image.') },
      { path: 'composition-check/references/style.md', base64: encode('Keep the palette restrained.') },
      { path: 'composition-check/scripts/check.json', base64: encode('{\"schema\": 1}') },
    ]);

    render(<ToastProvider><AgentSkillsModal onClose={vi.fn()} /></ToastProvider>);
    fireEvent.click(screen.getByRole('button', { name: '导入文件夹' }));

    await screen.findByText('composition-check');
    expect(NativeBackendBridge.selectSkillFiles).toHaveBeenCalledWith('folder');
    const imported = useSettingsStore.getState().agentSkills![0];
    expect(imported.resources).toEqual(expect.arrayContaining([
      expect.objectContaining({ path: 'references/style.md', encoding: 'utf8', content: 'Keep the palette restrained.' }),
      expect.objectContaining({ path: 'scripts/check.json', encoding: 'utf8', content: '{\"schema\": 1}' }),
    ]));
    const prompt = buildAgentSystemPrompt('base', [imported]);
    expect(prompt).toContain('Keep the palette restrained.');
    expect(prompt).not.toContain('\"schema\"');
  });

  it('resolves explicit slash skill commands only for enabled skills', () => {
    const enabled = { ...sampleSkill, name: 'composition-review', enabled: true };
    const disabled = { ...sampleSkill, id: 'skill-off', name: 'lighting-notes', enabled: false };
    expect(matchAgentSkillCommand('/composition-review build a rim-lit portrait', [enabled, disabled])).toEqual({ skill: enabled, prompt: 'build a rim-lit portrait' });
    expect(matchAgentSkillCommand('/composition-review', [enabled])).toEqual({ skill: enabled, prompt: '' });
    expect(matchAgentSkillCommand('/lighting-notes revise this', [disabled])).toBeNull();
    expect(matchAgentSkillCommand('/unknown revise this', [enabled])).toBeNull();
  });

  it('adds only enabled skills to the assistant context and caps the injected text', () => {
    const disabled = { ...sampleSkill, id: 'skill-2', name: 'disabled', enabled: false };
    const prompt = buildAgentSystemPrompt('base rules', [sampleSkill, disabled]);
    expect(prompt).toContain('base rules');
    expect(prompt).toContain('### composition-review');
    expect(prompt).not.toContain('### disabled');

    const bounded = buildAgentSystemPrompt('base rules', [{ ...sampleSkill, instructions: 'x'.repeat(MAX_AGENT_SKILL_CONTEXT_CHARS * 2) }]);
    expect(bounded.length).toBeLessThan(MAX_AGENT_SKILL_CONTEXT_CHARS + 200);
    expect(bounded).toContain('技能上下文已截断');
  });

  it('creates, edits, disables, and deletes a persisted assistant skill', async () => {
    render(<ToastProvider><AgentSkillsModal onClose={vi.fn()} /></ToastProvider>);
    fireEvent.change(screen.getByLabelText('名称'), { target: { value: 'composition-review' } });
    fireEvent.change(screen.getByLabelText('描述'), { target: { value: '提取视觉层级' } });
    fireEvent.change(screen.getByLabelText('技能指引'), { target: { value: '先找主体，再解释布局。' } });
    fireEvent.click(screen.getByRole('button', { name: '添加技能' }));

    await screen.findByText('composition-review');
    await waitFor(() => expect(useSettingsStore.getState().agentSkills).toHaveLength(1));
    const created = useSettingsStore.getState().agentSkills![0];
    expect(created).toMatchObject({ name: 'composition-review', description: '提取视觉层级', instructions: '先找主体，再解释布局。', enabled: true });

    fireEvent.click(screen.getByRole('button', { name: '停用技能 composition-review' }));
    expect(useSettingsStore.getState().agentSkills![0].enabled).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: '编辑技能 composition-review' }));
    fireEvent.change(screen.getByLabelText('技能指引'), { target: { value: '更新后的布局分析流程。' } });
    fireEvent.click(screen.getByRole('button', { name: '保存修改' }));
    expect(useSettingsStore.getState().agentSkills![0]).toMatchObject({ id: created.id, enabled: false, instructions: '更新后的布局分析流程。' });

    fireEvent.click(screen.getByRole('button', { name: '删除技能 composition-review' }));
    expect(useSettingsStore.getState().agentSkills).toEqual([]);
  });
});
