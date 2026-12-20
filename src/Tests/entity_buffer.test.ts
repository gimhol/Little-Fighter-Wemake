import { BaseController } from "@/LFW/controller/BaseController";
import { DataIndex } from "@/LFW/loader/DataIndex";
import { entity_data_uid, stamp_entity_frame_uids } from "@/LFW/defines/IEntityData";
import { Entity } from "@/LFW/entity/Entity";
import { TerrainWorld } from "@/LFW/terrain/TerrainWorld";
import { ENTITY_STATES } from "@/LFW/state/ENTITY_STATES";
import { WorldDataset } from "@/LFW/WorldDataset";
import {
  EntityEnum,
  FrameId,
  ItrKind,
  UNSET_NUMBER,
  terrain_info_new,
  type IEntityData,
  type IFrameInfo,
  type IOpointInfo,
} from "@/LFW/defines";
import type { World } from "@/LFW/World";
import { ByteWriter } from "@/LFW/utils/ByteWriter";
import { ByteReader } from "@/LFW/utils/ByteReader";

function make_fixture() {
  const index = new DataIndex();
  const opoint = { id: "test_opoint" } as unknown as IOpointInfo;
  const frame0 = { id: "0" } as unknown as IFrameInfo;
  const frame1 = { id: "1" } as unknown as IFrameInfo;
  const frame2_0 = { id: "0" } as unknown as IFrameInfo;
  const terrain_info = terrain_info_new();
  terrain_info.id = "t1";
  terrain_info.x1 = 0;
  terrain_info.x2 = 100;
  terrain_info.z1 = 0;
  terrain_info.z2 = 100;
  const terrain = new TerrainWorld([terrain_info]);
  const data = {
    uid: entity_data_uid("test_entity"),
    id: "test_entity",
    type: EntityEnum.Fighter,
    base: {
      brokens: [opoint],
      drink: { hp_h_ticks: 10, hp_r_ticks: 20, mp_h_ticks: 30 },
    },
    frames: { "0": frame0, "1": frame1 },
  } as unknown as IEntityData;
  const data2 = {
    uid: entity_data_uid("test_entity_2"),
    id: "test_entity_2",
    type: EntityEnum.Fighter,
    base: {},
    frames: { "0": frame2_0 },
  } as unknown as IEntityData;
  stamp_entity_frame_uids(data);
  stamp_entity_frame_uids(data2);
  index.add(data);
  index.add(data2);

  const datas = {
    data_at: (n: number) => index.at(n),
    frame_by_uid: (uid: number) => index.frame_by_uid(uid),
    opoint_num: (o: IOpointInfo) => index.opoint_num(o),
    opoint_at: (n: number) => index.opoint_at(n),
    register_opoint: (o: IOpointInfo) => index.register_opoint(o),
  };

  const collisions = new Map<number, { aid: number; itr: { kind: number } }>();
  collisions.set(42, { aid: 7, itr: { kind: ItrKind.Block } });
  const retained = new Map<number, number>();
  const released = new Map<number, number>();
  const store = {
    retain: (uid: number) => retained.set(uid, (retained.get(uid) ?? 0) + 1),
    release: (uid: number) => released.set(uid, (released.get(uid) ?? 0) + 1),
    get: (uid: number) => collisions.get(uid),
  };
  const entity_map = new Map<number, Entity>();
  let next_id = 0;
  const factory = {
    acquire_ctrl: (
      Cls: new (pid: string, e: Entity) => BaseController,
      pid: string,
      e: Entity,
    ) => new Cls(pid, e),
    release_ctrl: () => {},
  };
  const lfw = {
    players: new Map(),
    factory,
    datas,
    get new_id() {
      return ++next_id;
    },
    get new_team() {
      return 1;
    },
  };
  const world = {
    dataset: new WorldDataset(),
    terrain,
    collision_store: store,
    entity_map,
    bg: { data: {} },
    lfw,
    find_entity: (id: number) => entity_map.get(id),
  } as unknown as World;
  return {
    world,
    data,
    data2,
    frame0,
    frame1,
    frame2_0,
    terrain_info,
    opoint,
    entity_map,
    store,
    retained,
    released,
  };
}

function make_entity(world: World, data: IEntityData) {
  return new Entity(world, data, undefined, (e) => new BaseController("p1", e));
}

