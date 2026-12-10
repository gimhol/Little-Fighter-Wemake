import { GK } from "@/LFW/defines";
import { Callbacks } from "@/LFW/base/Callbacks";
import { PrevMap, PrevSet } from "@/LFW/base/PrevMap";
import { BaseController } from "@/LFW/controller/BaseController";
import { SummaryMgr } from "@/LFW/entity/SummaryMgr";
import { hash_world_parts } from "@/LFW/rollback/state_hash";
import { Randoming } from "@/LFW/helper/Randoming";
import { Item } from "@/LFW/stage/Item";
import { WorldDataset } from "@/LFW/WorldDataset";
import type { Entity } from "@/LFW/entity/Entity";
import type { World } from "@/LFW/World";

function fake_entity(): Entity {
  const players = new Map();
  return {
    lfw: { players, player: (id: string) => ({ id }) },
    world: {
      dataset: { key_hit_duration: 10, double_click_interval: 30 },
    },
    frame: {},
    prev_frame: {},
    data: {},
    state: 0,
    hp: 1,
    mp: 0,
    facing: 1,
    team: "t",
    transforms: null,
    position: { x: 0, y: 0, z: 0 },
  } as unknown as Entity;
}

describe("rollback snapshot: controller", () => {
  test("BaseController 状态可完整往返", () => {
    const entity = fake_entity();
    const a = new BaseController("p1", entity);
    a.start(GK.L, GK.d);
    a.keys.L.hit(7, 0.5);
    a.keys.j.hit(3, 1);
    a.keys.j.use();
    a.dbc.L.press(12, { fstate: 1, facing: 1 } as never, 30);
    a.disabled = false;

    const snap = a.to_snapshot();
    expect(snap.kind).toBe("invalid");
    expect(snap.player_id).toBe("p1");
    expect(snap.queue.length).toBe(2);
    expect(snap.keys[0][0]).toBe(7);
    expect(snap.keys[5][2]).toBe(1);

    const b = new BaseController("p2", entity);
    b.read_snapshot(snap);
    expect(b.player_id).toBe("p1");
    expect(b.to_snapshot()).toEqual(snap);
    expect(b.queue.length).toBe(2);
  });

  test("控制器计时是按键判定的基准，必须一起还原", () => {
    const entity = fake_entity();
    const a = new BaseController("p1", entity);
    a.update();
    a.update();
    a.keys.L.hit(a.time, 1);
    const snap = a.to_snapshot();
    const b = new BaseController("p1", entity);
    b.read_snapshot(snap);
    expect(b.time).toBe(a.time);
    expect(b.keys.L.is_hit()).toBe(true);
  });
});

describe("rollback snapshot: PrevMap / PrevSet", () => {
  test("PrevMap 已提交内容可还原", () => {
    const map = new PrevMap<string, { hp: number }>();
    map.begin(); map.set("team_1", { hp: 10 }); map.commit();
    const snap = map.to_snapshot();
    expect(snap.length).toBe(1);

    map.read_snapshot([]);
    expect(map.size).toBe(0);
    map.read_snapshot(snap);
    expect(map.size).toBe(1);
    expect(map.get("team_1")).toEqual({ hp: 10 });

    map.begin();
    expect(map.draft("team_1")).toBeUndefined();
    map.commit();
    expect(map.size).toBe(0);
  });

  test("PrevSet 已提交内容可还原", () => {
    const set = new PrevSet<string>();
    set.begin(); set.add("a"); set.commit();
    const snap = set.to_snapshot();
    set.read_snapshot([]);
    expect(set.size).toBe(0);
    set.read_snapshot(snap);
    expect(set.has("a")).toBe(true);
    expect(set.size).toBe(1);
  });
});

describe("rollback snapshot: world dataset", () => {
  test("restore 直接写底层字段，不触发变更回调", () => {
    const ds = new WorldDataset();
    const before = ds.dump_dataset();
    const changed: string[] = [];
    ds.on_dataset_change = (k) => changed.push(k);

    ds.gravity = 9.876;
    expect(changed).toEqual(["gravity"]);

    ds.restore(before);
    expect(changed).toEqual(["gravity"]);
    expect(ds.dump_dataset()).toEqual(before);
  });
});

function fake_mt() {
  return { mark: "", range: () => 0 } as unknown as {
    mark: string;
    range: (l: number, r: number) => number;
  };
}

function fake_stage(datas: {
  find?: (id: string) => unknown;
  get_randoming_by_group?: (id: string) => unknown;
  entities?: Map<string, unknown>;
}) {
  return {
    data: { phases: [] as unknown[] },
    lfw: {
      mt: fake_mt(),
      datas: {
        find: datas.find ?? (() => void 0),
        get_randoming_by_group: datas.get_randoming_by_group ?? (() => { throw new Error("unexpected"); }),
      },
    },
    world: {
      find_entity: (id: string) => datas.entities?.get(id),
    },
  };
}

