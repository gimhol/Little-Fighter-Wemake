import { BotController } from "@/LFW/bot/BotController";
import { BotVal, StateEnum, type IBotAction } from "@/LFW/defines";
import { make_bot_data_davis } from "@/LFW/dat_translator/bots/make_bot_data_davis";
import { make_bot_data_dennis } from "@/LFW/dat_translator/bots/make_bot_data_dennis";
import { make_bot_data_firzen } from "@/LFW/dat_translator/bots/make_bot_data_firzen";
import { make_bot_data_freeze } from "@/LFW/dat_translator/bots/make_bot_data_freeze";
import { make_bot_data_henry } from "@/LFW/dat_translator/bots/make_bot_data_henry";
import { make_bot_data_jan } from "@/LFW/dat_translator/bots/make_bot_data_jan";
import { make_bot_data_julian } from "@/LFW/dat_translator/bots/make_bot_data_julian";
import { make_bot_data_louisex } from "@/LFW/dat_translator/bots/make_bot_data_louisex";
import { make_bot_data_firen } from "@/LFW/dat_translator/bots/make_bot_data_firen";
import { make_bot_data_woody } from "@/LFW/dat_translator/bots/make_bot_data_woody";
import { make_bot_data_jack } from "@/LFW/dat_translator/bots/make_bot_data_jack";
import { make_bot_data_mark } from "@/LFW/dat_translator/bots/make_bot_data_mark";
import { make_bot_data_monk } from "@/LFW/dat_translator/bots/make_bot_data_monk";
import { make_bot_data_bat } from "@/LFW/dat_translator/bots/make_bot_data_bat";
import { get_val_from_bot_ctrl } from "@/LFW/loader/get_val_from_bot_ctrl";
import { preprocess_bot_data } from "@/LFW/loader/preprocess_bot_data";

function make_ctrl(
  advantage: number,
  roll: number,
  advantage2: number = advantage,
  advantage_front: number = advantage,
  f2: number = advantage_front,
  f3: number = advantage_front,
) {
  const ctrl = Object.create(BotController.prototype) as unknown as {
    entity: { x: number; team: number; facing: number };
    fsm: { state: { key: string } };
    chasings: { get(): { x: number } | null };
    world: {
      fighter_counts: {
        advantage3(x: number, team: number): number;
        advantage2(x: number, team: number, target_x: number): number;
        advantage(x: number, team: number): number;
        f1(x: number, team: number, facing: number): number;
        f2(x: number, team: number, facing: number): number;
        f3(x: number, team: number, facing: number): number;
      };
    };
    action_desire(mark: string): number;
    advantage: number;
    is_bot_action_pass(where: string, action: IBotAction): boolean;
  };
  const fighter_counts = {
    advantage3: jest.fn((_x: number, _team: number) => advantage),
    advantage2: jest.fn((_x: number, _team: number, _target_x: number) => advantage2),
    advantage: jest.fn((_x: number, _team: number) => advantage),
    f1: jest.fn((_x: number, _team: number, _facing: number) => advantage_front),
    f2: jest.fn((_x: number, _team: number, _facing: number) => f2),
    f3: jest.fn((_x: number, _team: number, _facing: number) => f3),
  };
  Object.assign(ctrl, {
    entity: { x: 100, team: 1, facing: 1 },
    fsm: { state: { key: "Idle" } },
    chasings: { get: () => ({ x: 200 }) },
    world: { fighter_counts },
    action_desire: () => roll,
  });
  return { ctrl, fighter_counts };
}

test("action.gain 按当前区段优劣势修正欲望并 clamp", () => {
  const action: IBotAction = { action_id: "test", keys: ["a"], desire: 5000, gain: 20 };
  expect(make_ctrl(50, 6000).ctrl.is_bot_action_pass("test", action)).toBe(true);
  expect(make_ctrl(50, 6001).ctrl.is_bot_action_pass("test", action)).toBe(false);
  expect(make_ctrl(-50, 4000).ctrl.is_bot_action_pass("test", action)).toBe(true);
  expect(make_ctrl(-50, 4001).ctrl.is_bot_action_pass("test", action)).toBe(false);

  const strong: IBotAction = { action_id: "test", keys: ["a"], desire: 5000, gain: 100 };
  expect(make_ctrl(100, 9999).ctrl.is_bot_action_pass("test", strong)).toBe(true);
  expect(make_ctrl(-100, 0).ctrl.is_bot_action_pass("test", strong)).toBe(false);
});

