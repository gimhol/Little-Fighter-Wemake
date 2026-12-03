import { createRequire } from 'node:module';
import type * as mysql_types from 'mysql2/promise';
import type { IConnectionHistoryStore } from './IConnectionHistoryStore';
import {
  DB_COLUMNS,
  record_values,
  row_to_record,
  safe_table_name,
} from './record_mapper';
import type { IConnectionRecord } from './types';

type MysqlModule = typeof mysql_types;
type MysqlModuleCompat = MysqlModule & { default?: MysqlModule };

const runtime_require = createRequire(__filename);

let cached_mysql: MysqlModule | undefined;

/**
 * 加载 mysql2：优先用运行目录里的 node_modules，其次用随发布包分发的
 * `mysql2.bundle.cjs`（由 scripts/build-mysql-driver.mjs 生成）。
 */
function load_mysql(): MysqlModule {
  if (cached_mysql) return cached_mysql;
  const candidates = ['mysql2/promise', './mysql2.bundle.cjs'];
  const errors: string[] = [];
  for (const id of candidates) {
    try {
      const loaded = runtime_require(id) as MysqlModuleCompat;
      // esbuild 打包 `export default` 后会多一层 default；原生 require 则直接是模块
      const mod = loaded.default ?? loaded;
      if (typeof mod.createPool !== 'function')
        throw new Error('模块缺少 createPool');
      cached_mysql = mod;
      return cached_mysql;
    } catch (error) {
      errors.push(`${id}: ${error instanceof Error ? error.message : error}`);
    }
  }
  throw new Error(`找不到 MySQL 驱动（${errors.join('; ')}）`);
}

export interface IMysqlHistoryOptions {
  url?: string;
  host?: string;
  port?: number;
  user?: string;
  password?: string;
  database?: string;
  table?: string;
  connection_limit?: number;
}

interface IMysqlConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
}

function parse_url(url: string): Partial<IMysqlConfig> {
  const parsed = new URL(url);
  if (parsed.protocol !== 'mysql:') throw new Error('MySQL 连接串必须以 mysql:// 开头');
  return {
    host: parsed.hostname || void 0,
    port: parsed.port ? Number(parsed.port) : void 0,
    user: decodeURIComponent(parsed.username) || void 0,
    password: decodeURIComponent(parsed.password) || void 0,
    database: decodeURIComponent(parsed.pathname.replace(/^\/+/, '')) || void 0,
  };
}

function create_table_sql(table: string): string {
  return `CREATE TABLE IF NOT EXISTS \`${table}\` (
    rid VARCHAR(64) NOT NULL,
    client_id VARCHAR(64) NOT NULL,
    name VARCHAR(255),
    players TEXT,
    is_admin TINYINT,
    token VARCHAR(255),
    token_kind VARCHAR(16),
    user_agent TEXT,
    address VARCHAR(128),
    port INT,
    rtt DOUBLE,
    connected_at BIGINT NOT NULL,
    disconnected_at BIGINT,
    duration_ms BIGINT,
    room VARCHAR(64),
    room_title VARCHAR(512),
    rooms LONGTEXT,
    close_code INT,
    close_reason VARCHAR(255),
    is_interrupted TINYINT,
    PRIMARY KEY (rid),
    INDEX idx_connected_at (connected_at),
    INDEX idx_token (token)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`;
}

function upsert_sql(table: string): string {
  const columns = DB_COLUMNS.join(', ');
  const placeholders = DB_COLUMNS.map(() => '?').join(', ');
  const updates = DB_COLUMNS
    .filter(v => v !== 'rid')
    .map(v => `${v} = VALUES(${v})`)
    .join(', ');
  return `INSERT INTO \`${table}\` (${columns}) VALUES (${placeholders})
    ON DUPLICATE KEY UPDATE ${updates}`;
}

/**
 * MySQL / MariaDB 存储。
 *
 * 表结构按列拆分（players / rooms 存 JSON 文本），并带 connected_at / token 索引，
 * 方便直接写 SQL 做审计或统计。连接失败时由工厂回退 JSONL。
 */
export class MysqlHistoryStore implements IConnectionHistoryStore {
  readonly kind = 'mysql';
  readonly table: string;
  readonly options: IMysqlHistoryOptions;
  protected pool?: mysql_types.Pool;

  constructor(options: IMysqlHistoryOptions = {}) {
    this.options = options;
    this.table = safe_table_name(options.table);
  }

  async init(): Promise<void> {
    const mysql = load_mysql();
    const config = this.resolve_config();
    const pool = mysql.createPool({
      ...config,
      waitForConnections: true,
      connectionLimit: Math.min(32, Math.max(1, Math.floor(this.options.connection_limit ?? 4))),
      enableKeepAlive: true,
      supportBigNumbers: true,
      bigNumberStrings: true,
    });
    try {
      await pool.query(create_table_sql(this.table));
    } catch (error) {
      try { await pool.end(); } catch { /* ignore */ }
      throw error;
    }
    this.pool = pool;
    console.log(`[History] MySQL: ${config.host}:${config.port}/${config.database} (table: ${this.table})`);
  }

  async load(limit: number): Promise<IConnectionRecord[]> {
    const pool = this.require_pool();
    const max = Math.max(1, Math.floor(limit));
    const [rows] = await pool.query(
      `SELECT * FROM \`${this.table}\` ORDER BY connected_at DESC LIMIT ${max}`,
    );
    return (rows as Record<string, unknown>[]).reverse().map(row_to_record);
  }

  async save(record: IConnectionRecord): Promise<void> {
    const pool = this.require_pool();
    await pool.execute(upsert_sql(this.table), record_values(record));
  }

  async replace_all(records: IConnectionRecord[]): Promise<void> {
    const pool = this.require_pool();
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      await conn.query(`DELETE FROM \`${this.table}\``);
      const columns = DB_COLUMNS.join(', ');
      const row_placeholders = `(${DB_COLUMNS.map(() => '?').join(', ')})`;
      const batch_size = 100;
      for (let i = 0; i < records.length; i += batch_size) {
        const chunk = records.slice(i, i + batch_size);
        const values_sql = chunk.map(() => row_placeholders).join(', ');
        const params = chunk.flatMap(record_values);
        await conn.query(
          `INSERT INTO \`${this.table}\` (${columns}) VALUES ${values_sql}`,
          params,
        );
      }
      await conn.commit();
    } catch (error) {
      try { await conn.rollback(); } catch { /* ignore */ }
      throw error;
    } finally {
      conn.release();
    }
  }

  async close(): Promise<void> {
    await this.pool?.end();
    this.pool = void 0;
  }

  protected resolve_config(): IMysqlConfig {
    const from_url = this.options.url?.trim() ? parse_url(this.options.url.trim()) : {};
    const config: IMysqlConfig = {
      host: from_url.host || this.options.host?.trim() || '127.0.0.1',
      port: from_url.port || this.options.port || 3306,
      user: from_url.user || this.options.user?.trim() || 'root',
      password: from_url.password ?? this.options.password ?? '',
      database: from_url.database || this.options.database?.trim() || '',
    };
    if (!config.database) throw new Error('MySQL 存储缺少 database');
    return config;
  }

  protected require_pool(): mysql_types.Pool {
    if (!this.pool) throw new Error('MySQL 存储尚未初始化');
    return this.pool;
  }
}
