import fs from 'fs';
import path from 'path';

export interface SqliteProjectRecord {
  id: string;
  title: string;
  description?: string;
  viewport?: string;
  createdAt: number;
  updatedAt: number;
}

export interface SqliteNodeRecord {
  id: string;
  projectId: string;
  type: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  data: string;
  updatedAt: number;
}

export interface SqliteEdgeRecord {
  id: string;
  projectId: string;
  source: string;
  target: string;
  type?: string;
  animated?: number;
  data?: string;
}

export interface DatabaseStats {
  engine: 'node:sqlite' | 'file-json';
  filePath: string;
  fileSizeBytes: number;
  projectsCount: number;
  nodesCount: number;
  edgesCount: number;
  sessionsCount: number;
}

export class SqliteService {
  private static dbInstance: any = null;
  private static dbPath: string = path.resolve(process.cwd(), 'data', 'workspace.sqlite');
  private static isInitialized = false;

  /**
   * Get database physical file path
   */
  static getDatabasePath(): string {
    return this.dbPath;
  }

  /**
   * Set custom database path
   */
  static setDatabasePath(customPath: string) {
    this.close();
    this.dbPath = path.resolve(customPath);
    this.dbInstance = null;
    this.isInitialized = false;
  }

  /**
   * Safely close database connection
   */
  static close() {
    if (this.dbInstance) {
      try {
        if (typeof this.dbInstance.close === 'function') {
          this.dbInstance.close();
        }
      } catch {
        // ignore
      }
      this.dbInstance = null;
      this.isInitialized = false;
    }
  }

  /**
   * Initialize tables in SQLite database
   */
  static initDatabase() {
    if (this.isInitialized && this.dbInstance) return;

    const dataDir = path.dirname(this.dbPath);
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    try {
      // Attempt Node 22 native SQLite
      const sqliteModule = (process as any).getBuiltinModule?.('node:sqlite');
      if (sqliteModule && sqliteModule.DatabaseSync) {
        this.dbInstance = new sqliteModule.DatabaseSync(this.dbPath);
        this.createTablesSqlite();
        this.isInitialized = true;
        return;
      }
    } catch {
      // Fallback to robust file-based storage if node:sqlite is disabled or blocked
    }

    this.isInitialized = true;
  }

  private static createTablesSqlite() {
    if (!this.dbInstance) return;

    this.dbInstance.exec(`
      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT,
        viewport TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS nodes (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        type TEXT NOT NULL,
        x REAL NOT NULL,
        y REAL NOT NULL,
        width REAL,
        height REAL,
        data_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS edges (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        source TEXT NOT NULL,
        target TEXT NOT NULL,
        type TEXT,
        animated INTEGER DEFAULT 1,
        data_json TEXT
      );

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS chat_sessions (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        messages_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS project_snapshots (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        snapshot_json TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
    `);
  }

