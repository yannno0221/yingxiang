import crypto from 'node:crypto';

const MAX_FRAME_BYTES = 64 * 1024;
const MAX_MESSAGE_BYTES = 48 * 1024;
const ROOM_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const USER_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;
const COLOR_PATTERN = /^#[0-9a-f]{6}$/i;
const CLOSE_POLICY = Buffer.from([0x03, 0xea]);

export function isValidRoomId(roomId) { return typeof roomId === 'string' && ROOM_PATTERN.test(roomId); }

function base64Url(value) { return Buffer.from(value).toString('base64url'); }
function sign(value, secret) { return crypto.createHmac('sha256', secret).update(value).digest('base64url'); }
function safeEqual(left, right) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function createCollabToken(roomId, expiresAt, secret) {
  if (!isValidRoomId(roomId)) throw new Error('Invalid collaboration room id');
  if (!secret || typeof secret !== 'string') throw new Error('Collaboration secret is not configured');
  const payload = base64Url(JSON.stringify({ roomId, expiresAt: Math.floor(expiresAt) }));
  return payload + '.' + sign(payload, secret);
}

export function verifyCollabToken(token, roomId, secret, now = Date.now()) {
  if (!isValidRoomId(roomId) || !secret || typeof token !== 'string') return false;
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra) return false;
  if (!safeEqual(signature, sign(payload, secret))) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return data.roomId === roomId && Number.isSafeInteger(data.expiresAt) && data.expiresAt > now;
  } catch { return false; }
}

function safeUser(input) {
  const user = input && typeof input === 'object' ? input : {};
  const id = typeof user.id === 'string' && USER_ID_PATTERN.test(user.id) ? user.id : 'user_' + crypto.randomBytes(6).toString('hex');
  const name = typeof user.name === 'string' ? user.name.trim().slice(0, 80) : '协作者';
  const color = typeof user.color === 'string' && COLOR_PATTERN.test(user.color) ? user.color : '#f59e0b';
  return { id, name: name || '协作者', color };
}

function sendHttpError(socket, status, message) {
  socket.end('HTTP/1.1 ' + status + '\r\nConnection: close\r\nContent-Type: application/json\r\n\r\n' + JSON.stringify({ error: message }));
}

function encodeFrame(opcode, payload) {
  const body = Buffer.isBuffer(payload) ? payload : Buffer.from(payload);
  if (body.length > MAX_FRAME_BYTES) throw new Error('WebSocket frame exceeds the size limit');
  let header;
  if (body.length < 126) {
    header = Buffer.from([0x80 | (opcode & 0x0f), body.length]);
  } else {
    header = Buffer.alloc(4);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 126;
    header.writeUInt16BE(body.length, 2);
  }
  return Buffer.concat([header, body]);
}

export class PublicCollabGateway {
  constructor({ secret, allowedOrigins = [], joinTimeoutMs = 10000 } = {}) {
    this.secret = secret || '';
    this.allowedOrigins = allowedOrigins.filter(Boolean);
    this.joinTimeoutMs = joinTimeoutMs;
    this.rooms = new Map();
    this.clients = new Map();
  }

  handleUpgrade(req, socket, head = Buffer.alloc(0)) {
    if (!this.secret) { sendHttpError(socket, 503, 'Collaboration is not enabled'); return; }
    if (req.method !== 'GET' || req.headers['sec-websocket-version'] !== '13') { sendHttpError(socket, 400, 'Unsupported WebSocket request'); return; }
    const requestUrl = new URL(req.url || '/', 'http://' + (req.headers.host || 'localhost'));
    const roomId = requestUrl.searchParams.get('roomId') || '';
    const token = requestUrl.searchParams.get('token') || '';
    if (!isValidRoomId(roomId) || !verifyCollabToken(token, roomId, this.secret)) { sendHttpError(socket, 403, 'Invalid collaboration room token'); return; }
    const origin = req.headers.origin;
    if (origin) {
      try {
        const parsedOrigin = new URL(origin);
        const allowed = this.allowedOrigins.length ? this.allowedOrigins.includes(origin) : parsedOrigin.host === req.headers.host;
        if (!allowed) { sendHttpError(socket, 403, 'Collaboration origin is not allowed'); return; }
      } catch { sendHttpError(socket, 403, 'Collaboration origin is invalid'); return; }
    }
    const key = req.headers['sec-websocket-key'];
    if (typeof key !== 'string') { sendHttpError(socket, 400, 'Missing WebSocket key'); return; }
    const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
    const client = { socket, roomId, user: null, joined: false, joinTimer: null };
    this.clients.set(socket, client);
    client.joinTimer = setTimeout(() => { if (!client.joined) this.closeClient(client, 1008, 'join required'); }, this.joinTimeoutMs);
    let buffer = Buffer.from(head || Buffer.alloc(0));
    const onData = (chunk) => { buffer = Buffer.concat([buffer, chunk]); if (buffer.length > MAX_FRAME_BYTES * 2) { this.closeClient(client, 1009, 'buffer too large'); return; } this.consumeFrames(client, buffer, (remaining) => { buffer = remaining; }); };
    socket.on('data', onData);
    socket.on('close', () => this.removeClient(client));
    socket.on('error', () => this.removeClient(client));
    if (buffer.length) onData(Buffer.alloc(0));
  }

