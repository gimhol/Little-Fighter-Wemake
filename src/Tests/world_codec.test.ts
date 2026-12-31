import { World } from "@/LFW/World";
import { Entity } from "@/LFW/entity/Entity";
import { BaseController } from "@/LFW/controller/BaseController";
import { DataIndex } from "@/LFW/loader/DataIndex";
import { entity_data_uid, stamp_entity_frame_uids } from "@/LFW/defines/IEntityData";
import { Terrain } from "@/LFW/terrain/Terrain";
import { WorldDataset } from "@/LFW/WorldDataset";
import { CollisionStore } from "@/LFW/collision/CollisionStore";
import { Camera } from "@/LFW/Camera";
import { Times } from "@/LFW/utils/Times";
import { MersenneTwister } from "@/LFW/utils/math/MersenneTwister";
import { PrevMap, PrevSet } from "@/LFW/base/PrevMap";
import { ValBagStore } from "@/LFW/base/ValBagStore";
import { Callbacks } from "@/LFW/base/Callbacks";
import { EntityCounts } from "@/LFW/EntityCounts";
import { TeamSituation } from "@/LFW/TeamSituation";
import { ByteWriter } from "@/LFW/utils/ByteWriter";
import { ByteReader } from "@/LFW/utils/ByteReader";
import { SystemBase } from "@/LFW/system/SystemBase";
import {
  EntityEnum,
  terrain_info_new,
  type IEntityData,
  type IFrameInfo,
  type IOpointInfo,
} from "@/LFW/defines";

function make_data_fixture() {
  const index = new DataIndex();
  const opoint = { id: "test_opoint" } as unknown as IOpointInfo;
  const frame0 = { id: "0" } as unknown as IFrameInfo;
  const frame1 = { id: "1" } as unknown as IFrameInfo;
  const terrain_info = terrain_info_new();
  terrain_info.id = "t1";
  terrain_info.x1 = 0;
  terrain_info.x2 = 100;
  terrain_info.z1 = 0;
  terrain_info.z2 = 100;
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
  stamp_entity_frame_uids(data);
  index.add(data);
  const datas = {
    data_at: (n: number) => index.at(n),
    frame_by_uid: (uid: number) => index.frame_by_uid(uid),
    opoint_num: (o: IOpointInfo) => index.opoint_num(o),
    opoint_at: (n: number) => index.opoint_at(n),
    register_opoint: (o: IOpointInfo) => index.register_opoint(o),
    write_randomings: (w: ByteWriter) => w.u32(0),
    read_randomings: (r: ByteReader) => { r.u32(); },
  };
  return { datas, data, frame0, frame1, terrain_info };
}

class FakeBuff {
  readonly kind: string | number;
  readonly id: string;
  value = 0;
  victims: number[] = [];
  readonly world: World;
  constructor(world: World, kind: string | number, id: string) {
    this.world = world;
    this.kind = kind;
    this.id = id;
  }
  mount(): void {
    this.world.buffs.set(this.id, this as never);
  }
  write(w: ByteWriter): void {
    w.f64(this.value);
    w.u32_arr(this.victims);
  }
  read(r: ByteReader): void {
    this.value = r.f64();
    r.u32_arr(this.victims);
  }
}

class FakeSystem extends SystemBase {
  static override readonly TAGS = "FakeSystem";
  value = 0;
  override update(_dt: number): void { }
  override write(w: ByteWriter): void {
    super.write(w);
    w.f64(this.value);
  }
  override read(r: ByteReader): void {
    super.read(r);
    this.value = r.f64();
  }
}

