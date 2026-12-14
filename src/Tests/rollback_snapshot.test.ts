import { hash_world_parts } from "@/LFW/rollback/state_hash";
import type { World } from "@/LFW/World";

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
