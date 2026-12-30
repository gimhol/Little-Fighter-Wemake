import { BotState_Attacking } from "@/LFW/bot/state/BotState_Attacking";
import { BotState_Chasing } from "@/LFW/bot/state/BotState_Chasing";
import { GK, StateEnum } from "@/LFW/defines";
import { BSE } from "@/LFW/defines/BotStateEnum";

function setup(enemyZ: number | null, enemyX = 0) {
  const pressed = new Set<GK>();
  const ctrl = {
    entity: { hp: 10, state: StateEnum.Attacking, x: 0, z: 0 },
    world: { stage: { is_stage_finish: false } },
    stage: { is_stage_finish: false },
    chasings: {
      get: () => enemyZ === null ? undefined : { x: enemyX, z: enemyZ }
    },
    handle_bot_actions: () => false,
    key_down: (key: GK) => {
      pressed.add(key);
      return ctrl;
    },
    key_up: (...keys: GK[]) => {
      for (const k of keys) pressed.delete(k);
      return ctrl;
    },
    keys_up: (...keys: GK[]) => {
      for (const k of keys) pressed.delete(k);
      return ctrl;
    },
  };
  return { pressed, ctrl };
}

test("Attacking：敌人Z在上方相差50时按上", () => {
  const { pressed, ctrl } = setup(-50);
  new BotState_Attacking(ctrl as never).update();
  expect(pressed.has(GK.U)).toBe(true);
  expect(pressed.has(GK.D)).toBe(false);
});

test("Attacking：敌人Z在下方相差50时按下", () => {
  const { pressed, ctrl } = setup(50);
  new BotState_Attacking(ctrl as never).update();
  expect(pressed.has(GK.D)).toBe(true);
  expect(pressed.has(GK.U)).toBe(false);
});

test("Attacking：Z相差不足50时不按上下", () => {
  const { pressed, ctrl } = setup(49);
  new BotState_Attacking(ctrl as never).update();
  expect(pressed.has(GK.U)).toBe(false);
  expect(pressed.has(GK.D)).toBe(false);
});

test("Attacking：没有追击对象时松开上下", () => {
  const { pressed, ctrl } = setup(null);
  new BotState_Attacking(ctrl as never).update();
  expect(pressed.has(GK.U)).toBe(false);
  expect(pressed.has(GK.D)).toBe(false);
});

test("Attacking：由状态自身切换到 Attacking", () => {
  const ctrl = {
    entity: { hp: 10, state: StateEnum.Attacking },
    world: { stage: { is_stage_finish: false } },
  };
  expect(new BotState_Chasing(ctrl as never).update()).toBe(BSE.Attacking);
});