  /**
   * Sync complete project with nodes and edges
   */
  static syncProject(payload: {
    project: { id: string; title: string; description?: string; viewport?: any; createdAt?: number; updatedAt?: number };
    nodes: any[];
    edges: any[];
  }): { success: boolean; message: string } {
    if (!payload?.project || !/^[a-zA-Z0-9_-]{1,128}$/.test(payload.project.id || '') ||
        !Array.isArray(payload.nodes) || !Array.isArray(payload.edges)) {
      return { success: false, message: 'Invalid project snapshot payload' };
    }
    this.initDatabase();

    const { project, nodes, edges } = payload;
    const now = Date.now();
    const createdAt = project.createdAt || now;
    const updatedAt = project.updatedAt || now;
    const viewportStr = project.viewport ? JSON.stringify(project.viewport) : null;

    if (this.dbInstance) {
      let transactionStarted = false;
      try {
        this.dbInstance.exec('BEGIN IMMEDIATE');
        transactionStarted = true;

        // Upsert project
        const stmtProj = this.dbInstance.prepare(`
          INSERT INTO projects (id, title, description, viewport, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            title = excluded.title,
            description = excluded.description,
            viewport = excluded.viewport,
            updated_at = excluded.updated_at
        `);
        stmtProj.run(project.id, project.title, project.description || '', viewportStr, createdAt, updatedAt);

        // Delete previous nodes & edges for this project to ensure clean sync
        const stmtDelNodes = this.dbInstance.prepare(`DELETE FROM nodes WHERE project_id = ?`);
        stmtDelNodes.run(project.id);

        const stmtDelEdges = this.dbInstance.prepare(`DELETE FROM edges WHERE project_id = ?`);
        stmtDelEdges.run(project.id);

        // Insert nodes
        if (nodes && nodes.length > 0) {
          const stmtNode = this.dbInstance.prepare(`
            INSERT INTO nodes (id, project_id, type, x, y, width, height, data_json, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `);
          for (const node of nodes) {
            stmtNode.run(
              node.id,
              project.id,
              node.type || 'imageNode',
              node.position?.x ?? 0,
              node.position?.y ?? 0,
              node.measured?.width ?? node.width ?? 0,
              node.measured?.height ?? node.height ?? 0,
              JSON.stringify(node.data || {}),
              now
            );
          }
        }

        // Insert edges
        if (edges && edges.length > 0) {
          const stmtEdge = this.dbInstance.prepare(`
            INSERT INTO edges (id, project_id, source, target, type, animated, data_json)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `);
          for (const edge of edges) {
            stmtEdge.run(
              edge.id,
              project.id,
              edge.source,
              edge.target,
              edge.type || 'smoothstep',
              edge.animated ? 1 : 0,
              JSON.stringify(edge.data || {})
            );
          }
        }

        this.dbInstance.exec('COMMIT');
        transactionStarted = false;
        return { success: true, message: `已成功同步至本地 SQLite 数据库: ${project.id}` };
      } catch (err: any) {
        if (transactionStarted) { try { this.dbInstance.exec('ROLLBACK'); } catch {} }
        console.error('[SqliteService] Sync Error:', err);
        return { success: false, message: `SQLite 同步失败: ${err.message}` };
      }
    }

    // File backup fallback
    try {
      const backupFile = path.resolve(path.dirname(this.dbPath), `project_${project.id}.json`);
      fs.writeFileSync(backupFile, JSON.stringify(payload, null, 2), 'utf8');
      return { success: true, message: `已保存至本地镜像文件: ${backupFile}` };
    } catch (e: any) {
      return { success: false, message: e.message };
    }
  }

  static updateProjectViewport(
    projectId: string,
    viewport: { x: number; y: number; zoom: number },
    updatedAt = Date.now(),
  ): { success: boolean; message: string } {
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(projectId || '') ||
        !viewport || !Number.isFinite(viewport.x) || !Number.isFinite(viewport.y) || !Number.isFinite(viewport.zoom)) {
      return { success: false, message: 'Invalid project viewport' };
    }
    this.initDatabase();
    const viewportJson = JSON.stringify({ x: viewport.x, y: viewport.y, zoom: viewport.zoom });
    if (this.dbInstance) {
      try {
        const result = this.dbInstance.prepare('UPDATE projects SET viewport = ?, updated_at = ? WHERE id = ?')
          .run(viewportJson, updatedAt, projectId);
        return result.changes > 0
          ? { success: true, message: 'Project viewport updated' }
          : { success: false, message: 'Project not found' };
      } catch (error: any) {
        return { success: false, message: error?.message || 'Project viewport update failed' };
      }
    }

