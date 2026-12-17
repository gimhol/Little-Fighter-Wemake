import type { BotController } from "../LFW/bot/BotController";
import { Expression } from "../LFW/base/Expression";
import { BotVal } from "../LFW/defines/BotVal";
import { make_bot_data_jan } from "../LFW/dat_translator/bots/make_bot_data_jan";
import { get_val_from_bot_ctrl } from "../LFW/loader/get_val_from_bot_ctrl";

type TeamRec = {
  team: number;
  hp_max: number;
  hp_r: number;
  hp: number;
  alives: number;
};

const fighter = (id: string, team: number, mp: number = 0) => ({ id, team, mp });

const rec = (patch: Partial<TeamRec> = {}): TeamRec => ({
  team: 1,
  hp_max: 500,
  hp_r: 500,
  hp: 500,
  alives: 1,
  ...patch,
});

const ctrl = (me: object, team_rec?: TeamRec, state: string = "Idle") => {
  const map = new Map<number, TeamRec>(team_rec ? [[1, team_rec]] : []);
  return {
    entity: me,
    fsm: { state: { key: state } },
    world: { team_situations: { get: (k: number) => map.get(k) } },
  } as unknown as BotController;
};

const get = get_val_from_bot_ctrl(BotVal.TeamHpRecoverable)!;

test("TeamHpRecoverable 取队伍可回血总量(hp_r - hp)", () => {
  const me = fighter("me", 1);
  expect(get(ctrl(me, rec({ hp_r: 460, hp: 400 })), BotVal.TeamHpRecoverable, ">=")).toBe(60);
  expect(get(ctrl(me, rec({ hp_r: 500, hp: 500 })), BotVal.TeamHpRecoverable, ">=")).toBe(0);
  expect(get(ctrl(me), BotVal.TeamHpRecoverable, ">=")).toBe(0);
});

test("Jan 治疗表达式可解析并按队伍可回血量与躲避状态判定", () => {
  const exp = new Expression<BotController>(
    "mp>=200&&team_hp_recoverable>=50&&avoiding==0&&spacing==0",
    get_val_from_bot_ctrl,
  );
  expect(exp.run(ctrl(fighter("me", 1, 250), rec({ hp_r: 500, hp: 400 })))).toBe(true);
  expect(exp.run(ctrl(fighter("me", 1, 250), rec({ hp_r: 500, hp: 400 }), "Avoiding"))).toBe(false);
  expect(exp.run(ctrl(fighter("me", 1, 250), rec({ hp_r: 500, hp: 400 }), "Spacing"))).toBe(false);
  expect(exp.run(ctrl(fighter("me", 1, 250), rec({ hp_r: 500, hp: 460 })))).toBe(false);
  expect(exp.run(ctrl(fighter("me", 1, 150), rec({ hp_r: 500, hp: 400 })))).toBe(false);
});

test("Jan 的 d^j 表达式与 BotVal 保持一致", () => {
  const action = make_bot_data_jan().bot.actions?.["d^j"];
  expect(action?.expression).toBe("mp>=200&&team_hp_recoverable>=50&&avoiding==0&&spacing==0");
});
