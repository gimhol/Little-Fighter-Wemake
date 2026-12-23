import type { BotController } from "@/LFW/bot/BotController";
import type { IBotData } from "@/LFW/defines";
import { make_bot_data_davis } from "@/LFW/dat_translator/bots/make_bot_data_davis";
import { make_bot_data_dennis } from "@/LFW/dat_translator/bots/make_bot_data_dennis";
import { preprocess_bot_data } from "@/LFW/loader/preprocess_bot_data";

function passes(bot: IBotData, id: string, mp: number): boolean {
  const judger = bot.actions[id]?.judger;
  if (!judger) throw new Error(`missing action: ${id}`);
  return judger.run({ entity: { mp } } as unknown as BotController);
}

test("Dennis 首次 D>A 按 40 / 80 / 150 MP 分档", () => {
  const bot = preprocess_bot_data(make_bot_data_dennis().bot);
  const far = ["d>a_far_low", "d>a_far_mid", "d>a_far_high"];
  const near = ["d>a_near_low", "d>a_near_mid", "d>a_near_high"];

  for (const ids of [far, near]) {
    expect(passes(bot, ids[0], 40)).toBe(true);
    expect(passes(bot, ids[0], 79)).toBe(true);
    expect(passes(bot, ids[0], 80)).toBe(false);
    expect(passes(bot, ids[1], 80)).toBe(true);
    expect(passes(bot, ids[1], 149)).toBe(true);
    expect(passes(bot, ids[1], 150)).toBe(false);
    expect(passes(bot, ids[2], 150)).toBe(true);
    expect(passes(bot, ids[2], 500)).toBe(true);
    expect(passes(bot, ids[0], 39)).toBe(false);
    expect(bot.actions[ids[0]]!.desire!).toBeLessThan(bot.actions[ids[1]]!.desire!);
    expect(bot.actions[ids[1]]!.desire!).toBeLessThan(bot.actions[ids[2]]!.desire!);
  }

  expect(bot.actions["d>a_far_back_low"]?.eray_id).toBe("ball_far_back");
  expect(bot.actions["d>a_far_back_high"]?.desire).toBe(bot.actions["d>a_far_high"]?.desire);
  expect(bot.actions["d>a_near_back_high"]?.desire).toBe(bot.actions["d>a_near_high"]?.desire);
  expect(bot.frames?.["0"]).toEqual(expect.arrayContaining([
    ...far, ...near,
    "d>a_far_back_low", "d>a_far_back_mid", "d>a_far_back_high",
    "d>a_near_back_low", "d>a_near_back_mid", "d>a_near_back_high",
  ]));
});

test("Davis 首次 D>A 按 50 / 90 / 130 / 170 MP 分档", () => {
  const bot = preprocess_bot_data(make_bot_data_davis().bot);
  const forward = ["d>a_low", "d>a", "d>a_high", "d>a_max"];
  const backward = ["d>a_back_low", "d>a_back", "d>a_back_high", "d>a_back_max"];
  const at = [50, 90, 130, 170];

  for (const ids of [forward, backward]) {
    expect(passes(bot, ids[0], 49)).toBe(false);
    for (let i = 0; i < ids.length; i++) {
      const mp = at[i];
      expect(passes(bot, ids[i], mp)).toBe(true);
      expect(passes(bot, ids[i], mp - 1)).toBe(false);
      if (i > 0) {
        expect(bot.actions[ids[i - 1]]!.desire!).toBeLessThan(bot.actions[ids[i]]!.desire!);
      }
    }
  }

  expect(bot.frames?.["0"]).toEqual(expect.arrayContaining([...forward, ...backward]));
});
