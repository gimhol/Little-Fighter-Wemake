import { O_ID, StateEnum } from "../../defines";
import { bot_ball_dba } from "./bot_ball_dba";
import { bot_ball_dbj } from "./bot_ball_dbj";
import { bot_ball_dfa } from "./bot_ball_dfa";
import { bot_ball_dfj } from "./bot_ball_dfj";
import { bot_chasing_skill_action } from "./bot_chasing_skill_action";
import { BotMaker } from "./BotMaker";
import { frames } from "./frames";

export function make_bot_data_bat(): BotMaker {
  return new BotMaker(O_ID.Bat)
    .set_dataset({
      pick_weapon_f_x: 31,
      w_atk_x: 60,
      r_atk_x: 65,
      d_atk_min_x: 45,
      d_atk_max_x: 142,
    })
    .set_actions(
      // laser_eyes
      bot_ball_dfa(125, void 0, 80),
      bot_ball_dba(125, void 0, 80),
      // fast_punch
      bot_ball_dfj(50, void 0, 0, 120)((action) => {
        action.gain = -60;
        action.span = "f1";
        return action;
      }),
      bot_ball_dbj(50, void 0, 0, 120)((action) => {
        action.gain = -60;
        action.span = "f1";
        return action;
      }),
      // bats
      bot_chasing_skill_action('d^j', void 0, 200, 0.05),
      // catching + fast_punch
      bot_chasing_skill_action('dva', void 0)
    ).set_states(
      [StateEnum.Catching],
      ['dva']
    ).set_frames([
      ...frames.standings,
      ...frames.walkings,
      ...frames.runnings
    ], ['d^j', 'd>j', 'd>a', 'd>j_back', 'd>a_back'])
}
BotMaker.register(O_ID.Bat, make_bot_data_bat)