describe("rollback snapshot: Randoming", () => {
  test("抽取池剩余内容与 taken 可还原", () => {
    const src = ["a", "b", "c"];
    const rand = new Randoming<string>("t", src, fake_mt() as never);
    rand.get();
    const snap = rand.to_snapshot();
    rand.get();
    rand.get();
    rand.read_snapshot(snap);
    expect(rand.to_snapshot()).toEqual(snap);
  });
});

describe("rollback snapshot: Item", () => {
  test("固定 oid 的刷怪器状态可往返", () => {
    const data = { id: "e1", type: 0, base: {} };
    const info = { id: "e1", times: 3, x: 0, range_x: 0 } as never;
    const phase = { objects: [info] } as never;
    const stage = fake_stage({ find: (id) => (id === "e1" ? data : void 0) }) as never;
    const stage_data = (stage as unknown as { data: { phases: unknown[] } }).data;
    stage_data.phases = [phase];

    const item = new Item(stage, phase, info);
    const snap = item.to_snapshot();
    expect(snap.data_id).toBe("e1");
    expect(snap.times).toBe(3);

    item.times = 1;
    item.release();
    item.end_delay.add();
    item.read_snapshot(snap);
    expect(item.to_snapshot()).toEqual(snap);
    expect(item.released).toBe(false);
  });

  test("随机 oid 池（含共享池）状态可往返", () => {
    const pool = new Randoming<{ id: string }>("pool", [{ id: "a" }, { id: "b" }], fake_mt() as never);
    const info = { id: ["grp"], times: 1 } as never;
    const phase = { objects: [info] } as never;
    const stage = fake_stage({ get_randoming_by_group: () => pool }) as never;
    (stage as unknown as { data: { phases: unknown[] } }).data.phases = [phase];

    const item = new Item(stage, phase, info);
    item.randoming!.get().get();
    const snap = item.to_snapshot();
    expect(snap.randomings.length).toBe(2);

    item.randoming!.get().get();
    item.read_snapshot(snap);
    expect(item.to_snapshot()).toEqual(snap);
  });

  test("已生成实体的订阅随快照重建", () => {
    const info = { id: "e1", times: 1 } as never;
    const phase = { objects: [info] } as never;
    const entity = {
      id: "e1",
      callbacks: new Callbacks<Record<string, (...args: never[]) => void>>(),
    };
    const entities = new Map<string, unknown>([["e1", entity]]);
    const stage = fake_stage({
      find: () => ({ id: "e1" }),
      entities,
    }) as never;
    (stage as unknown as { data: { phases: unknown[] } }).data.phases = [phase];

    const item = new Item(stage, phase, info);
    item.objects.add(entity as never);
    entity.callbacks.add(item.entity_callback as never);
    const snap = item.to_snapshot();
    expect(snap.objects).toEqual(["e1"]);

    item.detach_entities();
    expect(item.objects.size).toBe(0);
    item.read_snapshot(snap);
    expect(item.objects.has(entity as never)).toBe(true);

    entity.callbacks.call("on_dead", entity as never);
    expect(item.objects.size).toBe(0);
  });
});

describe("rollback snapshot: SummaryMgr", () => {
  test("伤害/击杀统计可还原", () => {
    const mgr = new SummaryMgr();
    const a = { id: 1, team: 1 } as never;
    mgr.add_damage_sum(a, 10);
    mgr.add_kill_sum(a);
    const snap = mgr.to_snapshot();
    expect(snap.entities.length).toBeGreaterThan(0);

    mgr.add_damage_sum(a, 5);
    mgr.read_snapshot(snap);
    expect(mgr.get_entity(1).damage_sum).toBe(10);
    expect(mgr.get_entity(1).kill_sum).toBe(1);
  });
});

describe("rollback snapshot: state hash", () => {
  function fake_world() {
    return {
      lfw: { mt: { index: 0, times: 0, seed: 1 } },
      entities: [],
      ghosts: [],
      game_time: 0,
      alive_players_count: 0,
      buffs: new Map(),
      stage: { phase_idx: 0, phase_time: 0, time: 0 },
    };
  }
  const parts = (world: ReturnType<typeof fake_world>) =>
    hash_world_parts(world as unknown as World);

  test("分项摘要能区分随机数漂移与世界状态漂移", () => {
    const world = fake_world();
    const base = parts(world);
    expect(parts(world)).toEqual(base);

    world.lfw.mt.times = 1;
    const rngOnly = parts(world);
    expect(rngOnly.rng).not.toBe(base.rng);
    expect(rngOnly.entities).toBe(base.entities);
    expect(rngOnly.world).toBe(base.world);
    expect(rngOnly.all).not.toBe(base.all);

    world.lfw.mt.times = 0;
    world.game_time = 5;
    const worldOnly = parts(world);
    expect(worldOnly.world).not.toBe(base.world);
    expect(worldOnly.rng).toBe(base.rng);
    expect(worldOnly.entities).toBe(base.entities);
  });
});
