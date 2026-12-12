import { BotVal, GameKey as GK, OID } from "../../defines";
import { range } from "../../utils";
import { bot_ball_continuation } from "./bot_ball_continuation";
import { bot_ball_dfa } from "./bot_ball_dfa";
import { bot_ball_dfj } from "./bot_ball_dfj";
import { bot_explosion_duj } from "./bot_explosion_duj";
import { BotMaker } from "./BotMaker";
import { frames } from "./frames";

export function make_bot_data_firen(): BotMaker {
  return new BotMaker(OID.Firen).set_actions(
    // d>a
    bot_ball_dfa(75, void 0, 50),

    // d>a+a
    bot_ball_continuation("d>a+a", 0.8, 75),

    // d>j
    bot_ball_dfj(75, void 0, 50, 1000)((a, c) => {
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
    bot_explosion_duj(300, 1 / 60, -110, 110, 900),

  ).set_frames(
    [
      ...frames.standings,
      ...frames.walkings
    ],
    ['d>a', 'd>j', 'd^j', 'dvj']
  ).set_frames(
    range(255, 261),
    ["cancel_d>j"]
  ).set_frames(
    range(267, 275),
    ["cancel_dvj"]
  ).set_frames(
    range(235, 252),
    ["d>a+a"]
  ).set_dataset({ pick_weapon_f_x: 31, w_atk_x: 61, r_atk_x: 101, d_atk_min_x: 57, d_atk_max_x: 78 });
}

BotMaker.register(OID.Firen, make_bot_data_firen)