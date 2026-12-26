import { BotController } from "@/LFW/bot/BotController";
import { Difficulty, EntityEnum, HitFlag, type IBotRay } from "@/LFW/defines";
import type { Entity } from "@/LFW/entity/Entity";

function make_ctrl(target: Entity | undefined) {
  const me = { facing: 1, x: 0, z: 0, team: 1 } as unknown as Entity;
  const ctrl = Object.create(BotController.prototype) as unknown as {
    entity: Entity;
    difficulty: Difficulty;
    chasings: { get(): Entity | undefined };
    avoidings: { get(): Entity | undefined };
    _ray_cache: WeakMap<object, { difficulty: Difficulty; pass: boolean }>;
    erays_pass(erays: IBotRay[] | undefined): boolean;
  };
  Object.assign(ctrl, {
    entity: me,
    difficulty: Difficulty.Difficult,
    chasings: { get: () => target },
    avoidings: { get: () => undefined },
    _ray_cache: new WeakMap(),
  });
  return ctrl;
}

function make_target(x: number, z: number = 0): Entity {
  const target = {
    id: 1, x, z,
    team: 2, hp: 100,
    invulnerable: 0, invisible: 0, blinking: 0,
    data: { type: EntityEnum.Fighter },
    get_flag(other: Entity) {
      let flag = this.team === other.team ? HitFlag.Ally : HitFlag.Enemy;
      if (this.hp <= 0) flag |= HitFlag.Dead;
      return flag | this.data.type;
    },
  };
  return target as unknown as Entity;
}

test("同一 eray 引用在一次决策内复用结果，重置后重新检测", () => {
  const rays: IBotRay[] = [{ x: 1, z: 0, min_x: 0, max_x: 1000 }];
  const target = make_target(100);
  const ctrl = make_ctrl(target);
  const other = rays.map((r) => ({ ...r }));

  expect(ctrl.erays_pass(rays)).toBe(true);
  target.x = 100000;
  expect(ctrl.erays_pass(rays)).toBe(true);
  expect(ctrl.erays_pass(other)).toBe(false);

  ctrl._ray_cache = new WeakMap();
  expect(ctrl.erays_pass(rays)).toBe(false);
});

test("reverse 射线只在目标不在射线范围内时通过", () => {
  const front = make_ctrl(make_target(200));
  const behind = make_ctrl(make_target(-200));
  const empty = make_ctrl(undefined);
  const rays: IBotRay[] = [{ x: 1, z: 0, min_x: 0, max_x: 1000, reverse: true }];

  expect(front.erays_pass(rays)).toBe(false);
  expect(behind.erays_pass(rays)).toBe(true);
  expect(empty.erays_pass(rays)).toBe(true);

  const normal: IBotRay[] = [{ x: 1, z: 0, min_x: 0, max_x: 1000 }];
  expect(front.erays_pass(normal)).toBe(true);
  expect(behind.erays_pass(normal)).toBe(false);
  expect(empty.erays_pass(normal)).toBe(false);
});
