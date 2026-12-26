import { BotMaker } from "@/LFW/dat_translator/bots/BotMaker";
import "@/LFW/dat_translator/bots";

test("bot 的 eray 方向向量使用整数 x/z", () => {
  let checked = 0;
  for (const make of BotMaker.makers.values()) {
    const bot = make().bot;
    for (const action of Object.values(bot.actions)) {
      for (const ray of action?.eray ?? []) {
        expect(Number.isInteger(ray.x)).toBe(true);
        expect(Number.isInteger(ray.z)).toBe(true);
        checked++;
      }
    }
  }
  expect(checked).toBeGreaterThan(0);
});
