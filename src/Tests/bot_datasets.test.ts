import { BotController } from "@/LFW/bot/BotController";
import { BotState_Idle } from "@/LFW/bot/state/BotState_Idle";
import { make_bot_data_firzen } from "@/LFW/dat_translator/bots/make_bot_data_firzen";
import {
  BotDataSet,
  Difficulty,
  GK,
  StateEnum,
  bot_dataset_fields,
  type IBotDataSet,
} from "@/LFW/defines";

function make_ctrl(
  difficulty: Difficulty,
  base?: IBotDataSet,
  difficulties?: IBotDataSet[],
): BotController {
  const ctrl = Object.create(BotController.prototype) as BotController;
  (ctrl as any).difficulty = difficulty;
  (ctrl as any)._datasets = BotDataSet.resolve(base, difficulties);
  return ctrl;
}

describe("Bot 按难度数据集", () => {
  test("BotDataSet.resolve 按四档难度生成默认数据集", () => {
    const [easy, normal, difficult, crazy] = BotDataSet.resolve();
    expect([easy, normal, difficult, crazy].map(v => v.dash_desire))
      .toEqual([0, 0, 50, 100]);
    expect([easy, normal, difficult, crazy].map(v => v.random_dash_desire))
      .toEqual([0, 0, 50, 100]);
    expect([easy, normal, difficult, crazy].map(v => v.defend_desire))
      .toEqual([0, 1800, 3600, 5400]);
    expect([easy, normal, difficult, crazy].map(v => v.avoid_run_desire))
      .toEqual([100, 200, 300, 400]);
    expect([easy, normal, difficult, crazy].map(v => v.lying_roll_chance))
      .toEqual([0, 0, 0.001, 0.0025]);
    expect(bot_dataset_fields.get("dash_desire")?.type).toBe("int");
    expect(bot_dataset_fields.get("lying_roll_chance")?.type).toBe("float");
  });

  test("基础 dataset 应用到所有难度，difficulties 覆盖优先级更高", () => {
    const sets = BotDataSet.resolve(
      { w_atk_x: 77, defend_desire: 1234 },
      [{}, {}, { dash_desire: 500 }, { dash_desire: 1000 }],
    );
    expect(sets.map(v => v.w_atk_x)).toEqual([77, 77, 77, 77]);
    expect(sets.map(v => v.defend_desire)).toEqual([1234, 1234, 1234, 1234]);
    expect(sets.map(v => v.dash_desire)).toEqual([0, 0, 500, 1000]);
  });

  test("difficulties 下标越界时使用最后一份覆盖", () => {
    const sets = BotDataSet.resolve(undefined, [
      { dash_desire: 11 },
      { dash_desire: 22 },
      { dash_desire: 33 },
    ]);
    expect(sets.map(v => v.dash_desire)).toEqual([11, 22, 33, 33]);
  });

  test("内置角色使用 difficulties 保留原有冲刺概率", () => {
    const bot = make_bot_data_firzen().bot;
    const sets = BotDataSet.resolve(bot.dataset, bot.difficulties);
    expect(sets.map(v => v.dash_desire)).toEqual([0, 0, 500, 1000]);
    expect(sets.map(v => v.random_dash_desire)).toEqual([0, 0, 500, 1000]);
  });

  test("BotController.dataset 按当前难度选择对应数据集，越界时取最后一份", () => {
    const datasets = BotDataSet.resolve();
    const ctrl = Object.create(BotController.prototype) as any;
    ctrl._datasets = datasets;
    const cases: [Difficulty, number][] = [
      [Difficulty.Easy, 0],
      [Difficulty.Normal, 1],
      [Difficulty.Difficult, 2],
      [Difficulty.Crazy, 3],
    ];
    for (const [difficulty, index] of cases) {
      ctrl.difficulty = difficulty;
      expect(ctrl.dataset).toBe(datasets[index]);
      expect(ctrl.defend_desire).toBe(datasets[index].defend_desire);
    }
    ctrl._datasets = datasets.slice(0, 2);
    ctrl.difficulty = Difficulty.Crazy;
    expect(ctrl.dataset).toBe(datasets[1]);
  });

  test("check_bot 会用 dataset 与 difficulties 生成四份数据集", () => {
    const ctrl = Object.create(BotController.prototype) as any;
    ctrl.entity = {
      data: {
        id: "test",
        base: {
          bot: {
            id: "test",
            dataset: { dash_desire: 90 },
            difficulties: [
              {},
              {},
              { dash_desire: 300 },
              { dash_desire: 400 },
            ],
          },
        },
      },
    };
    ctrl.check_bot();
    ctrl.difficulty = Difficulty.Normal;
    expect(ctrl.dataset.dash_desire).toBe(90);
    ctrl.difficulty = Difficulty.Difficult;
    expect(ctrl.dataset.dash_desire).toBe(300);
    ctrl.difficulty = Difficulty.Crazy;
    expect(ctrl.dataset.dash_desire).toBe(400);
  });

  test("random_jumping 奔跑时使用 random_dash_desire，而不是 dash_desire", () => {
    const ctrl = make_ctrl(Difficulty.Crazy, {
      dash_desire: 100,
      random_dash_desire: 60,
    }) as any;
    ctrl.entity = { frame: { state: StateEnum.Running } };
    ctrl.click = jest.fn();
    ctrl.desire = () => 70;
    const state = new BotState_Idle(ctrl);

    expect(state.random_jumping("test")).toBe(false);
    expect(ctrl.click).not.toHaveBeenCalled();

    ctrl.desire = () => 50;
    expect(state.random_jumping("test")).toBe(true);
    expect(ctrl.click).toHaveBeenCalledWith(GK.j);
  });
});
