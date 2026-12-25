import { BotVal, Defines, GameKey as GK, OID } from "../../defines";
import { range } from "../../utils";
import { bot_ball_dbj } from "./bot_ball_dbj";
import { bot_ball_dfj } from "./bot_ball_dfj";
import { add_crazy_eray } from "./bot_crazy_eray";
import { bot_explosion_duj } from "./bot_explosion_duj";
import { BotMaker } from "./BotMaker";
import { frames } from "./frames";

const BALL_MP = 75;
const BALL_FULL_MP = BALL_MP * 4;
const BALL_FULL_DESIRE = Defines.desire(0.25);
const BALL_LOW_DESIRE = Defines.desire(0.05);
const BALL_CHAIN_DESIRE = Defines.desire(0.9);
const BALL_CHAIN_LOW_DESIRE = Defines.desire(0.2);

export function make_bot_data_firen(): BotMaker {
  return new BotMaker(OID.Firen)
    .set_dataset({
      pick_weapon_f_x: 31,
      w_atk_x: 57,
      r_atk_x: 102,
      d_atk_min_x: 60,
      d_atk_max_x: 130,
    })
    .set_erays({
      ball_open: add_crazy_eray([{ x: 1, z: 0, min_x: 50 }], 23),
      ball_open_back: add_crazy_eray([{ x: 1, z: 0, min_x: -10000, max_x: -50 }], 23),
      ball_next: add_crazy_eray([{ x: 1, z: 0 }], 23),
    })
    .set_actions(
      // d>a: 够四发时提高欲望，否则降低
      {
        action_id: "d>a",
        keys: [GK.d, "F", GK.a],
        eray_id: "ball_open",
        desire: BALL_FULL_DESIRE,
        expression: `mp>=${BALL_FULL_MP}`,
      },
      {
        action_id: "d>a_low",
        keys: [GK.d, "F", GK.a],
        eray_id: "ball_open",
        desire: BALL_LOW_DESIRE,
        expression: `mp>=${BALL_MP}&&mp<${BALL_FULL_MP}`,
      },
      {
        action_id: "d>a_back",
        keys: [GK.d, "B", GK.a],
        eray_id: "ball_open_back",
        desire: BALL_FULL_DESIRE,
        expression: `mp>=${BALL_FULL_MP}`,
      },
      {
        action_id: "d>a_back_low",
        keys: [GK.d, "B", GK.a],
        eray_id: "ball_open_back",
        desire: BALL_LOW_DESIRE,
        expression: `mp>=${BALL_MP}&&mp<${BALL_FULL_MP}`,
      },

      // ball1 / ball2 / ball3 的续发，按剩余所需 MP 分档
      {
        action_id: "d>a+a1",
        keys: [GK.Attack],
        eray_id: "ball_next",
        desire: BALL_CHAIN_DESIRE,
        expression: `mp>=${BALL_MP * 3}`,
      },
      {
        action_id: "d>a+a1_low",
        keys: [GK.Attack],
        eray_id: "ball_next",
        desire: BALL_CHAIN_LOW_DESIRE,
        expression: `mp>=${BALL_MP}&&mp<${BALL_MP * 3}`,
      },
      {
        action_id: "d>a+a2",
        keys: [GK.Attack],
        eray_id: "ball_next",
        desire: BALL_CHAIN_DESIRE,
        expression: `mp>=${BALL_MP * 2}`,
      },
      {
        action_id: "d>a+a2_low",
        keys: [GK.Attack],
        eray_id: "ball_next",
        desire: BALL_CHAIN_LOW_DESIRE,
        expression: `mp>=${BALL_MP}&&mp<${BALL_MP * 2}`,
      },
      {
        action_id: "d>a+a3",
        keys: [GK.Attack],
        eray_id: "ball_next",
        desire: BALL_CHAIN_DESIRE,
        expression: `mp>=${BALL_MP}`,
      },

      // d>j
      bot_ball_dfj(75, void 0, 50, 1000)((a, c) => {
        a.eray?.push(
          { ...a.eray![0], z: 0.2 },
          { ...a.eray![0], z: -0.2 }
        );
        a.expression = c.and(BotVal.EnemyOutOfRange, '!=', 1).done()
        return a;
      }),
      bot_ball_dbj(75, void 0, 50, 1000)((a, c) => {
        a.eray?.push(
          { ...a.eray![0], z: 0.2 },
          { ...a.eray![0], z: -0.2 }
        );
        a.expression = c.and(BotVal.EnemyOutOfRange, '!=', 1).done()
        return a;
      }),

      // cancel_d>j
      bot_ball_dfj(0, void 0, 0, 1000)((action, cond) => {
        action.action_id = 'cancel_d>j'
        const ray = action.eray![0]
        ray.reverse = true
        action.eray?.push(
          { ...ray, z: 0.2 },
          { ...ray, z: -0.2 }
        );
        action.expression = cond.or(BotVal.EnemyDiffX, "<", -100).done();
        action.keys = [GK.Jump]
        return action;
      }),

      // dvj
      bot_ball_dfj(75, void 0, 50, 200)(action => {
        action.action_id = 'dvj'
        action.eray?.push(
          { ...action.eray![0], z: 0.05 },
          { ...action.eray![0], z: -0.1 }
        );
        action.keys = [GK.Defend, GK.Down, GK.Jump]
        return action;
      }),
      bot_ball_dbj(75, void 0, 50, 200)(action => {
        action.action_id = 'dvj_back'
        action.eray?.push(
          { ...action.eray![0], z: 0.05 },
          { ...action.eray![0], z: -0.1 }
        );
        action.keys = [GK.Defend, GK.Down, GK.Jump]
        return action;
      }),

      // cancel_dvj
      bot_ball_dfj(0, void 0, 50, 200)((action) => {
        action.action_id = 'cancel_dvj'
        const ray = action.eray![0]
        ray.reverse = true
        action.eray?.push(
          { ...ray, z: 0.05 },
          { ...ray, z: -0.05 }
        );
        action.keys = [GK.Jump]
        return action;
      }),

      // d^j
      bot_explosion_duj(300, 1 / 60, -110, 110, 900)((action) => {
        action.gain = -20;
        action.span = 1;
        return action;
      }),

    ).set_frames(
      [
        ...frames.standings,
        ...frames.walkings
      ],
      ['d>a', 'd>a_low', 'd>j', 'd^j', 'dvj', 'd>a_back', 'd>a_back_low', 'd>j_back', 'dvj_back']
    ).set_frames(
      range(255, 261),
      ["cancel_d>j"]
    ).set_frames(
      range(267, 275),
      ["cancel_dvj"]
    ).set_frames(range(235, 240), ["d>a+a1", "d>a+a1_low"])
      .set_frames(range(241, 246), ["d>a+a2", "d>a+a2_low"])
      .set_frames(range(247, 252), ["d>a+a3"]);
}

BotMaker.register(OID.Firen, make_bot_data_firen)
