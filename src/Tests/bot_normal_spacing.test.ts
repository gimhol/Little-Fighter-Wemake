import { BotController } from "@/LFW/bot/BotController";
import { Difficulty } from "@/LFW/defines";

test("Normal 难度不进入拉距攻击，其他难度保持原行为", () => {
  const ctrl = Object.create(BotController.prototype) as unknown as {
    entity: object;
    _difficulty: Difficulty;
    box_gap(e: object): number;
    can_back_off(e: object): boolean;
    w_atk_too_close(e: object): boolean;
    should_space(e: object): boolean;
  };
  Object.assign(ctrl, {
    entity: { mounted: true, hp: 10, holding: undefined, ground_y: 0, y: 0 },
    _difficulty: Difficulty.Normal,
    box_gap: () => 0,
    can_back_off: () => true,
    w_atk_too_close: () => true,
  });
  const enemy = { mounted: true, hp: 10 };

  expect(ctrl.should_space(enemy)).toBe(false);
  ctrl._difficulty = Difficulty.Difficult;
  expect(ctrl.should_space(enemy)).toBe(true);
});