  consumeFrames(client, buffer, replaceBuffer) {
    while (buffer.length >= 2) {
      const first = buffer[0];
      const second = buffer[1];
      const fin = Boolean(first & 0x80);
      const opcode = first & 0x0f;
      const masked = Boolean(second & 0x80);
      let length = second & 0x7f;
      let offset = 2;
      if (!fin || !masked || (opcode >= 0x8 && !fin)) { this.closeClient(client, 1002, 'invalid frame'); return; }
      if (length === 126) { if (buffer.length < 4) break; length = buffer.readUInt16BE(2); offset = 4; }
      else if (length === 127) { if (buffer.length < 10) break; const large = buffer.readBigUInt64BE(2); if (large > BigInt(MAX_FRAME_BYTES)) { this.closeClient(client, 1009, 'frame too large'); return; } length = Number(large); offset = 10; }
      if (length > MAX_FRAME_BYTES) { this.closeClient(client, 1009, 'frame too large'); return; }
      if (buffer.length < offset + 4 + length) break;
      const mask = buffer.subarray(offset, offset + 4); offset += 4;
      const payload = Buffer.from(buffer.subarray(offset, offset + length));
      for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
      buffer = buffer.subarray(offset + length);
      if (opcode === 0x8) { this.closeClient(client, 1000, 'closed'); return; }
      if (opcode === 0x9) { this.send(client, 0xA, payload); continue; }
      if (opcode === 0xA) continue;
      if (opcode !== 0x1 || payload.length > MAX_MESSAGE_BYTES) { this.closeClient(client, 1003, 'unsupported message'); return; }
      let message;
      try { message = JSON.parse(payload.toString('utf8')); } catch { this.closeClient(client, 1003, 'invalid JSON'); return; }
      this.handleMessage(client, message);
    }
    replaceBuffer(buffer);
  }

  handleMessage(client, message) {
    if (message?.type === 'join') {
      if (client.joined || message.roomId !== client.roomId) { this.closeClient(client, 1008, 'invalid room join'); return; }
      client.user = safeUser(message.user);
      client.joined = true;
      clearTimeout(client.joinTimer);
      if (!this.rooms.has(client.roomId)) this.rooms.set(client.roomId, new Set());
      this.rooms.get(client.roomId).add(client);
      this.broadcast(client.roomId, { type: 'user:joined', user: client.user, members: this.members(client.roomId) });
      return;
    }
    if (!client.joined) { this.closeClient(client, 1008, 'join required'); return; }
    if (message?.type === 'cursor:move') {
      const position = message.position;
      if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.y)) return;
      this.broadcast(client.roomId, { type: 'cursor:move', userId: client.user.id, user: client.user, position }, client);
      return;
    }
    if (message?.type === 'node:change' || message?.type === 'edge:change') {
      this.broadcast(client.roomId, { type: message.type, userId: client.user.id, payload: message.payload }, client);
    }
  }

  members(roomId) { return Array.from(this.rooms.get(roomId) || []).map((client) => client.user); }
  broadcast(roomId, message, excluded) {
    const payload = Buffer.from(JSON.stringify(message));
    for (const client of this.rooms.get(roomId) || []) if (client !== excluded) this.send(client, 0x1, payload);
  }
  send(client, opcode, payload) { if (client.socket.destroyed || !client.socket.writable) return; try { client.socket.write(encodeFrame(opcode, payload)); } catch { this.removeClient(client); } }
  closeClient(client, code, reason) { if (!client.socket.destroyed) { try { client.socket.write(encodeFrame(0x8, Buffer.concat([Buffer.from([code >> 8, code & 0xff]), Buffer.from(reason)]))); } catch {} client.socket.end(); } this.removeClient(client); }
  removeClient(client) { clearTimeout(client.joinTimer); this.clients.delete(client.socket); if (!client.joined) return; const room = this.rooms.get(client.roomId); if (!room) return; room.delete(client); if (room.size) this.broadcast(client.roomId, { type: 'user:left', userId: client.user.id, members: this.members(client.roomId) }); else this.rooms.delete(client.roomId); }
  activeRooms() { return this.rooms.size; }
}
