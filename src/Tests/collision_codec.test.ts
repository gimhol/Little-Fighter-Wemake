import { ByteReader } from "@/LFW/utils/ByteReader";
import { ByteWriter } from "@/LFW/utils/ByteWriter";
import { CollisionStore } from "@/LFW/collision/CollisionStore";
import { collision_new } from "@/LFW/collision/Collision";
import { DataIndex } from "@/LFW/loader/DataIndex";
import { entity_data_uid, stamp_entity_frame_uids } from "@/LFW/defines/IEntityData";
import { WorldDataset } from "@/LFW/WorldDataset";
import {
  EntityEnum,
  ItrEffect,
  ItrKind,
  type IBdyInfo,
  type IEntityData,
  type IFrameInfo,
  type IItrInfo,
} from "@/LFW/defines";
import type { Entity } from "@/LFW/entity/Entity";

function make_fixture() {
  const index = new DataIndex();
  const itr = { kind: ItrKind.Normal } as unknown as IItrInfo;
  const bdy = {} as unknown as IBdyInfo;
  const frame_a = { id: "a0", itr: [itr] } as unknown as IFrameInfo;
  const frame_b = { id: "b0", bdy: [bdy] } as unknown as IFrameInfo;
  const data_a = {
    uid: entity_data_uid("data_a"),
    id: "data_a",
    type: EntityEnum.Fighter,
    base: {},
    frames: { a0: frame_a },
  } as unknown as IEntityData;
  const data_b = {
    uid: entity_data_uid("data_b"),
    id: "data_b",
    type: EntityEnum.Fighter,
    base: {},
    frames: { b0: frame_b },
  } as unknown as IEntityData;
  stamp_entity_frame_uids(data_a);
  stamp_entity_frame_uids(data_b);
  index.add(data_a);
  index.add(data_b);
  const datas = {
    find: (id: string) =>
      id === data_a.id ? data_a : id === data_b.id ? data_b : undefined,
    data_num: (d: IEntityData) => index.num_of(d),
    data_at: (n: number) => index.at(n),
    frame_index: (d: IEntityData, frame_id: string) => index.frame_index(d, frame_id),
    frame_at: (d: IEntityData, i: number) => index.frame_at(d, i),
    frame_by_uid: (uid: number) => index.frame_by_uid(uid),
  };
  let next_id = 100;
  const lfw: any = {
    datas,
    world: null,
    get new_id() {
      return ++next_id;
    },
  };
  const store = new CollisionStore(lfw);
  const attacker: any = {
    id: 1,
    lfw,
    world: null,
    data: data_a,
    frame: frame_a,
    x: 1,
    y: 2,
    z: 3,
    marks: new Set(),
  };
  const victim: any = {
    id: 2,
    lfw,
    world: null,
    data: data_b,
    frame: frame_b,
    x: 4,
    y: 5,
    z: 6,
    marks: new Set(),
  };
  const entity_map = new Map<number, Entity>([
    [1, attacker],
    [2, victim],
  ]);
  const world: any = {
    lfw,
    collision_store: store,
    dataset: new WorldDataset(),
    find_entity: (id: number) => entity_map.get(id),
    get_bounding: () => ({ left: 0, right: 0, top: 0, bottom: 0 }),
  };
  lfw.world = world;
  attacker.world = world;
  victim.world = world;
  const c = collision_new({
    attacker,
    victim,
    itr,
    bdy,
    aframe: frame_a,
    bframe: frame_b,
    itr_index: 0,
    bdy_index: 0,
  });
  return { lfw, store, attacker, victim, frame_a, frame_b, itr, bdy, c };
}

describe("CollisionStore codec", () => {
  test("store 往返能还原碰撞", () => {
    const fx = make_fixture();
    const c = fx.c;
    c.ax = 1.5;
    c.dz = -7;
    c.rest = 12;
    c.mutual = true;
    fx.store.add(c);
    fx.store.retain(c.uid);
    fx.store.retain(c.uid);

    const view = new DataView(new ArrayBuffer(4096));
    const writer = new ByteWriter(view);
    fx.store.write(writer);
    const reader = new ByteReader(view);
    fx.store.read(reader);
    expect(reader.off).toBe(writer.off);

    const got = fx.store.get(c.uid);
    expect(got).toBeTruthy();
    expect(got!.attacker).toBe(fx.attacker);
    expect(got!.victim).toBe(fx.victim);
    expect(got!.aframe).toBe(fx.frame_a);
    expect(got!.bframe).toBe(fx.frame_b);
    expect(got!.itr).toBe(fx.itr);
    expect(got!.bdy).toBe(fx.bdy);
    expect(got!.ax).toBe(1.5);
    expect(got!.dz).toBe(-7);
    expect(got!.rest).toBe(12);
    expect(got!.mutual).toBe(true);

    const view2 = new DataView(new ArrayBuffer(4096));
    const writer2 = new ByteWriter(view2);
    fx.store.write(writer2);
    expect(new Uint8Array(view2.buffer, 0, writer2.off)).toEqual(
      new Uint8Array(view.buffer, 0, writer.off),
    );
  });

  test("WeaponSwing 碰撞还原创建时解析的 prefab", () => {
    const fx = make_fixture();
    const base = { kind: ItrKind.WeaponSwing } as unknown as IItrInfo;
    (fx.frame_a.itr as IItrInfo[])[0] = base;
    (fx.attacker.data as unknown as { itr_prefabs?: Record<string, IItrInfo> }).itr_prefabs = {
      p1: { kind: ItrKind.Normal, effect: ItrEffect.Fire } as unknown as IItrInfo,
    };
    (fx.attacker as any).bearer = { frame: { wpoint: { attacking: "p1" } } };

    const c = collision_new({
      attacker: fx.attacker,
      victim: fx.victim,
      itr: base,
      bdy: fx.bdy,
      aframe: fx.frame_a,
      bframe: fx.frame_b,
      itr_index: 0,
      bdy_index: 0,
    });
    expect(c.itr.kind).toBe(ItrKind.Normal);
    expect(c.itr.effect).toBe(ItrEffect.Fire);
    expect(c.swing_prefab).toBe("p1");
    fx.store.add(c);
    fx.store.retain(c.uid);

    const view = new DataView(new ArrayBuffer(4096));
    const writer = new ByteWriter(view);
    fx.store.write(writer);

    (fx.attacker as any).bearer = { frame: {} };
    const reader = new ByteReader(view, 0, writer.off);
    fx.store.read(reader);
    expect(reader.off).toBe(writer.off);

    const got = fx.store.get(c.uid)!;
    expect(got.itr.kind).toBe(ItrKind.Normal);
    expect(got.itr.effect).toBe(ItrEffect.Fire);
    expect(got.swing_prefab).toBe("p1");
  });

  test("空 store 往返", () => {
    const fx = make_fixture();
    const view = new DataView(new ArrayBuffer(64));
    const writer = new ByteWriter(view);
    fx.store.write(writer);
    const reader = new ByteReader(view);
    fx.store.read(reader);
    expect(reader.off).toBe(writer.off);
    expect(fx.store.get(1)).toBeUndefined();
  });
});
