import { Difficulty, StateEnum } from "@/LFW/defines";
import { make_bot_data_jack } from "@/LFW/dat_translator/bots/make_bot_data_jack";
import { DESIRE_X_4 } from "@/LFW/dat_translator/bots/constants";
import { preprocess_bot_data } from "@/LFW/loader/preprocess_bot_data";

const raw = make_bot_data_jack().bot;
const bot = preprocess_bot_data(make_bot_data_jack().bot);

test("Jack 的 D^A 提高了触发欲望，并保留优劣势修正", () => {
  const action = raw.actions["d^a"];
  expect(action?.desire).toBe(DESIRE_X_4);
  expect(action?.desire).toBeGreaterThan(667);
  expect(action?.gain).toBe(-20);
  expect(action?.span).toBe(1);
  expect(action?.eray).toEqual([
    { x: 1, z: 0, min_x: -10, max_x: 120, max_d: 900 },
  ]);
});

test("Jack 的 action 直接写入射线，不再通过 helper 构建", () => {
  expect(raw.actions["d>a"]?.eray).toEqual([
    { x: 1, z: 0, min_x: 50 },
    { x: 4, z: -1, min_x: 50, difficulty: Difficulty.Crazy },
    { x: 4, z: 1, min_x: 50, difficulty: Difficulty.Crazy },
  ]);
  expect(raw.actions["d>a_back"]).toBeUndefined();
  expect(raw.actions["d>a+d>a"]).toEqual({
    action_id: "d>a+d>a",
    desire: 1121,
    desires: [373, 539, 777, 1121],
    eray: [
      { x: 1, z: 0 },
      { x: 4, z: -1, difficulty: Difficulty.Crazy },
      { x: 4, z: 1, difficulty: Difficulty.Crazy },
    ],
    expression: "mp>=40",
    keys: ["d", "F", "a"],
  });
});

test("Jack 的 D^A 不挂在无法接招的 punch 帧上", () => {
  for (let id = 60; id <= 69; id++)
    expect(bot.frames?.[`${id}`]).toBeUndefined();
  expect(bot.frames?.["0"]).toContain("d^a");
  expect(bot.states?.[StateEnum.Rowing]).toContain("d^a");
  expect(bot.states?.[StateEnum.Catching]).toContain("d^a");
});
