import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import type { Client } from './Client';

export const DEFAULT_CONNECTIONS_FILE = 'connections.jsonl';
export const DEFAULT_HISTORY_MAX_ENTRIES = 2000;
export const MAX_HISTORY_LIMIT = 1000;

export type TTokenKind = 'player' | 'admin' | 'guest';
export type TRoomAction = 'create' | 'join' | 'rejoin';
export type TRoomLeaveReason = 'exit' | 'kick' | 'close' | 'disconnect';

/** 一次房间访问（同一连接内可能创建/进出多个房间） */
export interface IRoomVisit {
  room: string;
  room_title?: string;
  role?: 'owner' | 'member';
  action: TRoomAction;
  joined_at: number;
  left_at?: number;
  leave_reason?: TRoomLeaveReason;
  duration_ms?: number;
}

/**
 * 一条玩家连接记录。
 *
 * 连接建立、收到 ClientInfo、进出房间时都会写一份快照到 JSONL（同一 `rid` 以最后一行为准），
 * 断开时再写最终记录。因此服务端异常重启时，未正常断开的连接也能从最后一份快照还原，
 * 并标记为 `interrupted`。
 */
export interface IConnectionRecord {
  /** 记录 id，跨服务器重启唯一；客户端 id 每次重启会重新计数，不能当历史主键 */
  rid: string;
  client_id: string;
  name?: string;
  players?: string[];
  admin?: boolean;
  /** 玩家 token；管理员 token 不记录，只有 `token_kind: "admin"` */
  token?: string;
  token_kind?: TTokenKind;
  /** WebSocket 握手的 User-Agent */
  user_agent?: string;
  address?: string;
  port?: number;
  /** 客户端最近上报的 RTT(ms) */
  rtt?: number;
  connected_at: number;
  disconnected_at?: number;
  duration_ms?: number;
  /** 最近所在房间的代码 / 标题（完整进出记录见 `rooms`） */
  room?: string;
  room_title?: string;
  rooms?: IRoomVisit[];
  close_code?: number;
  close_reason?: string;
  /** 仅出现在接口响应里：该连接当前是否仍在线 */
  online?: boolean;
  /** 服务端重启时仍未断开的连接 */
  interrupted?: boolean;
}

export interface IConnectionHistoryOptions {
  path?: string;
  max_entries?: number;
}

export interface IConnectionHistoryQuery {
  limit?: number;
  /** 关键字：名字 / players / 客户端 id / 来源地址 / 房间 / token */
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

/** `Room` 的结构子集，避免历史模块反向依赖房间实现 */
export interface IHistoryRoom {
  readonly id?: string;
  readonly code: string;
  readonly title: string;
  readonly owner?: Client;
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
 * - 在线连接放在内存里（查询时实时取当前名字 / 房间 / 时长），并在连接建立、ClientInfo、
 *   进出房间时追加快照到 JSONL；断开时追加最终记录。
 * - 启动时按 `rid` 取最后一份快照读回最近 `max_entries` 条；没有断开时间的视为
 *   服务端重启前仍在线的连接，标记为 `interrupted`。
 * - 文件超过两倍上限时整份重写压缩，避免无限增长。
 *
 * 只记录玩家 token；管理员 token 属于服务器密钥，永远不落盘。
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

