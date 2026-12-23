import type { BotController } from "@/LFW/bot/BotController";
import { make_bot_data_firen } from "@/LFW/dat_translator/bots/make_bot_data_firen";
import { preprocess_bot_data } from "@/LFW/loader/preprocess_bot_data";

const bot = preprocess_bot_data(make_bot_data_firen().bot);

function passes(id: string, mp: number): boolean {
  const judger = bot.actions[id]?.judger;
  if (!judger) throw new Error(`missing action: ${id}`);
  return judger.run({ entity: { mp } } as unknown as BotController);
}

test("Firen 的 D>A 起手按是否够四发分档", () => {
  expect(passes("d>a", 300)).toBe(true);
  expect(passes("d>a", 299)).toBe(false);
  expect(passes("d>a_low", 299)).toBe(true);
  expect(passes("d>a_low", 300)).toBe(false);
  expect(passes("d>a_low", 74)).toBe(false);
  expect(bot.actions["d>a"]?.desire).toBeGreaterThan(bot.actions["d>a_low"]?.desire ?? 0);

  expect(passes("d>a_back", 300)).toBe(true);
  expect(passes("d>a_back_low", 299)).toBe(true);
  expect(passes("d>a_back_low", 300)).toBe(false);
  expect(passes("d>a_back_low", 74)).toBe(false);
});

test("Firen 的 D>A 续发按剩余所需 MP 分档", () => {
  expect(passes("d>a+a1", 225)).toBe(true);
  expect(passes("d>a+a1", 224)).toBe(false);
  expect(passes("d>a+a1_low", 224)).toBe(true);
  expect(passes("d>a+a1_low", 225)).toBe(false);

  expect(passes("d>a+a2", 150)).toBe(true);
  expect(passes("d>a+a2", 149)).toBe(false);
  expect(passes("d>a+a2_low", 149)).toBe(true);
  expect(passes("d>a+a2_low", 150)).toBe(false);

  expect(passes("d>a+a3", 75)).toBe(true);
  expect(passes("d>a+a3", 74)).toBe(false);
  expect(bot.actions["d>a+a1"]?.desire).toBeGreaterThan(bot.actions["d>a+a1_low"]?.desire ?? 0);
});

test("Firen 的 D>A 按 ball1 / ball2 / ball3 分 frame 映射 action", () => {
  expect(bot.frames?.["0"]).toEqual(expect.arrayContaining([
    "d>a", "d>a_low", "d>a_back", "d>a_back_low",
  ]));

  for (let id = 235; id <= 240; id++) {
    expect(bot.frames?.[`${id}`]).toEqual(expect.arrayContaining(["d>a+a1", "d>a+a1_low"]));
  }
  for (let id = 241; id <= 246; id++) {
    expect(bot.frames?.[`${id}`]).toEqual(expect.arrayContaining(["d>a+a2", "d>a+a2_low"]));
  }
  for (let id = 247; id <= 252; id++) {
    expect(bot.frames?.[`${id}`]).toEqual(["d>a+a3"]);
  }
  expect(bot.actions["d>a+a"]).toBeUndefined();
});

test("Firen 的 D>A 使用注册的 eray，解析后共享同一数组", () => {
  const raw = make_bot_data_firen().bot;
  expect(raw.actions["d>a"]?.eray).toBeUndefined();
  expect(raw.actions["d>a"]?.eray_id).toBe("ball_open");
  expect(raw.actions["d>a+a1"]?.eray_id).toBe("ball_next");

  const data = preprocess_bot_data(raw);
  expect(data.actions["d>a"]?.eray).toBe(data.erays?.ball_open);
  expect(data.actions["d>a_low"]?.eray).toBe(data.erays?.ball_open);
  expect(data.actions["d>a_back"]?.eray).toBe(data.erays?.ball_open_back);
  expect(data.actions["d>a_back_low"]?.eray).toBe(data.erays?.ball_open_back);
  expect(data.actions["d>a+a1"]?.eray).toBe(data.erays?.ball_next);
  expect(data.actions["d>a+a3"]?.eray).toBe(data.erays?.ball_next);
});
