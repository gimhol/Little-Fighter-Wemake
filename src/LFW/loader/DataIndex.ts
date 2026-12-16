import type { IEntityData, IFrameInfo, IOpointInfo } from "../defines";
const OPOINT_RUNTIME_BASE = 2 ** 50;

export class DataIndex {
  private readonly _by_uid = new Map<number, IEntityData>();
  private readonly _frames_by_uid = new Map<number, { data: IEntityData; frame: IFrameInfo }>();
  private readonly _opoint_num = new WeakMap<IOpointInfo, number>();
  private readonly _opoints = new Map<number, IOpointInfo>();
  private _runtime_opoint_no = 0;

  add(data: IEntityData): void {
    if (!data.id) return;
    if (!Number.isInteger(data.uid)) throw new Error(`[DataIndex] invalid uid: ${data.id}`);
    const uid = data.uid;
    const prev = this._by_uid.get(uid);
    if (prev === data) return;
    if (prev && prev.id !== data.id)
      throw new Error(`[DataIndex] uid collision: "${prev.id}" vs "${data.id}" (${uid})`);
    if (prev) this._unindex_frames(prev);
    this._by_uid.set(uid, data);
    this._index_frames(data);
    this._index_opoints(data, uid);
  }

  at(uid: number): IEntityData | undefined {
    return this._by_uid.get(uid);
  }

  frame_by_uid(uid: number): IFrameInfo | undefined {
    return this._frames_by_uid.get(uid)?.frame;
  }

  data_by_frame_uid(uid: number): IEntityData | undefined {
    return this._frames_by_uid.get(uid)?.data;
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
    for (const frame of Object.values(data.frames ?? {})) {
      if (!frame) continue;
      if (!Number.isInteger(frame.uid) || frame.uid < 0) {
        throw new Error(`[DataIndex] invalid frame uid: "${data.id}/${frame.id}"`);
      }
      const prev = this._frames_by_uid.get(frame.uid);
      if (prev && prev.frame !== frame)
        throw new Error(`[DataIndex] frame uid collision: "${prev.frame.id}" vs "${frame.id}" (${frame.uid})`);
      if (!prev) this._frames_by_uid.set(frame.uid, { data, frame });
    }
  }
  private _unindex_frames(data: IEntityData): void {
    for (const frame of Object.values(data.frames ?? {})) {
      if (frame && this._frames_by_uid.get(frame.uid)?.frame === frame)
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
