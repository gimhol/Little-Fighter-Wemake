import { BotController } from "@/LFW/bot/BotController";
import type { IBotAction } from "@/LFW/defines";
import type { Entity } from "@/LFW/entity/Entity";

test("同一 eray 引用在一次决策内复用结果，重置后重新检测", () => {
  const rays = [{ x: 1, z: 0, min_x: 0, max_x: 1000 }];
  const me = { facing: 1, x: 0, z: 0 } as unknown as Entity;
  const target = {
    id: 1, x: 100, z: 0,
    invulnerable: 0, invisible: 0, blinking: 0,
  } as unknown as Entity;
  const ctrl = Object.create(BotController.prototype) as unknown as {
    entity: Entity;
    fsm: { state: { key: string } };
    chasings: { get(): Entity | undefined };
    avoidings: { get(): Entity | undefined };
    _ray_cache: WeakMap<object, boolean>;
    is_bot_action_eray_pass(action: IBotAction): boolean;
  };
  Object.assign(ctrl, {
    entity: me,
    fsm: { state: { key: "Idle" } },
    chasings: { get: () => target },
    avoidings: { get: () => undefined },
    _ray_cache: new WeakMap(),
  });

  const action: IBotAction = { action_id: "test", eray: rays };
  const other = { ...action, eray: rays.map((r) => ({ ...r })) };
  const pass = (a: IBotAction) => ctrl.is_bot_action_eray_pass(a);

  expect(pass(action)).toBe(true);
  target.x = 100000;
  expect(pass(action)).toBe(true);
  expect(pass(other)).toBe(false);

  ctrl._ray_cache = new WeakMap();
  expect(pass(action)).toBe(false);
});