function make_world(fx: ReturnType<typeof make_data_fixture>) {
  let id_counter = 1000;
  let team_counter = 0;
  const lfw: any = {
    players: new Map([["p1", {}]]),
    cmds: [],
    lcmds: [],
    broadcasts: [],
    write_keys(w: ByteWriter) { w.bool(false); },
    read_keys(r: ByteReader) { r.bool(); },
    game_mode: undefined,
    drinks: new Set<any>(),
    mt: new MersenneTwister(1),
    datas: fx.datas,
    weapons: {
      write_randomings(w: ByteWriter) {
        w.u32(0);
        w.u32(0);
      },
      read_randomings(r: ByteReader) {
        r.u32();
        r.u32();
      },
    },
    get id_counter() { return id_counter; },
    set id_counter(v: number) { id_counter = v; },
    get new_id() { return ++id_counter; },
    get team_counter() { return team_counter; },
    set team_counter(v: number) { team_counter = v; },
    get new_team() { return ++team_counter; },
  };
  const factory = {
    acquire_ctrl: (Cls: any, pid: string, e: Entity) => new Cls(pid, e),
    release_ctrl: () => {},
    recycle_entity: () => {},
    recycle_buff: () => {},
    create_entity: (world: World, data: IEntityData) =>
      new Entity(world, data, undefined, (e) => new BaseController("p1", e)),
    create_buff: (kind: string | number, l: any, id: string) =>
      new FakeBuff(l.world, kind, id),
  };
  lfw.factory = factory;
  const world = Object.create(World.prototype) as World;
  lfw.world = world;
  const stage: any = {
    is_stage_finish: false,
    is_chapter_finish: false,
    value: 0,
    write(w: ByteWriter) { w.f64(this.value); },
    read(r: ByteReader) { this.value = r.f64(); return true; },
  };
  const w = world as any;
  w.lfw = lfw;
  w.dataset = new WorldDataset();
  w.bg = { data: { id: "bg0", terrain: [fx.terrain_info] } };
  w._terrain = new Terrain([fx.terrain_info]);
  w._stage = stage;
  w.systems = [];
  w.camera = new Camera(world);
  w.collision_store = new CollisionStore(lfw);
  w.entity_map = new Map();
  w.entities = [];
  w.ghosts = [];
  w.puppets = new Map();
  w.puppet_teams = new Set();
  w.val_bags = new ValBagStore();
  w.buffs = new Map();
  w._dead_buffs = [];
  w._game_time = new Times();
  w._lifetime = 0;
  w._paused = 0;
  w._fn_locked = 0;
  w.alive_players_count = 0;
  w.alive_players_count_by_team = new Map();
  w.team_situations = new PrevMap();
  w._alive_teams = new PrevSet();
  w.fighter_counts = new EntityCounts(200);
  w.weapon_counts = new EntityCounts(750);
  w.alive_players_by_team = new Map();
  w._counts = new Map();
  w._entities_map = new Map();
  w._gones = new Set();
  w.pairs_compared = 0;
  w.restoring = false;
  w.callbacks = new Callbacks();
  w.renderer = { add_entity() {}, del_entity() {} };
  return { world, lfw, stage };
}

function add_entity(
  world: World,
  fx: ReturnType<typeof make_data_fixture>,
  id: number,
  ghost = false,
) {
  const e = new Entity(world, fx.data, undefined, (x) => new BaseController("p1", x));
  e.id = id;
  e.x = id * 10;
  e.y = id * 20;
  e.z = id * 30;
  e.frame = fx.frame1;
  e.prev_frame = fx.frame0;
  e.terrain = fx.terrain_info;
  (e as any)._name = `hero_${id}`;
  if (ghost) {
    (e as any)._ghosted = 1;
    world.ghosts.push(e);
  } else {
    world.entities.push(e);
  }
  world.entity_map.set(id, e);
  return e;
}

function write_world(world: World, frame = 42): { view: DataView; bytes: Uint8Array; off: number } {
  const view = new DataView(new ArrayBuffer(1 << 20));
  const writer = new ByteWriter(view);
  world.write(writer, frame);
  return { view, bytes: new Uint8Array(view.buffer, 0, writer.off), off: writer.off };
}

