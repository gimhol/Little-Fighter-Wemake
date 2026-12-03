import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import type { Client } from './Client';

export const DEFAULT_CONNECTIONS_FILE = 'connections.jsonl';
export const DEFAULT_HISTORY_MAX_ENTRIES = 2000;
export const MAX_HISTORY_LIMIT = 1000;

/** 一条玩家连接记录（在线时只有前半部分，断开时补齐后半部分） */
export interface IConnectionRecord {
  /** 记录 id，跨服务器重启唯一；客户端 id 每次重启会重新计数，不能当历史主键 */
  rid: string;
  client_id: string;
  name?: string;
  players?: string[];
  admin?: boolean;
  address?: string;
  port?: number;
  connected_at: number;
  disconnected_at?: number;
  duration_ms?: number;
  /** 房间代码（没有房间时为 undefined） */
  room?: string;
  room_title?: string;
  close_code?: number;
  close_reason?: string;
  /** 仅出现在接口响应里：该连接当前是否仍在线 */
  online?: boolean;
}

export interface IConnectionHistoryOptions {
  path?: string;
  max_entries?: number;
}

export interface IConnectionHistoryQuery {
  limit?: number;
  /** 关键字：名字 / players / 客户端 id / 来源地址 / 房间 */
  q?: string;
  online_only?: boolean;
}

export interface IConnectionHistoryList {
  /** 当前保留且匹配关键字的记录数（不受 limit 影响） */
  total: number;
  /** 其中仍在线的条数 */
  online: number;
  entries: IConnectionRecord[];
}

export interface ICloseDetails {
  code?: number;
  reason?: string;
}

function positive_int(value: number | undefined, fallback: number): number {
  const v = Number(value);
  return Number.isFinite(v) && v > 0 ? Math.floor(v) : fallback;
}

function new_rid(): string {
  return `c_${Date.now().toString(36)}_${randomBytes(3).toString('hex')}`;
}

function clean_reason(raw: string | undefined): string | undefined {
  if (!raw) return void 0;
  const text = raw
    .replace(/[\p{Cc}\u200b-\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069\ufeff]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200)
    .trim();
  return text || void 0;
}

function is_record(value: unknown): value is IConnectionRecord {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<IConnectionRecord>;
  return typeof v.rid === 'string'
    && typeof v.client_id === 'string'
    && typeof v.connected_at === 'number'
    && Number.isFinite(v.connected_at);
}

/**
 * 玩家连接历史。
 *
 * 在线连接只放在内存里（查询时实时取当前名字 / 房间 / 时长），
 * 断开时追加一行 JSON 到 JSONL 文件；启动时读回最近 `max_entries` 条，
 * 文件超过两倍上限时整份重写压缩，避免无限增长。
 *
 * 记录里不含玩家 token，只保留名字、players、来源地址等排障需要的信息。
 */
export class ConnectionHistory {
  static readonly TAG = 'ConnectionHistory';
  readonly path: string;
  readonly max_entries: number;
  protected _live = new Map<Client, IConnectionRecord>();
  protected _ended: IConnectionRecord[] = [];
  protected _file_entries = 0;

  constructor(options: IConnectionHistoryOptions = {}) {
    this.path = resolve(options.path?.trim() || join(process.cwd(), DEFAULT_CONNECTIONS_FILE));
    this.max_entries = positive_int(options.max_entries, DEFAULT_HISTORY_MAX_ENTRIES);
    this.load();
    console.log(`[${ConnectionHistory.TAG}] 连接历史: ${this.path}（最多保留 ${this.max_entries} 条）`);
  }

  get live_count(): number { return this._live.size }
  get ended_count(): number { return this._ended.length }

  /** 新连接建立时调用（此时还没有 ClientInfo，名字等信息在断开/查询时补齐） */
  begin(client: Client): IConnectionRecord {
    const exists = this._live.get(client);
    if (exists) return exists;
    const record: IConnectionRecord = {
      rid: new_rid(),
      client_id: client.id,
      connected_at: Date.now(),
      address: client.full_info.r_address,
      port: client.full_info.r_port,
      admin: client.is_admin || void 0,
      name: client.client_info?.name,
      players: client.client_info?.players ? [...client.client_info.players] : void 0,
    };
    this._live.set(client, record);
    return record;
  }

