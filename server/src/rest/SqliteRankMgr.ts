import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import {
  allowed_of,
  extra_fighter,
  extra_fighter2,
  extra_player,
  extra_player2,
  group_of,
  max_of,
  owner_key,
  submit_to_family,
  type IRankLookup,
  type IRankOptions,
  type IRankResult,
  type IRankScore,
  type IRankStore,
  type IRankSubmit,
} from './IRankStore';
import { normalize_timezone, window_start_of } from './period';

interface ISqliteStatement {
  run(...params: unknown[]): { changes: number | bigint };
  get(...params: unknown[]): Record<string, unknown> | undefined;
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

function load_sqlite(): ISqliteModule | undefined {
  try {
     
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- node:sqlite 是可选的原生模块，必须惰性加载
    return require('node:sqlite') as ISqliteModule;
  } catch {
    return void 0;
  }
}

function parse_json(text: unknown): unknown {
  if (typeof text !== 'string' || !text) return void 0;
  try {
    return JSON.parse(text);
  } catch {
    return void 0;
  }
}

function row_to_score(row: Record<string, unknown>): IRankScore {
  return {
    type: `${row.type ?? ''}`,
    name: `${row.name ?? ''}`,
    score: Number(row.score),
    extra: parse_json(row.extra),
    date: Number(row.date),
    uid: row.uid ? `${row.uid}` : void 0,
    group: row.owner_group ? `${row.owner_group}` : void 0,
    client_id: row.client_id ? `${row.client_id}` : void 0,
    address: row.address ? `${row.address}` : void 0,
  };
}

function num_of(row: Record<string, unknown> | undefined, key: string, fallback: number = 0): number {
  const value = Number(row?.[key]);
  return Number.isFinite(value) ? value : fallback;
}

const SQL_CREATE_TABLE = `CREATE TABLE IF NOT EXISTS scores (
  type TEXT NOT NULL,
  owner TEXT NOT NULL,
  name TEXT NOT NULL,
  score REAL NOT NULL,
  date INTEGER NOT NULL,
  uid TEXT,
  extra TEXT,
  client_id TEXT,
  address TEXT,
  owner_group TEXT,
  PRIMARY KEY (type, owner)
)`;

const SQL_GROUP_COLUMN = `SELECT COUNT(*) AS total FROM pragma_table_info('scores') WHERE name = 'owner_group'`;

const SQL_CREATE_INDEX = `CREATE INDEX IF NOT EXISTS scores_rank_idx ON scores (type, score DESC, date ASC)`;

/**
 * 周期榜（日/周/月）只统计 `date >= 窗口起点` 的记录：所有读写语句都带上 `date >= ?`，
 * 非周期类型传 0 即等同于不过滤。写入时若旧记录已过期（`scores.date < ?`），
 * 即使本次分数更低也要覆盖——上一天的记录不该挡住今天的新成绩。
 */
const SQL_UPSERT = `INSERT INTO scores (type, owner, name, score, date, uid, extra, client_id, address, owner_group)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(type, owner) DO UPDATE SET
  name = excluded.name,
  score = excluded.score,
  date = excluded.date,
  uid = excluded.uid,
  extra = excluded.extra,
  client_id = excluded.client_id,
  address = excluded.address,
  owner_group = excluded.owner_group
WHERE excluded.score > scores.score OR scores.date < ?`;

const SQL_RANK = `SELECT COUNT(*) + 1 AS rank FROM scores WHERE type = ? AND date >= ? AND (score > ? OR (score = ? AND date < ?))`;
const SQL_TOTAL = `SELECT COUNT(*) AS total FROM scores WHERE type = ? AND date >= ?`;
const SQL_BY_OWNER = `SELECT * FROM scores WHERE type = ? AND owner = ? AND date >= ?`;
const SQL_BY_UID = `SELECT * FROM scores WHERE type = ? AND uid = ? AND date >= ? ORDER BY score DESC, date ASC LIMIT 1`;
const SQL_BY_NAME = `SELECT * FROM scores WHERE type = ? AND name = ? AND date >= ? ORDER BY score DESC, date ASC LIMIT 1`;
const SQL_FIND_TOTAL = `SELECT COUNT(*) AS total FROM scores WHERE type = ? AND name = ? AND date >= ?`;
const SQL_TYPES = `SELECT DISTINCT type FROM scores ORDER BY type`;
const SQL_DELETE_EXPIRED = `DELETE FROM scores WHERE type = ? AND date < ?`;
const SQL_TRIM = `DELETE FROM scores WHERE type = ? AND date >= ? AND owner NOT IN (
  SELECT owner FROM scores WHERE type = ? AND date >= ? ORDER BY score DESC, date ASC LIMIT ?
)`;

export class SqliteRankMgr implements IRankStore {
  static readonly TAG = 'SqliteRankMgr';
  readonly kind = 'sqlite';
  readonly path: string;
  readonly max_per_type: number;
  readonly allowed_types?: string[];
  /** 周期榜换天 / 换周 / 换月用的时区 */
  readonly timezone: string;
  protected _db: ISqliteDatabase;

