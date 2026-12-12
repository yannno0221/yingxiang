const crypto = require('node:crypto');
const http = require('node:http');

const MOCK_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);
const WEBSOCKET_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Private-Network': 'true',
  };
}

function sendJson(response, status, value) {
  response.writeHead(status, { ...corsHeaders(), 'Content-Type': 'application/json' });
  response.end(JSON.stringify(value));
}

async function readBody(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks);
}

function websocketFrame(value) {
  const payload = Buffer.from(JSON.stringify(value));
  if (payload.length < 126) return Buffer.concat([Buffer.from([0x81, payload.length]), payload]);
  if (payload.length < 65536) {
    const header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(payload.length, 2);
    return Buffer.concat([header, payload]);
  }
  const header = Buffer.alloc(10);
  header[0] = 0x81;
  header[1] = 127;
  header.writeBigUInt64BE(BigInt(payload.length), 2);
  return Buffer.concat([header, payload]);
}

function createMockComfyUIServer({ host = '127.0.0.1', failUploadAt = 0 } = {}) {
  const sockets = new Set();
  const jobs = new Map();
  const state = { uploaded: [], uploadClientFilenames: [], workflows: [], interrupted: [], queuedForRemoval: [] };
  let sequence = 0;

  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url || '/', `http://${host}`);
    if (request.method === 'OPTIONS') {
      response.writeHead(204, corsHeaders());
      response.end();
      return;
    }
    if (request.method === 'GET' && url.pathname === '/system_stats') {
      sendJson(response, 200, { canvas_mock: true, system: { mock: true, device: 'CPU-only mock' } });
      return;
    }
    if (request.method === 'POST' && url.pathname === '/upload/image') {
      const multipart = (await readBody(request)).toString('latin1');
      const filename = multipart.match(/name="image"; filename="([^"]+)"/i)?.[1];
      state.uploadClientFilenames.push(filename || '');
      if (failUploadAt && state.uploadClientFilenames.length === failUploadAt) {
        sendJson(response, 500, { error: 'Mock upload failure' });
        return;
      }
      const name = `mock-reference-${++sequence}.png`;
      state.uploaded.push(name);
      sendJson(response, 200, { name, subfolder: '', type: 'input' });
      return;
    }
    if (request.method === 'POST' && url.pathname === '/prompt') {
      const body = await readBody(request);
      let requestData;
      try {
        requestData = JSON.parse(body.toString('utf8'));
      } catch {
        sendJson(response, 400, { error: 'Malformed prompt JSON' });
        return;
      }
      const workflow = requestData?.prompt;
      if (!workflow || typeof workflow !== 'object' || !Object.values(workflow).some((node) => node.class_type === 'SaveImage')) {
        sendJson(response, 400, { error: 'Expected a ComfyUI API workflow with a SaveImage node' });
        return;
      }
      state.workflows.push(workflow);
      const promptId = `mock-job-${++sequence}`;
      jobs.set(promptId, { outputs: { '9': { images: [{ filename: 'mock-generated.png', subfolder: '', type: 'output' }] } } });
      sendJson(response, 200, { prompt_id: promptId, number: state.workflows.length, node_errors: {} });
      setTimeout(() => {
        const messages = [
          { type: 'status', data: { status: { exec_info: { queue_remaining: 0 } } } },
          { type: 'executing', data: { prompt_id: promptId, node: '3' } },
          { type: 'progress', data: { value: 1, max: 2, prompt_id: promptId } },
          { type: 'progress', data: { value: 2, max: 2, prompt_id: promptId } },
          { type: 'executed', data: { prompt_id: promptId, node: '9', output: jobs.get(promptId).outputs['9'] } },
        ];
        for (const socket of sockets) {
          if (socket.destroyed) continue;
          for (const message of messages) socket.write(websocketFrame(message));
        }
      }, 80);
      return;
    }
    if (request.method === 'GET' && url.pathname.startsWith('/history/')) {
      const promptId = decodeURIComponent(url.pathname.slice('/history/'.length));
      sendJson(response, 200, jobs.has(promptId) ? { [promptId]: jobs.get(promptId) } : {});
      return;
    }
    if (request.method === 'GET' && url.pathname === '/view') {
      response.writeHead(200, { ...corsHeaders(), 'Content-Type': 'image/png', 'Content-Length': MOCK_PNG.length });
      response.end(MOCK_PNG);
      return;
    }
    if (request.method === 'POST' && url.pathname === '/interrupt') {
      const body = await readBody(request);
      try { state.interrupted.push(JSON.parse(body.toString('utf8')).prompt_id); } catch {}
      sendJson(response, 200, { interrupted: true });
      return;
    }
    if (request.method === 'POST' && url.pathname === '/queue') {
      const body = await readBody(request);
      try { state.queuedForRemoval.push(...(JSON.parse(body.toString('utf8')).delete || [])); } catch {}
      sendJson(response, 200, { deleted: true });
      return;
    }
    sendJson(response, 404, { error: `Mock ComfyUI route not found: ${request.method} ${url.pathname}` });
  });

  server.on('upgrade', (request, socket) => {
    const key = request.headers['sec-websocket-key'];
    if (!key || !request.url?.startsWith('/ws?')) {
      socket.destroy();
      return;
    }
    const accept = crypto.createHash('sha1').update(key + WEBSOCKET_GUID).digest('base64');
    socket.write([
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`,
      '',
      '',
    ].join('\r\n'));
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => sockets.delete(socket));
  });

  return {
    server,
    state,
    listen(port = 0) {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, () => {
          const address = server.address();
          if (!address || typeof address === 'string') return reject(new Error('Mock ComfyUI did not bind a TCP port'));
          resolve(`http://${host}:${address.port}`);
        });
      });
    },
    close() {
      for (const socket of sockets) socket.destroy();
      sockets.clear();
      return new Promise((resolve, reject) => {
        if (!server.listening) return resolve();
        server.close((error) => error ? reject(error) : resolve());
      });
    },
  };
}

module.exports = { createMockComfyUIServer };

if (require.main === module) {
  const port = Number(process.env.MOCK_COMFYUI_PORT || process.argv[2] || 8188);
  const mock = createMockComfyUIServer();
  mock.server.listen(port, '127.0.0.1', () => {
    const address = mock.server.address();
    console.log(`Mock ComfyUI ready at http://127.0.0.1:${address.port}`);
    console.log('No model is loaded. Generation returns a 1x1 placeholder and mock progress events.');
    console.log('Stop the mock service with Ctrl+C.');
  });
  process.once('SIGINT', () => void mock.close().then(() => process.exit(0)));
}
