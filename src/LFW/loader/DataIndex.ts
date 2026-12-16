import type { IEntityData, IFrameInfo, IOpointInfo } from "../defines";
const OPOINT_RUNTIME_BASE = 2 ** 50;

interface IFrameTable {
  map: Map<string, number>;
  list: IFrameInfo[];
}

export class DataIndex {
  private readonly _num = new WeakMap<IEntityData, number>();
  private readonly _by_num = new Map<number, IEntityData>();
  private readonly _frames = new WeakMap<IEntityData, IFrameTable>();
  private readonly _frames_by_uid = new Map<number, IFrameInfo>();
  private readonly _opoint_num = new WeakMap<IOpointInfo, number>();
  private readonly _opoints = new Map<number, IOpointInfo>();
  private _runtime_opoint_no = 0;

  get size(): number {
    return this._by_num.size;
  }

  add(data: IEntityData): void {
    if (!data.id || this._num.has(data)) return;
    if (!Number.isInteger(data.uid)) throw new Error(`[DataIndex] invalid uid: ${data.id}`);
    const num = data.uid;
    const prev = this._by_num.get(num);
    if (prev && prev !== data && prev.id !== data.id)
      throw new Error(`[DataIndex] uid collision: "${prev.id}" vs "${data.id}" (${num})`);
    if (prev && prev !== data) this._unindex_frames(prev);
    this._num.set(data, num);
    this._by_num.set(num, data);
    this._index_frames(data);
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
    return this.frame_index(data, frame.id);
  }

  frame_by_uid(uid: number): IFrameInfo | undefined {
    return this._frames_by_uid.get(uid);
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

  private _index_frames(data: IEntityData): void {
    const ids = Object.keys(data.frames ?? {}).sort();
    const map = new Map<string, number>();
    const list: IFrameInfo[] = [];
    for (let i = 0; i < ids.length; i++) {
      const frame = data.frames[ids[i]];
      map.set(ids[i], i);
      if (!frame) continue;
      if (!Number.isInteger(frame.uid) || frame.uid < 0) {
        throw new Error(`[DataIndex] invalid frame uid: "${data.id}/${frame.id}"`);
      }
      const prev = this._frames_by_uid.get(frame.uid);
      if (prev && prev !== frame)
        throw new Error(`[DataIndex] frame uid collision: "${prev.id}" vs "${frame.id}" (${frame.uid})`);
      if (!prev) this._frames_by_uid.set(frame.uid, frame);
      list.push(frame);
    }
    this._frames.set(data, { map, list });
  }
  private _unindex_frames(data: IEntityData): void {
    for (const frame of Object.values(data.frames ?? {})) {
      if (frame && this._frames_by_uid.get(frame.uid) === frame)
        this._frames_by_uid.delete(frame.uid);
    }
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