  constructor(path: string, options: IRankOptions = {}) {
    const sqlite = load_sqlite();
    if (!sqlite) throw new Error('当前运行环境不支持 node:sqlite（需要 Node 22.5 及以上）');
    this.path = path;
    this.max_per_type = max_of(options.max_per_type);
    this.allowed_types = allowed_of(options.allowed_types);
    this.timezone = normalize_timezone(options.timezone);
    mkdirSync(dirname(path), { recursive: true });
    this._db = new sqlite.DatabaseSync(path);
    this._db.exec('PRAGMA journal_mode = WAL');
    this._db.exec('PRAGMA synchronous = NORMAL');
    this._db.exec(SQL_CREATE_TABLE);
    if (!num_of(this._db.prepare(SQL_GROUP_COLUMN).get(), 'total'))
      this._db.exec(`ALTER TABLE scores ADD COLUMN owner_group TEXT`);
    this._db.exec(SQL_CREATE_INDEX);
    this.migrate_groups();
    process.on('exit', () => {
      try { this._db.close(); } catch { /* 进程退出阶段，关闭失败可忽略 */ }
    });
  }

  /** 老记录的 owner 只有 uid：按 extra 里的角色补上分组，避免同一客户端多角色仍被并成一行 */
  protected migrate_groups(): void {
    try {
      const rows = this._db.prepare(`SELECT rowid AS id, type, uid, name, extra FROM scores WHERE owner_group IS NULL OR owner_group = ''`).all();
      if (!rows.length) return;
      const update = this._db.prepare(`UPDATE scores SET owner = ?, owner_group = ? WHERE rowid = ?`);
      let count = 0;
      for (const row of rows) {
        const group = group_of(`${row.type ?? ''}`, parse_json(row.extra));
        if (!group) continue;
        update.run(owner_key({ uid: row.uid ? `${row.uid}` : void 0, name: `${row.name ?? ''}`, group }), group, row.id);
        ++count;
      }
      if (count) console.log(`[${SqliteRankMgr.TAG}] 已按角色补全 ${count} 条记录的分组`);
    } catch (error) {
      console.error(`[${SqliteRankMgr.TAG}] 按角色补全分组失败`, error);
    }
  }

  get types(): string[] {
    return this._db.prepare(SQL_TYPES).all().map(row => `${row.type ?? ''}`).filter(Boolean);
  }

  allows(type: string): boolean {
    return !this.allowed_types || this.allowed_types.includes(type);
  }

  /** 周期窗口起点（UTC 毫秒）；非周期类型返回 0（不过滤） */
  protected window_start(type: string, at: number = Date.now()): number {
    return window_start_of(type, at, this.timezone);
  }

  total(type: string): number {
    return num_of(this._db.prepare(SQL_TOTAL).get(type, this.window_start(type)), 'total');
  }

  find(type: string, opts: { name?: string; uid?: string }): { rank: number; score: IRankScore } | undefined {
    const from = this.window_start(type);
    const row = opts.uid
      ? this._db.prepare(SQL_BY_UID).get(type, opts.uid, from)
      : opts.name
        ? this._db.prepare(SQL_BY_NAME).get(type, opts.name, from)
        : void 0;
    if (!row) return void 0;
    const score = row_to_score(row);
    const rank = num_of(this._db.prepare(SQL_RANK).get(type, from, score.score, score.score, score.date), 'rank', 1);
    return { rank, score };
  }

