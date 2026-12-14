import Dexie, { Table } from 'dexie';
import { ProjectData, ProjectMetadata, ChatSession, MCPServerConfig, AppSettings, WorkflowMacro } from '../types';

export interface WebImageAssetRecord {
  id: string;
  sha256: string;
  originalBlob?: Blob;
  /** Desktop output-backed assets keep the original in the output directory. */
  originalUrl?: string;
  previewBlob?: Blob;
  mimeType: string;
  previewMimeType?: string;
  width?: number;
  height?: number;
  createdAt: number;
}

export class WorkbenchDatabase extends Dexie {
  projects!: Table<ProjectData, string>;
  projectCards!: Table<ProjectMetadata, string>;
  imageAssets!: Table<WebImageAssetRecord, string>;
  imageAssetRefs!: Table<{ id: string; assetId: string }, string>;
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
    // Keep the project hall metadata-only so large node graphs and Base64 images
    // are not materialized in renderer memory on every application launch.
    this.version(5).stores({
      projectCards: 'id, name, updatedAt, createdAt',
    });
    // Keep original image assets and compact canvas previews as binary Blobs, outside node graphs.
    this.version(6).stores({
      imageAssets: 'id, sha256, createdAt',
    });
    this.version(7).stores({
      imageAssetRefs: 'id, assetId',
    });
    this.version(8).stores({
      chatSessions: 'id, projectId, title, updatedAt',
    });
  }
}

export const db = new WorkbenchDatabase();
