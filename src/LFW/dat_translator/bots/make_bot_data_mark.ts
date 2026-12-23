import { BotVal, GK, OID } from "../../defines";
import { range } from "../../utils";
import { foreach } from "../../utils/container_help/foreach";
import { bot_ball_dba } from "./bot_ball_dba";
import { bot_ball_dbj } from "./bot_ball_dbj";
import { bot_ball_dfa } from "./bot_ball_dfa";
import { bot_ball_dfj } from "./bot_ball_dfj";
import { bot_chasing_action } from "./bot_chasing_action";
import { BotMaker } from "./BotMaker";
import { frames } from "./frames";

export function make_bot_data_mark(): BotMaker {
  return new BotMaker(OID.Mark)
    .set_dataset({
      pick_weapon_f_x: 34,
      w_atk_x: 69,
      r_atk_x: 82,
      d_atk_min_x: 30,
      d_atk_max_x: 231,
    })
    .set_actions(
      // d>a
      bot_ball_dfa(0, 1 / 150, 0, 80, 0.1)(a => {
        foreach(a.eray, r => r.max_d = 1600)
        return a
      }),
      bot_ball_dba(0, 1 / 150, 0, 80, 0.1)(a => {
        foreach(a.eray, r => r.max_d = 1600)
        return a
      }),
      // d>a+a
      bot_chasing_action('d>a+a', [GK.a], 0, 1 / 15),

      // d>j
      bot_ball_dfj(50, 1 / 180, 20, 200, 0.1)((a, c) => {
        foreach(a.eray, r => r.max_d = 1600)
        a.expression = c.and(BotVal.EnemyOutOfRange, '!=', 1).done()
        a.gain = -20;
        a.span = "f2";
        return a
      }),
      bot_ball_dbj(50, 1 / 180, 20, 200, 0.1)((a, c) => {
        foreach(a.eray, r => r.max_d = 1600)
        a.expression = c.and(BotVal.EnemyOutOfRange, '!=', 1).done()
        a.gain = -20;
        a.span = "f2";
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
      ["d>j", "d>a", 'd>j_back', 'd>a_back']
    ).set_frames(
      frames.punchs,
      ["d>j", "d>a", 'd>j_back', 'd>a_back']
    ).set_frames(
      range(240, 244),
      ["cancel_d>j"]
    ).set_frames(
      range(85, 89),
      ["d>a+a"]
    );
}

BotMaker.register(OID.Mark, make_bot_data_mark)
