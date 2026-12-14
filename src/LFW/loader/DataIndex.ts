import type { IEntityData, IFrameInfo } from "../defines";
import { hash_string } from "../utils/hash_string";

interface IFrameTable {
  map: Map<string, number>;
  list: IFrameInfo[];
}

export class DataIndex {
  private readonly _num = new WeakMap<IEntityData, number>();
  private readonly _by_num = new Map<number, IEntityData>();
  private readonly _frames = new WeakMap<IEntityData, IFrameTable>();

  constructor(private readonly _hash: (s: string) => number = hash_string) {}

  get size(): number {
    return this._by_num.size;
  }

  add(data: IEntityData): void {
    if (!data.id || this._num.has(data)) return;
    const num = this._hash(data.id);
    const prev = this._by_num.get(num);
    if (prev && prev !== data && prev.id !== data.id)
      throw new Error(`[DataIndex] id hash collision: "${prev.id}" vs "${data.id}" (${num})`);
    this._num.set(data, num);
    this._by_num.set(num, data);
  }

  has(data: IEntityData): boolean {
    return this._num.has(data);
  }

  num_of(data: IEntityData): number {
    return this._num.get(data) ?? -1;
  }

  at(num: number): IEntityData | undefined {
    return this._by_num.get(num);
  }

  frame_index(data: IEntityData, frame_id: string): number {
    return this._frames_of(data).map.get(frame_id) ?? -1;
  }

  frame_at(data: IEntityData, index: number): IFrameInfo | undefined {
    return this._frames_of(data).list[index];
  }

  private _frames_of(data: IEntityData): IFrameTable {
    let table = this._frames.get(data);
    if (table) return table;
    const ids = Object.keys(data.frames ?? {}).sort();
    const list: IFrameInfo[] = [];
    const map = new Map<string, number>();
    for (let i = 0; i < ids.length; i++) {
      map.set(ids[i], i);
      list.push(data.frames[ids[i]]);
    }
    table = { map, list };
    this._frames.set(data, table);
    return table;
  }
}