describe("Entity: 字节快照往返", () => {
  test("write / read 能还原完整实体状态", () => {
    const fx = make_fixture();
    const a = make_entity(fx.world, fx.data);
    const b = make_entity(fx.world, fx.data);
    const c = make_entity(fx.world, fx.data);
    fx.entity_map.set(c.id, c);

    const A = a as any;
    A._name = "hero";
    A._team = 3;
    A._landing_frame = "1";
    A._after_blink = FrameId.Gone;
    const state = [...ENTITY_STATES.map.values()][0];
    if (state && state.state != null) A._state = state;
    A._opoints.push([fx.opoint, 4.25]);
    A.vrests.set(7, 42);
    A.blockers.add(7);
    A.superpunchs.add(8);
    A.collision_ids.push(5);
    A.collided_ids.push(6);
    A.latest_collided_attacker_id = 7;
    A.latest_collided_team = 9;
    A.copies.push(c.id);
    A.emitters.push(c.id);
    A.fuse_bys.push(c);
    A.catching = c;
    A.catcher = c;
    A.cpoint_dirty = 1;
    A.terrain = fx.terrain_info;
    A.dead_join = 1;
    A.dead_join_hp = 77;
    A.dead_join_team = 2;
    A.dead_join_reserve = 3;
    A.frame = fx.frame1;
    A.prev_frame = fx.frame0;
    a.reset_hp(100, 100, 80);
    a.reset_mp(50, 40);
    a.fall_value_max = 800;
    a.fall_value = 123;
    A._fall_value.delta = 4;
    A._fall_value.ticks = 7;
    A._fall_value.update(3);
    a.defend_value_max = 900;
    a.defend_value = 456;
    A._defend_value.delta = 5;
    A._defend_value.ticks = 8;
    A._defend_value.update(2);
    a.toughness_max = 1000;
    a.toughness = 789;
    A._toughness_value.delta = 6;
    A._toughness_value.ticks = 9;
    A._toughness_value.update(1);
    A._resting.max = 12;
    A._resting.value = 7;
    A._toughness_resting.max = 15;
    A._toughness_resting.value = 9;
    A.x = 12;
    A.y = 34;
    A.z = 56;
    A.vx = 1.5;
    A.vy = -2.5;
    A.vz = 0.25;
    A.facing = -1;
    A.variant = 2;
    A.transform_index = 1;
    A.wait = 5;
    A.marks.set("buff_x", "uid_1");
    A.ctrl.disabled = true;
    if (A.drink) {
      A.drink.hp_h_value = 12;
      A.drink.hp_h_total = 200;
      A.drink.hp_h = 50;
    }

    const pre = b as any;
    pre.vrests.set(998, 999);
    pre.blockers.add(998);
    pre.superpunchs.add(997);
    pre.collision_ids.push(999);
    pre.collided_ids.push(1000);

    const view = new DataView(new ArrayBuffer(4096));
    const writer = new ByteWriter(view);
    a.write(writer);
    const n = writer.off;
    expect(n).toBeGreaterThan(0);
    const reader = new ByteReader(view);
    b.read(reader);
    expect(reader.off).toBe(n);

    const view2 = new DataView(new ArrayBuffer(4096));
    const writer2 = new ByteWriter(view2);
    b.write(writer2);
    expect(new Uint8Array(view2.buffer, 0, writer2.off)).toEqual(
      new Uint8Array(view.buffer, 0, n),
    );
    const B = b as any;
    expect([...B.blockers]).toEqual([7]);
    expect([...B.superpunchs]).toEqual([8]);
    expect(b.frame).toBe(fx.frame1);
    expect(b.prev_frame).toBe(fx.frame0);
    expect(B._after_blink).toBe(FrameId.Gone);
    expect(B._landing_frame).toBe("1");
    expect(B._state).toBe(A._state);
    expect(B._opoints).toEqual(A._opoints);
    expect(B.vrests).toEqual(A.vrests);
    expect(b.collision_ids).toEqual([5]);
    expect(b.collided_ids).toEqual([6]);
    expect(B.latest_collided_attacker_id).toBe(7);
    expect(B.latest_collided_team).toBe(9);
    expect(b.cpoint_dirty).toBe(1);
    expect(b.terrain).toBe(fx.terrain_info);
    expect(b.catching).toBe(c);
    expect(b.catcher).toBe(c);
    expect(b.fall_value).toBe(123);
    expect(b.fall_value_max).toBe(800);
    expect(B._fall_value.delta).toBe(4);
    expect(B._fall_value.ticks).toBe(7);
    expect(b.defend_value).toBe(456);
    expect(b.defend_value_max).toBe(900);
    expect(B._defend_value.delta).toBe(5);
    expect(B._defend_value.ticks).toBe(8);
    expect(b.toughness).toBe(789);
    expect(b.toughness_max).toBe(1000);
    expect(B._toughness_value.delta).toBe(6);
    expect(B._toughness_value.ticks).toBe(9);
    expect(b.resting).toBe(7);
    expect(b.resting_max).toBe(12);
    expect(b.toughness_resting).toBe(9);
    expect(b.toughness_resting_max).toBe(15);
    B._fall_value.update(4);
    expect(b.fall_value).toBe(127);
    B._defend_value.update(6);
    expect(b.defend_value).toBe(461);
    B._toughness_value.update(8);
    expect(b.toughness).toBe(795);
  });

  test("frame / prev_frame 按原始 data 还原", () => {
    const fx = make_fixture();
    const a = make_entity(fx.world, fx.data);
    const b = make_entity(fx.world, fx.data);
    a.data = fx.data2;
    a.frame = fx.frame2_0;
    a.prev_frame = fx.frame0;

    const view = new DataView(new ArrayBuffer(4096));
    const writer = new ByteWriter(view);
    a.write(writer);
    const reader = new ByteReader(view);
    b.read(reader);

    expect(reader.off).toBe(writer.off);
    expect(b.data).toBe(fx.data2);
    expect(b.frame).toBe(fx.frame2_0);
    expect(b.prev_frame).toBe(fx.frame0);
  });

  test("detach_for_rollback 清空并释放碰撞与 vrest 引用", () => {
    const fx = make_fixture();
    const a = make_entity(fx.world, fx.data);
    const A = a as any;
    A.vrests.set(7, 42);
    A.blockers.add(7);
    A.superpunchs.add(8);
    A.collision_ids.push(5);
    A.collided_ids.push(6);

    a.detach_for_rollback();

    expect(A.vrests.size).toBe(0);
    expect(A.blockers.size).toBe(0);
    expect(A.superpunchs.size).toBe(0);
    expect(A.collision_ids).toEqual([]);
    expect(A.collided_ids).toEqual([]);
    expect(fx.released.get(42)).toBe(1);
    expect(fx.released.get(5)).toBe(1);
    expect(fx.released.get(6)).toBe(1);
  });

  test("add_collided 记录最近一次碰撞的攻击方并在 tick 清空后保留", () => {
    const fx = make_fixture();
    const a = make_entity(fx.world, fx.data);
    const A = a as any;

    A.add_collided(42, 7, 5);
    expect(A.latest_collided_attacker_id).toBe(7);
    expect(A.latest_collided_team).toBe(5);
    expect(fx.retained.get(42)).toBe(1);

    A.clear_collision_lists();
    expect(A.collided_ids).toEqual([]);
    expect(A.latest_collided_attacker_id).toBe(7);
    expect(A.latest_collided_team).toBe(5);
    expect(fx.released.get(42)).toBe(1);

    a.detach_for_rollback();
    expect(A.latest_collided_attacker_id).toBe(0);
    expect(A.latest_collided_team).toBe(UNSET_NUMBER);
  });

  test("reset 清空复用时遗留的缓存字段与计时器状态", () => {
    const fx = make_fixture();
    const a = make_entity(fx.world, fx.data);
    const A = a as any;
    A.aabb_min_x = 5;
    A.aabb_max_x = 6;
    A.aabb_min_z = 7;
    A.aabb_max_z = 8;
    A.l_len = 9;
    A.r_len = 10;
    A.land_vx = 11;
    A.land_vy = 12;
    A.land_vz = 13;
    A.prev_ground_y = 14;
    A._spawn_time = 15;
    A._atom_time = 16;
    A._hp_r_tick.set_lifes(5);
    A._resting.max = 21;
    A._resting.value = 22;
    A._toughness_resting.max = 23;
    A._toughness_resting.value = 24;
    A._fall_value.max = 10;
    A._fall_value.value = 0;
    A._fall_value.ticks = 5;
    A._fall_value.update(4);
    A._fall_value.max = 1;
    A._fall_value.value = 2;
    A._fall_value.delta = 3;
    A._defend_value.max = 10;
    A._defend_value.value = 0;
    A._defend_value.ticks = 5;
    A._defend_value.update(4);
    A._defend_value.max = 4;
    A._defend_value.value = 5;
    A._defend_value.delta = 6;
    A._toughness_value.max = 10;
    A._toughness_value.value = 0;
    A._toughness_value.ticks = 5;
    A._toughness_value.update(4);
    A._toughness_value.max = 7;
    A._toughness_value.value = 8;
    A._toughness_value.delta = 9;

    a.reset(fx.data);

    expect(A.aabb_min_x).toBe(0);
    expect(A.aabb_max_x).toBe(0);
    expect(A.aabb_min_z).toBe(0);
    expect(A.aabb_max_z).toBe(0);
    expect(A.l_len).toBe(0);
    expect(A.r_len).toBe(0);
    expect(A.land_vx).toBe(0);
    expect(A.land_vy).toBe(0);
    expect(A.land_vz).toBe(0);
    expect(A.prev_ground_y).toBe(0);
    expect(A._spawn_time).toBe(0);
    expect(A._atom_time).toBe(fx.world.dataset.atom_time);
    expect(A._hp_r_tick.lifes).toBe(Number.MAX_SAFE_INTEGER);
    expect(A._hp_r_tick.remains).toBe(Number.MAX_SAFE_INTEGER);
    expect(A._resting.value).toBe(0);
    expect(A._resting.max).toBe(fx.world.dataset.resting_max);
    expect(A._toughness_resting.value).toBe(0);
    expect(A._toughness_resting.max).toBe(0);
    expect(A._fall_value.value).toBe(fx.world.dataset.fall_value_max);
    expect(A._fall_value.max).toBe(fx.world.dataset.fall_value_max);
    expect(A._fall_value.delta).toBe(fx.world.dataset.fall_r_value);
    expect(A._fall_value.ticks).toBe(fx.world.dataset.fall_r_ticks);
    expect(A._defend_value.value).toBe(fx.world.dataset.defend_value_max);
    expect(A._defend_value.max).toBe(fx.world.dataset.defend_value_max);
    expect(A._defend_value.delta).toBe(fx.world.dataset.defend_r_value);
    expect(A._defend_value.ticks).toBe(fx.world.dataset.defend_r_ticks);
    expect(A._toughness_value.value).toBe(0);
    expect(A._toughness_value.max).toBe(0);
    expect(A._toughness_value.delta).toBe(fx.world.dataset.toughness_r_value);
    expect(A._toughness_value.ticks).toBe(fx.world.dataset.toughness_r_tick);
    A._fall_value.value = 0;
    A._fall_value.ticks = 5;
    A._fall_value.update(1);
    expect(A._fall_value.value).toBe(0);
    A._defend_value.value = 0;
    A._defend_value.ticks = 5;
    A._defend_value.update(1);
    expect(A._defend_value.value).toBe(0);
    A._toughness_value.max = 10;
    A._toughness_value.value = 0;
    A._toughness_value.ticks = 5;
    A._toughness_value.update(1);
    expect(A._toughness_value.value).toBe(0);
  });

  test("read 会还原控制器的 player_id 与 player", () => {
    const fx = make_fixture();
    const player = { id: "p1" } as never;
    fx.world.lfw.players.set("p1", player);
    const a = make_entity(fx.world, fx.data);
    const b = new Entity(
      fx.world,
      fx.data,
      undefined,
      (e) => new BaseController("p2", e),
    );

    const view = new DataView(new ArrayBuffer(4096));
    const writer = new ByteWriter(view);
    a.write(writer);

    const reader = new ByteReader(view);
    b.read(reader);
    expect(b.ctrl.player_id).toBe("p1");
    expect(b.ctrl.player).toBe(player);

    const view2 = new DataView(new ArrayBuffer(4096));
    const writer2 = new ByteWriter(view2);
    b.write(writer2);
    expect(new Uint8Array(view2.buffer, 0, writer2.off)).toEqual(
      new Uint8Array(view.buffer, 0, writer.off),
    );
  });
});
