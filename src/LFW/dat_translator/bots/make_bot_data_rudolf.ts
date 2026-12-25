import { GK, OID } from "../../defines";
import { bot_ball_dba } from "./bot_ball_dba";
import { bot_ball_dbj } from "./bot_ball_dbj";
import { bot_ball_dfa } from "./bot_ball_dfa";
import { bot_ball_dfj } from "./bot_ball_dfj";
import { bot_explosion_duj } from "./bot_explosion_duj";
import { BotMaker } from "./BotMaker";
import { frames } from "./frames";

export function make_bot_data_rudolf(): BotMaker {
  return new BotMaker(OID.Rudolf)
    .set_dataset({
      w_atk_m_x: 20,
      w_atk_r_x: 150,
      w_atk_x: 300,
      r_atk_x: 124,
      d_atk_min_x: 60,
      d_atk_max_x: 125,
      r_desire_min: 500,
      r_desire_max: 3000,
      dash_desire: 5000,
      pick_weapon_f_x: 28,
    })
    .set_actions(
      // d>a_1
      bot_ball_dfa(100, void 0, 120, 300)((a) => {
        a.action_id = 'd>a_1'
        a.eray![0].z = 3.5 / 8.5;
        a.eray![0].fan = true;
        return a;
      }),
      bot_ball_dba(100, void 0, 120, 300)((a) => {
        a.action_id = 'd>a_1_back'
        a.eray![0].z = 3.5 / 8.5;
        a.eray![0].fan = true;
        return a;
      }),
      // d>a_2
      bot_ball_dfa(100, void 0, 300, 500)((a) => {
        a.action_id = 'd>a_2'
        a.eray![0].z = 3.5 / 8.5;
        a.eray![0].fan = true;
        return a;
      }),
      bot_ball_dba(100, void 0, 300, 500)((a) => {
        a.action_id = 'd>a_2_back'
        a.eray![0].z = 3.5 / 8.5;
        a.eray![0].fan = true;
        return a;
      }),
      bot_ball_dfj(0, void 0, 79, 120),
      bot_ball_dbj(0, void 0, 79, 120),
      bot_explosion_duj(350, 0.05, -300, 300, 500)((action) => {
        action.action_id = 'd^j_1'
        action.eray?.forEach(v => v.reverse = true)
        return action;
      }),
      bot_explosion_duj(350, 0.005, -150, 150, 500)((action) => {
        action.action_id = 'd^j_2'
        action.eray?.forEach(v => v.reverse = true)
        return action;
      }),
      bot_explosion_duj(350, 0.05, -300, 300, 500)((action) => {
        action.action_id = 'dvj_1'
        action.keys = [GK.Defend, GK.Down, GK.Jump]
        action.eray?.forEach(v => v.reverse = true)
        return action;
      }),
      bot_explosion_duj(350, 0.005, -150, 150, 500)((action) => {
        action.action_id = 'dvj_2'
        action.keys = [GK.Defend, GK.Down, GK.Jump]
        action.eray?.forEach(v => v.reverse = true)
        return action;
      }),
    ).set_frames(
      [
        ...frames.standings,
        ...frames.walkings,
      ],
      ['d>a_1', 'd>a_2', 'd>j', 'd^j_1', 'dvj_1', 'd^j_2', 'dvj_2', 'd>a_1_back', 'd>a_2_back', 'd>j_back']
    )
}

BotMaker.register(OID.Rudolf, make_bot_data_rudolf)
