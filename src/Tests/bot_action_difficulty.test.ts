import { BotController } from "@/LFW/bot/BotController";
import {
  Difficulty,
  type IBotAction,
} from "@/LFW/defines";

function make_ctrl(difficulty: Difficulty, roll: number = 0): BotController {
  const ctrl = Object.create(BotController.prototype) as any;
  Object.assign(ctrl, {
    difficulty,
    fsm: { state: { key: "Idle" } },
    action_desire: () => roll,
  });
  return ctrl;
}

describe("BotAction 难度范围与按难度欲望", () => {
  test("min_difficulty / max_difficulty 为包含边界的生效范围", () => {
    const action: IBotAction = {
      action_id: "test",
      keys: ["a"],
      desire: 5000,
      min_difficulty: Difficulty.Normal,
      max_difficulty: Difficulty.Difficult,
    };
    expect(make_ctrl(Difficulty.Easy).is_bot_action_pass("test", action)).toBe(false);
    expect(make_ctrl(Difficulty.Normal).is_bot_action_pass("test", action)).toBe(true);
    expect(make_ctrl(Difficulty.Difficult).is_bot_action_pass("test", action)).toBe(true);
    expect(make_ctrl(Difficulty.Crazy).is_bot_action_pass("test", action)).toBe(false);
  });

  test("未设置难度上下界时不限制难度", () => {
    const action: IBotAction = { action_id: "test", keys: ["a"], desire: 5000 };
    for (const difficulty of [
      Difficulty.Easy,
      Difficulty.Normal,
      Difficulty.Difficult,
      Difficulty.Crazy,
    ]) {
      expect(make_ctrl(difficulty).is_bot_action_pass("test", action)).toBe(true);
    }
  });

  test("wait 动作同样受难度范围限制", () => {
    const action: IBotAction = {
      action_id: "wait",
      wait: true,
      min_difficulty: Difficulty.Difficult,
    };
    expect(make_ctrl(Difficulty.Normal).is_bot_action_pass("test", action)).toBe(false);
    expect(make_ctrl(Difficulty.Difficult).is_bot_action_pass("test", action)).toBe(true);
  });

  test("desires 按难度下标取欲望值并覆盖 desire", () => {
    const action: IBotAction = {
      action_id: "test",
      keys: ["a"],
      desire: 9000,
      desires: [100, 200, 300, 400],
    };
    expect(make_ctrl(Difficulty.Easy, 99).is_bot_action_pass("test", action)).toBe(true);
    expect(make_ctrl(Difficulty.Easy, 100).is_bot_action_pass("test", action)).toBe(true);
    expect(make_ctrl(Difficulty.Easy, 101).is_bot_action_pass("test", action)).toBe(false);
    expect(make_ctrl(Difficulty.Normal, 199).is_bot_action_pass("test", action)).toBe(true);
    expect(make_ctrl(Difficulty.Normal, 200).is_bot_action_pass("test", action)).toBe(true);
    expect(make_ctrl(Difficulty.Normal, 201).is_bot_action_pass("test", action)).toBe(false);
    expect(make_ctrl(Difficulty.Difficult, 299).is_bot_action_pass("test", action)).toBe(true);
    expect(make_ctrl(Difficulty.Difficult, 300).is_bot_action_pass("test", action)).toBe(true);
    expect(make_ctrl(Difficulty.Difficult, 301).is_bot_action_pass("test", action)).toBe(false);
    expect(make_ctrl(Difficulty.Crazy, 399).is_bot_action_pass("test", action)).toBe(true);
    expect(make_ctrl(Difficulty.Crazy, 400).is_bot_action_pass("test", action)).toBe(true);
    expect(make_ctrl(Difficulty.Crazy, 401).is_bot_action_pass("test", action)).toBe(false);
  });

  test("desires 下标越界时使用最后一项，不退回 desire", () => {
    const action: IBotAction = {
      action_id: "test",
      keys: ["a"],
      desire: 9000,
      desires: [100, 200],
    };
    expect(make_ctrl(Difficulty.Difficult, 199).is_bot_action_pass("test", action)).toBe(true);
    expect(make_ctrl(Difficulty.Difficult, 200).is_bot_action_pass("test", action)).toBe(true);
    expect(make_ctrl(Difficulty.Difficult, 201).is_bot_action_pass("test", action)).toBe(false);
    expect(make_ctrl(Difficulty.Crazy, 199).is_bot_action_pass("test", action)).toBe(true);
    expect(make_ctrl(Difficulty.Crazy, 200).is_bot_action_pass("test", action)).toBe(true);
    expect(make_ctrl(Difficulty.Crazy, 201).is_bot_action_pass("test", action)).toBe(false);
  });

  test("未提供 desires 或数组为空时保留 desire 行为", () => {
    for (const desires of [void 0, []]) {
      const action: IBotAction = {
        action_id: "test",
        keys: ["a"],
        desire: 500,
        desires,
      };
      expect(make_ctrl(Difficulty.Crazy, 499).is_bot_action_pass("test", action)).toBe(true);
      expect(make_ctrl(Difficulty.Crazy, 500).is_bot_action_pass("test", action)).toBe(true);
      expect(make_ctrl(Difficulty.Crazy, 501).is_bot_action_pass("test", action)).toBe(false);
    }
  });
});
