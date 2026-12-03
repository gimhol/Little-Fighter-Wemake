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
 * 连接建立、收到 ClientInfo、进出房间时都会写一份快照（同一 `rid` 以最后一行为准），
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

/** `history.store`：持久层选择（jsonl / sqlite / mysql） */
export interface IHistoryStoreOptions {
  type?: string;
  /** jsonl 文件路径；sqlite 数据库文件路径 */
  path?: string;
  /** MySQL 连接串：mysql://user:pass@host:3306/db */
  url?: string;
  table?: string;
  host?: string;
  port?: number;
  user?: string;
  password?: string;
  database?: string;
  connection_limit?: number;
}

export interface IConnectionHistoryOptions {
  /** 默认条数上限 */
  max_entries?: number;
  /** 旧版字段：JSONL 文件路径（等价于 store.type=jsonl + store.path） */
  path?: string;
  store?: IHistoryStoreOptions;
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
  readonly owner?: import('../Client').Client;
}
