import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDirectory, '..');
const outputDirectory = path.join(projectRoot, 'desktop-build');

await fs.mkdir(outputDirectory, { recursive: true });
await build({
  entryPoints: [path.join(projectRoot, 'src/server/index.ts')],
  outfile: path.join(outputDirectory, 'backend.cjs'),
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  packages: 'bundle',
  sourcemap: false,
  legalComments: 'none',
});
await build({
  entryPoints: [path.join(projectRoot, 'src/server/canvasMcpStdio.ts')],
  outfile: path.join(outputDirectory, 'canvas-mcp-server.cjs'),
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  packages: 'bundle',
  sourcemap: false,
  legalComments: 'none',
});
await fs.copyFile(path.join(scriptDirectory, 'main.cjs'), path.join(outputDirectory, 'main.cjs'));
await fs.copyFile(path.join(scriptDirectory, 'update-installer.cjs'), path.join(outputDirectory, 'update-installer.cjs'));
await fs.copyFile(path.join(scriptDirectory, 'preload.cjs'), path.join(outputDirectory, 'preload.cjs'));
await fs.copyFile(path.join(scriptDirectory, 'identity.cjs'), path.join(outputDirectory, 'identity.cjs'));
await fs.copyFile(path.join(scriptDirectory, 'skill-picker.cjs'), path.join(outputDirectory, 'skill-picker.cjs'));
await fs.copyFile(path.join(scriptDirectory, 'network-recovery.cjs'), path.join(outputDirectory, 'network-recovery.cjs'));
console.log(`Desktop main and local backend prepared in ${outputDirectory}`);
