import type { IEntityData, IFrameInfo, IOpointInfo } from "../defines";
import { hash_string } from "../utils/hash_string";

const FRAME_NUM = Symbol("lfw.frame_num");
const FRAME_BITS = 16;
const FRAME_MASK = 0xffff;
const OPOINT_RUNTIME_BASE = 2 ** 50;

interface IStampedFrame extends IFrameInfo {
  [FRAME_NUM]?: number;
}

export interface IFrameRef {
  data_num: number;
  index: number;
}

export function frame_ref_of(frame: Readonly<IFrameInfo>): IFrameRef | undefined {
  const stamp = (frame as IStampedFrame)[FRAME_NUM];
  if (stamp === undefined) return;
  return {
    data_num: Math.floor(stamp / (1 << FRAME_BITS)),
    index: stamp & FRAME_MASK,
  };
}

interface IFrameTable {
  map: Map<string, number>;
  list: IFrameInfo[];
}

export class DataIndex {
  private readonly _num = new WeakMap<IEntityData, number>();
  private readonly _by_num = new Map<number, IEntityData>();
  private readonly _frames = new WeakMap<IEntityData, IFrameTable>();
  private readonly _opoint_num = new WeakMap<IOpointInfo, number>();
  private readonly _opoints = new Map<number, IOpointInfo>();
  private _runtime_opoint_no = 0;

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
    this._index_opoints(data, num);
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

  opoint_num(opoint: IOpointInfo): number {
    return this._opoint_num.get(opoint) ?? 0;
  }

  opoint_at(num: number): IOpointInfo | undefined {
    return this._opoints.get(num);
  }

  register_opoint(opoint: IOpointInfo): number {
    const prev = this._opoint_num.get(opoint);
    if (prev !== undefined) return prev;
    const id = OPOINT_RUNTIME_BASE + ++this._runtime_opoint_no;
    this._opoint_num.set(opoint, id);
    this._opoints.set(id, opoint);
    return id;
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
  private _index_opoints(data: IEntityData, num: number): void {
    let k = 0;
    const add = (list: readonly IOpointInfo[] | undefined): void => {
      if (!list) return;
      for (const opoint of list) {
        if (!opoint || this._opoint_num.has(opoint)) continue;
        const id = num * (1 << 16) + k + 1;
        this._opoint_num.set(opoint, id);
        this._opoints.set(id, opoint);
        k++;
      }
    };
    add(data.base?.brokens);
    for (const id of Object.keys(data.frames ?? {}).sort())
      add(data.frames[id]?.opoint);
  }
}
