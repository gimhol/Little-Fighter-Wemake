import { randomBytes } from 'node:crypto';
import type { Client } from './Client';
import { create_history_store } from './history/create_store';
import type { IConnectionHistoryStore } from './history/IConnectionHistoryStore';
import { clone_record } from './history/record_mapper';
import type {
  ICloseDetails,
  IConnectionHistoryList,
  IConnectionHistoryOptions,
  IConnectionHistoryQuery,
  IConnectionRecord,
  IHistoryRoom,
  TRoomAction,
  TRoomLeaveReason,
} from './history/types';

export * from './history/types';
export { DEFAULT_CONNECTIONS_FILE } from './history/JsonlHistoryStore';

export const DEFAULT_HISTORY_MAX_ENTRIES = 2000;
export const MAX_HISTORY_LIMIT = 1000;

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

/**
 * 玩家连接历史协调器。
 *
 * - 在线连接放在内存里（查询时实时取当前名字 / 房间 / 时长），只要状态变化就通过
 *   `IConnectionHistoryStore` 写一份快照；断开时写最终记录。
 * - 启动时从持久层读回最近 `max_entries` 条；没有断开时间的记录视为服务端重启前
 *   仍在线的连接，标记为 `interrupted`。
 * - 写入按队列串行执行，落盘慢/数据库抖动不会阻塞联机主流程；失败只记日志。
 *
 * 持久层由 `create_history_store` 按配置创建：jsonl（默认）/ sqlite / mysql。
 */
export class ConnectionHistory {
  static readonly TAG = 'ConnectionHistory';
  readonly max_entries: number;
  readonly options: IConnectionHistoryOptions;
  protected _live = new Map<Client, IConnectionRecord>();
  protected _ended: IConnectionRecord[] = [];
  protected _store?: IConnectionHistoryStore;
  protected _queue: Promise<void> = Promise.resolve();
  protected _writes_since_compact = 0;

  constructor(options: IConnectionHistoryOptions = {}) {
    this.options = options;
    this.max_entries = positive_int(options.max_entries, DEFAULT_HISTORY_MAX_ENTRIES);
  }

  get store_kind(): string { return this._store?.kind ?? 'pending' }
  get live_count(): number { return this._live.size }
  get ended_count(): number { return this._ended.length }

  /** 创建持久层并读回最近的历史；必须在开始接受 WebSocket 连接前 await */
  async init(): Promise<void> {
    this._store = await create_history_store({
      ...this.options.store,
      legacy_path: this.options.path,
    });
    try {
      const records = await this._store.load(this.max_entries);
      for (const record of records)
        if (!record.disconnected_at) record.interrupted = true;
      this._ended = records;
    } catch (error) {
      console.error(`[${ConnectionHistory.TAG}] 读取连接历史失败，从空历史启动:`, error);
      this._ended = [];
    }
    console.log(`[${ConnectionHistory.TAG}] 连接历史存储: ${this._store.kind}（最多保留 ${this.max_entries} 条）`);
  }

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
    this.persist(record);
    return record;
  }

  /** 客户端状态有变化（收到 ClientInfo / 改名 / players 变化）时刷新并记一份快照 */
  touch(client: Client): void {
    const record = this._live.get(client);
    if (!record) return;
    this.enrich(record, client);
    this.persist(record);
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
    this.persist(record);
  }

  /** 离开房间时调用（退出 / 被踢 / 房间关闭 / 掉线） */
  leave_room(client: Client, reason: TRoomLeaveReason): void {
    const record = this._live.get(client);
    if (!record) return;
    if (!this.close_open_visit(record, reason)) return;
    this.enrich(record, client);
    this.persist(record);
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
    this.persist(record);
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

  /** 等待写队列排空并关闭持久层 */
  async close(): Promise<void> {
    await this._queue.catch(() => void 0);
    await this._store?.close();
    this._store = void 0;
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

  /** 串行写入持久层；达到阈值时把当前记录集整体重写一次（压缩 / 裁剪） */
  protected persist(record: IConnectionRecord) {
    const store = this._store;
    if (!store) return;
    const snapshot = clone_record(record);
    this._queue = this._queue
      .then(() => store.save(snapshot))
      .catch(error => console.error(`[${ConnectionHistory.TAG}] 写入连接历史失败:`, error));

    if (++this._writes_since_compact > this.max_entries * 2) {
      this._writes_since_compact = 0;
      const all = this.all_records();
      this._queue = this._queue
        .then(() => store.replace_all(all))
        .catch(error => console.error(`[${ConnectionHistory.TAG}] 压缩连接历史失败:`, error));
    }
  }

  protected all_records(): IConnectionRecord[] {
    const all = [...this._ended, ...this._live.values()];
    all.sort((a, b) => a.connected_at - b.connected_at);
    return all.map(clone_record);
  }
}
