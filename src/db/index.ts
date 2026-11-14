import Dexie, { Table } from 'dexie';
import { ProjectData, ChatSession, MCPServerConfig, AppSettings } from '../types';

export class WorkbenchDatabase extends Dexie {
  projects!: Table<ProjectData, string>;
  chatSessions!: Table<ChatSession, string>;
  mcpServers!: Table<MCPServerConfig, string>;
  settings!: Table<{ key: string; value: any }, string>;
  cachedImages!: Table<{ id: string; dataUrl: string; mimeType: string; createdAt: number }, string>;

  constructor() {
    super('AI_Infinite_Canvas_DB');
    this.version(1).stores({
      projects: 'id, name, updatedAt, createdAt',
      chatSessions: 'id, title, updatedAt',
      mcpServers: 'id, name, status',
      settings: 'key',
      cachedImages: 'id, createdAt',
    });
  }
}

export const db = new WorkbenchDatabase();
