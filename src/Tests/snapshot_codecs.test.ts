import { ByteWriter } from "@/LFW/utils/ByteWriter";
import { ByteReader } from "@/LFW/utils/ByteReader";
import { Buff } from "@/LFW/buff/Buff";
import { Summary } from "@/LFW/entity/Summary";
import { SummaryMgr } from "@/LFW/entity/SummaryMgr";
import { Randoming } from "@/LFW/helper/Randoming";
import { WorldDataset } from "@/LFW/WorldDataset";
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
    expect(b.to_snapshot()).toEqual(a.to_snapshot());
    expect(b.attacter).toBe(e5);
  });

  test("Summary 往返", () => {
    const a = new Summary(42);
    a.damage_sum = 10;
    a.kill_sum = 2;
    a.picking_sum = 3;
    a.hp_lost = 4;
    a.mp_usage = 5;
    const b = roundtrip(a, () => new Summary(0));
    expect(b.to_snapshot()).toEqual(a.to_snapshot());

    const c = new Summary("team_x");
    c.kill_sum = 9;
    const d = roundtrip(c, () => new Summary(""));
    expect(d.to_snapshot()).toEqual(c.to_snapshot());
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
    const sa = a.to_snapshot();
    const sb = b.to_snapshot();
    expect(sb.entities.find(([id]) => id === 1)).toEqual(
      sa.entities.find(([id]) => id === 1),
    );
    expect(sb.entities.find(([id]) => id === 2)).toEqual(
      sa.entities.find(([id]) => id === 2),
    );
    expect(sb.teams.find(([team]) => team === 3)).toEqual(
      sa.teams.find(([team]) => team === 3),
    );
    const stale = sb.entities.find(([id]) => id === 9);
    expect(stale?.[1].id).toBe("");
    expect(stale?.[1].damage_sum).toBe(0);
  });

  test("Randoming 往返", () => {
    const a = Randoming.create("rng", [10, 20, 30]);
    const A = a as unknown as { cur: number[]; taken: number | null };
    A.cur = [20, 30];
    A.taken = 10;
    const b = roundtrip(a, () => Randoming.create("rng", [10, 20, 30]));
    expect(b.to_snapshot()).toEqual(a.to_snapshot());

    const c = Randoming.create("rng2", [1, 2]);
    const C = c as unknown as { cur: number[]; taken: number | null };
    C.cur = [];
    C.taken = null;
    const d = roundtrip(c, () => Randoming.create("rng2", [1, 2]));
    expect(d.to_snapshot()).toEqual(c.to_snapshot());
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
});