test("未设置 gain 时不受优劣势影响", () => {
  const action: IBotAction = { action_id: "test", keys: ["a"], desire: 5000 };
  expect(make_ctrl(-100, 5000).ctrl.is_bot_action_pass("test", action)).toBe(true);
  expect(make_ctrl(100, 5001).ctrl.is_bot_action_pass("test", action)).toBe(false);
});

test("action.span = 2 时 gain 使用二区间优势", () => {
  const action: IBotAction = {
    action_id: "test", keys: ["a"], desire: 5000, gain: 20, span: 2,
  };
  expect(make_ctrl(-100, 6000, 50).ctrl.is_bot_action_pass("test", action)).toBe(true);
  expect(make_ctrl(100, 6001, 50).ctrl.is_bot_action_pass("test", action)).toBe(false);
  expect(make_ctrl(100, 6000, -50).ctrl.is_bot_action_pass("test", action)).toBe(false);
  expect(make_ctrl(100, 3900, -50).ctrl.is_bot_action_pass("test", action)).toBe(true);
});

test("action.span = 1 时 gain 使用单区间优势", () => {
  const action: IBotAction = {
    action_id: "test", keys: ["a"], desire: 5000, gain: 20, span: 1,
  };
  expect(make_ctrl(50, 6000).ctrl.is_bot_action_pass("test", action)).toBe(true);
  expect(make_ctrl(50, 6001).ctrl.is_bot_action_pass("test", action)).toBe(false);
  expect(make_ctrl(-50, 4001).ctrl.is_bot_action_pass("test", action)).toBe(false);
});

test("action.span = 'front' 时 gain 使用前向区间优势", () => {
  const action: IBotAction = {
    action_id: "test", keys: ["a"], desire: 5000, gain: 20, span: "front",
  };
  expect(make_ctrl(0, 6000, 0, 50).ctrl.is_bot_action_pass("test", action)).toBe(true);
  expect(make_ctrl(0, 6001, 0, 50).ctrl.is_bot_action_pass("test", action)).toBe(false);
  expect(make_ctrl(0, 4100, 0, -50).ctrl.is_bot_action_pass("test", action)).toBe(false);
  expect(make_ctrl(0, 3900, 0, -50).ctrl.is_bot_action_pass("test", action)).toBe(true);
});

test("action.span = 'f2' / 'f3' 使用对应前向区间优势", () => {
  const base: IBotAction = {
    action_id: "test", keys: ["a"], desire: 5000, gain: 20,
  };
  expect(make_ctrl(0, 6000, 0, 0, 50).ctrl.is_bot_action_pass("test", { ...base, span: "f2" })).toBe(true);
  expect(make_ctrl(0, 6001, 0, 0, 50).ctrl.is_bot_action_pass("test", { ...base, span: "f2" })).toBe(false);
  expect(make_ctrl(0, 6000, 0, 0, 0, 50).ctrl.is_bot_action_pass("test", { ...base, span: "f3" })).toBe(true);
  expect(make_ctrl(0, 3900, 0, 0, 0, -50).ctrl.is_bot_action_pass("test", { ...base, span: "f3" })).toBe(true);
});

test("BotVal.Advantage 取当前 bot 所在区段与队伍的优劣势", () => {
  const { ctrl, fighter_counts } = make_ctrl(33, 0);
  expect(ctrl.advantage).toBe(33);
  expect(fighter_counts.advantage3).toHaveBeenCalledWith(100, 1);
  expect(get_val_from_bot_ctrl(BotVal.Advantage)!(ctrl as never, BotVal.Advantage, ">=")).toBe(33);
});

test("Firzen 的 D^J 在劣势时提高欲望", () => {
  const bot = preprocess_bot_data(make_bot_data_firzen().bot);
  expect(bot.actions["d^j"]?.gain).toBeLessThan(0);
  expect(bot.actions["d^j_2"]?.gain).toBeLessThan(0);
});

test("Julian 的 D^J 在劣势时提高欲望", () => {
  const bot = preprocess_bot_data(make_bot_data_julian().bot);
  expect(bot.actions["d^j"]?.gain).toBeLessThan(0);
  expect(bot.actions["d^j"]?.span).toBe(2);
});

