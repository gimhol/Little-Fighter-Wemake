import { GK, OID } from "../../defines";
import { range } from "../../utils";
import { bot_ball_dba } from "./bot_ball_dba";
import { bot_ball_dfa } from "./bot_ball_dfa";
import { BotMaker } from "./BotMaker";
import { frames } from "./frames";

export function make_bot_data_monk(): BotMaker {
  return new BotMaker(OID.Monk)
    .set_dataset({
      pick_weapon_f_x: 34,
      w_atk_x: 63,
      r_atk_x: 113,
      d_atk_min_x: 60,
      d_atk_max_x: 254,
    })
    .set_actions(
      // d>a
      bot_ball_dfa(100, void 0, 0, 400)((action) => {
        action.gain = -20;
        action.span = "f2";
        return action;
      }),
      bot_ball_dba(100, void 0, 0, 400)((action) => {
        action.gain = -20;
        action.span = "f2";
        return action;
      }),
      // d>a+d>a
      bot_ball_dfa(100, 0.5, 0, 400)(a => {
        a.keys = [GK.Defend, 'F', GK.Attack]
        a.gain = -20;
        a.span = "f2";
        return a
      }),
      bot_ball_dba(100, 0.5, 0, 400)(a => {
        a.keys = [GK.Defend, 'F', GK.Attack]
        a.gain = -20;
        a.span = "f2";
        return a
      }),
    ).set_frames(
      [
        ...frames.standings,
        ...frames.walkings
      ],
      ["d>a", 'd>a_back']
    ).set_frames(
      frames.punchs,
      ["d>a", 'd>a_back']
    ).set_frames(
      range(240, 248),
      ["d>a+d>a"]
    );
}

BotMaker.register(OID.Monk, make_bot_data_monk)
