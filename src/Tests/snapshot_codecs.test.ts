import { ByteWriter } from "@/LFW/utils/ByteWriter";
import { ByteReader } from "@/LFW/utils/ByteReader";
import { Buff } from "@/LFW/buff/Buff";
import { Summary } from "@/LFW/entity/Summary";
import { SummaryMgr } from "@/LFW/entity/SummaryMgr";
import { Randoming } from "@/LFW/helper/Randoming";
import { WorldDataset } from "@/LFW/WorldDataset";
import { CountdownValue } from "@/LFW/utils/CountdownValue";
import { RecoveringValue } from "@/LFW/utils/RecoveringValue";
import { PrevMap, PrevSet } from "@/LFW/base/PrevMap";
import { team_situation_read, team_situation_write } from "@/LFW/rollback/team_situation";
import type { ITeamSituation } from "@/LFW/World";
import type { Entity } from "@/LFW/entity/Entity";

class TestBuff extends Buff {}

function roundtrip<T>(a: T, make: () => T): T {
  const view = new DataView(new ArrayBuffer(1024));
  (a as unknown as { write(w: ByteWriter): void }).write(new ByteWriter(view));
  const b = make();
  (b as unknown as { read(r: ByteReader): void }).read(new ByteReader(view));
  return b;
}