describe("World: 字节快照往返", () => {
  test("write / read 能还原世界状态", () => {
    const fx = make_data_fixture();
    const A = make_world(fx);
    const B = make_world(fx);
    const aw = A.world as any;
    const bw = B.world as any;

    const a1 = add_entity(A.world, fx, 1);
    add_entity(A.world, fx, 2, true);
    const buff1 = new FakeBuff(A.world, "buff_str", "b1");
    buff1.value = 42;
    buff1.victims = [1];
    buff1.mount();
    A.world.buffs.set("b1", buff1 as never);
    const buff2 = new FakeBuff(A.world, 99, "b2");
    buff2.value = 7;
    buff2.mount();
    A.world.buffs.set("b2", buff2 as never);
    a1.buffs.set("b1", buff1 as never);
    A.world.puppets.set("p1", a1);

    aw._lifetime = 321;
    aw._game_time.value = 45;
    aw._paused = 1;
    aw._fn_locked = 1;
    aw.alive_players_count = 2;
    aw.alive_players_count_by_team.set(1, 2);
    aw.weapon_counts.add(1500);
    aw.weapon_counts.add(1500);
    aw.weapon_counts.add(1500);
    aw.team_situations.begin();
    aw.team_situations.set(1, TeamSituation.create({ team: 1, hp_max: 100, hp_r: 80, hp: 60, alives: 2, reserve: 1 }));
    aw.team_situations.commit();
    aw._alive_teams.begin();
    aw._alive_teams.add(1);
    aw._alive_teams.commit();
    aw.puppet_teams.add(1);
    A.lfw.cmds.push("cmd1", "cmd2");
    A.lfw.lcmds.push("local");
    A.lfw.broadcasts.push("broadcast");
    A.lfw.game_mode = "gm" as never;
    A.lfw.id_counter = 700;
    A.lfw.team_counter = 3;
    A.lfw.mt.mark = "rng_mark";
    A.lfw.mt.float();
    A.lfw.mt.float();
    A.lfw.mt.float();
    aw.camera.x = 1;
    aw.camera.y = 2;
    aw.camera.target_x = 3;
    aw.camera.target_y = 4;
    aw.camera.vx = 5;
    aw.camera.vy = 6;
    aw.camera.zoom = 1.5;
    aw.camera.locked_x = 7;
    aw.camera.locked_y = 8;
    aw.camera.dested_x = 9;
    aw.camera.dested_y = 10;
    aw.dataset.difficulty = 0 as never;
    A.stage.value = 777;
    const systemA = new FakeSystem(A.world);
    systemA.value = 321;
    systemA.set_num("chance", 0.5);
    systemA.set_str("groups", "StageWeapon");
    A.world.systems.push(systemA);

    const systemB = new FakeSystem(B.world);
    systemB.value = -1;
    systemB.set_num("stale", 1);
    B.world.systems.push(systemB);

    const out = write_world(A.world, 42);
    const reader = new ByteReader(out.view, 0, out.off);
    expect(B.world.read(reader)).toBe(true);
    expect(reader.off).toBe(out.off);

    expect(aw._lifetime).toBe(321);
    expect(bw._lifetime).toBe(321);
    expect(bw._paused).toBe(1);
    expect(bw._fn_locked).toBe(1);
    expect(bw._game_time.value).toBe(45);
    expect(bw.alive_players_count).toBe(2);
    expect([...bw.alive_players_count_by_team.entries()]).toEqual([[1, 2]]);
    expect(bw.weapon_counts.total(1500)).toBe(3);
    expect(bw.team_situations.curr.get(1)?.hp).toBe(60);
    expect([...bw._alive_teams.curr]).toEqual([1]);
    expect([...bw.puppet_teams]).toEqual([1]);
    expect(B.lfw.cmds).toEqual(["cmd1", "cmd2"]);
    expect(B.lfw.lcmds).toEqual([]);
    expect(B.lfw.broadcasts).toEqual([]);
    expect(B.lfw.game_mode).toBe("gm");
    expect(B.lfw.id_counter).toBe(700);
    expect(B.lfw.team_counter).toBe(3);
    expect(B.lfw.mt.mark).toBe("rng_mark");
    expect(bw.camera.x).toBe(1);
    expect(bw.camera.locked_x).toBe(7);
    expect(bw.camera.dested_y).toBe(10);
    expect(bw.dataset.difficulty).toBe(0);
    expect(B.stage.value).toBe(777);
    expect(systemB.value).toBe(321);
    expect(systemB.num("chance")).toBe(0.5);
    expect(systemB.str("groups")).toBe("StageWeapon");
    expect(systemB.num("stale")).toBeUndefined();

    expect(B.world.entities.length).toBe(1);
    expect(B.world.ghosts.length).toBe(1);
    expect(B.world.entities[0].id).toBe(1);
    expect(B.world.entities[0].x).toBe(10);
    expect(B.world.entities[0].y).toBe(20);
    expect(B.world.entities[0].name).toBe("hero_1");
    expect(B.world.ghosts[0].id).toBe(2);
    expect(B.world.ghosts[0].x).toBe(20);
    expect(B.world.entity_map.get(2)).toBe(B.world.ghosts[0]);
    expect(B.world.puppets.get("p1")).toBe(B.world.entities[0]);
    expect(B.world.buffs.size).toBe(2);
    expect(B.world.buffs.get("b1")?.kind).toBe("buff_str");
    expect(B.world.buffs.get("b2")?.kind).toBe(99);
    expect(B.world.entities[0].buffs.get("b1")).toBe(B.world.buffs.get("b1"));

    const out2 = write_world(B.world, 42);
    expect(out2.off).toBe(out.off);
    expect(out2.bytes).toEqual(out.bytes);
  });

  test("puppets 的绑定顺序与完整成员会被还原", () => {
    const fx = make_data_fixture();
    const A = make_world(fx);
    const B = make_world(fx);

    const e1 = add_entity(A.world, fx, 1);
    const e2 = add_entity(A.world, fx, 2);
    A.lfw.players.set("p2", {});
    A.world.puppets.set("p2", e2);
    A.world.puppets.set("stranger", e2);
    A.world.puppets.set("p1", e1);

    const out = write_world(A.world);
    const reader = new ByteReader(out.view, 0, out.off);
    expect(B.world.read(reader)).toBe(true);
    expect(reader.off).toBe(out.off);
    expect([...B.world.puppets.keys()]).toEqual(["p2", "stranger", "p1"]);
    expect(B.world.puppets.get("p2")).toBe(B.world.entities[1]);
    expect(B.world.puppets.get("stranger")).toBe(B.world.entities[1]);
    expect(B.world.puppets.get("p1")).toBe(B.world.entities[0]);
  });

  test("step 每帧推进 lifetime 并清空指令与广播", () => {
    const fx = make_data_fixture();
    const { world, lfw } = make_world(fx);
    (world as any)._step = () => { };
    lfw.cmds.push("cmd");
    lfw.lcmds.push("lcmd");
    lfw.broadcasts.push("bc");

    world.step();
    expect(world.lifetime).toBe(1);
    expect(lfw.cmds).toEqual([]);
    expect(lfw.lcmds).toEqual([]);
    expect(lfw.broadcasts).toEqual([]);
  });

  test("safe 为 0 或 bg 不一致时拒绝读取", () => {
    const fx = make_data_fixture();
    const A = make_world(fx);
    const B = make_world(fx);
    A.stage.is_stage_finish = true;
    const out = write_world(A.world);
    const reader = new ByteReader(out.view, 0, out.off);
    expect(B.world.read(reader)).toBe(false);
    expect((B.world as any)._lifetime).toBe(0);

    const C = make_world(fx);
    const D = make_world(fx);
    (C.world as any)._lifetime = 55;
    (D.world as any)._lifetime = 66;
    const out2 = write_world(C.world);
    (D.world as any).bg.data.id = "other_bg";
    const reader2 = new ByteReader(out2.view, 0, out2.off);
    expect(D.world.read(reader2)).toBe(false);
    expect((D.world as any)._lifetime).toBe(66);
  });
});
