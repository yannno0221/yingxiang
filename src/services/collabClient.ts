/**
 * Real-time Canvas Collaboration Client
 * Connects to local native WebSocket server for multi-client & multi-window canvas sync.
 */

export interface RemoteCollaborator {
  id: string;
  name: string;
  color: string;
  cursor?: { x: number; y: number };
}

type CollabListener = (event: {
  type: string;
  collaborators: RemoteCollaborator[];
  payload?: any;
}) => void;

export class CollabClient {
  private static socket: WebSocket | null = null;
  private static listeners: Set<CollabListener> = new Set();
  private static collaborators: Map<string, RemoteCollaborator> = new Map();
  private static activeRoomId: string = 'default';
  private static isConnected: boolean = false;
  private static currentUser: RemoteCollaborator = {
    id: `user_${Math.random().toString(36).substring(2, 7)}`,
    name: '创作者',
    color: '#f59e0b',
  };

  /**
   * Initialize or switch room
   */
  static connect(roomId = 'default', user?: Partial<RemoteCollaborator>, accessToken?: string) {
    if (user) {
      this.currentUser = { ...this.currentUser, ...user };
    }
    this.activeRoomId = roomId;

    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.send({ type: 'join', roomId: this.activeRoomId, user: this.currentUser });
      return;
    }

    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const host = window.location.host || 'localhost:5173';
      const configuredToken = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env?.VITE_COLLAB_TOKEN;
      const query = new URLSearchParams({ roomId });
      const token = accessToken || configuredToken;
      if (token) query.set('token', token);
      const wsUrl = `${protocol}//${host}/api/collab/ws?${query.toString()}`;

      const ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        this.isConnected = true;
        this.send({ type: 'join', roomId: this.activeRoomId, user: this.currentUser });
        this.notify({ type: 'connected', collaborators: this.getCollaborators() });
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          this.handleMessage(msg);
        } catch {
          // ignore
        }
      };

      ws.onclose = () => {
        this.isConnected = false;
        this.collaborators.clear();
        this.notify({ type: 'disconnected', collaborators: [] });
      };

      ws.onerror = () => {
        this.isConnected = false;
      };

      this.socket = ws;
    } catch {
      // In offline / non-supported environment, ignore gracefully
      this.isConnected = false;
    }
  }

  private static handleMessage(msg: any) {
    if (msg.type === 'user:joined') {
      if (Array.isArray(msg.members)) {
        this.collaborators.clear();
        for (const m of msg.members) {
          if (m.id !== this.currentUser.id) {
            this.collaborators.set(m.id, m);
          }
        }
      }
      this.notify({ type: 'user:joined', collaborators: this.getCollaborators(), payload: msg.user });
      return;
    }

    if (msg.type === 'user:left') {
      this.collaborators.delete(msg.userId);
      this.notify({ type: 'user:left', collaborators: this.getCollaborators(), payload: msg.userId });
      return;
    }

    if (msg.type === 'cursor:move') {
      const existing = this.collaborators.get(msg.userId);
      if (existing) {
        existing.cursor = msg.position;
      } else if (msg.user) {
        this.collaborators.set(msg.userId, { ...msg.user, cursor: msg.position });
      }
      this.notify({ type: 'cursor:move', collaborators: this.getCollaborators(), payload: msg });
      return;
    }

    if (msg.type === 'node:change' || msg.type === 'edge:change') {
      this.notify({ type: msg.type, collaborators: this.getCollaborators(), payload: msg.payload });
    }
  }

  /**
   * Broadcast local mouse position on canvas
   */
  static sendCursor(position: { x: number; y: number }) {
    if (!this.isConnected) return;
    this.send({ type: 'cursor:move', position });
  }

  /**
   * Broadcast node or edge state changes
   */
  static broadcastChange(type: 'node:change' | 'edge:change', payload: any) {
    if (!this.isConnected) return;
    this.send({ type, payload });
  }

  private static send(data: any) {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(data));
    }
  }

  static subscribe(listener: CollabListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private static notify(event: { type: string; collaborators: RemoteCollaborator[]; payload?: any }) {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // ignore
      }
    }
  }

  static getCollaborators(): RemoteCollaborator[] {
    return Array.from(this.collaborators.values());
  }

  static getOnlineCount(): number {
    return this.collaborators.size + 1; // including self
  }

  static isOnline(): boolean {
    return this.isConnected;
  }
}
