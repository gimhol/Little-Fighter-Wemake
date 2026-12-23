import { OID } from "../../defines";
import { bot_ball_cancelling } from "./bot_ball_cancelling";
import { bot_ball_dbj } from "./bot_ball_dbj";
import { bot_ball_dfj } from "./bot_ball_dfj";
import { bot_chasing_action } from "./bot_chasing_action";
import { bot_explosion_dua } from "./bot_explosion_dua";
import { bot_explosion_duj } from "./bot_explosion_duj";
import { BotMaker } from "./BotMaker";
import { DESIRE_RATIO_X_3 } from "./constants";
import { frames } from "./frames";

/** 三区间劣势时提高 D^J 欲望（advantage 为负时，负 gain 会让欲望增大） */
const D_UJ_GAIN = -20;

export function make_bot_data_firzen(): BotMaker {
  return new BotMaker(OID.Firzen)
    .set_dataset({
      pick_weapon_f_x: 28,
      w_atk_x: 55,
      r_atk_x: 152,
      d_atk_min_x: 60,
      d_atk_max_x: 188,
      r_desire_min: 1000,
      r_desire_max: 4000,
      dash_desire: 1000,
      r_stop_desire: 5,
    })
    .set_actions(
      // d>j
      bot_ball_dfj(50, void 0),
      bot_ball_dbj(50, void 0),

      // d^j
      bot_explosion_duj(250, DESIRE_RATIO_X_3, -500, 500, 500)((action) => {
        action.gain = D_UJ_GAIN;
        return action;
      }),

      // d^j x 2
      bot_explosion_duj(250, DESIRE_RATIO_X_3, -250, 250, 250)((c) => {
        c.action_id = 'd^j_2'
        c.gain = D_UJ_GAIN;
        return c;
      }),

      // ball cancell
      bot_ball_cancelling('cancel_d>j'),

      // disaster
      bot_explosion_dua(100, DESIRE_RATIO_X_3, -700, 700, 500)((action) => {
        action.gain = -20;
        action.span = 1;
        return action;
      }),

      // disaster + ...a
      bot_chasing_action('d^a+a', ['a'], void 0, DESIRE_RATIO_X_3)((action) => {
        action.gain = -20;
        action.span = 1;
        return action;
      }),
    ).set_frames(
      ["270", "271", "272", "273"],
      ['cancel_d>j']
    ).set_frames(
      ["243", "244", "246"],
      ['d^a+a']
    ).set_frames(
      [
        ...frames.standings,
        ...frames.walkings,
        ...frames.defends,
      ],
      [
        'd^j',
        'd^j_2',
        'd^a',
        'd>j', 'd>j_back'
      ]
    )
}

BotMaker.register(OID.Firzen, make_bot_data_firzen)
