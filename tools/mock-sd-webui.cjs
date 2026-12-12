const http = require('node:http');

const MOCK_PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

function headers() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Private-Network': 'true',
  };
}

function respond(response, status, value) {
  response.writeHead(status, { ...headers(), 'Content-Type': 'application/json' });
  response.end(JSON.stringify(value));
}

function createMockSDWebUIServer({ host = '127.0.0.1', responseDelayMs = 40 } = {}) {
  const state = { optionsRequests: 0, txt2img: [], img2img: [] };
  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url || '/', `http://${host}`);
    if (request.method === 'OPTIONS') {
      response.writeHead(204, headers());
      response.end();
      return;
    }
    if (request.method === 'GET' && url.pathname === '/sdapi/v1/options') {
      state.optionsRequests += 1;
      respond(response, 200, { canvas_mock: true, sd_model_checkpoint: 'mock-no-model.safetensors' });
      return;
    }
    if (request.method === 'POST' && ['/sdapi/v1/txt2img', '/sdapi/v1/img2img'].includes(url.pathname)) {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      let payload;
      try {
        payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } catch {
        respond(response, 400, { error: 'Malformed request JSON' });
        return;
      }
      const mode = url.pathname.endsWith('/img2img') ? 'img2img' : 'txt2img';
      state[mode].push(payload);
      let finished = false;
      const timer = setTimeout(() => {
        if (finished || response.destroyed) return;
        finished = true;
        respond(response, 200, {
          canvas_mock: true,
          images: [MOCK_PNG_BASE64],
          parameters: payload,
          info: JSON.stringify({ mock: true, mode }),
        });
      }, responseDelayMs);
      response.on('close', () => {
        if (response.writableEnded) return;
        finished = true;
        clearTimeout(timer);
      });
      return;
    }
    respond(response, 404, { error: `Mock SD-WebUI route not found: ${request.method} ${url.pathname}` });
  });

  return {
    server,
    state,
    listen(port = 0) {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, () => {
          const address = server.address();
          if (!address || typeof address === 'string') return reject(new Error('Mock SD-WebUI did not bind a TCP port'));
          resolve(`http://${host}:${address.port}`);
        });
      });
    },
    close() {
      return new Promise((resolve, reject) => {
        if (!server.listening) return resolve();
        server.close((error) => error ? reject(error) : resolve());
      });
    },
  };
}

module.exports = { createMockSDWebUIServer };

if (require.main === module) {
  const port = Number(process.env.MOCK_SDWEBUI_PORT || process.argv[2] || 7860);
  const mock = createMockSDWebUIServer();
  mock.server.listen(port, '127.0.0.1', () => {
    const address = mock.server.address();
    console.log(`Mock SD-WebUI / Forge ready at http://127.0.0.1:${address.port}`);
    console.log('No model is loaded. Generation returns a 1x1 placeholder image.');
    console.log('Stop the mock service with Ctrl+C.');
  });
  process.once('SIGINT', () => void mock.close().then(() => process.exit(0)));
}
