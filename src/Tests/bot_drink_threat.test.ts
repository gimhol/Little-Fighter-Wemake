import { BotController } from "@/LFW/bot/BotController";
import { Defines, Difficulty } from "@/LFW/defines";
import { EntityCounts } from "@/LFW/EntityCounts";

function setup() {
  const counts = new EntityCounts(200);
  const me = { x: 300, team: 1, hp: 100, hp_max: 400, mp: 0, mp_max: 300 };
  const ctrl = Object.create(BotController.prototype) as BotController;
  Object.assign(ctrl, {
    entity: me,
    world: {
      fighter_counts: counts,
      stage: { id: Defines.VOID_STAGE.id },
      alive_players_count_by_team: new Map(),
    },
    difficulty: Difficulty.Difficult,
    chasings: { get: () => undefined },
  });
  return { counts, ctrl };
}

function make_drink(x: number) {
  return {
    x,
    drink: { hp_h_empty: false, hp_r_empty: true, mp_h_empty: true },
  } as never;
}

test("饮料区域威胁低于当前区域和饮料前一区域时才去捡", () => {
  const { counts, ctrl } = setup();
  counts.add(300, 2);
  counts.add(300, 2);
  counts.add(600, 2);
  counts.add(600, 1);
  counts.add(800, 1);

  expect(ctrl.should_pick_drink(make_drink(800))).toBe(true);
});

test("饮料区域威胁不够低时不去捡", () => {
  const { counts, ctrl } = setup();
  counts.add(300, 2);
  counts.add(300, 2);
  counts.add(600, 2);
  counts.add(600, 1);
  counts.add(800, 2);
  counts.add(800, 2);

  expect(ctrl.should_pick_drink(make_drink(800))).toBe(false);
});

test("无威胁区域的威胁为0，不会因己方在区域内变成负数", () => {
  const { counts, ctrl } = setup();
  counts.add(300, 1);
  expect(counts.threat(300, 1)).toBe(0);
  expect(ctrl.should_pick_drink(make_drink(800))).toBe(true);
});
