import { DataIndex } from "@/LFW/loader/DataIndex";
import { hash_string, hash_string_53 } from "@/LFW/utils/hash_string";
import { entity_data_new, stamp_entity_frame_uids } from "@/LFW/defines/IEntityData";
import type { IEntityData, IFrameInfo, IOpointInfo } from "@/LFW/defines";

function make(id: string, frames: string[] = [], uid: number = hash_string(id)): IEntityData {
  const map: Record<string, IFrameInfo> = {};
  for (const fid of frames) map[fid] = { id: fid } as unknown as IFrameInfo;
  const ret = { uid, id, frames: map } as unknown as IEntityData;
  stamp_entity_frame_uids(ret);
  return ret;
}

describe("DataIndex", () => {
  test("at 按 data.uid 反查", () => {
    const index = new DataIndex();
    const a = make("louis", [], 11);
    const b = make("bat", [], 22);
    index.add(a);
    index.add(b);

    expect(index.at(a.uid)).toBe(a);
    expect(index.at(b.uid)).toBe(b);
    expect(index.at(99999999)).toBeUndefined();
  });

  test("entity_data_new 生成 uid", () => {
    const data = entity_data_new("louis");
    expect(data.id).toBe("louis");
    expect(data.uid).toBe(hash_string("louis"));
  });

  test("同一对象重复 add 保持原映射", () => {
    const index = new DataIndex();
    const a = make("louis");
    index.add(a);
    index.add(a);
    index.add(a);
    expect(index.at(a.uid)).toBe(a);
  });

  test("同 id 的新对象覆盖旧对象，但数字不变", () => {
    const index = new DataIndex();
    const a = make("louis");
    index.add(a);

    const a2 = make("louis");
    index.add(a2);
    expect(index.at(a.uid)).toBe(a2);
  });

  test("同 id 替换数据时重新登记旧帧 uid", () => {
    const index = new DataIndex();
    const a = make("louis", ["1"]);
    index.add(a);
    const a2 = make("louis", ["1"]);
    index.add(a2);
    expect(index.at(a.uid)).toBe(a2);
    expect(index.frame_by_uid(a.frames["1"].uid)).toBe(a2.frames["1"]);
    expect(index.data_by_frame_uid(a.frames["1"].uid)).toBe(a2);
  });

  test("uid 冲突会直接抛错", () => {
    const index = new DataIndex();
    index.add(make("a", [], 42));
    expect(() => index.add(make("b", [], 42))).toThrow(/collision/);
  });

  test("frame_by_uid 全局查询", () => {
    const index = new DataIndex();
    const d = make("louis", ["10", "2", "1"]);
    index.add(d);
    expect(index.frame_by_uid(d.frames["2"].uid)).toBe(d.frames["2"]);
    expect(index.data_by_frame_uid(d.frames["2"].uid)).toBe(d);
    expect(index.frame_by_uid(0)).toBeUndefined();
  });

  test("帧 uid 由 data.id + frame.id 生成", () => {
    const d = make("louis", ["10", "2", "1"]);
    expect(d.frames["1"].uid).toBe(hash_string_53("louis\0" + "1"));
    expect(d.frames["10"].uid).toBe(hash_string_53("louis\0" + "10"));
    expect(d.frames["2"].uid).toBe(hash_string_53("louis\0" + "2"));
    expect(Number.isSafeInteger(d.frames["2"].uid)).toBe(true);
  });

  test("不同 data 的同名帧拥有不同 uid", () => {
    const a = make("a", ["0"]);
    const b = make("b", ["0"]);
    expect(a.frames["0"].uid).not.toBe(b.frames["0"].uid);
  });

  test("帧 uid 全局冲突会直接抛错", () => {
    const index = new DataIndex();
    const a = make("a", ["0"]);
    const b = make("b", ["0"]);
    b.frames["0"].uid = a.frames["0"].uid;
    index.add(a);
    expect(() => index.add(b)).toThrow(/frame uid collision/);
  });

  test("DataIndex 不修改帧的 JSON / Object.keys", () => {
    const d = make("louis", ["1", "2"]);
    const before = JSON.stringify(d.frames);
    const keys = Object.keys(d.frames["1"]);
    const index = new DataIndex();
    index.add(d);

    expect(JSON.stringify(d.frames)).toBe(before);
    expect(Object.keys(d.frames["1"])).toEqual(keys);
  });

  test("同一帧对象挂多个 key 时只登记一次 uid", () => {
    const d = make("louis", ["1", "2"]);
    const shared = d.frames["1"];
    d.frames["2"] = shared;

    const index = new DataIndex();
    index.add(d);
    expect(index.frame_by_uid(shared.uid)).toBe(shared);
  });

  test("opoint 索引", () => {
    const index = new DataIndex();
    const op_a = { id: "op_a" } as unknown as IOpointInfo;
    const op_b = { id: "op_b" } as unknown as IOpointInfo;
    const frame = { id: "1", opoint: [op_b] } as unknown as IFrameInfo;
    const d = {
      uid: hash_string("d"),
      id: "d",
      frames: { "1": frame },
      base: { brokens: [op_a] },
    } as unknown as IEntityData;
    stamp_entity_frame_uids(d);
    index.add(d);

    const num_a = index.opoint_num(op_a);
    const num_b = index.opoint_num(op_b);
    expect(num_a).toBeGreaterThan(0);
    expect(num_b).toBeGreaterThan(0);
    expect(num_a).not.toBe(num_b);
    expect(index.opoint_at(num_a)).toBe(op_a);
    expect(index.opoint_at(num_b)).toBe(op_b);
    expect(index.opoint_num({} as IOpointInfo)).toBe(0);
  });

  test("register_opoint 兜底", () => {
    const index = new DataIndex();
    const op = { id: "runtime" } as unknown as IOpointInfo;
    expect(index.opoint_num(op)).toBe(0);
    const id = index.register_opoint(op);
    expect(id).toBeGreaterThan(0);
    expect(index.opoint_num(op)).toBe(id);
    expect(index.opoint_at(id)).toBe(op);
    expect(index.register_opoint(op)).toBe(id);
  });
});
