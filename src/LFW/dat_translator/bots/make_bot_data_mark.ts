import { BotVal, GK, OID } from "../../defines";
import { range } from "../../utils";
import { foreach } from "../../utils/container_help/foreach";
import { probability } from "../../utils/math/probability";
import { bot_ball_dfa } from "./bot_ball_dfa";
import { bot_ball_dfj } from "./bot_ball_dfj";
import { bot_chasing_action } from "./bot_chasing_action";
import { BotMaker } from "./BotMaker";
import { frames } from "./frames";

export function make_bot_data_mark(): BotMaker {
  return new BotMaker(OID.Mark).set_actions(
    // d>a
    bot_ball_dfa(0, probability(150, 1), 0, 80, 0.1)(a => {
      foreach(a.eray, r => r.max_d = 1600)
      return a
    }),
    // d>a+a
    bot_chasing_action('d>a+a', [GK.a], 0, 1 / 15),

    // d>j
    bot_ball_dfj(50, probability(180, 1), 20, 200, 0.1)((a, c) => {
      foreach(a.eray, r => r.max_d = 1600)
      a.expression = c.and(BotVal.EnemyOutOfRange, '!=', 1).done()
      return a
    }),

    // cancel_d>j
    bot_ball_dfj(0)((action) => {
      action.action_id = 'cancel_d>j'
      action.eray = [{
        x: 1,
        z: 0,
        min_x: 0,
        max_x: 300,
        max_d: 40 * 40,
        reverse: true,
      }];
      action.expression = void 0;
      action.keys = [GK.Jump]
      return action;
    }),
  ).set_frames(
    [
      ...frames.standings,
      ...frames.walkings
    ],
    ["d>j", "d>a"]
  ).set_frames(
    frames.punchs,
    ["d>j", "d>a"]
  ).set_frames(
    range(240, 244),
    ["cancel_d>j"]
  ).set_frames(
    range(85, 89),
    ["d>a+a"]
  ).set_dataset({ pick_weapon_f_x: 34 });
}

BotMaker.register(OID.Mark, make_bot_data_mark)
