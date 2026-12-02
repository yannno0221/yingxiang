const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn, spawnSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');

const { PRODUCT_NAME, LEGACY_PRODUCT_NAME, resolveUserDataDirectory } = require('./identity.cjs');
const PACKAGE_CONFIG = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'));
const APP_EXECUTABLE = `${PACKAGE_CONFIG.build.executableName || PRODUCT_NAME}.exe`;
const APP_UNINSTALLER = `Uninstall ${PACKAGE_CONFIG.build.executableName || PRODUCT_NAME}.exe`;
const LEGACY_APP_EXECUTABLES = [...new Set([PRODUCT_NAME, LEGACY_PRODUCT_NAME].map((name) => `${name}.exe`))];
const PRODUCT_PACKAGE = 'ai-infinite-canvas';
const UNINSTALL_REGISTRIES = [
  'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
  'HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
  'HKLM\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
];
const LIFECYCLE_ROOT_PREFIX = 'ai-canvas-installer-lifecycle-';
const HEALTH_TIMEOUT_MS = 45_000;
const COMMAND_TIMEOUT_MS = 180_000;
const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

function isPathInside(parentPath, candidatePath) {
  const parent = path.resolve(parentPath);
  const candidate = path.resolve(candidatePath);
  const relative = path.relative(parent, candidate);
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function compareVersions(left, right) {
  const parse = (value) => {
    const match = /^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/.exec(value);
    if (!match) throw new Error(`Expected a three-part semantic version, received: ${value}`);
    return match.slice(1, 4).map(Number);
  };
  const a = parse(left);
  const b = parse(right);
  for (let index = 0; index < a.length; index += 1) {
    if (a[index] !== b[index]) return a[index] > b[index] ? 1 : -1;
  }
  return 0;
}

function buildInstallerArguments(installDirectory) {
  return ['/S', `/D=${installDirectory}`];
}

function assertTemporaryInstallRoot(tempDirectory, lifecycleRoot, installDirectory) {
  if (!isPathInside(tempDirectory, lifecycleRoot)) {
    throw new Error(`Lifecycle work directory must be a child of the OS temporary directory: ${lifecycleRoot}`);
  }
  if (!isPathInside(lifecycleRoot, installDirectory)) {
    throw new Error(`Install directory must be inside the unique lifecycle work directory: ${installDirectory}`);
  }
  if (!path.basename(lifecycleRoot).startsWith(LIFECYCLE_ROOT_PREFIX)) {
    throw new Error(`Refusing to use a work directory without the expected safety prefix: ${lifecycleRoot}`);
  }
}

function requireWindows() {
  if (process.platform !== 'win32') throw new Error('Installer lifecycle acceptance can only run on Windows.');
  if (!process.env.APPDATA || !process.env.TEMP) throw new Error('APPDATA and TEMP must be defined for the current Windows account.');
}

function runChecked(command, args, description, options = {}) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    windowsHide: true,
    timeout: COMMAND_TIMEOUT_MS,
    ...options,
  });
  if (result.error) throw new Error(`${description} failed: ${result.error.message}`);
  if (result.status !== 0) {
    const detail = `${result.stdout || ''}${result.stderr || ''}`.trim();
    throw new Error(`${description} failed with exit code ${result.status}${detail ? `:\n${detail}` : ''}`);
  }
  return result.stdout || '';
}

function hasCurrentUserInstallation() {
  for (const registryRoot of UNINSTALL_REGISTRIES) {
    for (const productName of [PRODUCT_NAME, LEGACY_PRODUCT_NAME]) {
      const registry = spawnSync('reg.exe', ['query', registryRoot, '/s', '/f', productName], {
        encoding: 'utf8',
        windowsHide: true,
        timeout: 15_000,
      });
      if (registry.error) throw new Error(`Cannot inspect uninstall registry ${registryRoot}: ${registry.error.message}`);
      if (registry.status === 0) return true;
    }
  }
  return false;
}
function assertNoExistingInstallationOrProcess() {
  if (hasCurrentUserInstallation()) {
    throw new Error(`A registered ${PRODUCT_NAME} installation exists for this Windows account. Use a fresh disposable account; no installer was run.`);
  }

  for (const executable of [APP_EXECUTABLE, ...LEGACY_APP_EXECUTABLES]) {
    const taskList = spawnSync('tasklist.exe', ['/FO', 'CSV', '/NH', '/FI', `IMAGENAME eq ${executable}`], {
      encoding: 'utf8',
      windowsHide: true,
      timeout: 15_000,
    });
    if (taskList.error) throw new Error(`Cannot inspect running desktop processes: ${taskList.error.message}`);
    if ((taskList.stdout || '').toLowerCase().includes(executable.toLowerCase())) {
      throw new Error(`A ${PRODUCT_NAME} process is running for this Windows account. Close it and use a fresh disposable account; no installer was run.`);
    }
  }

  const userDataDirectory = resolveUserDataDirectory(process.env.APPDATA);
  if (fs.existsSync(userDataDirectory)) {
    throw new Error(`Existing application data was found at ${userDataDirectory}. Use a fresh disposable Windows account; no installer was run.`);
  }
}

