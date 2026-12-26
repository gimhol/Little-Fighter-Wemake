import { OID } from "@/LFW/defines";
import { BotMaker } from "@/LFW/dat_translator/bots/BotMaker";
import "@/LFW/dat_translator/bots";

const BACKWARD_D_A = /^d>a.*back/;

test("除 Julian / Davis 外，内置 bot 不再配置后向 D>A", () => {
  expect(BotMaker.makers.size).toBeGreaterThan(0);
  for (const [oid, make] of BotMaker.makers) {
    if (oid === OID.Julian || oid === OID.Davis) continue;
    const bot = make().bot;
    for (const id of Object.keys(bot.actions))
      expect(id).not.toMatch(BACKWARD_D_A);
    const referenced = new Set([
      ...Object.values(bot.frames ?? {}).flat(),
      ...Object.values(bot.states ?? {}).flat(),
    ]);
    for (const id of referenced)
      expect(id).not.toMatch(BACKWARD_D_A);
  }
});

test("Davis 的后向 D>A 分档仍然保留", () => {
  const bot = BotMaker.makers.get(OID.Davis)!().bot;
  expect(Object.keys(bot.actions).filter((id) => BACKWARD_D_A.test(id))).toEqual([
    "d>a_back_low",
    "d>a_back",
    "d>a_back_high",
    "d>a_back_max",
  ]);
});
