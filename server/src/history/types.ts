export type TTokenKind = 'player' | 'admin' | 'guest';
export type TRoomAction = 'create' | 'join' | 'rejoin';
export type TRoomLeaveReason = 'exit' | 'kick' | 'close' | 'disconnect';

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

export interface IConnectionRecord {
  rid: string;
  client_id: string;
  name?: string;
  players?: string[];
  admin?: boolean;
  token?: string;
  token_kind?: TTokenKind;
  user_agent?: string;
  address?: string;
  port?: number;
  rtt?: number;
  connected_at: number;
  disconnected_at?: number;
  duration_ms?: number;
  room?: string;
  room_title?: string;
  rooms?: IRoomVisit[];
  close_code?: number;
  close_reason?: string;
  online?: boolean;
  interrupted?: boolean;
}

export interface IHistoryStoreOptions {
  type?: string;
  path?: string;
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
  max_entries?: number;
  path?: string;
  store?: IHistoryStoreOptions;
}

export interface IConnectionHistoryQuery {
  limit?: number;
  q?: string;
  online_only?: boolean;
}

export interface IConnectionHistoryList {
  total: number;
  online: number;
  entries: IConnectionRecord[];
}

export interface ICloseDetails {
  code?: number;
  reason?: string;
}

export interface IHistoryRoom {
  readonly id?: string;
  readonly code: string;
  readonly title: string;
  readonly owner?: import('../Client').Client;
}
