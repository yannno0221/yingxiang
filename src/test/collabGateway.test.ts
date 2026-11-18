import { describe, expect, it } from 'vitest';
import { createCollabToken, isValidRoomId, PublicCollabGateway, verifyCollabToken } from '../../server/collabGateway.js';

describe('Authenticated collaboration gateway', () => {
  it('creates room-bound expiring capability tokens', () => {
    const now = Date.now();
    const token = createCollabToken('project-123', now + 60_000, 'test-secret');
    expect(isValidRoomId('project-123')).toBe(true);
    expect(isValidRoomId('../private')).toBe(false);
    expect(verifyCollabToken(token, 'project-123', 'test-secret', now)).toBe(true);
    expect(verifyCollabToken(token, 'other-room', 'test-secret', now)).toBe(false);
    expect(verifyCollabToken(token, 'project-123', 'wrong-secret', now)).toBe(false);
    expect(verifyCollabToken(token, 'project-123', 'test-secret', now + 60_001)).toBe(false);
  });

  it('does not expose active rooms while collaboration is disabled', () => {
    const gateway = new PublicCollabGateway();
    expect(gateway.activeRooms()).toBe(0);
  });
});
