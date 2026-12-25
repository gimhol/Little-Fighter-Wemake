
import { GK, OID, StateEnum } from "../../defines";
import { range } from "../../utils";
import { bot_ball_continuation } from "./bot_ball_continuation";
import { bot_ball_dba } from "./bot_ball_dba";
import { bot_ball_dfa } from "./bot_ball_dfa";
import { bot_uppercut_dua } from "./bot_uppercut_dua";
import { add_crazy_eray } from "./bot_crazy_eray";
import { BotMaker } from "./BotMaker";
import { frames } from "./frames";


export function make_bot_data_jack(): BotMaker {
  return new BotMaker(OID.Jack)
    .set_dataset({
      pick_weapon_f_x: 41,
      w_atk_x: 63,
      r_atk_x: 137,
      d_atk_min_x: 75,
      d_atk_max_x: 161,
    })
    .set_actions(
      // d>a
      bot_ball_dfa(40, void 0, 50)((a) => {
        if (a.eray) add_crazy_eray(a.eray, 14);
        return a;
      }),
      bot_ball_dba(40, void 0, 50)((a) => {
        if (a.eray) add_crazy_eray(a.eray, 14);
        return a;
      }),

      // d>a+d>a
      bot_ball_continuation("d>a+d>a", 0.1121, 40, GK.d, 'F', GK.a)((a) => {
        if (a.eray) add_crazy_eray(a.eray, 14);
        return a;
      }),

      // d^a
      Object.assign(
        bot_uppercut_dua(225, 1 / 15, bot_uppercut_dua.MIN_X, bot_uppercut_dua.MAX_X),
        { gain: -20, span: 1 as const },
      ),
    ).set_states(
      [StateEnum.Rowing, StateEnum.Catching],
      ["d^a"]
    ).set_frames(
      [
        ...frames.standings,
        ...frames.walkings
      ],
      ["d^a", "d>a", 'd>a_back']
    ).set_frames(
      frames.punchs,
      ["d^a"]
    ).set_frames(
      range(240, 247),
      ["d>a+d>a"]
    );
}

BotMaker.register(OID.Jack, make_bot_data_jack)
