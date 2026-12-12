import { O_ID, StateEnum } from "../../defines";
import { bot_ball_dfa } from "./bot_ball_dfa";
import { bot_ball_dfj } from "./bot_ball_dfj";
import { bot_chasing_skill_action } from "./bot_chasing_skill_action";
import { BotMaker } from "./BotMaker";
import { frames } from "./frames";

export function make_bot_data_bat(): BotMaker {
  return new BotMaker(O_ID.Bat).set_actions(
    // laser_eyes
    bot_ball_dfa(125, void 0, 80),
    // fast_punch
    bot_ball_dfj(50, void 0, 0, 120),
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
  ], ['d^j', 'd>j', 'd>a']).set_dataset({ pick_weapon_f_x: 31, w_atk_x: 67, r_atk_x: 98, d_atk_min_x: 31, d_atk_max_x: 50 })
}
BotMaker.register(O_ID.Bat, make_bot_data_bat)