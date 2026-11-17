/**
 * AI Infinite Canvas - Native Desktop Client Launcher
 * Launches the workbench in an isolated, border-styled native desktop application window.
 */
const fs = require('fs');
const path = require('path');
const { spawn, execSync } = require('child_process');
const http = require('http');

const PORT = 5173;
const APP_URL = `http://localhost:${PORT}/`;
const APP_TITLE = 'AI 无限画布桌面工作台';

// Candidates for system browser engines in app mode
const CANDIDATES = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  process.env.LOCALAPPDATA + '\\Microsoft\\Edge\\Application\\msedge.exe',
  process.env.LOCALAPPDATA + '\\Google\\Chrome\\Application\\chrome.exe',
];

function findBrowserBinary() {
  for (const p of CANDIDATES) {
    if (p && fs.existsSync(p)) {
      return p;
    }
  }
  return null;
}

function checkServerReady(url, maxRetries = 20) {
  return new Promise((resolve) => {
    let attempts = 0;
    const interval = setInterval(() => {
      attempts++;
      http
        .get(url, (res) => {
          if (res.statusCode >= 200 && res.statusCode < 400) {
            clearInterval(interval);
            resolve(true);
          }
        })
        .on('error', () => {
          if (attempts >= maxRetries) {
            clearInterval(interval);
            resolve(false);
          }
        });
    }, 500);
  });
}

async function main() {
  console.log('====================================================');
  console.log('  🎨 AI 无限画布桌面工作台 (Desktop Client Launcher) ');
  console.log('====================================================');

  const browserPath = findBrowserBinary();

  // 1. Check if dev server is running
  console.log(`[1/3] 检查前端与原生网关服务状态 (${APP_URL})...`);
  let isReady = await checkServerReady(APP_URL, 3);

  if (!isReady) {
    console.log('[1/3] 服务尚未启动，正在唤起后台 Node.js 原生网关与 Vite 引擎...');
    const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const serverProc = spawn(npmCmd, ['run', 'dev'], {
      cwd: path.resolve(__dirname, '..'),
      stdio: 'inherit',
      shell: true,
      detached: false,
    });

    serverProc.on('error', (err) => {
      console.error('启动服务失败:', err);
    });

    isReady = await checkServerReady(APP_URL, 30);
  }

  if (!isReady) {
    console.error('❌ 服务连接超时，请确认端口 5173 未被占用后重试。');
    process.exit(1);
  }

  console.log('[2/3] 本地服务与 SQLite / 物理落盘网关已就绪！');

  // 2. Launch in native App mode
  console.log('[3/3] 启动独立桌面客户端窗口...');

  if (browserPath) {
    console.log(`-> 载入原生桌面窗口引擎: ${browserPath}`);
    const clientProc = spawn(
      browserPath,
      [
        `--app=${APP_URL}`,
        '--window-size=1440,920',
        '--start-maximized',
        '--disable-extensions',
        '--disable-component-update',
        '--enable-features=OverlayScrollbar',
      ],
      {
        detached: true,
        stdio: 'ignore',
      }
    );
    clientProc.unref();
    console.log(`✨ 独立客户端已成功拉起！尽享空间化 AI 创作。`);
  } else {
    // Fallback: system open
    console.log('未检测到专用独立渲染内核，正在通过系统默认浏览器唤起...');
    const startCmd = process.platform === 'win32' ? `start "" "${APP_URL}"` : `open "${APP_URL}"`;
    execSync(startCmd);
  }
}

main().catch(console.error);
