import { BotController } from "@/LFW/bot/BotController";
import { DummyEnum } from "@/LFW/bot/DummyEnum";
import { Difficulty } from "@/LFW/defines";

function shouldSkip(difficulty: Difficulty, time: number, dummy: DummyEnum = DummyEnum.None): boolean {
  const ctrl = Object.create(BotController.prototype) as unknown as {
    _difficulty: Difficulty;
    _dummy: DummyEnum;
    _time: { value: number };
    _should_skip_easy_update(): boolean;
  };
  Object.assign(ctrl, { _difficulty: difficulty, _dummy: dummy, _time: { value: time } });
  return ctrl._should_skip_easy_update();
}

test("Easy 难度每三帧响应两帧", () => {
  expect([10, 11, 12, 13, 14, 15].map((t) => shouldSkip(Difficulty.Easy, t)))
    .toEqual([false, false, true, false, false, true]);
});

test("其他难度和 dummy 不受 Easy 节流影响", () => {
  for (const d of [Difficulty.Normal, Difficulty.Difficult, Difficulty.Crazy]) {
    expect(shouldSkip(d, 12)).toBe(false);
  }
  expect(shouldSkip(Difficulty.Easy, 12, DummyEnum.LockAtMid_Stand)).toBe(false);
});
