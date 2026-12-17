const path = require('node:path');
const fs = require('node:fs');
const { app, BrowserWindow, Menu, shell, dialog, ipcMain, net, powerMonitor, session } = require('electron');
const { registerSkillPicker } = require('./skill-picker.cjs');
const { createBackendServer } = require('./backend.cjs');
const { PRODUCT_NAME, resolveUserDataDirectory } = require('./identity.cjs');
const {
  HTTP2_PROTOCOL_ERROR,
  createHttp11Fetcher,
  fetchWithFreshConnectionOnRevocation,
  installIdleNetworkRecovery,
} = require('./network-recovery.cjs');
const { downloadVerifiedInstaller } = require('./update-installer.cjs');
const DESKTOP_PORT = Number(process.env.AI_CANVAS_DESKTOP_PORT || 17351);
const isSmokeTest = app.commandLine.hasSwitch('smoke-test');
let mainWindow = null;
let backendServer = null;
let backendUrl = null;
let isQuitting = false;
let isUpdateInstallerLaunching = false;
const activeNetFetchControllers = new Map();

app.setName(PRODUCT_NAME);
app.setAppUserModelId('com.ai.infinitecanvas.desktop');

if (isSmokeTest && process.env.AI_CANVAS_SMOKE_USER_DATA) {
  app.setPath('userData', process.env.AI_CANVAS_SMOKE_USER_DATA);
} else {
  // Keep the pre-rebrand profile so existing projects, SQLite, credentials and IndexedDB remain available.
  app.setPath('userData', resolveUserDataDirectory(app.getPath('appData')));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  registerSkillPicker(ipcMain, dialog, () => mainWindow, () => backendUrl);

  ipcMain.handle('window:set-theme', (_event, themeMode) => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    const isLight = themeMode === 'light';
    try {
      mainWindow.setBackgroundColor(isLight ? '#fbfcfd' : '#0b0d10');
    } catch {
      // Ignore on platforms where setBackgroundColor is unsupported.
    }
    return true;
  });

  ipcMain.handle('window:minimize', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    mainWindow.minimize();
    return true;
  });

  ipcMain.handle('window:toggle-maximize', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
    return mainWindow.isMaximized();
  });

  ipcMain.handle('window:is-maximized', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    return mainWindow.isMaximized();
  });

  ipcMain.handle('net:abort', (_event, requestId) => {
    const key = typeof requestId === 'string' ? requestId : '';
    if (!key) return false;
    const controller = activeNetFetchControllers.get(key);
    if (!controller) return false;
    activeNetFetchControllers.delete(key);
    controller.abort(new DOMException('The operation was aborted', 'AbortError'));
    return true;
  });

  ipcMain.handle('net:fetch', async (_event, payload) => {
    const rawUrl = String(payload?.url || '');
    let parsedUrl;
    try {
      parsedUrl = new URL(rawUrl);
    } catch {
      throw new Error('Target must be an absolute URL');
    }
    if (!['http:', 'https:'].includes(parsedUrl.protocol) || parsedUrl.username || parsedUrl.password) {
      throw new Error('Target URL protocol or credentials are not allowed');
    }
    const method = String(payload?.method || 'GET').toUpperCase();
    if (!['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      throw new Error(`Unsupported HTTP method: ${method}`);
    }
    const reqHeaders = new Headers();
    const blockedReqHeaders = new Set([
      'host', 'connection', 'content-length', 'origin', 'referer', 'cookie',
      'sec-fetch-site', 'sec-fetch-mode', 'sec-fetch-dest', 'sec-fetch-user',
      'sec-ch-ua', 'sec-ch-ua-mobile', 'sec-ch-ua-platform', 'x-target-url',
    ]);
    for (const [key, value] of Object.entries(payload?.headers || {})) {
      if (!blockedReqHeaders.has(key.toLowerCase()) && typeof value === 'string') {
        reqHeaders.set(key, value);
      }
    }
    const bodyAllowed = !['GET', 'HEAD'].includes(method);
    const bodyBytes = bodyAllowed && payload?.body ? Buffer.from(payload.body) : undefined;
    const requestId = typeof payload?.requestId === 'string' && payload.requestId ? payload.requestId : '';
    const controller = new AbortController();
    if (requestId) activeNetFetchControllers.set(requestId, controller);
    const timeoutMs = Number(payload?.timeoutMs) > 0 ? Number(payload.timeoutMs) : 180000;
    const timer = setTimeout(() => controller.abort(new Error('Upstream timed out')), timeoutMs);
    const useIsolatedUpdaterSession = payload?.cache === 'no-store' && payload?.credentials === 'omit';
    const getUpdaterSession = () => session.fromPartition('yingxiang-updater', { cache: false });
    const activeSession = useIsolatedUpdaterSession ? getUpdaterSession() : session.defaultSession;
    const targetNet = useIsolatedUpdaterSession ? getUpdaterSession() : net;
    try {
      const fetchRequest = () => targetNet.fetch(parsedUrl.toString(), {
        method,
        headers: reqHeaders,
        body: bodyBytes,
        signal: controller.signal,
        ...(payload?.cache === 'no-store' ? { cache: 'no-store' } : {}),
        ...(payload?.credentials === 'omit' ? { credentials: 'omit' } : {}),
      });
      let response;
      try {
        response = await fetchWithFreshConnectionOnRevocation(fetchRequest, {
          closeAllConnections: () => activeSession.closeAllConnections(),
          canReset: () => activeNetFetchControllers.size <= (requestId ? 1 : 0),
        });
      } catch (err) {
        const message = String(err?.message || err || '');
        const canHttp11Fallback =
          parsedUrl.protocol === 'https:' &&
          (method === 'GET' || method === 'HEAD') &&
          HTTP2_PROTOCOL_ERROR.test(message);
        if (!canHttp11Fallback) throw err;
        const http11Fetch = createHttp11Fetcher({
          resolveProxy: (targetUrl) => activeSession.resolveProxy(targetUrl),
        });
        response = await http11Fetch(parsedUrl.toString(), {
          method,
          headers: reqHeaders,
          signal: controller.signal,
        });
      }
      const responseHeaders = [];
      response.headers.forEach((value, key) => {
        if (!['content-encoding', 'content-length', 'transfer-encoding', 'connection'].includes(key.toLowerCase())) {
          responseHeaders.push([key, value]);
        }
      });
      const buf = new Uint8Array(await response.arrayBuffer());
      return {
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders,
        body: buf,
      };
    } finally {
      if (requestId) activeNetFetchControllers.delete(requestId);
      clearTimeout(timer);
    }
  });

  ipcMain.handle('net:fetch-stream', async (event, payload) => {
    const rawUrl = String(payload?.url || '');
    let parsedUrl;
    try {
      parsedUrl = new URL(rawUrl);
    } catch {
      throw new Error('Target must be an absolute URL');
    }
    if (!['http:', 'https:'].includes(parsedUrl.protocol) || parsedUrl.username || parsedUrl.password) {
      throw new Error('Target URL protocol or credentials are not allowed');
    }
    const method = String(payload?.method || 'GET').toUpperCase();
    if (!['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      throw new Error(`Unsupported HTTP method: ${method}`);
    }
    const reqHeaders = new Headers();
    const blockedReqHeaders = new Set([
      'host', 'connection', 'content-length', 'origin', 'referer', 'cookie',
      'sec-fetch-site', 'sec-fetch-mode', 'sec-fetch-dest', 'sec-fetch-user',
      'sec-ch-ua', 'sec-ch-ua-mobile', 'sec-ch-ua-platform', 'x-target-url',
    ]);
    for (const [key, value] of Object.entries(payload?.headers || {})) {
      if (!blockedReqHeaders.has(key.toLowerCase()) && typeof value === 'string') {
        reqHeaders.set(key, value);
      }
    }
    const bodyAllowed = !['GET', 'HEAD'].includes(method);
    const bodyBytes = bodyAllowed && payload?.body ? Buffer.from(payload.body) : undefined;
    const requestId = typeof payload?.requestId === 'string' && payload.requestId ? payload.requestId : `stream-${Date.now()}`;
    const controller = new AbortController();
    activeNetFetchControllers.set(requestId, controller);
    const timeoutMs = Number(payload?.timeoutMs) > 0 ? Number(payload.timeoutMs) : 240000;
    const timer = setTimeout(() => controller.abort(new Error('Upstream timed out')), timeoutMs);
    const sendStreamEvent = (evt) => {
      if (!event.sender.isDestroyed()) {
        event.sender.send('net:stream-event', { requestId, ...evt });
      }
    };
    try {
      const fetchRequest = () => net.fetch(parsedUrl.toString(), {
        method,
        headers: reqHeaders,
        body: bodyBytes,
        signal: controller.signal,
        ...(payload?.cache === 'no-store' ? { cache: 'no-store' } : {}),
        ...(payload?.credentials === 'omit' ? { credentials: 'omit' } : {}),
      });
      const response = await fetchWithFreshConnectionOnRevocation(fetchRequest, {
        closeAllConnections: () => session.defaultSession.closeAllConnections(),
        canReset: () => activeNetFetchControllers.size <= 1,
      });
      const responseHeaders = [];
      response.headers.forEach((value, key) => {
        if (!['content-encoding', 'content-length', 'transfer-encoding', 'connection'].includes(key.toLowerCase())) {
          responseHeaders.push([key, value]);
        }
      });
      const reader = response.body?.getReader ? response.body.getReader() : null;
      if (!reader) {
        const buf = new Uint8Array(await response.arrayBuffer());
        if (buf.length > 0) sendStreamEvent({ type: 'chunk', chunk: buf });
        sendStreamEvent({ type: 'end' });
        activeNetFetchControllers.delete(requestId);
        clearTimeout(timer);
      } else {
        void (async () => {
          try {
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              if (value && value.length > 0) {
                sendStreamEvent({ type: 'chunk', chunk: new Uint8Array(value) });
              }
            }
            sendStreamEvent({ type: 'end' });
          } catch (streamErr) {
            sendStreamEvent({
              type: 'error',
              name: streamErr?.name || 'Error',
              message: streamErr?.message || String(streamErr),
            });
          } finally {
            activeNetFetchControllers.delete(requestId);
            clearTimeout(timer);
          }
        })();
      }
      return {
        requestId,
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders,
      };
    } catch (error) {
      activeNetFetchControllers.delete(requestId);
      clearTimeout(timer);
      throw error;
    }
  });

  ipcMain.handle('window:close', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    mainWindow.close();
    return true;
  });

  ipcMain.handle('update:download-and-install', async (event, payload) => {
    if (isQuitting || isUpdateInstallerLaunching) throw new Error('更新安装程序正在启动。');
    let senderOrigin;
    try {
      senderOrigin = new URL(event.senderFrame?.url || '').origin;
    } catch {
      throw new Error('Update installation request has an invalid renderer origin');
    }
    if (!backendUrl || senderOrigin !== new URL(backendUrl).origin) throw new Error('Update installation was requested outside the application renderer');
    isUpdateInstallerLaunching = true;
    let downloaded;
    const sendDownloadProgress = (progress) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('update:download-progress', progress);
      }
    };
    const updaterSession = session.fromPartition('yingxiang-updater', { cache: false });
    const http11Fetcher = createHttp11Fetcher({
      resolveProxy: (targetUrl) => updaterSession.resolveProxy(targetUrl),
    });
    const installerFetcher = async (url, init) => {
      try {
        return await http11Fetcher(url, init);
      } catch (err) {
        if (err && err.code === 'UNSUPPORTED_PROXY') {
          return updaterSession.fetch(url, { ...init, cache: 'no-store', credentials: 'omit' });
        }
        throw err;
      }
    };
    try {
      downloaded = await downloadVerifiedInstaller(payload, {
        temporaryRoot: app.getPath('temp'),
        fetcher: installerFetcher,
        onProgress: sendDownloadProgress,
      });
      sendDownloadProgress({
        phase: 'launching',
        bytesWritten: downloaded.bytesWritten,
        totalBytes: downloaded.bytesWritten,
        percent: 100,
      });
      const openError = await shell.openPath(downloaded.installerPath);
      if (openError) throw new Error(`已下载并校验安装包，但无法启动安装程序：${openError}`);
      setTimeout(() => app.quit(), 1200);
      return { success: true, version: downloaded.version, bytes: downloaded.bytesWritten };
    } catch (error) {
      isUpdateInstallerLaunching = false;
      if (downloaded?.temporaryDirectory) {
        await fs.promises.rm(downloaded.temporaryDirectory, { recursive: true, force: true }).catch(() => {});
      }
      throw error;
    }
  });

  app.whenReady().then(async () => {
    try {
      installIdleNetworkRecovery({
        app,
        powerMonitor,
        session,
        hasActiveRequests: () => activeNetFetchControllers.size > 0,
      });
      const userDataDirectory = app.getPath('userData');
      const mcpBinDir = path.join(userDataDirectory, 'bin');
      const bundledMcpScript = path.join(app.getAppPath(), 'desktop-build', 'canvas-mcp-server.cjs');
      const exportedMcpScript = path.join(mcpBinDir, 'canvas-mcp-server.cjs');
      let canvasMcpStdioScriptPath;
      try {
        if (fs.existsSync(bundledMcpScript)) {
          fs.mkdirSync(mcpBinDir, { recursive: true });
          fs.writeFileSync(exportedMcpScript, fs.readFileSync(bundledMcpScript));
          canvasMcpStdioScriptPath = exportedMcpScript;
        }
      } catch (err) {
        console.warn('Could not export canvas-mcp-server.cjs:', err);
      }

      backendServer = createBackendServer({
        staticDir: path.join(app.getAppPath(), 'dist'),
        databasePath: path.join(userDataDirectory, 'data', 'workspace.sqlite'),
        canvasMcpStdioScriptPath,
        desktopExecutablePath: app.isPackaged ? process.execPath : undefined,
        appVersion: app.getVersion(),
        ...(isSmokeTest && process.env.AI_CANVAS_SMOKE_OUTPUT_DIR ? { outputDir: process.env.AI_CANVAS_SMOKE_OUTPUT_DIR } : {}),
      });
      backendUrl = await listenOnLoopback(backendServer, DESKTOP_PORT);
      try {
        fs.mkdirSync(userDataDirectory, { recursive: true });
        fs.writeFileSync(
          path.join(userDataDirectory, 'mcp-bridge.json'),
          JSON.stringify({ bridgeUrl: backendUrl, pid: process.pid, updatedAt: Date.now() }, null, 2),
          'utf8'
        );
      } catch (err) {
        console.warn('Could not write mcp-bridge.json:', err);
      }
      if (isSmokeTest && process.env.AI_CANVAS_SMOKE_PORT_FILE) {
        fs.writeFileSync(process.env.AI_CANVAS_SMOKE_PORT_FILE, new URL(backendUrl).port, 'utf8');
      }
      await createMainWindow();

      app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) void createMainWindow();
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await dialog.showMessageBox({
        type: 'error',
        title: `${PRODUCT_NAME} 启动失败`,
        message: '本地工作台服务无法启动。',
        detail: message,
        buttons: ['退出'],
      });
      app.quit();
    }
  });

  app.on('before-quit', () => {
    isQuitting = true;
    for (const controller of activeNetFetchControllers.values()) {
      controller.abort(new DOMException('Application quitting', 'AbortError'));
    }
    activeNetFetchControllers.clear();
    if (backendServer?.listening) backendServer.close();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}

function listenOnLoopback(server, port) {
  const tryListen = (candidatePort) =>
    new Promise((resolve, reject) => {
      const onError = (error) => reject(error);
      server.once('error', onError);
      server.listen(candidatePort, '127.0.0.1', () => {
        server.off('error', onError);
        const address = server.address();
        if (!address || typeof address === 'string') {
          reject(new Error('无法取得本地工作台服务端口'));
          return;
        }
        resolve(`http://127.0.0.1:${address.port}`);
      });
    });

  return tryListen(port).catch((err) => {
    if (port !== 0 && err && err.code === 'EADDRINUSE') {
      return tryListen(0);
    }
    throw err;
  });
}

async function createMainWindow() {
  if (!backendUrl || isQuitting) return;

  Menu.setApplicationMenu(null);
  const iconCandidates = [
    path.join(app.getAppPath(), 'dist', 'icon.ico'),
    path.join(app.getAppPath(), 'icon.ico'),
  ];
  const windowIcon = iconCandidates.find((candidate) => fs.existsSync(candidate));
  const window = new BrowserWindow({
    title: '应象',
    width: 1440,
    height: 920,
    minWidth: 1024,
    minHeight: 700,
    show: false,
    autoHideMenuBar: true,
    frame: false,
    ...(windowIcon ? { icon: windowIcon } : {}),
    backgroundColor: '#0b0d10',
    webPreferences: {
      preload: path.join(app.getAppPath(), 'desktop-build', 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webviewTag: false,
    },
  });
  mainWindow = window;

  window.on('maximize', () => {
    if (!window.isDestroyed()) window.webContents.send('window:maximized-changed', true);
  });
  window.on('unmaximize', () => {
    if (!window.isDestroyed()) window.webContents.send('window:maximized-changed', false);
  });

  window.once('ready-to-show', () => {
    if (!window.isDestroyed() && !isSmokeTest) window.show();
  });

  if (isSmokeTest) {
    window.webContents.on('console-message', (event) => console.log('[renderer:' + event.level + ']', event.message));
    window.webContents.on('render-process-gone', (_event, details) => console.error('[renderer process gone]', JSON.stringify(details)));
    window.webContents.on('did-fail-load', (_event, code, description, url) => console.error('[renderer load failed]', code, description, url));
  }

  window.webContents.setWindowOpenHandler(({ url }) => {
    void openExternalUrl(url);
    return { action: 'deny' };
  });

  window.webContents.on('will-navigate', (event, url) => {
    if (!backendUrl || !url.startsWith(`${backendUrl}/`)) {
      event.preventDefault();
      void openExternalUrl(url);
    }
  });

  window.on('closed', () => {
    if (mainWindow === window) mainWindow = null;
  });

  await window.loadURL(`${backendUrl}/`);
  if (isSmokeTest) {
    let rendererState;
    let rendererReady = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      rendererState = await window.webContents.executeJavaScript("({ readyState: document.readyState, rootChildren: document.getElementById('root')?.childElementCount || 0, isDesktop: window.__IS_DESKTOP__ === true, updateBridge: typeof window.desktopWindow?.downloadAndInstallUpdate === 'function', url: location.href })");
      rendererReady = rendererState.readyState === 'complete' && rendererState.rootChildren > 0 && rendererState.isDesktop && rendererState.updateBridge;
      if (rendererReady) break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    console.log('[smoke renderer state]', JSON.stringify(rendererState));
    if (!rendererReady) throw new Error('Packaged renderer did not initialize correctly: ' + JSON.stringify(rendererState));
    if (process.env.AI_CANVAS_SMOKE_READY_FILE) fs.writeFileSync(process.env.AI_CANVAS_SMOKE_READY_FILE, 'ready', 'utf8');
  }
}

async function openExternalUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' || url.protocol === 'http:' || url.protocol === 'mailto:') {
      await shell.openExternal(value);
    }
  } catch (error) {
    console.warn('Blocked invalid external URL:', error);
  }
}
