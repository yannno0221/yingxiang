// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const { readSkillSelection, registerSkillPicker } = require('../../desktop/skill-picker.cjs') as {
  readSkillSelection: (mode: 'folder' | 'files', selectedPaths: string[]) => Promise<Array<{ path: string; base64: string }>>;
  registerSkillPicker: (ipcMain: any, dialog: any, getWindow: () => any, getOrigin: () => string) => void;
};
const temporaryRoots: string[] = [];

function createSkillFolder() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'yingxiang-skill-picker-'));
  temporaryRoots.push(root);
  fs.mkdirSync(path.join(root, 'scripts'), { recursive: true });
  fs.mkdirSync(path.join(root, 'references'), { recursive: true });
  fs.writeFileSync(path.join(root, 'SKILL.md'), '---\\nname: sample-skill\\ndescription: Test skill\\n---\\nInstructions.');
  fs.writeFileSync(path.join(root, 'scripts', 'workflow.json'), '{"step":"inspect"}');
  fs.writeFileSync(path.join(root, 'scripts', 'validate.py'), 'print("safe")');
  fs.writeFileSync(path.join(root, 'references', 'guide.md'), 'Use a neutral palette.');
  return root;
}

afterEach(() => {
  while (temporaryRoots.length) fs.rmSync(temporaryRoots.pop()!, { recursive: true, force: true });
});

describe('desktop Skills file picker', () => {
  it('recursively reads a folder and returns nested script and reference files with relative paths', async () => {
    const root = createSkillFolder();
    const result = await readSkillSelection('folder', [root]);
    const resources = new Map(result.map((entry) => [entry.path, Buffer.from(entry.base64, 'base64').toString('utf8')]));

    expect(resources.get('SKILL.md')).toContain('sample-skill');
    expect(resources.get('scripts/workflow.json')).toBe('{"step":"inspect"}');
    expect(resources.get('scripts/validate.py')).toBe('print("safe")');
    expect(resources.get('references/guide.md')).toBe('Use a neutral palette.');
  });

  it('registers a same-window-only folder chooser and handles cancellation', async () => {
    const frame = { url: 'https://app.test/index.html' };
    const webContents = { mainFrame: frame };
    const window = { webContents };
    const handler = vi.fn();
    const ipcMain = { handle: vi.fn((_channel: string, callback: (...args: any[]) => any) => handler.mockImplementation(callback)) };
    const dialog = { showOpenDialog: vi.fn().mockResolvedValue({ canceled: true, filePaths: [] }) };
    registerSkillPicker(ipcMain, dialog, () => window, () => 'https://app.test');

    const allowed = await handler({ sender: webContents, senderFrame: frame }, 'folder');
    expect(allowed).toBeNull();
    expect(dialog.showOpenDialog).toHaveBeenCalledWith(window, expect.objectContaining({ properties: ['openDirectory'] }));
    await expect(handler({ sender: {}, senderFrame: frame }, 'folder')).rejects.toThrow('无法从此页面打开技能导入');
  });

  it('collects resource subfolders when SKILL.md is selected with the files picker', async () => {
    const root = createSkillFolder();
    const result = await readSkillSelection('files', [path.join(root, 'SKILL.md')]);
    expect(result.map((entry) => entry.path)).toEqual(expect.arrayContaining([
      'SKILL.md', 'scripts/workflow.json', 'scripts/validate.py', 'references/guide.md',
    ]));
  });
});
