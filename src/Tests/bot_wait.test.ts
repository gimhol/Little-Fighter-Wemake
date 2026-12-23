import { BotController } from "@/LFW/bot/BotController";
import type { IBotAction } from "@/LFW/defines";
import { make_bot_data_davis } from "@/LFW/dat_translator/bots/make_bot_data_davis";
import { preprocess_bot_data } from "@/LFW/loader/preprocess_bot_data";

test("Davis 跑攻期间使用 wait 动作，不再自动连按 A", () => {
  const bot = preprocess_bot_data(make_bot_data_davis().bot);
  expect(bot.actions["dont_stop_run_attack"]?.wait).toBe(true);
  for (let frame = 85; frame <= 89; frame++) {
    expect(bot.frames?.[`${frame}`]).toContain("dont_stop_run_attack");
  }

  const ctrl = Object.create(BotController.prototype) as unknown as {
    entity: { data: { base: { bot: typeof bot } }; frame: { id: string } };
    _bot_actions: IBotAction[];
    _ray_cache: WeakMap<object, boolean>;
    handle_bot_actions(where: string): boolean;
  };
  Object.assign(ctrl, {
    entity: { data: { base: { bot } }, frame: { id: "87" } },
    _bot_actions: [],
    _ray_cache: new WeakMap(),
  });

  expect(ctrl.handle_bot_actions("test")).toBe(true);
});
