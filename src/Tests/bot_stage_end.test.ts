import { BotState_StageEnd } from "@/LFW/bot/state/BotState_StageEnd";
import { AGK, GK, StateEnum } from "@/LFW/defines";

function setup(state: StateEnum) {
  const calls: string[] = [];
  const ctrl = {
    entity: {
      hp: 100,
      hp_max: 100,
      state,
      holding: undefined,
      blockers: { size: 0 },
    },
    world: {
      stage: {
        is_stage_finish: true,
        is_chapter_finish: false,
      },
    },
    hp_drinks: { get: () => undefined },
    keys_up: (keys: GK[]) => {
      calls.push(`up:${keys.join(",")}`);
      return ctrl;
    },
    dbh: (key: GK) => {
      calls.push(`dbh:${key}`);
      return ctrl;
    },
  };
  return { calls, ctrl };
}

test("StageEnd 未奔跑时双击右方向触发奔跑", () => {
  const { calls, ctrl } = setup(StateEnum.Standing);
  new BotState_StageEnd(ctrl as never).update();
  expect(calls[0]).toBe(`up:${AGK.join(",")}`);
  expect(calls).toContain(`dbh:${GK.R}`);
});

test("StageEnd 已在奔跑时不会再双击右方向", () => {
  const { calls, ctrl } = setup(StateEnum.Running);
  new BotState_StageEnd(ctrl as never).update();
  expect(calls).toEqual([]);
});
