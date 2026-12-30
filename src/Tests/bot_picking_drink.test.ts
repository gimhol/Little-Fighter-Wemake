import { BotState_Picking } from "@/LFW/bot/state/BotState_Picking";
import { GK, StateEnum } from "@/LFW/defines";

test("BotState_Picking 会去拾取补血饮料", () => {
  const pressed: string[] = [];
  const drink = { x: 10, z: 0 };
  const me = {
    hp: 100,
    state: StateEnum.Standing,
    x: 0,
    z: 0,
    facing: 1,
    holding: undefined,
    frame: { bdy: [] },
    blockers: { size: 0 },
  };
  const ctrl = {
    entity: me,
    world: { stage: { is_stage_finish: false } },
    chasings: { get: () => undefined },
    weapons: { get: () => undefined },
    hp_drinks: { get: () => drink },
    mp_drinks: { get: () => undefined },
    is_leave_goto_range: () => false,
    handle_bot_actions: () => false,
    _false: () => false,
    keys_up: () => ctrl,
    click: (key: GK) => {
      pressed.push(key);
      return ctrl;
    },
    dataset: {
      pick_weapon_b_x: -25,
      pick_weapon_f_x: 25,
      pick_weapon_z: 25,
      w_atk_min_z: -15,
      w_atk_max_z: 15,
    },
  };
  new BotState_Picking(ctrl as never).update();
  expect(pressed).toContain(GK.a);
});
