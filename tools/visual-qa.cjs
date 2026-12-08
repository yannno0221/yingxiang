/* 视觉验收探针：无头 Chrome + CDP，加载应用页面、执行交互脚本并截图。
   用法：node tools/visual-qa.cjs <url> <out.png> [probe.js|表达式]
   环境变量：QA_SIZE=1440x920  QA_CLIP=x,y,w,h（2x）  */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const CHROME_CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
];
const CHROME = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
const url = process.argv[2] || 'http://localhost:5173/';
const out = process.argv[3] || path.join(process.env.TEMP || '.', 'vqa.png');
const scriptArg = process.argv[4] || '';
const script = scriptArg.startsWith('@')
  ? fs.readFileSync(path.isAbsolute(scriptArg.slice(1)) ? scriptArg.slice(1) : path.join(__dirname, scriptArg.slice(1)), 'utf8')
  : scriptArg;
const PORT = 9400 + Math.floor(Math.random() * 300);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  if (!CHROME) {
    console.log(JSON.stringify({ error: 'no chrome/edge executable found' }, null, 2));
    return;
  }
  const profile = path.join(process.env.TEMP || '.', 'vqa-' + Date.now());
  const proc = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    '--remote-debugging-port=' + PORT, '--window-size=1440,920',
    '--user-data-dir=' + profile, 'about:blank',
  ], { stdio: 'ignore' });

  try {
    let list = null;
    for (let i = 0; i < 40; i++) {
      try { list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); if (list.length) break; } catch (_) { /* retry */ }
      await wait(250);
    }
    const target = (list || []).find((t) => t.type === 'page');
    if (!target) throw new Error('no debug target');

    const ws = new WebSocket(target.webSocketDebuggerUrl);
    const errors = [];
    let id = 0;
    const pending = new Map();
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
      if (m.method === 'Runtime.exceptionThrown') {
        const d = m.params.exceptionDetails;
        errors.push((d.exception && (d.exception.description || d.exception.value)) || d.text);
      }
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
        errors.push(m.params.args.map((a) => a.value || a.description || a.type).join(' '));
      }
    };
    await new Promise((r) => { ws.onopen = r; });
    const send = (method, params = {}) => new Promise((res) => {
      const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params }));
    });

    await send('Runtime.enable');
    await send('Page.enable');
    const [vw, vh] = (process.env.QA_SIZE || '1440x920').split('x').map(Number);
    await send('Emulation.setDeviceMetricsOverride', { width: vw, height: vh, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url });
    await wait(Number(process.env.QA_DELAY || 4200));

    if (script) {
      const r = await send('Runtime.evaluate', { expression: script, awaitPromise: true, returnByValue: true });
      if (r.result && r.result.exceptionDetails) {
        errors.push(r.result.exceptionDetails.text + ' ' + (r.result.exceptionDetails.exception && r.result.exceptionDetails.exception.description || ''));
      }
      if (r.result && r.result.result) console.log('EVAL:', JSON.stringify(r.result.result.value));
      await wait(Number(process.env.QA_AFTER || 900));
    }

    const clip = process.env.QA_CLIP
      ? (() => { const [x, y, width, height] = process.env.QA_CLIP.split(',').map(Number); return { x, y, width, height, scale: Number(process.env.QA_SCALE || 2) }; })()
      : undefined;
    const shot = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip } : {}) });
    fs.writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
    console.log(JSON.stringify({ shot: out, errors }, null, 2));
    ws.close();
  } catch (e) {
    console.log(JSON.stringify({ error: String(e), stack: e && e.stack }, null, 2));
  } finally {
    proc.kill();
    setTimeout(() => process.exit(0), 200);
  }
})();