describe("rollback codecs", () => {
  test("Buff 往返", () => {
    const e5 = { id: 5 } as unknown as Entity;
    const entity_map = new Map<number, Entity>([[5, e5]]);
    const world = {
      find_entity: (id: number) => entity_map.get(id),
    };
    const lfw = { world };
    const a = new TestBuff(lfw as never, "b1", 1);
    const A = a as unknown as {
      _attacker_id: number;
      _victims: number[];
      _ticker: { value: number; min: number; max: number };
      _lifetime: { value: number; min: number; max: number };
      _effects: Map<number, Entity>;
      _mounted: boolean;
    };
    A._attacker_id = 5;
    a.level = 7;
    A._mounted = true;
    A._victims.push(7, 9);
    A._ticker.value = 3;
    A._ticker.min = 1;
    A._ticker.max = 10;
    A._lifetime.value = 4;
    A._lifetime.min = 0;
    A._lifetime.max = 20;
    A._effects.set(7, e5);

    const b = roundtrip(a, () => new TestBuff(lfw as never, "b1", 1));
    const B = b as unknown as {
      _mounted: boolean;
      _ticker: { value: number };
      _lifetime: { value: number };
      _effects: Map<number, Entity>;
    };
    expect(b.level).toBe(7);
    expect(b.attacter).toBe(e5);
    expect(b.victims).toEqual([7, 9]);
    expect(B._mounted).toBe(true);
    expect(B._ticker.value).toBe(3);
    expect(B._lifetime.value).toBe(4);
    expect(B._effects.get(7)).toBe(e5);
  });

  test("Summary 往返", () => {
    const a = new Summary(42);
    a.damage_sum = 10;
    a.kill_sum = 2;
    a.picking_sum = 3;
    a.hp_lost = 4;
    a.mp_usage = 5;
    const b = roundtrip(a, () => new Summary(0));
    expect(b.id).toBe(42);
    expect(b.damage_sum).toBe(10);
    expect(b.kill_sum).toBe(2);
    expect(b.picking_sum).toBe(3);
    expect(b.hp_lost).toBe(4);
    expect(b.mp_usage).toBe(5);

    const c = new Summary("team_x");
    c.kill_sum = 9;
    const d = roundtrip(c, () => new Summary(""));
    expect(d.id).toBe("team_x");
    expect(d.kill_sum).toBe(9);
  });

  test("SummaryMgr 往返并清掉多余条目", () => {
    const a = new SummaryMgr();
    a.get_entity(1).damage_sum = 10;
    a.get_entity(2).kill_sum = 3;
    a.get_team(3).hp_lost = 5;
    const b = roundtrip(a, () => {
      const mgr = new SummaryMgr();
      mgr.get_entity(9).damage_sum = 99;
      return mgr;
    });
    expect(b.get_entity(1).damage_sum).toBe(10);
    expect(b.get_entity(2).kill_sum).toBe(3);
    expect(b.get_team(3).hp_lost).toBe(5);
    const entities = (b as unknown as { _entities: Map<number, Summary> })._entities;
    expect(entities.has(9)).toBe(false);
    expect(b.get_entity(9).id).toBe(9);
    expect(b.get_entity(9).damage_sum).toBe(0);
  });

  test("RecoveringValue 往返", () => {
    const a = new RecoveringValue();
    a.value = 40;
    a.max = 100;
    a.delta = 3;
    a.ticks = 5;
    a.update(2);
    const b = roundtrip(a, () => new RecoveringValue());
    expect(b.value).toBe(40);
    expect(b.max).toBe(100);
    expect(b.delta).toBe(3);
    expect(b.ticks).toBe(5);
    b.update(3);
    expect(b.value).toBe(43);
  });

  test("RecoveringValue 按 tick 恢复并封顶", () => {
    const a = new RecoveringValue();
    a.max = 10;
    a.delta = 3;
    a.ticks = 2;
    a.update(1);
    expect(a.value).toBe(0);
    a.update(1);
    expect(a.value).toBe(3);
    a.update(1);
    expect(a.value).toBe(3);
    a.update(1);
    expect(a.value).toBe(6);
    a.update(1);
    a.update(1);
    expect(a.value).toBe(9);
    a.update(1);
    a.update(1);
    expect(a.value).toBe(10);
  });

  test("CountdownValue 往返", () => {
    const a = new CountdownValue();
    a.value = 30;
    a.max = 100;
    const b = roundtrip(a, () => new CountdownValue());
    expect(b.value).toBe(30);
    expect(b.max).toBe(100);
  });

  test("CountdownValue 按帧递减且可禁用", () => {
    const a = new CountdownValue();
    a.max = 10;
    a.value = 5;
    a.update(2, false);
    expect(a.value).toBe(5);
    a.update(2, true);
    expect(a.value).toBe(3);
    a.update(10, true);
    expect(a.value).toBe(0);
  });

  test("Randoming 往返", () => {
    const a = Randoming.create("rng", [10, 20, 30]);
    const A = a as unknown as { cur: number[]; taken: number | null };
    A.cur = [20, 30];
    A.taken = 10;
    const b = roundtrip(a, () => Randoming.create("rng", [10, 20, 30]));
    const B = b as unknown as { cur: number[]; taken: number | null };
    expect(B.cur).toEqual([20, 30]);
    expect(B.taken).toBe(10);

    const c = Randoming.create("rng2", [1, 2]);
    const C = c as unknown as { cur: number[]; taken: number | null };
    C.cur = [];
    C.taken = null;
    const d = roundtrip(c, () => Randoming.create("rng2", [1, 2]));
    const D = d as unknown as { cur: number[]; taken: number | null };
    expect(D.cur).toEqual([]);
    expect(D.taken).toBeNull();
  });

  test("WorldDataset 往返", () => {
    const a = new WorldDataset();
    a.gravity = 1.234;
    a.hp_max = 777;
    a.weapon_rain_oids = "abc";
    a.weapon_rain_groups = "xyz";
    const b = roundtrip(a, () => new WorldDataset());
    expect(b.dump_dataset()).toEqual(a.dump_dataset());
  });

  test("PrevMap / PrevSet 与 ITeamSituation 往返", () => {
    const map = new PrevMap<number, ITeamSituation>();
    map.begin();
    map.set(1, { team: 1, hp_max: 100, hp_r: 80, hp: 60, alives: 2, reserve: 1 });
    map.set(2, { team: 2, hp_max: 200, hp_r: 150, hp: 100, alives: 1, reserve: 0 });
    map.commit();
    const set = new PrevSet<number>();
    set.begin();
    set.add(1);
    set.add(2);
    set.commit();

    const view = new DataView(new ArrayBuffer(1024));
    const writer = new ByteWriter(view);
    map.write(writer, (w, k) => w.f64(k), team_situation_write);
    set.write(writer, (w, v) => w.f64(v));

    const map2 = new PrevMap<number, ITeamSituation>();
    const set2 = new PrevSet<number>();
    const reader = new ByteReader(view);
    map2.read(reader, (r) => r.f64(), team_situation_read);
    set2.read(reader, (r) => r.f64());
    expect(reader.off).toBe(writer.off);
    expect([...map2.curr.entries()]).toEqual([...map.curr.entries()]);
    expect([...set2.curr]).toEqual([...set.curr]);
  });
});
