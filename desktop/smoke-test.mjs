import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

// Allow CI/builds that package into an alternate output directory to point the
// smoke test at their unpacked app; defaults to the standard release folder.
const appDirectory = path.resolve(process.env.AI_CANVAS_DESKTOP_APP_DIR || 'release/win-unpacked');
const packageConfig = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8'));
const executableName = packageConfig.build.executableName || packageConfig.build.productName;
const appExecutable = path.join(appDirectory, `${executableName}.exe`);
if (!fs.existsSync(appExecutable)) throw new Error(`Packaged desktop executable is missing: ${appExecutable}`);

const tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-canvas-desktop-smoke-'));
const portFile = path.join(tempDirectory, 'port.txt');
const readyFile = path.join(tempDirectory, 'renderer-ready.txt');
const userDataDirectory = path.join(tempDirectory, 'user-data');
const outputDirectory = path.join(tempDirectory, 'outputs');
fs.mkdirSync(userDataDirectory, { recursive: true });
// Headless CI machines and restricted sandboxes may not host a GPU process.
// Allow passing extra Electron switches (e.g. AI_CANVAS_SMOKE_EXTRA_ARGS="--disable-gpu").
const extraArgs = (process.env.AI_CANVAS_SMOKE_EXTRA_ARGS || '').split(/\s+/).filter(Boolean);
const child = spawn(appExecutable, ['--smoke-test', ...extraArgs], {
  cwd: path.dirname(appExecutable),
  windowsHide: true,
  stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, AI_CANVAS_SMOKE_PORT_FILE: portFile, AI_CANVAS_SMOKE_READY_FILE: readyFile, AI_CANVAS_DESKTOP_PORT: process.env.AI_CANVAS_DESKTOP_PORT || '0', AI_CANVAS_SMOKE_USER_DATA: userDataDirectory, AI_CANVAS_SMOKE_OUTPUT_DIR: outputDirectory },
});

let succeeded = false;
let diagnostics = '';
child.stdout?.on('data', (chunk) => { diagnostics += chunk.toString(); });
child.stderr?.on('data', (chunk) => { diagnostics += chunk.toString(); });
try {
  let backendUrl = '';
  for (let attempt = 0; attempt < 60; attempt++) {
    if (child.exitCode !== null) throw new Error(`Desktop application exited early with code ${child.exitCode}.\n${diagnostics}`);
    if (fs.existsSync(portFile)) {
      const port = fs.readFileSync(portFile, 'utf8').trim();
      if (port) { backendUrl = `http://127.0.0.1:${port}`; break; }
    }
    await delay(500);
  }
  if (!backendUrl) throw new Error(`Packaged desktop backend did not start within 30 seconds.\n${diagnostics}`);

  for (let attempt = 0; attempt < 60 && !fs.existsSync(readyFile); attempt++) {
    if (child.exitCode !== null) throw new Error(`Desktop window exited before renderer readiness with code ${child.exitCode}.\n${diagnostics}`);
    await delay(500);
  }
  if (!fs.existsSync(readyFile)) throw new Error(`Packaged Electron renderer did not become ready.\n${diagnostics}`);
  const healthResponse = await fetch(`${backendUrl}/api/native/health`);
  assert.equal(healthResponse.status, 200);
  const health = await healthResponse.json();
  assert.equal(health.status, 'ok');
  assert.equal(health.database.engine, 'node:sqlite');
  assert.equal(health.database.filePath, path.join(userDataDirectory, 'data', 'workspace.sqlite'));
  assert.equal(health.outputDir, outputDirectory);

  const rendererResponse = await fetch(`${backendUrl}/`);
  assert.equal(rendererResponse.status, 200);
  assert.match(rendererResponse.headers.get('content-type') || '', /text\/html/);
  assert.match(await rendererResponse.text(), /应象|root/i);

  const nativeApiResponse = await fetch(`${backendUrl}/api/native/fs/output-dir`);
  assert.equal(nativeApiResponse.status, 200);
  assert.equal((await nativeApiResponse.json()).outputDir, health.outputDir);

  succeeded = true;
  console.log(`Packaged desktop smoke test passed: ${backendUrl}`);
  console.log(`Persistent database: ${health.database.filePath}`);
  console.log(`Image output directory: ${health.outputDir}`);
} finally {
  if (child.exitCode === null) {
    child.kill();
    await Promise.race([new Promise((resolve) => child.once('exit', resolve)), delay(5000)]);
  }
  fs.rmSync(tempDirectory, { recursive: true, force: true });
}

if (!succeeded) process.exitCode = 1;
