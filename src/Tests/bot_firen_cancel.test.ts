import { BotController } from "@/LFW/bot/BotController";
import { Difficulty, EntityEnum, HitFlag, type IBotRay } from "@/LFW/defines";
import type { Entity } from "@/LFW/entity/Entity";
import { make_bot_data_firen } from "@/LFW/dat_translator/bots/make_bot_data_firen";
import { preprocess_bot_data } from "@/LFW/loader/preprocess_bot_data";

const bot = preprocess_bot_data(make_bot_data_firen().bot);
const cancelAction = bot.actions["cancel_d>j"];
if (!cancelAction) throw new Error("missing action: cancel_d>j");
const cancel = cancelAction;

function make_ctrl(x: number, facing: 1 | -1 = 1, z: number = 0) {
  const me = { facing, x: 0, z: 0, team: 1 } as unknown as Entity;
  const target = {
    id: 1, x, z,
    team: 2, hp: 100,
    data: { type: EntityEnum.Fighter },
  };
  const ret = Object.assign(target, {
    get_flag(other: Entity) {
      let flag = target.team === other.team ? HitFlag.Ally : HitFlag.Enemy;
      if (target.hp <= 0) flag |= HitFlag.Dead;
      return flag | target.data.type;
    },
  }) as unknown as Entity;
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
    chasings: { get: () => ret },
    avoidings: { get: () => undefined },
    _ray_cache: new WeakMap(),
  });
  return ctrl;
}

function can_cancel(x: number, facing: 1 | -1 = 1): boolean {
  const ctrl = make_ctrl(x, facing);
  return !!cancel.judger?.run(ctrl as unknown as BotController) &&
    ctrl.erays_pass(cancel.eray);
}

test("Firen 的 D>J 越过敌人后仍会按跳跃取消", () => {
  expect(can_cancel(200)).toBe(false);
  expect(can_cancel(-200)).toBe(true);
  expect(can_cancel(-200, -1)).toBe(false);
  expect(can_cancel(200, -1)).toBe(true);
});
