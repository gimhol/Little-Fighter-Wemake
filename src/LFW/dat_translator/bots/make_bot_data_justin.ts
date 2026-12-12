import { GK, OID } from "../../defines";
import { range } from "../../utils";
import { bot_ball_dfa } from "./bot_ball_dfa";
import { bot_chasing_action } from "./bot_chasing_action";
import { bot_front_test } from "./bot_front_test";
import { BotMaker } from "./BotMaker";
import { frames } from "./frames";

export function make_bot_data_justin(): BotMaker {
  return new BotMaker(OID.Justin).set_actions(
    // d>a
    bot_ball_dfa(75, void 0, 50, 200),

    // dva
    bot_front_test('dva', [GK.d, GK.D, GK.a], 75, void 0, -10, 100),

    // d>a+a
    bot_chasing_action("d>a+a", [GK.a], 75, void 0),
    
  ).set_frames(
    [
      ...frames.standings,
      ...frames.walkings
    ],
    ['dva', 'd>a']
  ).set_frames(
    frames.punchs,
    ['dva']
  ).set_frames(
    range(240, 246),
    ['d>a+a']
  ).set_dataset({ pick_weapon_f_x: 31, w_atk_x: 57, r_atk_x: 109, d_atk_min_x: 76, d_atk_max_x: 92 });
}

BotMaker.register(OID.Justin, make_bot_data_justin)