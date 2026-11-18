import crypto from 'crypto';
import { IncomingMessage } from 'http';
import { Duplex } from 'stream';

export interface CollabUser {
  id: string;
  name: string;
  color: string;
}

export interface CollabClient {
  socket: Duplex;
  user: CollabUser;
  roomId: string;
  cursor?: { x: number; y: number };
}

const MAX_FRAME_BYTES = 64 * 1024;
const ROOM_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

export class CollabService {
  private static rooms: Map<string, Set<CollabClient>> = new Map();
  private static clientMap: Map<Duplex, CollabClient> = new Map();

  /**
   * Handle incoming HTTP Upgrade to WebSocket (RFC 6455)
   */
  static handleUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer) {
    const key = req.headers['sec-websocket-key'];
    if (!key) {
      socket.destroy();
      return;
    }

    // SHA-1(key + 258EAFA5-E914-47DA-95CA-C5AB0DC85B11) in Base64
    const acceptValue = crypto
      .createHash('sha1')
      .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
      .digest('base64');

    const headers = [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${acceptValue}`,
      '\r\n',
    ];

    socket.write(headers.join('\r\n'));

    const client: CollabClient = {
      socket,
      user: {
        id: `user_${Math.random().toString(36).substring(2, 8)}`,
        name: '协作者',
        color: ['#f59e0b', '#10b981', '#06b6d4', '#8b5cf6', '#ec4899'][Math.floor(Math.random() * 5)],
      },
      roomId: 'default',
    };

    this.clientMap.set(socket, client);

    // Buffer to handle incoming WS frames
    let buffer = Buffer.from(head || Buffer.alloc(0));

    socket.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      while (buffer.length >= 2) {
        const firstByte = buffer[0];
        const secondByte = buffer[1];

        const opcode = firstByte & 0x0f;
        const isMasked = Boolean(secondByte & 0x80);
        if (!isMasked) { this.removeClient(client); socket.destroy(); return; }
        let payloadLength = secondByte & 0x7f;

        let offset = 2;
        if (payloadLength === 126) {
          if (buffer.length < 4) break;
          payloadLength = buffer.readUInt16BE(2);
          offset = 4;
          if (payloadLength > MAX_FRAME_BYTES) { this.removeClient(client); socket.destroy(); return; }
        } else if (payloadLength === 127) {
          if (buffer.length < 10) break;
          const largeLength = buffer.readBigUInt64BE(2);
          if (largeLength > BigInt(MAX_FRAME_BYTES)) { this.removeClient(client); socket.destroy(); return; }
          payloadLength = Number(largeLength);
          offset = 10;
        }

        let maskingKey: Buffer | null = null;
        if (isMasked) {
          if (buffer.length < offset + 4) break;
          maskingKey = buffer.subarray(offset, offset + 4);
          offset += 4;
        }

        if (buffer.length < offset + payloadLength) break;

        const payload = buffer.subarray(offset, offset + payloadLength);
        buffer = buffer.subarray(offset + payloadLength);

        if (maskingKey) {
          for (let i = 0; i < payload.length; i++) {
            payload[i] ^= maskingKey[i % 4];
          }
        }

        // Close frame
        if (opcode === 0x08) {
          this.removeClient(client);
          socket.end();
          return;
        }

        // Ping frame -> Pong
        if (opcode === 0x09) {
          this.sendFrame(socket, 0x0a, payload);
          continue;
        }

        // Text frame
        if (opcode === 0x01) {
          try {
            const text = payload.toString('utf8');
            const data = JSON.parse(text);
            this.handleMessage(client, data);
          } catch {
            // ignore non-json
          }
        }
      }
    });

    socket.on('close', () => {
      this.removeClient(client);
    });

    socket.on('error', () => {
      this.removeClient(client);
    });
    if (head && head.length > 0) socket.emit('data', Buffer.alloc(0));
  }

  /**
   * Process parsed WebSocket JSON messages
   */
  private static handleMessage(client: CollabClient, msg: any) {
    if (msg.type === 'join') {
      if (typeof msg.roomId !== 'string' || !ROOM_ID_PATTERN.test(msg.roomId)) {
        this.removeClient(client);
        client.socket.destroy();
        return;
      }
      // Leave old room
      this.leaveRoom(client);

      client.roomId = msg.roomId || 'default';
      if (msg.user) {
        client.user = { ...client.user, ...msg.user };
      }

      if (!this.rooms.has(client.roomId)) {
        this.rooms.set(client.roomId, new Set());
      }
      this.rooms.get(client.roomId)!.add(client);

      // Broadcast user joined
      this.broadcast(client.roomId, {
        type: 'user:joined',
        user: client.user,
        members: this.getRoomMembers(client.roomId),
      });
      return;
    }

    if (msg.type === 'cursor:move') {
      client.cursor = msg.position;
      this.broadcast(client.roomId, {
        type: 'cursor:move',
        userId: client.user.id,
        user: client.user,
        position: msg.position,
      }, client);
      return;
    }

    if (msg.type === 'node:change' || msg.type === 'edge:change') {
      this.broadcast(client.roomId, {
        type: msg.type,
        userId: client.user.id,
        payload: msg.payload,
      }, client);
      return;
    }
  }

  /**
   * Broadcast payload to all clients in a room
   */
  static broadcast(roomId: string, message: any, excludeClient?: CollabClient) {
    const clients = this.rooms.get(roomId);
    if (!clients) return;

    const json = JSON.stringify(message);
    const data = Buffer.from(json, 'utf8');

    for (const client of clients) {
      if (client === excludeClient) continue;
      this.sendFrame(client.socket, 0x01, data);
    }
  }

  /**
   * Pack and send an unmasked WebSocket frame to client
   */
  private static sendFrame(socket: Duplex, opcode: number, payload: Buffer) {
    if (socket.destroyed || !socket.writable) return;

    const length = payload.length;
    let header: Buffer;

    if (length < 126) {
      header = Buffer.alloc(2);
      header[0] = 0x80 | (opcode & 0x0f); // FIN + opcode
      header[1] = length; // Unmasked
    } else if (length <= 0xffff) {
      header = Buffer.alloc(4);
      header[0] = 0x80 | (opcode & 0x0f);
      header[1] = 126;
      header.writeUInt16BE(length, 2);
    } else {
      header = Buffer.alloc(10);
      header[0] = 0x80 | (opcode & 0x0f);
      header[1] = 127;
      header.writeBigUInt64BE(BigInt(length), 2);
    }

    try {
      socket.write(Buffer.concat([header, payload]));
    } catch {
      // socket write error
    }
  }

  private static leaveRoom(client: CollabClient) {
    if (this.rooms.has(client.roomId)) {
      const room = this.rooms.get(client.roomId)!;
      room.delete(client);
      if (room.size === 0) {
        this.rooms.delete(client.roomId);
      } else {
        this.broadcast(client.roomId, {
          type: 'user:left',
          userId: client.user.id,
          members: this.getRoomMembers(client.roomId),
        });
      }
    }
  }

  private static removeClient(client: CollabClient) {
    this.leaveRoom(client);
    this.clientMap.delete(client.socket);
  }

  static getRoomMembers(roomId: string): CollabUser[] {
    const clients = this.rooms.get(roomId);
    if (!clients) return [];
    return Array.from(clients).map((c) => c.user);
  }

  static getActiveRoomsCount(): number {
    return this.rooms.size;
  }
}
