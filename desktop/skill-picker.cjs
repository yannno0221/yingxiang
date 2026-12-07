const fs = require('node:fs/promises');
const path = require('node:path');

const PACKAGE_FOLDERS = new Set(['scripts', 'references', 'assets', 'templates']);
const MAX_FILES = 128;
const MAX_BYTES = 16 * 1024 * 1024;

function isWithin(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
}

function resourcePath(file) {
  const parts = path.normalize(file).split(path.sep);
  const directory = parts.findLastIndex((part) => PACKAGE_FOLDERS.has(part.toLowerCase()));
  if (directory >= 0 && directory < parts.length - 1) {
    return [parts[directory].toLowerCase(), ...parts.slice(directory + 1)].join('/');
  }
  return path.basename(file);
}

async function readSkillSelection(mode, selectedPaths) {
  const entries = new Map();
  let bytes = 0;

  async function addFile(file, name, root) {
    const key = name.toLowerCase();
    if (entries.has(key)) {
      if (entries.get(key).file === file) return;
      throw new Error('技能包包含重复路径：' + name);
    }
    const actual = await fs.realpath(file);
    if (root && !isWithin(root, actual)) return;
    const stat = await fs.lstat(file);
    if (!stat.isFile()) return;
    if (entries.size >= MAX_FILES) throw new Error('技能包最多支持 128 个文件。');
    if (bytes + stat.size > MAX_BYTES) throw new Error('技能包超过 16 MiB 限制。');
    const contents = await fs.readFile(actual);
    bytes += contents.length;
    if (bytes > MAX_BYTES) throw new Error('技能包超过 16 MiB 限制。');
    entries.set(key, { file, path: name, base64: contents.toString('base64') });
  }

  async function walk(directory, root) {
    for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
      if (entry.name === '.git' || entry.name === '__MACOSX' || entry.name === '.DS_Store' || entry.name === 'Thumbs.db') continue;
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory() && !entry.isSymbolicLink()) {
        const actual = await fs.realpath(fullPath);
        if (isWithin(root, actual)) await walk(actual, root);
      } else if (entry.isFile() && !entry.isSymbolicLink()) {
        await addFile(fullPath, path.relative(root, fullPath).split(path.sep).join('/'), root);
      }
    }
  }

  if (mode === 'folder') {
    if (selectedPaths.length !== 1) throw new Error('请选择一个技能文件夹。');
    const root = await fs.realpath(selectedPaths[0]);
    await walk(root, root);
  } else if (mode === 'files') {
    const markdown = selectedPaths.filter((file) => path.basename(file).toLowerCase() === 'skill.md');
    if (markdown.length > 1) throw new Error('一次请选择一个 SKILL.md。');
    const root = markdown.length ? await fs.realpath(path.dirname(markdown[0])) : undefined;
    for (const file of selectedPaths) {
      const actual = await fs.realpath(file);
      const name = root && isWithin(root, actual)
        ? path.relative(root, actual).split(path.sep).join('/')
        : resourcePath(actual);
      await addFile(actual, name);
    }
    if (root) {
      for (const entry of await fs.readdir(root, { withFileTypes: true })) {
        if (!PACKAGE_FOLDERS.has(entry.name.toLowerCase()) || !entry.isDirectory() || entry.isSymbolicLink()) continue;
        const directory = await fs.realpath(path.join(root, entry.name));
        if (isWithin(root, directory)) await walk(directory, root);
      }
    }
  } else {
    throw new Error('不支持的技能导入方式。');
  }

  return Array.from(entries.values(), ({ path: relativePath, base64 }) => ({ path: relativePath, base64 }));
}

function registerSkillPicker(ipcMain, dialog, getWindow, getOrigin) {
  let picking = false;
  ipcMain.handle('skills:open', async (event, mode) => {
    const window = getWindow();
    const origin = getOrigin();
    const frame = event.senderFrame;
    if (!window || !origin || event.sender !== window.webContents || !frame ||
        frame !== window.webContents.mainFrame || new URL(frame.url).origin !== origin) {
      throw new Error('无法从此页面打开技能导入。');
    }
    if (mode !== 'folder' && mode !== 'files') throw new Error('不支持的技能导入方式。');
    if (picking) return null;
    picking = true;
    try {
      const result = await dialog.showOpenDialog(window, mode === 'folder' ? {
        title: '选择包含 SKILL.md 的技能文件夹',
        properties: ['openDirectory'],
      } : {
        title: '选择 SKILL.md 或技能资源文件',
        properties: ['openFile', 'multiSelections'],
      });
      if (result.canceled || !result.filePaths.length) return null;
      return await readSkillSelection(mode, result.filePaths);
    } finally {
      picking = false;
    }
  });
}

module.exports = { readSkillSelection, registerSkillPicker };