    try {
      const backupFile = path.resolve(path.dirname(this.dbPath), `project_${projectId}.json`);
      if (!fs.existsSync(backupFile)) return { success: false, message: 'Project not found' };
      const payload = JSON.parse(fs.readFileSync(backupFile, 'utf8'));
      if (!payload?.project || payload.project.id !== projectId) return { success: false, message: 'Project not found' };
      payload.project.viewport = { x: viewport.x, y: viewport.y, zoom: viewport.zoom };
      payload.project.updatedAt = updatedAt;
      fs.writeFileSync(backupFile, JSON.stringify(payload, null, 2), 'utf8');
      return { success: true, message: 'Project viewport updated' };
    } catch (error: any) {
      return { success: false, message: error?.message || 'Project viewport update failed' };
    }
  }

  /** Delete a project snapshot while retaining generated files and other projects. */
  static deleteProject(projectId: string): { success: boolean; message: string } {
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(projectId || '')) return { success: false, message: 'Invalid project ID' };
    this.initDatabase();
    if (this.dbInstance) {
      try {
        this.dbInstance.exec('BEGIN IMMEDIATE');
        this.dbInstance.prepare('DELETE FROM edges WHERE project_id = ?').run(projectId);
        this.dbInstance.prepare('DELETE FROM nodes WHERE project_id = ?').run(projectId);
        this.dbInstance.prepare('DELETE FROM project_snapshots WHERE project_id = ?').run(projectId);
        const result = this.dbInstance.prepare('DELETE FROM projects WHERE id = ?').run(projectId);
        this.dbInstance.exec('COMMIT');
        return { success: true, message: result.changes ? 'Project removed from SQLite' : 'Project was already absent from SQLite' };
      } catch (error) {
        try { this.dbInstance.exec('ROLLBACK'); } catch {}
        return { success: false, message: error instanceof Error ? error.message : String(error) };
      }
    }
    const backupFile = path.resolve(path.dirname(this.dbPath), 'project_' + projectId + '.json');
    try {
      if (fs.existsSync(backupFile)) fs.unlinkSync(backupFile);
      return { success: true, message: 'Project file snapshot removed' };
    } catch (error) {
      return { success: false, message: error instanceof Error ? error.message : String(error) };
    }
  }
  /**
   * Get project with nodes and edges from SQLite
   */
  static getProject(projectId: string): {
    project: any;
    nodes: any[];
    edges: any[];
  } | null {
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(projectId)) return null;
    this.initDatabase();

    if (this.dbInstance) {
      try {
        const stmtProj = this.dbInstance.prepare(`SELECT * FROM projects WHERE id = ?`);
        const proj = stmtProj.get(projectId);
        if (!proj) return null;

        const stmtNodes = this.dbInstance.prepare(`SELECT * FROM nodes WHERE project_id = ?`);
        const nodesRows = stmtNodes.all(projectId);

        const stmtEdges = this.dbInstance.prepare(`SELECT * FROM edges WHERE project_id = ?`);
        const edgesRows = stmtEdges.all(projectId);

        const nodes = nodesRows.map((r: any) => ({
          id: r.id,
          type: r.type,
          position: { x: r.x, y: r.y },
          width: r.width,
          height: r.height,
          data: JSON.parse(r.data_json || '{}'),
        }));

        const edges = edgesRows.map((r: any) => ({
          id: r.id,
          source: r.source,
          target: r.target,
          type: r.type,
          animated: Boolean(r.animated),
          data: JSON.parse(r.data_json || '{}'),
        }));

        return {
          project: {
            id: proj.id,
            title: proj.title,
            description: proj.description,
            viewport: proj.viewport ? JSON.parse(proj.viewport) : { x: 0, y: 0, zoom: 1 },
            createdAt: proj.created_at,
            updatedAt: proj.updated_at,
          },
          nodes,
          edges,
        };
      } catch (err) {
        console.error('[SqliteService] getProject Error:', err);
        return null;
      }
    }

    const backupFile = path.resolve(path.dirname(this.dbPath), `project_${projectId}.json`);
    if (fs.existsSync(backupFile)) {
      try {
        return JSON.parse(fs.readFileSync(backupFile, 'utf8'));
      } catch {
        return null;
      }
    }

    return null;
  }

  /**
   * List all projects overview from SQLite
   */
  static listProjects(): any[] {
    this.initDatabase();
    if (this.dbInstance) {
      try {
        const stmt = this.dbInstance.prepare(`
          SELECT p.*, COUNT(n.id) as node_count
          FROM projects p
          LEFT JOIN nodes n ON p.id = n.project_id
          GROUP BY p.id
          ORDER BY p.updated_at DESC
        `);
        return stmt.all();
      } catch {
        return [];
      }
    }
    const dataDir = path.dirname(this.dbPath);
    try {
      return fs.readdirSync(dataDir).filter((name) => /^project_.*\.json$/.test(name)).map((name) => {
        const record = JSON.parse(fs.readFileSync(path.join(dataDir, name), 'utf8'));
        return { id: record.project.id, title: record.project.title, updated_at: record.project.updatedAt || 0, node_count: record.nodes?.length || 0 };
      }).sort((a, b) => b.updated_at - a.updated_at);
    } catch { return []; }
  }

  /**
   * Create a physical snapshot backup file
   */
  static createBackup(): { success: boolean; backupPath: string; size: number } {
    this.initDatabase();
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupDir = path.resolve(path.dirname(this.dbPath), 'backups');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }

    if (this.dbInstance && fs.existsSync(this.dbPath)) {
      const backupPath = path.join(backupDir, 'workspace_backup_' + timestamp + '.sqlite');
      fs.copyFileSync(this.dbPath, backupPath);
      const stat = fs.statSync(backupPath);
      return { success: true, backupPath, size: stat.size };
    }

    const dataDir = path.dirname(this.dbPath);
    const jsonFiles = fs.readdirSync(dataDir).filter((name) => /^project_.*\.json$/.test(name));
    if (jsonFiles.length) {
      const backupPath = path.join(backupDir, 'workspace_backup_' + timestamp + '.json');
      const projects = jsonFiles.map((name) => JSON.parse(fs.readFileSync(path.join(dataDir, name), 'utf8')));
      fs.writeFileSync(backupPath, JSON.stringify({ engine: 'file-json', projects }, null, 2), 'utf8');
      return { success: true, backupPath, size: fs.statSync(backupPath).size };
    }
    return { success: false, backupPath: '', size: 0 };
  }

  /**
   * Get database statistics
   */
  static getStats(): DatabaseStats {
    this.initDatabase();
    let fileSizeBytes = 0;
    if (fs.existsSync(this.dbPath)) {
      fileSizeBytes = fs.statSync(this.dbPath).size;
    }

    let projectsCount = 0;
    let nodesCount = 0;
    let edgesCount = 0;
    let sessionsCount = 0;

    if (this.dbInstance) {
      try {
        projectsCount = this.dbInstance.prepare(`SELECT count(*) as c FROM projects`).get().c;
        nodesCount = this.dbInstance.prepare(`SELECT count(*) as c FROM nodes`).get().c;
        edgesCount = this.dbInstance.prepare(`SELECT count(*) as c FROM edges`).get().c;
        sessionsCount = this.dbInstance.prepare(`SELECT count(*) as c FROM chat_sessions`).get().c;
      } catch {
        // ignore
      }
    }

    if (!this.dbInstance) {
      const dataDir = path.dirname(this.dbPath);
      try {
        for (const name of fs.readdirSync(dataDir).filter((item) => /^project_.*\.json$/.test(item))) {
          const record = JSON.parse(fs.readFileSync(path.join(dataDir, name), 'utf8'));
          projectsCount += 1;
          nodesCount += Array.isArray(record.nodes) ? record.nodes.length : 0;
          edgesCount += Array.isArray(record.edges) ? record.edges.length : 0;
          fileSizeBytes += fs.statSync(path.join(dataDir, name)).size;
        }
      } catch {}
    }

    return {
      engine: this.dbInstance ? 'node:sqlite' : 'file-json',
      filePath: this.dbPath,
      fileSizeBytes,
      projectsCount,
      nodesCount,
      edgesCount,
      sessionsCount,
    };
  }
}
