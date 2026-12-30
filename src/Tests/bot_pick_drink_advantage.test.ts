import { BotController } from "@/LFW/bot/BotController";
import { Defines, Difficulty, UNSET_NUMBER } from "@/LFW/defines";
import { EntityCounts } from "@/LFW/EntityCounts";

function setup() {
  const counts = new EntityCounts(200);
  const me = {
    x: 300,
    team: 1,
    hp: 100,
    hp_max: 400,
    mp: 0,
    mp_max: 300,
    holding: undefined,
  };
  const ctrl = Object.create(BotController.prototype) as BotController;
  Object.assign(ctrl, {
    entity: me,
    world: {
      fighter_counts: counts,
      stage: {
        id: Defines.VOID_STAGE.id,
        is_stage_finish: false,
        is_chapter_finish: false,
      },
      alive_players_count_by_team: new Map(),
    },
    difficulty: Difficulty.Difficult,
    chasings: { get: () => undefined },
    following: null,
    goingto_x: UNSET_NUMBER,
  });
  return { counts, ctrl };
}

function make_drink(x: number) {
  return {
    x,
    z: 0,
    drink: { hp_h_empty: false, hp_r_empty: true, mp_h_empty: true },
  } as never;
}

test("排除自己后，饮料附近两区间处于劣势时不拾取", () => {
  const { counts, ctrl } = setup();
  counts.add(300, 1); // 自己
  counts.add(300, 2); // 饮料所在区段的敌人
  counts.add(150, 2); // 相邻区段的敌人
  counts.add(150, 2);
  expect(ctrl.should_pick_drink(make_drink(350))).toBe(false);
});

test("排除自己后，饮料附近两区间处于均势时可以拾取", () => {
  const { counts, ctrl } = setup();
  counts.add(300, 1); // 自己
  counts.add(300, 1); // 友军
  counts.add(300, 2); // 敌人
  counts.add(150, 1); // 友军
  counts.add(150, 2); // 敌人
  expect(ctrl.should_pick_drink(make_drink(350))).toBe(true);
});

test("排除自己后，饮料附近两区间没有其他人时视为均势", () => {
  const { counts, ctrl } = setup();
  counts.add(300, 1); // 自己
  expect(ctrl.should_pick_drink(make_drink(350))).toBe(true);
});
