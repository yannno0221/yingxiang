import readline from 'node:readline';
const input = readline.createInterface({ input: process.stdin });
const send = (message) => process.stdout.write(JSON.stringify(message) + '\n');
input.on('line', (line) => {
  const request = JSON.parse(line);
  if (request.method === 'initialize') {
    send({ jsonrpc: '2.0', id: request.id, result: { protocolVersion: 1, agentInfo: { name: 'fixture', version: '1' }, agentCapabilities: {}, authMethods: [{ id: 'iOA', name: 'Fixture login' }] } });
  } else if (request.method === 'authenticate') {
    if (process.argv.includes('--auth-fail')) send({ jsonrpc: '2.0', id: request.id, error: { code: -32000, message: 'Authentication required' } });
    else send({ jsonrpc: '2.0', id: request.id, result: {} });
  } else if (request.method === 'session/new') {
    send({ jsonrpc: '2.0', id: request.id, result: { sessionId: 'fixture-session' } });
  } else if (request.method === 'session/prompt') {
    send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: request.params.sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'ACP fixture response' } } } });
    send({ jsonrpc: '2.0', id: request.id, result: { stopReason: 'end_turn' } });
    input.close();
  }
});
