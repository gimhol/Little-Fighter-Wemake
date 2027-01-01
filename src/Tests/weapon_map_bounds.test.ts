import { Defines, EntityEnum } from "@/LFW/defines";
import { World } from "@/LFW/World";

function make_world() {
  const world = Object.create(World.prototype) as any;
  world._stage = {
    player_l: 0,
    player_r: 100,
    enemy_l: 0,
    enemy_r: 100,
    team: 1,
    near: 50,
    far: -50,
    drink_l: -1200,
    drink_r: 1200,
    right: 100,
  };
  world._bound = [0, 0, 0, 0];
  const seg = { cliff: false };
  world._ret_restric = { x: 0, y: 0, z: 0, terrain: seg };
  Object.defineProperty(world, "terrain", {
    configurable: true,
    writable: true,
    value: {
      base: seg,
      segment: () => seg,
      enterable: () => seg,
    },
  });
  return world;
}

function make_weapon(patch: Record<string, unknown> = {}) {
  return {
    data: { type: EntityEnum.Weapon },
    x: -1,
    y: 0,
    z: 0,
    prev_x: -1,
    prev_y: 0,
    prev_z: 0,
    vy: 0,
    is_on_ground: 1,
    l_len: 0,
    r_len: 0,
    bearer: null,
    catcher: null,
    ghosted: 0,
    enter_frame: jest.fn(),
    ...patch,
  } as any;
}

describe("武器落地后的地图边界清理", () => {
  test("负 x 落地后会被移除", () => {
    const world = make_world();
    const weapon = make_weapon({ x: -1, is_on_ground: 1 });

    world.restrict(weapon);

    expect(weapon.enter_frame).toHaveBeenCalledWith(Defines.NEXT_FRAME_GONE);
  });

  test("空中经过负 x 时不会被移除", () => {
    const world = make_world();
    const weapon = make_weapon({ x: -1, is_on_ground: 0 });

    world.restrict(weapon);

    expect(weapon.enter_frame).not.toHaveBeenCalled();
  });

  test("未进入负 x 的落地武器不会被移除", () => {
    const world = make_world();
    const weapon = make_weapon({ x: 0, is_on_ground: 1 });

    world.restrict(weapon);

    expect(weapon.enter_frame).not.toHaveBeenCalled();
  });

  test("被持有的武器不会被移除", () => {
    const world = make_world();
    const weapon = make_weapon({ x: -1, is_on_ground: 1, bearer: {} });

    world.restrict(weapon);

    expect(weapon.enter_frame).not.toHaveBeenCalled();
  });

  test("超出地图 right 落地后会被移除", () => {
    const world = make_world();
    const weapon = make_weapon({ x: 101, is_on_ground: 1 });

    world.restrict(weapon);

    expect(weapon.enter_frame).toHaveBeenCalledWith(Defines.NEXT_FRAME_GONE);
  });

  test("超出地图 right 时仍在空中不会被移除", () => {
    const world = make_world();
    const weapon = make_weapon({ x: 101, is_on_ground: 0 });

    world.restrict(weapon);

    expect(weapon.enter_frame).not.toHaveBeenCalled();
  });

  test("刚好在地图 right 上落地的武器不会被移除", () => {
    const world = make_world();
    const weapon = make_weapon({ x: 100, is_on_ground: 1 });

    world.restrict(weapon);

    expect(weapon.enter_frame).not.toHaveBeenCalled();
  });
});
