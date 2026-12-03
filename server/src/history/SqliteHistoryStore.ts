import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import type { IConnectionHistoryStore } from './IConnectionHistoryStore';
import {
  DB_COLUMNS,
  record_values,
  row_to_record,
  safe_table_name,
} from './record_mapper';
import type { IConnectionRecord } from './types';

interface ISqliteStatement {
  run(...params: unknown[]): { changes: number | bigint };
  all(...params: unknown[]): Record<string, unknown>[];
}

interface ISqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): ISqliteStatement;
  close(): void;
}

interface ISqliteModule {
  DatabaseSync: new (path: string) => ISqliteDatabase;
}

export const DEFAULT_SQLITE_FILE = 'connections.sqlite';

const runtime_require = createRequire(__filename);

function load_sqlite(): ISqliteModule | undefined {
  try {
    return runtime_require('node:sqlite') as ISqliteModule;
  } catch {
    return void 0;
  }
}

function create_table_sql(table: string): string {
  return `CREATE TABLE IF NOT EXISTS "${table}" (
    rid TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    name TEXT,
    players TEXT,
    is_admin INTEGER,
    token TEXT,
    token_kind TEXT,
    user_agent TEXT,
    address TEXT,
    port INTEGER,
    rtt REAL,
    connected_at INTEGER NOT NULL,
    disconnected_at INTEGER,
    duration_ms INTEGER,
    room TEXT,
    room_title TEXT,
    rooms TEXT,
    close_code INTEGER,
    close_reason TEXT,
    is_interrupted INTEGER
  )`;
}

function upsert_sql(table: string): string {
  const columns = DB_COLUMNS.join(', ');
  const placeholders = DB_COLUMNS.map(() => '?').join(', ');
  const updates = DB_COLUMNS
    .filter(v => v !== 'rid')
    .map(v => `${v} = excluded.${v}`)
    .join(', ');
  return `INSERT INTO "${table}" (${columns}) VALUES (${placeholders})
    ON CONFLICT(rid) DO UPDATE SET ${updates}`;
}

/**
 * SQLite 存储（Node 内置 `node:sqlite`，需要 Node 22.5+）。
 * 表结构做了列拆分，便于直接 SQL 查询；players / rooms 以 JSON 文本保存。
 */
export class SqliteHistoryStore implements IConnectionHistoryStore {
  readonly kind = 'sqlite';
  readonly path: string;
  readonly table: string;
  protected db?: ISqliteDatabase;
  protected upsert?: ISqliteStatement;

  constructor(path: string, table?: string) {
    this.path = resolve(path);
    this.table = safe_table_name(table);
  }

  async init(): Promise<void> {
    const sqlite = load_sqlite();
    if (!sqlite) throw new Error('当前 Node 不支持 node:sqlite（需要 22.5 及以上）');
    const dir = dirname(this.path);
    if (dir) mkdirSync(dir, { recursive: true });
    const db = new sqlite.DatabaseSync(this.path);
    try {
      db.exec('PRAGMA journal_mode = WAL');
      db.exec(create_table_sql(this.table));
      db.exec(`CREATE INDEX IF NOT EXISTS "${this.table}_time_idx" ON "${this.table}" (connected_at DESC)`);
      db.exec(`CREATE INDEX IF NOT EXISTS "${this.table}_token_idx" ON "${this.table}" (token)`);
      this.upsert = db.prepare(upsert_sql(this.table));
      this.db = db;
    } catch (error) {
      try { db.close(); } catch { /* ignore */ }
      throw error;
    }
    console.log(`[History] SQLite: ${this.path} (table: ${this.table})`);
  }

  async load(limit: number): Promise<IConnectionRecord[]> {
    const db = this.require_db();
    const max = Math.max(1, Math.floor(limit));
    const rows = db.prepare(`SELECT * FROM "${this.table}" ORDER BY connected_at DESC LIMIT ?`).all(max);
    rows.reverse();
    return rows.map(row_to_record);
  }

  async save(record: IConnectionRecord): Promise<void> {
    const stmt = this.upsert;
    if (!stmt) throw new Error('SQLite 存储尚未初始化');
    stmt.run(...record_values(record));
  }

  async replace_all(records: IConnectionRecord[]): Promise<void> {
    const db = this.require_db();
    const stmt = this.upsert;
    if (!stmt) throw new Error('SQLite 存储尚未初始化');
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(`DELETE FROM "${this.table}"`);
      for (const record of records) stmt.run(...record_values(record));
      db.exec('COMMIT');
    } catch (error) {
      try { db.exec('ROLLBACK'); } catch { /* ignore */ }
      throw error;
    }
  }

  async close(): Promise<void> {
    this.db?.close();
    this.db = void 0;
    this.upsert = void 0;
  }

  protected require_db(): ISqliteDatabase {
    if (!this.db) throw new Error('SQLite 存储尚未初始化');
    return this.db;
  }
}
