import { TerrainWorld } from "@/LFW/terrain/TerrainWorld";
import { terrain_info_new } from "@/LFW/defines";

describe("TerrainWorld terrain 索引", () => {
  test("base 与 source 都能按对象往返", () => {
    const t1 = terrain_info_new();
    t1.id = "t1";
    t1.x1 = 0;
    t1.x2 = 100;
    t1.z1 = 0;
    t1.z2 = 100;
    const tw = new TerrainWorld([t1]);
    const b = tw.terrain_num(tw.base);
    expect(tw.terrain_at(b)).toBe(tw.base);
    const n = tw.terrain_num(t1);
    expect(n).not.toBe(b);
    expect(tw.terrain_at(n)).toBe(t1);
  });

  test("未登记的地形对象会惰性登记", () => {
    const tw = new TerrainWorld(undefined);
    const t = terrain_info_new();
    const n = tw.terrain_num(t);
    expect(n).toBeGreaterThan(0);
    expect(tw.terrain_at(n)).toBe(t);
    expect(tw.terrain_num(t)).toBe(n);
  });
});