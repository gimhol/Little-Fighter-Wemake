import type { IWorldSnapshot } from "@/LFW/rollback/IWorldSnapshot";
import {
  estimate_snapshot_breakdown,
  estimate_snapshot_size,
  estimate_value_size,
} from "@/pages/network/snapshot_size";

describe("snapshot size", () => {
  test("基本类型", () => {
    const seen = new WeakSet<object>();
    expect(estimate_value_size(1, seen)).toBe(8);
    expect(estimate_value_size(true, seen)).toBe(4);
    expect(estimate_value_size(null, seen)).toBe(4);
    expect(estimate_value_size("abc", new WeakSet())).toBe(46);
  });

  test("共享引用只计算一次", () => {
    const shared = { a: 1 };
    const both = estimate_value_size([shared, shared], new WeakSet());
    const one = estimate_value_size([shared], new WeakSet());
    expect(both - one).toBe(8);
    const seen = new WeakSet<object>();
    estimate_value_size(shared, seen);
    expect(estimate_value_size(shared, seen)).toBe(0);
  });

  test("快照总大小与分项", () => {
    const snap = {
      frame: 3,
      dataset: { UPS: 60, gravity: 0.4375 },
      entities: [],
      ghosts: [],
      buffs: [],
      cmds: ["a b"],
    } as unknown as IWorldSnapshot;
    expect(estimate_snapshot_size(snap)).toBeGreaterThan(0);
    const parts = estimate_snapshot_breakdown(snap);
    expect(parts.frame).toBe(8);
    expect(parts.dataset).toBeGreaterThan(8);
    expect(parts.cmds).toBeGreaterThan(0);
  });
});
