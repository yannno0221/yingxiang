import type { IncomingMessage, ServerResponse } from 'node:http';
export function isLocalRequest(req: IncomingMessage): boolean;
export function isSameOriginRequest(req: IncomingMessage): boolean;
export function resolvePathWithin(root: string, requestedPath: string): string | null;
export function getAllowedProxyHosts(configuredHosts?: string): string[];
export function matchesAllowedHost(host: string, allowlist: string[]): boolean;
export function proxyRequest(req: IncomingMessage, res: ServerResponse, targetUrl: string, options?: { allowLocalTargets?: boolean; allowedHosts?: string[]; timeoutMs?: number; requireSameOrigin?: boolean; rateLimit?: { max?: number; windowMs?: number } }): Promise<void>;
