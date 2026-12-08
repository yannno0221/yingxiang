/* 原型验收探针：启动无头 Chrome，收集控制台异常并截图，可执行一段交互脚本。 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const url = process.argv[2];
const out = process.argv[3] || path.join(__dirname, 'shot.png');
const scriptArg = process.argv[4] || '';
const script = scriptArg.startsWith('@') ? fs.readFileSync(path.join(__dirname, scriptArg.slice(1)), 'utf8') : scriptArg;
const PORT = 9333 + Math.floor(Math.random() * 200);
const wait = (ms) => new Promise(r => setTimeout(r, ms));

(async () => {
  const profile = path.join(process.env.TEMP || '.', 'yx-qa-' + Date.now());
  const proc = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    '--remote-debugging-port=' + PORT, '--window-size=1440,920',
    '--user-data-dir=' + profile, 'about:blank'
  ], { stdio: 'ignore' });

  try {
    let list = null;
    for (let i = 0; i < 40; i++) {
      try { list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); if (list.length) break; } catch (_) { }
      await wait(250);
    }
    const target = (list || []).find(t => t.type === 'page');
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
        errors.push(m.params.args.map(a => a.value || a.description || a.type).join(' '));
      }
    };
    await new Promise(r => { ws.onopen = r; });
    const send = (method, params = {}) => new Promise(res => {
      const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params }));
    });

    await send('Runtime.enable');
    await send('Page.enable');
    const [vw, vh] = (process.env.QA_SIZE || '1440x920').split('x').map(Number);
    await send('Emulation.setDeviceMetricsOverride', { width: vw, height: vh, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url });
    await wait(2800);

    if (script) {
      const r = await send('Runtime.evaluate', { expression: script, awaitPromise: true, returnByValue: true });
      console.log('RAW:', JSON.stringify(r).slice(0, 400));
      if (r.result && r.result.exceptionDetails) errors.push(r.result.exceptionDetails.text + ' ' + (r.result.exceptionDetails.exception?.description || ''));
      if (r.result && r.result.result) console.log('EVAL:', JSON.stringify(r.result.result.value));
      await wait(900);
    }

    const clip = process.env.QA_CLIP ? (() => { const [x, y, width, height] = process.env.QA_CLIP.split(',').map(Number); return { x, y, width, height, scale: 2 }; })() : undefined;
    const shot = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip } : {}) });
    fs.writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
    const probe = await send('Runtime.evaluate', { expression: 'JSON.stringify({nodes:document.querySelectorAll("#world .node").length, edges:document.querySelectorAll("#edges path").length, index:document.querySelectorAll("#ui-list .ui-item").length, modal:(document.querySelector(".modal.is-on")||{}).dataset?.modal||null})', returnByValue: true });
    console.log(JSON.stringify({ shot: out, probe: probe.result?.result?.value, errors }, null, 2));
    ws.close();
  } catch (e) {
    console.log(JSON.stringify({ error: String(e) }, null, 2));
  } finally {
    proc.kill();
    setTimeout(() => process.exit(0), 200);
  }
})();
