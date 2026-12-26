import { BotController } from "@/LFW/bot/BotController";
import {
  BotRayTarget,
  Difficulty,
  EntityEnum,
  StateEnum,
  type IBotRay,
} from "@/LFW/defines";
import type { Entity } from "@/LFW/entity/Entity";

function make_fighter(id: number, x: number, team: number, extra: Record<string, unknown> = {}): Entity {
  return {
    id, x, z: 0, team,
    mounted: 1, hp: 100,
    state: StateEnum.Standing,
    invisible: 0, invulnerable: 0, bot_ignore: 0,
    data: { type: EntityEnum.Fighter },
    ...extra,
  } as unknown as Entity;
}

interface TestCtrl {
  entity: Entity;
  difficulty: Difficulty;
  chasings: { get(): Entity | undefined };
  avoidings: { get(): Entity | undefined };
  defends: { get(): Entity | undefined };
  pickups: { get(): Entity | undefined };
  watching: Entity | null;
  eray_target(target: BotRayTarget): Entity | undefined;
  erays_pass(erays: IBotRay[] | undefined): boolean;
}

function make_ctrl(primary: Entity | undefined, watching: Entity | null = null): TestCtrl {
  const me = make_fighter(0, 0, 1, { facing: 1 });
  const ctrl = Object.create(BotController.prototype) as unknown as TestCtrl;
  Object.assign(ctrl, {
    entity: me,
    difficulty: Difficulty.Difficult,
    chasings: { get: () => primary },
    avoidings: { get: () => undefined },
    defends: { get: () => undefined },
    pickups: { get: () => undefined },
    watching,
    _ray_cache: new WeakMap(),
  });
  return ctrl;
}

test("eray 目标 chasing 优先于 watching", () => {
  const near = make_fighter(1, 100, 2);
  const far = make_fighter(2, 300, 2);
  const ctrl = make_ctrl(near, far);
  const ray: IBotRay = { x: 1, z: 0, min_x: 150, max_x: 500 };

  expect(ctrl.eray_target(BotRayTarget.Chasing)).toBe(near);
  expect(ctrl.erays_pass([ray])).toBe(false);
});

test("eray 目标没有 chasing 时回退到 watching", () => {
  const far = make_fighter(2, 300, 2);
  const ctrl = make_ctrl(undefined, far);
  const ray: IBotRay = { x: 1, z: 0, min_x: 150, max_x: 500 };

  expect(ctrl.eray_target(BotRayTarget.Chasing)).toBe(far);
  expect(ctrl.erays_pass([ray])).toBe(true);
});

test("回退到 watching 时 reverse 射线按 watching 判定", () => {
  const inRay = make_fighter(1, 100, 2);
  const outRay = make_fighter(2, 500, 2);
  const ray: IBotRay = { x: 1, z: 0, min_x: 0, max_x: 300, reverse: true };

  expect(make_ctrl(undefined, inRay).erays_pass([ray])).toBe(false);
  expect(make_ctrl(undefined, outRay).erays_pass([ray])).toBe(true);
});
