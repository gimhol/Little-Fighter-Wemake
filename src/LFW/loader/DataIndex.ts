import type { IEntityData, IFrameInfo } from "../defines";
import { hash_string } from "../utils/hash_string";

const FRAME_NUM = Symbol("lfw.frame_num");
const FRAME_BITS = 16;
const FRAME_MASK = 0xffff;

interface IStampedFrame extends IFrameInfo {
  [FRAME_NUM]?: number;
}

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
    this._index_frames(data, num);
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

  frame_num(data: IEntityData, frame: Readonly<IFrameInfo>): number {
    const stamp = (frame as IStampedFrame)[FRAME_NUM];
    const num = this._num.get(data);
    if (stamp !== undefined && num !== undefined && Math.floor(stamp / 65536) === num)
      return stamp & FRAME_MASK;
    return this.frame_index(data, frame.id);
  }

  frame_index(data: IEntityData, frame_id: string): number {
    return this._frames.get(data)?.map.get(frame_id) ?? -1;
  }

  frame_at(data: IEntityData, index: number): IFrameInfo | undefined {
    return this._frames.get(data)?.list[index];
  }

  private _index_frames(data: IEntityData, num: number): void {
    const ids = Object.keys(data.frames ?? {}).sort();
    const map = new Map<string, number>();
    const list: IFrameInfo[] = [];
    for (let i = 0; i < ids.length; i++) {
      const frame = data.frames[ids[i]];
      map.set(ids[i], i);
      if (!frame) continue;
      list.push(frame);
      if ((frame as IStampedFrame)[FRAME_NUM] !== undefined) continue;
      Object.defineProperty(frame, FRAME_NUM, {
        value: num * (1 << FRAME_BITS) + i,
        configurable: true,
      });
    }
    this._frames.set(data, { map, list });
  }
}
