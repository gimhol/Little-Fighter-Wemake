import { BotController } from "@/LFW/bot/BotController";
import { Difficulty } from "@/LFW/defines";

test("set_difficulty 直接更新 bot 的当前难度", () => {
  const ctrl = Object.create(BotController.prototype) as unknown as {
    _difficulty: Difficulty;
    difficulty: Difficulty;
    set_difficulty(v: Difficulty): void;
  };
  Object.assign(ctrl, { _difficulty: Difficulty.Normal });

  ctrl.set_difficulty(Difficulty.Crazy);
  expect(ctrl.difficulty).toBe(Difficulty.Crazy);
});
