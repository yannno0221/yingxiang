import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
export function isValidRoomId(roomId: string): boolean;
export function createCollabToken(roomId: string, expiresAt: number, secret: string): string;
export function verifyCollabToken(token: string, roomId: string, secret: string, now?: number): boolean;
export class PublicCollabGateway { constructor(options?: { secret?: string; allowedOrigins?: string[]; joinTimeoutMs?: number }); handleUpgrade(req: IncomingMessage, socket: Duplex, head?: Buffer): void; activeRooms(): number; }
