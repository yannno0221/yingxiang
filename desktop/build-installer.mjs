// 打包 1.6.x 及以上安装包。
//
// 为什么要绕这一圈：electron-builder 打 NSIS 时会生成并「执行」一个中间卸载器。
// 这台机器的执行策略会拦截项目目录下的可执行文件（返回 exit code 5），
// 中间卸载器一旦落在 D:\image agent 下，打包就会在最后一步失败。
// 所以产物先输出到系统临时目录，成功后再复制到安装包仓库。
//
// 用法：
//   node desktop/build-installer.mjs               # 完整打包（默认）
//   node desktop/build-installer.mjs --skip-build   # 只做「收集 + 复制」，复用临时目录里的产物
//
// 可覆盖的路径：YINGXIANG_RELEASE_DIR（默认 D:\Apps\应象-安装包）

import fs from 'node:fs';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packageJson = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
const version = packageJson.version;
const artifactName = `应象-${version}-x64-Setup.exe`;
const releaseAssetName = `Yingxiang-${version}-x64-Setup.exe`;
const workDir = path.join(os.tmpdir(), 'yingxiang-release');
const publishDir = process.env.YINGXIANG_RELEASE_DIR || 'D:\\Apps\\应象-安装包';
const skipBuild = process.argv.includes('--skip-build');

console.log(`[package] 版本 ${version}`);
console.log(`[package] 临时输出目录 ${workDir}`);
console.log(`[package] 安装包仓库 ${publishDir}`);

if (!skipBuild) {
  // 直接跑 electron-builder 的 Node 入口：在 Windows 上 spawn .cmd 需要 shell，
  // 而 shell 又会把带空格的项目路径拆坏，这里用 node + cli.js 最稳。
  const cli = path.join(projectRoot, 'node_modules', 'electron-builder', 'cli.js');
  const result = spawnSync(
    process.execPath,
    [cli, '--win', 'nsis', '--publish', 'never', `--config.directories.output=${workDir}`],
    { cwd: projectRoot, stdio: 'inherit' },
  );
  if (result.status !== 0) {
    console.error(`[package] electron-builder 失败，退出码 ${result.status}`);
    process.exit(result.status ?? 1);
  }
}

const built = path.join(workDir, artifactName);
if (!fs.existsSync(built)) {
  console.error(`[package] 没有找到产物：${built}`);
  process.exit(1);
}

fs.mkdirSync(publishDir, { recursive: true });
const published = path.join(publishDir, artifactName);
const releaseAssetPath = path.join(publishDir, releaseAssetName);
fs.copyFileSync(built, published);
fs.copyFileSync(built, releaseAssetPath);
const blockmap = `${built}.blockmap`;
if (fs.existsSync(blockmap)) {
  fs.copyFileSync(blockmap, `${published}.blockmap`);
  fs.copyFileSync(blockmap, `${releaseAssetPath}.blockmap`);
}

const size = fs.statSync(releaseAssetPath).size;
const sha256 = crypto.createHash('sha256').update(fs.readFileSync(releaseAssetPath)).digest('hex');
const configuredDownloadUrl = process.env.YINGXIANG_UPDATE_DOWNLOAD_URL?.trim();
const configuredDownloadBase = process.env.YINGXIANG_UPDATE_DOWNLOAD_BASE_URL?.trim().replace(/\/+$/, '');
const downloadUrl = configuredDownloadUrl || (configuredDownloadBase ? `${configuredDownloadBase}/${encodeURIComponent(releaseAssetName)}` : `./${encodeURIComponent(releaseAssetName)}`);
let defaultReleaseNotes = `应象 v${version} 更新。`;
try {
  const announcementsFile = path.join(projectRoot, 'src', 'assets', 'releaseAnnouncements.json');
  const announcements = JSON.parse(fs.readFileSync(announcementsFile, 'utf8'));
  const entry = Array.isArray(announcements) ? announcements.find((item) => item?.version === version) : null;
  if (entry && Array.isArray(entry.highlights) && entry.highlights.length > 0) {
    defaultReleaseNotes = `${entry.title ? `${entry.title}\n` : ''}${entry.highlights.map((line) => `• ${line}`).join('\n')}`;
  }
} catch {
  // Fallback to simple version headline if announcement file is unavailable
}
const updateManifest = {
  version,
  downloadUrl,
  sha256,
  publishedAt: new Date().toISOString(),
  releaseNotes: process.env.YINGXIANG_RELEASE_NOTES?.trim() || defaultReleaseNotes,
};
const manifestPath = path.join(publishDir, 'latest.json');
fs.writeFileSync(manifestPath, JSON.stringify(updateManifest, null, 2) + '\n', 'utf8');
console.log(`[package] 已发布 ${published}（${size.toLocaleString('en-US')} 字节）`);
console.log(`[package] GitHub Release 标准英文资产 ${releaseAssetPath}`);
console.log(`[package] SHA-256 ${sha256}`);
console.log(`[package] 已生成更新清单 ${manifestPath}`);
console.log('[package] 提醒：安装包未做代码签名，首次运行会触发 SmartScreen，需要手动放行。');
