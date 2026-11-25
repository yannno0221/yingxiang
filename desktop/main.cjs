const path = require('node:path');
const fs = require('node:fs');
const { app, BrowserWindow, Menu, shell, dialog, ipcMain } = require('electron');
const { createBackendServer } = require('./backend.cjs');

const PRODUCT_NAME = 'AI Infinite Canvas';
const DESKTOP_PORT = Number(process.env.AI_CANVAS_DESKTOP_PORT || 17351);
const isSmokeTest = app.commandLine.hasSwitch('smoke-test');
let mainWindow = null;
let backendServer = null;
let backendUrl = null;
let isQuitting = false;

app.setName(PRODUCT_NAME);
app.setAppUserModelId('com.ai.infinitecanvas.desktop');

function getWindowFromEvent(event) {
  return BrowserWindow.fromWebContents(event.sender);
}

ipcMain.handle('desktop-window:set-theme', (event, themeMode) => {
  const window = getWindowFromEvent(event);
  if (!window || window.isDestroyed()) return false;
  const palette = {
    dark: { color: '#1a1d22', symbolColor: '#eff2f6' },
    light: { color: '#f1f3f6', symbolColor: '#313943' },
  }[themeMode];
  if (!palette) return false;
  window.setTitleBarOverlay({ ...palette, height: 38 });
  return true;
});
if (isSmokeTest && process.env.AI_CANVAS_SMOKE_USER_DATA) {
  app.setPath('userData', process.env.AI_CANVAS_SMOKE_USER_DATA);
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

  app.whenReady().then(async () => {
    try {
      const userDataDirectory = app.getPath('userData');
      backendServer = createBackendServer({
        staticDir: path.join(app.getAppPath(), 'dist'),
        databasePath: path.join(userDataDirectory, 'data', 'workspace.sqlite'),
        ...(isSmokeTest && process.env.AI_CANVAS_SMOKE_OUTPUT_DIR ? { outputDir: process.env.AI_CANVAS_SMOKE_OUTPUT_DIR } : {}),
      });
      backendUrl = await listenOnLoopback(backendServer, DESKTOP_PORT);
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
    if (backendServer?.listening) backendServer.close();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}

function listenOnLoopback(server, port) {
  return new Promise((resolve, reject) => {
    const onError = (error) => reject(error);
    server.once('error', onError);
    server.listen(port, '127.0.0.1', () => {
      server.off('error', onError);
      const address = server.address();
      if (!address || typeof address === 'string') {
        reject(new Error('无法取得本地工作台服务端口'));
        return;
      }
      resolve(`http://127.0.0.1:${address.port}`);
    });
  });
}

async function createMainWindow() {
  if (!backendUrl || isQuitting) return;

  Menu.setApplicationMenu(null);
  const window = new BrowserWindow({
    title: 'AI 无限画布桌面工作台',
    width: 1440,
    height: 920,
    minWidth: 1024,
    minHeight: 700,
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#1a1d22', symbolColor: '#eff2f6', height: 38 },
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#101216',
    webPreferences: {
      preload: path.join(app.getAppPath(), 'desktop-build', 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webviewTag: false,
    },
  });
  mainWindow = window;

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
      rendererState = await window.webContents.executeJavaScript("({ readyState: document.readyState, rootChildren: document.getElementById('root')?.childElementCount || 0, isDesktop: window.__IS_DESKTOP__ === true, hasWindowBridge: Boolean(window.desktopWindow), hasIdentityStrip: Boolean(document.querySelector('.app-brand-strip')), url: location.href })");
      rendererReady = rendererState.readyState === 'complete' && rendererState.rootChildren > 0 && rendererState.isDesktop && rendererState.hasWindowBridge && rendererState.hasIdentityStrip;
      if (rendererReady) break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    console.log('[smoke renderer state]', JSON.stringify(rendererState));
    if (!rendererReady) throw new Error('Packaged renderer did not initialize correctly: ' + JSON.stringify(rendererState));
    const lightTitleBarApplied = await window.webContents.executeJavaScript("window.desktopWindow.setTheme('light')");
    const darkTitleBarApplied = await window.webContents.executeJavaScript("window.desktopWindow.setTheme('dark')");
    const invalidTitleBarRejected = await window.webContents.executeJavaScript("window.desktopWindow.setTheme('auto')");
    if (lightTitleBarApplied !== true || darkTitleBarApplied !== true || invalidTitleBarRejected !== false) {
      throw new Error('Native title bar overlay theme bridge did not accept supported themes safely');
    }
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