test("LouisEx 的跳跃攻击是 action，且在劣势时提高欲望", () => {
  const bot = preprocess_bot_data(make_bot_data_louisex().bot);
  expect(bot.actions["jump_atk"]?.gain).toBeLessThan(0);
  expect(bot.actions["jump_atk"]?.span).toBe(2);
  expect(bot.actions["jump_atk"]?.keys).toEqual(["a"]);
  expect(bot.frames?.["212"]).toContain("jump_atk");
});

test("Firzen 的 D^J 仍使用三区间优势", () => {
  const bot = preprocess_bot_data(make_bot_data_firzen().bot);
  expect(bot.actions["d^j"]?.span).toBeUndefined();
  expect(bot.actions["d^j_2"]?.span).toBeUndefined();
});

test("百烈、爆炸、范围类 action 使用单区间劣势增益", () => {
  const cases: [string, string[]][] = [
    [make_bot_data_davis().bot.id, ["dva"]],
    [make_bot_data_dennis().bot.id, ["dva", "run_atk+dva", "catching_dva"]],
    [make_bot_data_firen().bot.id, ["d^j"]],
    [make_bot_data_freeze().bot.id, ["d^j", "d>j", "d>j_back"]],
    [make_bot_data_henry().bot.id, ["d^j"]],
    [make_bot_data_jan().bot.id, ["d^a"]],
    [make_bot_data_firzen().bot.id, ["d^a", "d^a+a"]],
    [make_bot_data_woody().bot.id, ["d>j", "d>j_back", "c_d>j", "c_d>j_back"]],
    [make_bot_data_jack().bot.id, ["d^a"]],
  ];
  const makers = [
    make_bot_data_davis,
    make_bot_data_dennis,
    make_bot_data_firen,
    make_bot_data_freeze,
    make_bot_data_henry,
    make_bot_data_jan,
    make_bot_data_firzen,
    make_bot_data_woody,
    make_bot_data_jack,
  ];
  for (let i = 0; i < makers.length; i++) {
    const bot = preprocess_bot_data(makers[i]().bot);
    for (const id of cases[i][1]) {
      expect(bot.actions[id]?.gain).toBeLessThan(0);
      expect(bot.actions[id]?.span).toBe(1);
    }
  }
});

test("Woody 的瞬移杀概率在不够瞬移+D>J 时降低", () => {
  const bot = preprocess_bot_data(make_bot_data_woody().bot);
  const high = bot.actions["d^j"];
  const low = bot.actions["d^j_low"];
  expect(high?.desire).toBe(33);
  expect(low?.desire).toBeLessThan(high?.desire ?? 0);

  const pass = (id: string, mp: number) =>
    bot.actions[id]!.judger!.run({ entity: { mp }, en_out_of_range: false } as never);
  expect(pass("d^j", 249)).toBe(false);
  expect(pass("d^j", 250)).toBe(true);
  expect(pass("d^j_low", 249)).toBe(true);
  expect(pass("d^j_low", 250)).toBe(false);
  expect(pass("d^j_low", 49)).toBe(false);

  expect(bot.frames?.["0"]).toEqual(expect.arrayContaining(["d^j", "d^j_low"]));
  expect(bot.states?.[StateEnum.Jump]).toEqual(expect.arrayContaining(["d^j", "d^j_low"]));
});

test("指定技能在 f2 劣势时提高欲望", () => {
  const cases: [() => { bot: { actions: Record<string, IBotAction | undefined> } }, string[]][] = [
    [make_bot_data_julian, ["d>j", "d>j_back"]],
    [make_bot_data_henry, ["d>a", "d>a_back", "d>j", "d>j_back"]],
    [make_bot_data_mark, ["d>j", "d>j_back"]],
    [make_bot_data_monk, ["d>a", "d>a_back"]],
  ];
  for (const [make, ids] of cases) {
    const bot = preprocess_bot_data(make().bot as never);
    for (const id of ids) {
      expect(bot.actions[id]?.gain).toBeLessThan(0);
      expect(bot.actions[id]?.span).toBe("f2");
    }
  }
});

test("Bat 的 d>j 在 f1 劣势时大幅提高欲望", () => {
  const bot = preprocess_bot_data(make_bot_data_bat().bot);
  for (const id of ["d>j", "d>j_back"]) {
    expect(bot.actions[id]?.gain).toBe(-60);
    expect(bot.actions[id]?.span).toBe("f1");
  }
});
