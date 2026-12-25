import { GK, OID } from "../../defines";
import { bot_ball_dba } from "./bot_ball_dba";
import { bot_ball_dbj } from "./bot_ball_dbj";
import { bot_ball_dfa } from "./bot_ball_dfa";
import { bot_ball_dfj } from "./bot_ball_dfj";
import { add_crazy_eray } from "./bot_crazy_eray";
import { bot_explosion_duj } from "./bot_explosion_duj";
import { BotMaker } from "./BotMaker";
import { frames } from "./frames";

export function make_bot_data_henry(): BotMaker {
  return new BotMaker(OID.Henry)
    .set_dataset({
      w_atk_m_x: 120,
      w_atk_r_x: 250,
      w_atk_x: 350,
      r_atk_x: 123,
      d_atk_min_x: 30,
      d_atk_max_x: 88,
      pick_weapon_f_x: 42,
    })
    .set_actions(
      // d>a
      bot_ball_dfa(150, void 0, 120, 800)((action) => {
        action.eray![0].z = 0.2;
        action.eray![0].fan = true;
        action.gain = -20;
        action.span = "f2";
        return action;
      }),
      bot_ball_dba(150, void 0, 120, 800)((action) => {
        action.eray![0].z = 0.2;
        action.eray![0].fan = true;
        action.gain = -20;
        action.span = "f2";
        return action;
      }),
      // d>j
      bot_ball_dfj(200, void 0, 120, 1000)((action) => {
        if (action.eray) add_crazy_eray(action.eray, 22);
        action.gain = -20;
        action.span = "f2";
        return action;
      }),
      bot_ball_dbj(200, void 0, 120, 1000)((action) => {
        if (action.eray) add_crazy_eray(action.eray, 22);
        action.gain = -20;
        action.span = "f2";
        return action;
      }),
      // dja_1
      bot_ball_dfj(150, void 0, 120, 300)((a) => {
        a.action_id = 'dja_1'
        a.keys = [GK.d, GK.j, GK.a]
        a.eray![0].max_d = 40000;
        if (a.eray) add_crazy_eray(a.eray, 22);
        return a;
      }),
      bot_ball_dbj(150, void 0, 120, 300)((a) => {
        a.action_id = 'dja_1_back'
        a.keys = [GK.d, GK.j, GK.a]
        a.eray![0].max_d = 40000;
        if (a.eray) add_crazy_eray(a.eray, 22);
        return a;
      }),
      // dja_2
      bot_ball_dfj(150, void 0, 300, 500)((a) => {
        a.action_id = 'dja_2'
        a.keys = [GK.d, GK.j, GK.a]
        a.eray![0].max_d = 160000;
        if (a.eray) add_crazy_eray(a.eray, 22);
        return a;
      }),
      bot_ball_dbj(150, void 0, 300, 500)((a) => {
        a.action_id = 'dja_2_back'
        a.keys = [GK.d, GK.j, GK.a]
        a.eray![0].max_d = 160000;
        if (a.eray) add_crazy_eray(a.eray, 22);
        return a;
      }),
      // d^j
      bot_explosion_duj(350, void 0, -250, 250, 90000)((action) => {
        action.gain = -20;
        action.span = 1;
        return action;
      })
    ).set_frames(
      [
        ...frames.standings,
        ...frames.walkings,
      ],
      ['d>a', 'd>j', 'dja_1', 'dja_2', 'd^j', 'd>a_back', 'd>j_back', 'dja_1_back', 'dja_2_back']
    )
}


BotMaker.register(OID.Henry, make_bot_data_henry)
