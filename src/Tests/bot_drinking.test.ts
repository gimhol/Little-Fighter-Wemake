import { BotState_Drinking } from "@/LFW/bot/state/BotState_Drinking";
import { GK, StateEnum, WT } from "@/LFW/defines";

function make(overrides: {
  hp?: number,
  hp_max?: number,
  hp_r?: number,
  mp?: number,
  mp_max?: number,
  drink?: {
    hp_h_empty: boolean,
    hp_r_empty: boolean,
    mp_h_empty: boolean,
  }
}) {
  const me = {
    hp: 100,
    hp_max: 100,
    hp_r: 100,
    mp: 50,
    mp_max: 100,
    state: StateEnum.Standing,
    blockers: { size: 0 },
    frame: {},
    holding: {
      base_type: WT.Drink,
      drink: {
        hp_h_empty: false,
        hp_r_empty: true,
        mp_h_empty: true,
        ...overrides.drink,
      },
    },
    ...overrides,
  };
  const pressed: GK[] = [];
  const ctrl = {
    entity: me,
    world: { stage: { is_stage_finish: false } },
    avoidings: { get: () => undefined },
    keys_up: () => ctrl,
    click: (key: GK) => {
      pressed.push(key);
      return ctrl;
    },
    is_leave_goto_range: () => false,
    handle_bot_actions: () => false,
    _false: () => false,
    pressed,
  };
  return new BotState_Drinking(ctrl as never);
}

test("满血满蓝时饮料不能再补，不进入 Drinking", () => {
  const state = make({
    hp: 100, hp_max: 100, hp_r: 100, mp: 100, mp_max: 100,
  });
  expect(state.can_drink()).toBe(false);
});

test("饮料还有可恢复的HP/HP_R/MP时进入 Drinking", () => {
  expect(make({ hp: 99 }).can_drink()).toBe(true);
  expect(make({
    hp: 100, hp_r: 99,
    drink: { hp_h_empty: true, hp_r_empty: false, mp_h_empty: true },
  }).can_drink()).toBe(true);
  expect(make({
    hp: 100, mp: 99,
    drink: { hp_h_empty: true, hp_r_empty: true, mp_h_empty: false },
  }).can_drink()).toBe(true);
});

test("对应属性已满或饮料组分已空时不再进入 Drinking", () => {
  expect(make({ hp: 100 }).can_drink()).toBe(false);
  expect(make({
    hp: 100, mp: 50,
    drink: { hp_h_empty: true, hp_r_empty: true, mp_h_empty: true },
  }).can_drink()).toBe(false);
});

test("饮料无法再补时按下 drop 键", () => {
  const state = make({
    hp: 100, hp_max: 100, hp_r: 100, mp: 100, mp_max: 100,
  });
  expect(state.update()).toBe("Idle");
  expect((state.ctrl as unknown as { pressed: GK[] }).pressed).toContain(GK.s);
});

test("没有补满时不主动 drop", () => {
  const state = make({
    hp: 50, hp_max: 100, hp_r: 100, mp: 100, mp_max: 100,
    drink: { hp_h_empty: true, hp_r_empty: true, mp_h_empty: true },
  });
  const drink = state.ctrl.entity.holding!.drink!;
  drink.hp_h_value = 4;
  state.update();
  expect((state.ctrl as unknown as { pressed: GK[] }).pressed).not.toContain(GK.s);
});

test("Drink 状态满时先取消饮用，下一帧再按 drop", () => {
  const state = make({
    hp: 100, hp_max: 100, hp_r: 100, mp: 100, mp_max: 100,
  });
  const entity = state.ctrl.entity as unknown as { state: StateEnum };
  entity.state = StateEnum.Drink;
  expect(state.update()).toBeUndefined();
  const pressed = (state.ctrl as unknown as { pressed: GK[] }).pressed;
  expect(pressed).toContain(GK.d);
  expect(pressed).not.toContain(GK.s);
  entity.state = StateEnum.Standing;
  expect(state.update()).toBe("Idle");
  expect(pressed).toContain(GK.s);
});

test("补血饮料在血量满时即使 MP 未满也 drop", () => {
  const state = make({
    hp: 100, hp_max: 100, hp_r: 100, mp: 50, mp_max: 100,
    drink: { hp_h_empty: false, hp_r_empty: true, mp_h_empty: false },
  });
  expect(state.update()).toBe("Idle");
  expect((state.ctrl as unknown as { pressed: GK[] }).pressed).toContain(GK.s);
});
