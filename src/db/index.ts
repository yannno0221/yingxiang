import Dexie, { Table } from 'dexie';
import { ProjectData, ChatSession, MCPServerConfig, AppSettings, WorkflowMacro } from '../types';

export class WorkbenchDatabase extends Dexie {
  projects!: Table<ProjectData, string>;
  chatSessions!: Table<ChatSession, string>;
  mcpServers!: Table<MCPServerConfig, string>;
  settings!: Table<{ key: string; value: any }, string>;
  cachedImages!: Table<{ id: string; dataUrl: string; mimeType: string; sourceUrl?: string; createdAt: number }, string>;
  workflowMacros!: Table<WorkflowMacro, string>;

  constructor() {
    super('AI_Infinite_Canvas_DB');
    this.version(1).stores({
      projects: 'id, name, updatedAt, createdAt',
      chatSessions: 'id, title, updatedAt',
      mcpServers: 'id, name, status',
      settings: 'key',
      cachedImages: 'id, createdAt',
    });
    this.version(2).stores({
      workflowMacros: 'id, name, category, createdAt',
    });
    this.version(3).stores({
      cachedImages: 'id, createdAt, sourceUrl, dataUrl',
    });
    // Image payloads can be megabytes; indexing the full Data URI duplicates
    // that payload in IndexedDB's index and slows cache writes/lookups.
    this.version(4).stores({
      cachedImages: 'id, createdAt, sourceUrl',
    });
  }
}

export const db = new WorkbenchDatabase();
