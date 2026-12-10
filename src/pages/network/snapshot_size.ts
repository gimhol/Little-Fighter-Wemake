import { WSlot, type IEntityRecordSnapshot, type IWorldSnapshot } from "@/LFW/rollback/IWorldSnapshot";
import { MT_NUM_SLOTS } from "@/LFW/utils/math/MersenneTwister";

const SIZE_NUMBER = 8;
const SIZE_BOOLEAN = 4;
const SIZE_NULL = 4;
const SIZE_BIGINT = 16;
const SIZE_STRING = 40;
const SIZE_OBJECT = 32;
const SIZE_ARRAY = 32;
const SIZE_PROPERTY = 24;
const SIZE_ELEMENT = 8;
const SIZE_REFERENCE = 8;
const SIZE_MAP_ENTRY = 16;

function estimate_map(value: Map<unknown, unknown>, seen: WeakSet<object>): number {
  let size = SIZE_OBJECT;
  for (const [k, v] of value) {
    size += SIZE_MAP_ENTRY + estimate_value_size(k, seen) + estimate_value_size(v, seen);
  }
  return size;
}

function estimate_set(value: Set<unknown>, seen: WeakSet<object>): number {
  let size = SIZE_OBJECT;
  for (const v of value) size += SIZE_ELEMENT + estimate_value_size(v, seen);
  return size;
}

export function estimate_value_size(value: unknown, seen: WeakSet<object>): number {
  if (value === null || value === void 0) return SIZE_NULL;
  switch (typeof value) {
    case "number": return SIZE_NUMBER;
    case "boolean": return SIZE_BOOLEAN;
    case "bigint": return SIZE_BIGINT;
    case "string": return SIZE_STRING + value.length * 2;
    case "function": return SIZE_REFERENCE;
    case "symbol": return SIZE_REFERENCE;
  }
  const obj = value as object;
  if (seen.has(obj)) return 0;
  seen.add(obj);
  if (ArrayBuffer.isView(obj)) return (obj as ArrayBufferView).byteLength;
  if (Array.isArray(obj)) {
    let size = SIZE_ARRAY + obj.length * SIZE_ELEMENT;
    for (let i = 0; i < obj.length; i++) size += estimate_value_size(obj[i], seen);
    return size;
  }
  if (obj instanceof Map) return estimate_map(obj, seen);
  if (obj instanceof Set) return estimate_set(obj, seen);
  const proto = Object.getPrototypeOf(obj);
  if (proto !== Object.prototype && proto !== null) return SIZE_REFERENCE;
  let size = SIZE_OBJECT;
  for (const key in obj) {
    if (!Object.prototype.hasOwnProperty.call(obj, key)) continue;
    size += SIZE_PROPERTY + estimate_value_size((obj as Record<string, unknown>)[key], seen);
  }
  return size;
}

export function estimate_snapshot_size(
  snap: IWorldSnapshot,
  seen: WeakSet<object> = new WeakSet(),
): number {
  return estimate_value_size(snap, seen);
}

export function estimate_snapshot_breakdown(snap: IWorldSnapshot): Record<string, number> {
  const ret: Record<string, number> = {};
  for (const key of Object.keys(snap) as (keyof IWorldSnapshot)[]) {
    ret[key] = estimate_value_size(snap[key], new WeakSet());
  }
  return ret;
}

function estimate_fields(value: object): Record<string, number> {
  const ret: Record<string, number> = {};
  for (const key of Object.keys(value)) {
    ret[key] = estimate_value_size((value as Record<string, unknown>)[key], new WeakSet());
  }
  return ret;
}

function top_values<T>(list: T[], size: (v: T) => number, count: number): T[] {
  return list.slice().sort((a, b) => size(b) - size(a)).slice(0, count);
}

export interface ISnapshotReport {
  frame: number;
  bytes: number;
  sections: Record<string, number>;
  entities: {
    count: number;
    bytes: number;
    ghosts: number;
    ghost_bytes: number;
    top: (IEntityRecordSnapshot & {
      bytes: number;
      nums_bytes: number;
      strs_bytes: number;
      aux_bytes: number;
      aux_parts: Record<string, number>;
    })[];
  };
  buffs: { count: number; bytes: number; top: { id: string; kind: string | number; bytes: number }[] };
  items: { count: number; bytes: number; top: { index: number; bytes: number; randomings: number; objects: number }[] };
  pools: { count: number; bytes: number; top: { kind: string; key: string; cur: number; bytes: number }[] };
  rng: { bytes: number; numbers: number };
  dataset: { bytes: number; fields: number };
}

export function snapshot_report(snap: IWorldSnapshot): ISnapshotReport {
  const sections = estimate_snapshot_breakdown(snap);
  const entity_sizes = snap.entities.map((record) => {
    const nums_bytes = estimate_value_size(record.nums, new WeakSet());
    const strs_bytes = estimate_value_size(record.strs, new WeakSet());
    const aux_bytes = estimate_value_size(record.aux, new WeakSet());
    return {
      ...record,
      bytes: nums_bytes + strs_bytes + aux_bytes,
      nums_bytes,
      strs_bytes,
      aux_bytes,
      aux_parts: estimate_fields(record.aux),
    };
  });
  const buff_sizes = snap.buffs.map((b) => ({
    id: b.id,
    kind: b.kind,
    bytes: estimate_value_size(b, new WeakSet()),
  }));
  const items = snap.stage?.items ?? [];
  const item_sizes = items.map((item, index) => ({
    index,
    bytes: estimate_value_size(item, new WeakSet()),
    randomings: estimate_value_size(item.randomings, new WeakSet()),
    objects: estimate_value_size(item.objects, new WeakSet()),
  }));
  const pools = (snap.randomings ?? []).map(([kind, key, value]) => ({
    kind: String(kind),
    key,
    cur: value.cur.length,
    bytes: estimate_value_size(value, new WeakSet()),
  }));
  return {
    frame: snap.nums[WSlot.FRAME],
    bytes: estimate_snapshot_size(snap),
    sections,
    entities: {
      count: snap.entities.length,
      bytes: sections.entities ?? 0,
      ghosts: snap.ghosts.length,
      ghost_bytes: sections.ghosts ?? 0,
      top: top_values(entity_sizes, (v) => v.bytes, 10),
    },
    buffs: {
      count: snap.buffs.length,
      bytes: sections.buffs ?? 0,
      top: top_values(buff_sizes, (v) => v.bytes, 10),
    },
    items: {
      count: items.length,
      bytes: sections.stage ?? 0,
      top: top_values(item_sizes, (v) => v.bytes, 10),
    },
    pools: {
      count: pools.length,
      bytes: sections.randomings ?? 0,
      top: top_values(pools, (v) => v.bytes, 10),
    },
    rng: { bytes: MT_NUM_SLOTS * 8, numbers: MT_NUM_SLOTS },
    dataset: { bytes: sections.dataset ?? 0, fields: Object.keys(snap.dataset ?? {}).length },
  };
}