  scores(type: string, limit: number = 50, name?: string): { total: number; scores: IRankScore[] } {
    const from = this.window_start(type);
    const total = name
      ? num_of(this._db.prepare(SQL_FIND_TOTAL).get(type, name, from), 'total')
      : this.total(type);
    const rows = name
      ? this._db.prepare(`SELECT * FROM scores WHERE type = ? AND name = ? AND date >= ? ORDER BY score DESC, date ASC LIMIT ?`).all(type, name, from, limit)
      : this._db.prepare(`SELECT * FROM scores WHERE type = ? AND date >= ? ORDER BY score DESC, date ASC LIMIT ?`).all(type, from, limit);
    return { total, scores: rows.map(row_to_score) };
  }

  extra_fighter(extra: unknown): string | undefined {
    return extra_fighter(extra);
  }

  extra_player(extra: unknown): string | undefined {
    return extra_player(extra);
  }

  extra_fighter2(extra: unknown): string | undefined {
    return extra_fighter2(extra);
  }

  extra_player2(extra: unknown): string | undefined {
    return extra_player2(extra);
  }

  char_lookup(type: string, names: string[]): IRankLookup[] {
    const wanted = Array.from(new Set(names.filter(Boolean)));
    if (!wanted.length) return [];
    const placeholders = wanted.map(() => '?').join(', ');
    const rows = this._db.prepare(
      `SELECT name, score, extra FROM scores WHERE type = ? AND date >= ? AND name IN (${placeholders}) ORDER BY score DESC, date ASC`
    ).all(type, this.window_start(type), ...wanted);
    const found = new Map<string, IRankLookup>();
    for (const row of rows) {
      const name = `${row.name ?? ''}`;
      if (!name || found.has(name)) continue;
      const extra = parse_json(row.extra);
      const fighter = extra_fighter(extra);
      const player = extra_player(extra);
      const fighter2 = extra_fighter2(extra);
      const player2 = extra_player2(extra);
      if (fighter || player) found.set(name, { name, score: Number(row.score), fighter, player, fighter2, player2 });
    }
    return Array.from(found.values());
  }

  submit(info: IRankSubmit): IRankResult {
    return submit_to_family(this, submit => this.store(submit), info);
  }

  remove(type: string, opts: { uid?: string; name?: string; group?: string }): number {
    const group = opts.group?.trim();
    let stmt;
    let params: unknown[];
    if (opts.uid) {
      stmt = this._db.prepare(`DELETE FROM scores WHERE type = ? AND uid = ?`);
      params = [type, opts.uid];
    } else if (group === undefined) {
      stmt = this._db.prepare(`DELETE FROM scores WHERE type = ? AND name = ?`);
      params = [type, opts.name ?? ''];
    } else {
      // 老数据可能没有 owner_group（NULL），按空串比较才能匹配上「没有分组」的记录
      stmt = this._db.prepare(`DELETE FROM scores WHERE type = ? AND name = ? AND IFNULL(owner_group, '') = ?`);
      params = [type, opts.name ?? '', group];
    }
    const result = stmt.run(...params);
    return Number(result.changes) || 0;
  }

  protected store(info: IRankSubmit): IRankResult {
    const key = owner_key(info);
    const date = Date.now();
    const from = this.window_start(info.type, date);
    // 先清掉超出当前周期的旧记录：它们不该占用条数上限，也不该挡住今天的新成绩
    if (from) this._db.prepare(SQL_DELETE_EXPIRED).run(info.type, from);
    this._db.prepare(SQL_UPSERT).run(
      info.type,
      key,
      info.name,
      info.score,
      date,
      info.uid ?? null,
      info.extra === void 0 ? null : JSON.stringify(info.extra),
      info.client_id ?? null,
      info.address ?? null,
      info.group ?? null,
      from,
    );
    const row = this._db.prepare(SQL_BY_OWNER).get(info.type, key, from);
    const score = row ? row_to_score(row) : { ...info, date };
    const rank = num_of(this._db.prepare(SQL_RANK).get(info.type, from, score.score, score.score, score.date), 'rank', 1);
    const total = this.total(info.type);
    if (this.max_per_type !== Infinity) this.trim(info.type);
    return { rank, total, kept: rank <= this.max_per_type, score };
  }

  protected trim(type: string) {
    if (this.max_per_type === Infinity) return;
    const from = this.window_start(type);
    this._db.prepare(SQL_TRIM).run(type, from, type, from, this.max_per_type);
  }
}
