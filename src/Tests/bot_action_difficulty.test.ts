import { BotController } from "@/LFW/bot/BotController";
import { BotMaker } from "@/LFW/dat_translator/bots/BotMaker";
import { preprocess_bot_data } from "@/LFW/loader/preprocess_bot_data";
import {
  complete_bot_action_desires,
  Difficulty,
  type IBotAction,
} from "@/LFW/defines";

function make_ctrl(difficulty: Difficulty, roll: number = 0): BotController {
  const ctrl = Object.create(BotController.prototype) as any;
  Object.assign(ctrl, {
    difficulty,
    fsm: { state: { key: "Idle" } },
    desire: () => roll,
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

  test("无 desires 时由 desire 换算四档欲望", () => {
    const action: IBotAction = {
      action_id: "test",
      keys: ["a"],
      desire: 1000,
    };
    expect(complete_bot_action_desires(action).desires)
      .toEqual([333, 480, 693, 1000]);
  });

  test("已有 desires 项保持不变，缺失项由 desire 补齐", () => {
    const action: IBotAction = {
      action_id: "test",
      keys: ["a"],
      desire: 1000,
      desires: [100, 300],
    };
    expect(complete_bot_action_desires(action).desires)
      .toEqual([100, 300, 693, 1000]);
  });

  test("BotMaker 与 preprocess_bot_data 都会补齐动作 desires", () => {
    const maker = new BotMaker("test").set_actions({
      action_id: "test",
      keys: ["a"],
      desire: 1000,
    });
    expect(maker.bot.actions.test?.desires).toEqual([333, 480, 693, 1000]);

    const data = preprocess_bot_data({
      id: "test",
      oid: "test",
      actions: {
        test: { action_id: "test", keys: ["a"], desire: 1000 },
      },
    });
    expect(data.actions.test?.desires).toEqual([333, 480, 693, 1000]);
  });

  test("运行时直接使用补齐后的 desires", () => {
    const action = complete_bot_action_desires({
      action_id: "test",
      keys: ["a"],
      desire: 1000,
    });
    expect(make_ctrl(Difficulty.Easy, 333).is_bot_action_pass("test", action)).toBe(true);
    expect(make_ctrl(Difficulty.Easy, 334).is_bot_action_pass("test", action)).toBe(false);
    expect(make_ctrl(Difficulty.Normal, 480).is_bot_action_pass("test", action)).toBe(true);
    expect(make_ctrl(Difficulty.Normal, 481).is_bot_action_pass("test", action)).toBe(false);
    expect(make_ctrl(Difficulty.Difficult, 693).is_bot_action_pass("test", action)).toBe(true);
    expect(make_ctrl(Difficulty.Difficult, 694).is_bot_action_pass("test", action)).toBe(false);
    expect(make_ctrl(Difficulty.Crazy, 1000).is_bot_action_pass("test", action)).toBe(true);
    expect(make_ctrl(Difficulty.Crazy, 1001).is_bot_action_pass("test", action)).toBe(false);
  });

  test("动作判定只通过 desire 进行一次随机抽取", () => {
    const desire = jest.fn(() => 1000);
    const ctrl = Object.create(BotController.prototype) as any;
    Object.assign(ctrl, {
      difficulty: Difficulty.Crazy,
      fsm: { state: { key: "Idle" } },
      desire,
    });
    const action = complete_bot_action_desires({
      action_id: "test",
      keys: ["a"],
      desire: 2000,
    });
    expect(ctrl.is_bot_action_pass("test", action)).toBe(true);
    expect(desire).toHaveBeenCalledTimes(1);
    expect(desire).toHaveBeenCalledWith("act#test#test");
  });

});