function assertNoRegisteredInstallation() {
  assert.equal(hasCurrentUserInstallation(), false, 'NSIS uninstall left a current-user registry entry behind');
}

async function findAvailablePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close((error) => {
        if (error) reject(error);
        else if (!address || typeof address === 'string') reject(new Error('Could not reserve a loopback port'));
        else resolve(address.port);
      });
    });
  });
}

function getPackagedVersion(installDirectory) {
  const archivePath = path.join(installDirectory, 'resources', 'app.asar');
  if (!fs.existsSync(archivePath)) throw new Error(`Installed application archive is missing: ${archivePath}`);
  const asar = require('@electron/asar');
  const packageJson = JSON.parse(asar.extractFile(archivePath, 'package.json').toString('utf8'));
  if (packageJson.name !== PRODUCT_PACKAGE || typeof packageJson.version !== 'string') {
    throw new Error(`Unexpected packaged application metadata at ${archivePath}`);
  }
  return packageJson.version;
}

function installPackage(installerPath, installDirectory, label) {
  if (!fs.existsSync(installerPath)) throw new Error(`${label} installer not found: ${installerPath}`);
  console.log(`${label}: installing ${installerPath}`);
  runChecked(installerPath, buildInstallerArguments(installDirectory), `${label} installer`);
  const executable = path.join(installDirectory, APP_EXECUTABLE);
  if (!fs.existsSync(executable)) throw new Error(`${label} completed without creating ${executable}`);
  return getPackagedVersion(installDirectory);
}

async function startInstalledApp(installDirectory, port) {
  const executable = path.join(installDirectory, APP_EXECUTABLE);
  const baseUrl = `http://127.0.0.1:${port}`;
  const readyFile = path.join(os.tmpdir(), `ai-canvas-renderer-ready-${randomUUID()}.txt`);
  const child = spawn(executable, ['--smoke-test'], {
    cwd: installDirectory,
    windowsHide: true,
    stdio: 'ignore',
    env: { ...process.env, AI_CANVAS_DESKTOP_PORT: String(port), AI_CANVAS_SMOKE_READY_FILE: readyFile, AI_CANVAS_SMOKE_USER_DATA: '', AI_CANVAS_SMOKE_OUTPUT_DIR: '', AI_CANVAS_SMOKE_PORT_FILE: '' },
  });
  let lastError;
  const deadline = Date.now() + HEALTH_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      fs.rmSync(readyFile, { force: true });
      throw new Error(`${APP_EXECUTABLE} exited before its renderer and native API became ready (code ${child.exitCode}).`);
    }
    try {
      const response = await fetch(`${baseUrl}/api/native/health`, { signal: AbortSignal.timeout(1_500) });
      if (response.ok && fs.existsSync(readyFile)) {
        const health = await response.json();
        assert.equal(health.status, 'ok');
        assert.equal(health.database.engine, 'node:sqlite');
        fs.rmSync(readyFile, { force: true });
        return { child, health, baseUrl };
      }
      lastError = new Error(`Health endpoint returned HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await wait(500);
  }
  await stopProcessTree(child);
  fs.rmSync(readyFile, { force: true });
  throw new Error(`Packaged application did not become ready within ${HEALTH_TIMEOUT_MS / 1000}s: ${lastError?.message || 'no response'}`);
}

async function stopProcessTree(child) {
  if (!child || child.exitCode !== null) return;
  const result = spawnSync('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 15_000,
  });
  if (result.error) throw new Error(`Could not stop the desktop process tree: ${result.error.message}`);
  await Promise.race([new Promise((resolve) => child.once('exit', resolve)), wait(10_000)]);
  if (child.exitCode === null) throw new Error(`Desktop process ${child.pid} did not exit after taskkill.`);
}

async function requestJson(url, options) {
  const response = await fetch(url, options);
  const data = await response.json();
  if (!response.ok) throw new Error(`${options?.method || 'GET'} ${url} returned HTTP ${response.status}: ${JSON.stringify(data)}`);
  return data;
}

async function verifyOrSeedProject(baseUrl, project) {
  if (project.seed) {
    const result = await requestJson(`${baseUrl}/api/native/sqlite/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project: { id: project.id, title: project.title, description: 'Disposable installer lifecycle acceptance fixture' },
        nodes: [{ id: `${project.id}_node`, type: 'imageNode', position: { x: 24, y: 48 }, data: { prompt: project.marker } }],
        edges: [],
      }),
    });
    assert.equal(result.success, true, result.message);
  }
  const response = await requestJson(`${baseUrl}/api/native/sqlite/project?id=${encodeURIComponent(project.id)}`);
  assert.equal(response.success, true, `Project ${project.id} is missing from SQLite`);
  assert.equal(response.data.project.title, project.title);
  assert.equal(response.data.nodes.length, 1);
  assert.equal(response.data.nodes[0].data.prompt, project.marker);
}

