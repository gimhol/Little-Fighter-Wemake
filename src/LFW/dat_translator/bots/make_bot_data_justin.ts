import { GK, OID } from "../../defines";
import { range } from "../../utils";
import { bot_ball_dba } from "./bot_ball_dba";
import { bot_ball_dfa } from "./bot_ball_dfa";
import { bot_chasing_action } from "./bot_chasing_action";
import { add_crazy_eray } from "./bot_crazy_eray";
import { bot_front_test } from "./bot_front_test";
import { BotMaker } from "./BotMaker";
import { frames } from "./frames";

export function make_bot_data_justin(): BotMaker {
  return new BotMaker(OID.Justin)
    .set_dataset({
      pick_weapon_f_x: 31,
      w_atk_x: 55,
      r_atk_x: 95,
      d_atk_min_x: 75,
      d_atk_max_x: 180,
    })
    .set_actions(
      // d>a
      bot_ball_dfa(75, void 0, 50, 200)((a) => {
        if (a.eray) add_crazy_eray(a.eray, 15);
        return a;
      }),
      bot_ball_dba(75, void 0, 50, 200)((a) => {
        if (a.eray) add_crazy_eray(a.eray, 15);
        return a;
      }),

      // dva
      bot_front_test('dva', [GK.d, GK.D, GK.a], 75, void 0, -10, 100),

      // d>a+a
      bot_chasing_action("d>a+a", [GK.a], 75, void 0),

    ).set_frames(
      [
        ...frames.standings,
        ...frames.walkings
      ],
      ['dva', 'd>a', 'd>a_back']
    ).set_frames(
      frames.punchs,
      ['dva']
    ).set_frames(
      range(240, 246),
      ['d>a+a']
    );
}

BotMaker.register(OID.Justin, make_bot_data_justin)