  /** 连接断开时调用；必须在清空 client.room 之前调用，才能记下所在房间 */
  end(client: Client, details: ICloseDetails = {}): IConnectionRecord | undefined {
    const record = this._live.get(client);
    if (!record) return void 0;
    this._live.delete(client);
    this.fill(record, client);

    const now = Date.now();
    record.disconnected_at = now;
    record.duration_ms = Math.max(0, now - record.connected_at);
    if (details.code !== undefined) record.close_code = details.code;
    const reason = clean_reason(details.reason);
    if (reason) record.close_reason = reason;
    delete record.online;

    this._ended.push(record);
    if (this._ended.length > this.max_entries)
      this._ended.splice(0, this._ended.length - this.max_entries);
    this.append(record);
    return record;
  }

  list(query: IConnectionHistoryQuery = {}): IConnectionHistoryList {
    const limit = Math.min(
      MAX_HISTORY_LIMIT,
      Math.max(1, Math.floor(Number(query.limit) || 100)),
    );
    const keyword = `${query.q ?? ''}`.trim().toLowerCase();

    const all: IConnectionRecord[] = [];
    for (const [client, record] of this._live) all.push(this.snapshot(client, record));
    for (const record of this._ended) all.push({ ...record, online: false });

    const matched = all.filter(v =>
      (!query.online_only || v.online === true) && this.match(v, keyword));
    matched.sort((a, b) => b.connected_at - a.connected_at);

    return {
      total: matched.length,
      online: matched.filter(v => v.online === true).length,
      entries: matched.slice(0, limit),
    };
  }

  /** 把 client 当前状态写进记录（名字、players、管理员、房间、来源地址） */
  protected fill(record: IConnectionRecord, client: Client) {
    const info = client.client_info;
    if (info) {
      record.name = info.name;
      record.players = info.players ? [...info.players] : void 0;
    }
    record.admin = client.is_admin;
    const room = client.room;
    record.room = room ? (room.code || room.id) : void 0;
    record.room_title = room?.title;
    const full = client.full_info;
    if (full.r_address) record.address = full.r_address;
    if (typeof full.r_port === 'number') record.port = full.r_port;
  }

  /** 在线记录的实时快照：时长按当前时间计算 */
  protected snapshot(client: Client, record: IConnectionRecord): IConnectionRecord {
    const out: IConnectionRecord = { ...record, online: true };
    const info = client.client_info;
    if (info) {
      out.name = info.name;
      out.players = info.players ? [...info.players] : void 0;
    }
    out.admin = client.is_admin;
    const room = client.room;
    if (room) {
      out.room = room.code || room.id;
      out.room_title = room.title;
    } else {
      out.room = void 0;
      out.room_title = void 0;
    }
    out.duration_ms = Math.max(0, Date.now() - out.connected_at);
    return out;
  }

  protected match(record: IConnectionRecord, keyword: string): boolean {
    if (!keyword) return true;
    const hay = [
      record.name,
      record.client_id,
      record.address,
      record.room,
      record.room_title,
      ...(record.players ?? []),
    ].filter(Boolean).join(' ').toLowerCase();
    return hay.includes(keyword);
  }

  protected load() {
    try {
      if (!existsSync(this.path)) return;
      const entries: IConnectionRecord[] = [];
      for (const line of readFileSync(this.path, 'utf8').split('\n')) {
        const raw = line.trim();
        if (!raw) continue;
        try {
          const value: unknown = JSON.parse(raw);
          if (is_record(value)) entries.push(value);
        } catch {
          // 半行写入或手工编辑：跳过坏行，不影响其余记录
        }
      }
      this._file_entries = entries.length;
      const over = entries.length - this.max_entries;
      this._ended = over > 0 ? entries.slice(over) : entries;
      if (over > 0) this.compact();
    } catch (error) {
      console.error(`[${ConnectionHistory.TAG}] 读取连接历史失败: ${this.path}`, error);
    }
  }

  protected append(record: IConnectionRecord) {
    try {
      const dir = dirname(this.path);
      if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
      appendFileSync(this.path, `${JSON.stringify(record)}\n`, 'utf8');
      ++this._file_entries;
      if (this._file_entries > this.max_entries * 2) this.compact();
    } catch (error) {
      // 历史记录只是辅助信息，写不进去也不能影响联机
      console.error(`[${ConnectionHistory.TAG}] 写入连接历史失败: ${this.path}`, error);
    }
  }

  protected compact() {
    try {
      const text = this._ended.length ? `${this._ended.map(v => JSON.stringify(v)).join('\n')}\n` : '';
      const tmp = `${this.path}.tmp`;
      writeFileSync(tmp, text, 'utf8');
      renameSync(tmp, this.path);
      this._file_entries = this._ended.length;
    } catch (error) {
      console.error(`[${ConnectionHistory.TAG}] 压缩连接历史失败: ${this.path}`, error);
    }
  }
}