  /** 新连接建立时调用（此时还没有 ClientInfo / token 绑定，后续快照会补齐） */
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
      user_agent: client.user_agent,
      token_kind: 'guest',
    };
    this._live.set(client, record);
    this.enrich(record, client);
    this.append(record);
    return record;
  }

  /** 客户端状态有变化（收到 ClientInfo / 改名 / players 变化）时刷新并记一份快照 */
  touch(client: Client): void {
    const record = this._live.get(client);
    if (!record) return;
    this.enrich(record, client);
    this.append(record);
  }

  /** 进入房间时调用；`action` 区分创建 / 加入 / 重连归队 */
  enter_room(client: Client, room: IHistoryRoom, action: TRoomAction): void {
    const record = this._live.get(client);
    if (!record) return;
    const rooms = record.rooms ??= [];
    rooms.push({
      room: room.code || room.id || '',
      room_title: room.title,
      role: room.owner === client ? 'owner' : 'member',
      action,
      joined_at: Date.now(),
    });
    this.enrich(record, client);
    this.append(record);
  }

  /** 离开房间时调用（退出 / 被踢 / 房间关闭 / 掉线） */
  leave_room(client: Client, reason: TRoomLeaveReason): void {
    const record = this._live.get(client);
    if (!record) return;
    if (!this.close_open_visit(record, reason)) return;
    this.enrich(record, client);
    this.append(record);
  }

  /** 连接断开时调用；必须在清空 client.room 之前调用，才能记下所在房间 */
  end(client: Client, details: ICloseDetails = {}): IConnectionRecord | undefined {
    const record = this._live.get(client);
    if (!record) return void 0;
    this.close_open_visit(record, 'disconnect');
    this._live.delete(client);
    this.enrich(record, client);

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

  /** 把 client 当前状态写进记录（身份 / token / 客户端 / 房间 / 来源） */
  protected enrich(record: IConnectionRecord, client: Client) {
    const info = client.client_info;
    if (info) {
      record.name = info.name;
      record.players = info.players ? [...info.players] : void 0;
    }
    record.admin = client.is_admin;
    record.user_agent = client.user_agent;
    record.rtt = client.rtt || void 0;

    const token = client.ctx.auth.token_of_client(client);
    if (client.is_admin) {
      // 管理员 token 等价于服务器密码，绝不写进历史
      record.token = void 0;
      record.token_kind = 'admin';
    } else if (token) {
      record.token = token;
      record.token_kind = 'player';
    } else if (!record.token) {
      // 归队（Rejoin）会改写 client.id，绑定表查不到；此时保留连接建立时记下的 token
      record.token_kind = 'guest';
    }

    const room = client.room;
    const visits = record.rooms;
    const last = visits && visits.length ? visits[visits.length - 1] : void 0;
    record.room = room ? (room.code || room.id) : last?.room;
    record.room_title = room?.title ?? last?.room_title;

    const full = client.full_info;
    if (full.r_address) record.address = full.r_address;
    if (typeof full.r_port === 'number') record.port = full.r_port;
  }

  /** 在线记录的实时快照：时长按当前时间计算 */
  protected snapshot(client: Client, record: IConnectionRecord): IConnectionRecord {
    const out: IConnectionRecord = {
      ...record,
      rooms: record.rooms?.map(v => ({ ...v })),
      online: true,
    };
    this.enrich(out, client);
    const now = Date.now();
    out.duration_ms = Math.max(0, now - out.connected_at);
    const rooms = out.rooms;
    const last = rooms && rooms.length ? rooms[rooms.length - 1] : void 0;
    if (last && !last.left_at) last.duration_ms = Math.max(0, now - last.joined_at);
    return out;
  }

  protected close_open_visit(record: IConnectionRecord, reason: TRoomLeaveReason): boolean {
    const rooms = record.rooms;
    if (!rooms?.length) return false;
    for (let i = rooms.length - 1; i >= 0; i--) {
      const visit = rooms[i];
      if (!visit || visit.left_at) continue;
      const now = Date.now();
      visit.left_at = now;
      visit.leave_reason = reason;
      visit.duration_ms = Math.max(0, now - visit.joined_at);
      return true;
    }
    return false;
  }

  protected match(record: IConnectionRecord, keyword: string): boolean {
    if (!keyword) return true;
    const hay = [
      record.name,
      record.client_id,
      record.address,
      record.room,
      record.room_title,
      record.token,
      ...(record.players ?? []),
    ].filter(Boolean).join(' ').toLowerCase();
    return hay.includes(keyword);
  }

  protected load() {
    try {
      if (!existsSync(this.path)) return;
      const by_rid = new Map<string, IConnectionRecord>();
      let lines = 0;
      for (const line of readFileSync(this.path, 'utf8').split('\n')) {
        const raw = line.trim();
        if (!raw) continue;
        try {
          const value: unknown = JSON.parse(raw);
          if (!is_record(value)) continue;
          ++lines;
          // 同一连接可能有多份快照：按 rid 取最后一份
          by_rid.set(value.rid, value);
        } catch {
          // 半行写入或手工编辑：跳过坏行，不影响其余记录
        }
      }
      const entries = Array.from(by_rid.values())
        .sort((a, b) => a.connected_at - b.connected_at);
      for (const entry of entries)
        if (!entry.disconnected_at) entry.interrupted = true;

      this._file_entries = lines;
      const over = entries.length - this.max_entries;
      this._ended = over > 0 ? entries.slice(over) : entries;
      if (over > 0 || lines > this.max_entries * 2) this.compact();
    } catch (error) {
      console.error(`[${ConnectionHistory.TAG}] 读取连接历史失败: ${this.path}`, error);
    }
  }

  protected append(record: IConnectionRecord) {
    try {
      const dir = dirname(this.path);
      if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
      appendFileSync(this.path, `${JSON.stringify(record)}\n`, { encoding: 'utf8', mode: 0o600 });
      ++this._file_entries;
      if (this._file_entries > this.max_entries * 2) this.compact();
    } catch (error) {
      // 历史记录只是辅助信息，写不进去也不能影响联机
      console.error(`[${ConnectionHistory.TAG}] 写入连接历史失败: ${this.path}`, error);
    }
  }

  protected compact() {
    try {
      // 压缩时把在线连接的最新快照也写进去，避免服务端崩溃丢掉正在进行的会话
      const all = [...this._ended, ...this._live.values()]
        .sort((a, b) => a.connected_at - b.connected_at);
      const text = all.length ? `${all.map(v => JSON.stringify(v)).join('\n')}\n` : '';
      const tmp = `${this.path}.tmp`;
      writeFileSync(tmp, text, { encoding: 'utf8', mode: 0o600 });
      renameSync(tmp, this.path);
      this._file_entries = all.length;
    } catch (error) {
      console.error(`[${ConnectionHistory.TAG}] 压缩连接历史失败: ${this.path}`, error);
    }
  }
}