function runUninstaller(installDirectory) {
  const uninstaller = path.join(installDirectory, APP_UNINSTALLER);
  if (!fs.existsSync(uninstaller)) throw new Error(`Uninstaller is missing: ${uninstaller}`);
  console.log(`Uninstalling test build from ${installDirectory}`);
  runChecked(uninstaller, ['/S'], 'NSIS uninstaller', { cwd: installDirectory });
  if (fs.existsSync(path.join(installDirectory, APP_EXECUTABLE))) {
    throw new Error(`Uninstaller returned success but left ${APP_EXECUTABLE} in ${installDirectory}`);
  }
}

function parseArgs(args) {
  const parsed = {};
  for (let index = 0; index < args.length; index += 1) {
    const key = args[index];
    if (key === '--help' || key === '-h') return { help: true };
    if (!['--previous', '--current'].includes(key) || !args[index + 1]) {
      throw new Error('Usage: npm.cmd run smoke:desktop:lifecycle -- --previous <older-setup.exe> --current <newer-setup.exe>');
    }
    parsed[key.slice(2)] = path.resolve(args[index + 1]);
    index += 1;
  }
  if (!parsed.previous || !parsed.current) {
    throw new Error('Both --previous and --current installers are required. Use a clean disposable Windows account.');
  }
  if (parsed.previous === parsed.current) throw new Error('Previous and current installers must be different files.');
  return parsed;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log('Usage: npm.cmd run smoke:desktop:lifecycle -- --previous <older-setup.exe> --current <newer-setup.exe>');
    return;
  }

  requireWindows();
  for (const installerPath of [options.previous, options.current]) {
    if (!fs.existsSync(installerPath)) throw new Error('Installer not found: ' + installerPath);
  }
  assertNoExistingInstallationOrProcess();
  const testPort = await findAvailablePort();
  const tempDirectory = path.resolve(os.tmpdir());
  const lifecycleRoot = fs.mkdtempSync(path.join(tempDirectory, LIFECYCLE_ROOT_PREFIX));
  const installDirectory = path.join(lifecycleRoot, 'install');
  fs.mkdirSync(installDirectory);
  assertTemporaryInstallRoot(tempDirectory, lifecycleRoot, installDirectory);

  const projectId = `install-lifecycle-${randomUUID().replaceAll('-', '')}`;
  const project = { id: projectId, title: 'Installer lifecycle acceptance', marker: `preserve-${randomUUID()}`, seed: true };
  let runningApp = null;
  let appDataDirectory = null;
  let databasePath = null;
  let dataMarkerPath = null;
  let outputMarkerPath = null;
  let uninstalled = false;

  try {
    const previousVersion = installPackage(options.previous, installDirectory, 'Previous version');
    if (compareVersions(previousVersion, '0.0.0') <= 0) throw new Error(`Invalid previous package version: ${previousVersion}`);
    console.log(`Previous package version: ${previousVersion}`);

    runningApp = await startInstalledApp(installDirectory, testPort);
    appDataDirectory = path.dirname(path.dirname(runningApp.health.database.filePath));
    const expectedAppData = path.resolve(resolveUserDataDirectory(process.env.APPDATA));
    assert.equal(path.resolve(appDataDirectory).toLowerCase(), expectedAppData.toLowerCase(), 'Electron userData must remain in the current Windows profile');
    databasePath = runningApp.health.database.filePath;
    await verifyOrSeedProject(runningApp.baseUrl, project);

    dataMarkerPath = path.join(appDataDirectory, 'data', `.installer-lifecycle-${projectId}.txt`);
    fs.writeFileSync(dataMarkerPath, project.marker, 'utf8');
    const outputDirectory = path.resolve(runningApp.health.outputDir);
    if (isPathInside(installDirectory, outputDirectory) || path.resolve(outputDirectory).toLowerCase() === path.resolve(installDirectory).toLowerCase()) {
      throw new Error(`The output directory must be outside the install location to verify persistence: ${outputDirectory}`);
    }
    if (fs.existsSync(outputDirectory) && !fs.statSync(outputDirectory).isDirectory()) throw new Error(`Output path is not a directory: ${outputDirectory}`);
    fs.mkdirSync(outputDirectory, { recursive: true });
    outputMarkerPath = path.join(outputDirectory, `.installer-lifecycle-${projectId}.txt`);
    fs.writeFileSync(outputMarkerPath, project.marker, 'utf8');
    await stopProcessTree(runningApp.child);
    runningApp = null;

    const currentVersion = installPackage(options.current, installDirectory, 'Current version upgrade');
    assert.equal(compareVersions(currentVersion, previousVersion), 1, `Current version ${currentVersion} must be newer than ${previousVersion}`);
    console.log(`Upgraded package version: ${currentVersion}`);

    runningApp = await startInstalledApp(installDirectory, testPort);
    assert.equal(path.resolve(runningApp.health.database.filePath).toLowerCase(), path.resolve(databasePath).toLowerCase());
    assert.equal(fs.readFileSync(dataMarkerPath, 'utf8'), project.marker);
    assert.equal(fs.readFileSync(outputMarkerPath, 'utf8'), project.marker);
    await verifyOrSeedProject(runningApp.baseUrl, { ...project, seed: false });
    await stopProcessTree(runningApp.child);
    runningApp = null;

    runUninstaller(installDirectory);
    uninstalled = true;
    assert.equal(fs.existsSync(databasePath), true, 'Uninstall removed the per-user SQLite database');
    assert.equal(fs.readFileSync(dataMarkerPath, 'utf8'), project.marker, 'Uninstall removed per-user application data');
    assert.equal(fs.readFileSync(outputMarkerPath, 'utf8'), project.marker, 'Uninstall removed user-generated output');
    assertNoRegisteredInstallation();
    console.log('Verified database, per-user marker, and output marker survive uninstall.');

    uninstalled = false;
    installPackage(options.current, installDirectory, 'Reinstall after uninstall');
    runningApp = await startInstalledApp(installDirectory, testPort);
    await verifyOrSeedProject(runningApp.baseUrl, { ...project, seed: false });
    await stopProcessTree(runningApp.child);
    runningApp = null;
    runUninstaller(installDirectory);
    uninstalled = true;
    assert.equal(fs.existsSync(databasePath), true, 'Reinstall/uninstall removed the per-user SQLite database');
    assert.equal(fs.readFileSync(dataMarkerPath, 'utf8'), project.marker);
    assert.equal(fs.readFileSync(outputMarkerPath, 'utf8'), project.marker);
    assertNoRegisteredInstallation();

    for (const shortcutName of [PRODUCT_NAME, LEGACY_PRODUCT_NAME]) {
      for (const shortcut of [
        path.join(process.env.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs', shortcutName + '.lnk'),
        path.join(os.homedir(), 'Desktop', shortcutName + '.lnk'),
      ]) {
        assert.equal(fs.existsSync(shortcut), false, `Uninstall left a shortcut behind: ${shortcut}`);
      }
    }

    console.log(`Installer lifecycle acceptance passed (${previousVersion} -> ${currentVersion} -> uninstall -> reinstall).`);
    console.log(`User data intentionally retained in this disposable profile: ${appDataDirectory}`);
    fs.rmSync(outputMarkerPath, { force: true });
    console.log('Removed only the test-created output marker.');
    try { fs.rmdirSync(lifecycleRoot); } catch { console.warn(`Temporary install folder could not be removed automatically: ${lifecycleRoot}`); }
  } finally {
    if (runningApp) await stopProcessTree(runningApp.child).catch((error) => console.error(error.message));
    if (!uninstalled && fs.existsSync(path.join(installDirectory, APP_UNINSTALLER))) {
      try { runUninstaller(installDirectory); }
      catch (error) { console.error(`Emergency cleanup failed; inspect ${installDirectory}: ${error.message}`); }
    }
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Installer lifecycle acceptance failed safely: ${error.stack || error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { isPathInside, compareVersions, buildInstallerArguments, assertTemporaryInstallRoot, APP_EXECUTABLE, APP_UNINSTALLER };
