import { BotState_Picking } from "@/LFW/bot/state/BotState_Picking";
import { BotState_Chasing } from "@/LFW/bot/state/BotState_Chasing";
import { BotState_StageEnd } from "@/LFW/bot/state/BotState_StageEnd";
import { GK, StateEnum } from "@/LFW/defines";
import { BSE } from "@/LFW/defines/BotStateEnum";

test("BotState_Picking 会去拾取补血饮料", () => {
  const pressed: string[] = [];
  const drink = { x: 10, z: 0 };
  const me = {
    hp: 100,
    hp_max: 200,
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
    chasings: { get: () => ({ x: -1, z: 0 }) },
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

test("Chasing 会切换到捡远处的补血道具", () => {
  const me = {
    hp: 100,
    state: StateEnum.Standing,
    x: 0,
    z: 0,
    facing: 1,
    holding: undefined,
  };
  const ctrl = {
    entity: me,
    world: { stage: { is_stage_finish: false } },
    chasings: { get: () => ({ x: -10, z: 0 }) },
    weapons: { get: () => undefined },
    hp_drinks: { get: () => ({ x: 1000, z: 0 }) },
    mp_drinks: { get: () => undefined },
    is_in_reach: () => true,
    is_leave_chase_range: () => false,
    is_leave_goto_range: () => false,
  };
  expect(new BotState_Chasing(ctrl as never).update()).toBe(BSE.Picking);
});

test("x 正面有敌人时不选取左右饮料", () => {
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
    chasings: { get: () => ({ x: 100, z: 0 }) },
    weapons: { get: () => undefined },
    hp_drinks: { get: () => ({ x: 200, z: 0 }) },
    mp_drinks: { get: () => undefined },
    is_leave_goto_range: () => false,
    handle_bot_actions: () => false,
    dataset: {
      w_atk_min_z: -15,
      w_atk_max_z: 15,
    },
  };
  expect(new BotState_Picking(ctrl as never).update()).toBe(BSE.Idle);
});

test("正面敌人在 Z 轴上不在攻击范围时不阻止拾取饮料", () => {
  const pressed: string[] = [];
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
    chasings: { get: () => ({ x: 100, z: 100 }) },
    weapons: { get: () => undefined },
    hp_drinks: { get: () => ({ x: 10, z: 0 }) },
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

test("饮料方向 300 以外的敌人不算正面敌人", () => {
  const pressed: string[] = [];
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
    chasings: { get: () => ({ x: 400, z: 0 }) },
    weapons: { get: () => undefined },
    hp_drinks: { get: () => ({ x: 10, z: 0 }) },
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

test("拾取武器时仍按原有规则比较敌人与目标", () => {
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
    chasings: { get: () => ({ x: 1, z: 0 }) },
    weapons: { get: () => ({ x: 10, z: 0 }) },
    hp_drinks: { get: () => undefined },
    mp_drinks: { get: () => undefined },
    is_leave_goto_range: () => false,
    handle_bot_actions: () => false,
    _false: () => false,
    keys_up: () => ctrl,
    click: () => ctrl,
    should_space: () => false,
    dataset: {
      pick_weapon_b_x: -25,
      pick_weapon_f_x: 25,
      pick_weapon_z: 25,
      w_atk_min_z: -15,
      w_atk_max_z: 15,
    },
  };
  expect(new BotState_Picking(ctrl as never).update()).toBe(BSE.Chasing);
});

test("StageEnd 有饮料目标时切换到 Picking", () => {
  const me = {
    hp: 100,
    hp_max: 200,
    state: StateEnum.Standing,
    x: 0,
    z: 0,
    facing: 1,
    holding: undefined,
    blockers: { size: 0 },
  };
  const ctrl = {
    entity: me,
    world: {
      stage: {
        is_stage_finish: true,
        is_chapter_finish: false,
      }
    },
    chasings: { get: () => undefined },
    weapons: { get: () => undefined },
    hp_drinks: { get: () => ({ x: 10, z: 0 }) },
    mp_drinks: { get: () => undefined },
    dataset: {
      w_atk_min_z: -15,
      w_atk_max_z: 15,
    },
  };
  expect(new BotState_StageEnd(ctrl as never).update()).toBe(BSE.Picking);
});

test("StageEnd 满血时不再为补血饮料切到 Picking", () => {
  const me = {
    hp: 100,
    hp_max: 100,
    state: StateEnum.Standing,
    x: 0,
    z: 0,
    facing: 1,
    holding: undefined,
    blockers: { size: 0 },
  };
  const ctrl = {
    entity: me,
    world: {
      stage: {
        is_stage_finish: true,
        is_chapter_finish: false,
      }
    },
    chasings: { get: () => undefined },
    weapons: { get: () => undefined },
    hp_drinks: { get: () => ({ x: 10, z: 0 }) },
    mp_drinks: { get: () => undefined },
    key_down: () => ctrl,
    keys_up: () => ctrl,
    dataset: {
      w_atk_min_z: -15,
      w_atk_max_z: 15,
    },
  };
  expect(new BotState_StageEnd(ctrl as never).update()).toBeUndefined();
});
