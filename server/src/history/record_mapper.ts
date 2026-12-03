import type { IConnectionRecord, IRoomVisit, TTokenKind } from './types';

/** 数据库列顺序（record_values 与 SELECT 映射共用） */
export const DB_COLUMNS = [
  'rid',
  'client_id',
  'name',
  'players',
  'is_admin',
  'token',
  'token_kind',
  'user_agent',
  'address',
  'port',
  'rtt',
  'connected_at',
  'disconnected_at',
  'duration_ms',
  'room',
  'room_title',
  'rooms',
  'close_code',
  'close_reason',
  'is_interrupted',
] as const;

/** SQL 参数只允许这几种类型（布尔已在 record_values 里转成 0/1） */
export type TSqlValue = string | number | null;

export function safe_table_name(raw: string | undefined, fallback = 'lfj_connection_history'): string {
  const value = `${raw ?? ''}`.trim();
  return /^[A-Za-z0-9_]{1,64}$/.test(value) ? value : fallback;
}

export function parse_json(value: unknown): unknown {
  if (typeof value !== 'string' || !value) return void 0;
  try {
    return JSON.parse(value);
  } catch {
    return void 0;
  }
}

function as_players(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return void 0;
  const list = value.filter(v => typeof v === 'string') as string[];
  return list.length ? list : void 0;
}

function as_rooms(value: unknown): IRoomVisit[] | undefined {
  if (!Array.isArray(value)) return void 0;
  const list = value.filter(v => !!v && typeof v === 'object') as IRoomVisit[];
  return list.length ? list : void 0;
}

function str_of(value: unknown): string | undefined {
  if (value === null || value === undefined) return void 0;
  const text = `${value}`;
  return text || void 0;
}

function num_of(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return void 0;
  const num = Number(value);
  return Number.isFinite(num) ? num : void 0;
}

function bool_of(value: unknown): boolean | undefined {
  const num = num_of(value);
  return num === undefined ? void 0 : !!num;
}

/** SQL 列有长度上限，超长字段截断，避免 MySQL 严格模式写失败 */
function clip(value: string | undefined | null, max: number): string | null {
  if (value === null || value === undefined) return null;
  return `${value}`.slice(0, max);
}

/** 记录 → SQL 参数（顺序 = DB_COLUMNS） */
export function record_values(record: IConnectionRecord): TSqlValue[] {
  return [
    clip(record.rid, 64) ?? '',
    clip(record.client_id, 64) ?? '',
    clip(record.name, 255),
    record.players ? JSON.stringify(record.players) : null,
    record.admin === undefined ? null : (record.admin ? 1 : 0),
    clip(record.token, 255),
    clip(record.token_kind, 16),
    clip(record.user_agent, 512),
    clip(record.address, 128),
    record.port ?? null,
    record.rtt ?? null,
    record.connected_at,
    record.disconnected_at ?? null,
    record.duration_ms ?? null,
    clip(record.room, 64),
    clip(record.room_title, 512),
    record.rooms ? JSON.stringify(record.rooms) : null,
    record.close_code ?? null,
    clip(record.close_reason, 255),
    record.interrupted === undefined ? null : (record.interrupted ? 1 : 0),
  ];
}

/** SQL 行 → 记录 */
export function row_to_record(row: Record<string, unknown>): IConnectionRecord {
  const token_kind = str_of(row.token_kind);
  return {
    rid: str_of(row.rid) ?? '',
    client_id: str_of(row.client_id) ?? '',
    name: str_of(row.name),
    players: as_players(parse_json(row.players)),
    admin: bool_of(row.is_admin),
    token: str_of(row.token),
    token_kind: (token_kind as TTokenKind | undefined) || void 0,
    user_agent: str_of(row.user_agent),
    address: str_of(row.address),
    port: num_of(row.port),
    rtt: num_of(row.rtt),
    connected_at: num_of(row.connected_at) ?? 0,
    disconnected_at: num_of(row.disconnected_at),
    duration_ms: num_of(row.duration_ms),
    room: str_of(row.room),
    room_title: str_of(row.room_title),
    rooms: as_rooms(parse_json(row.rooms)),
    close_code: num_of(row.close_code),
    close_reason: str_of(row.close_reason),
    interrupted: bool_of(row.is_interrupted),
    online: false,
  };
}

/** 深拷贝一份 JSON 安全的记录（写队列异步执行，避免后续修改影响快照） */
export function clone_record(record: IConnectionRecord): IConnectionRecord {
  return JSON.parse(JSON.stringify(record)) as IConnectionRecord;
}
