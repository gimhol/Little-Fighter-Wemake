import { GK, OID } from "../../defines";
import { range } from "../../utils";
import { bot_ball_dfa } from "./bot_ball_dfa";
import { BotMaker } from "./BotMaker";
import { frames } from "./frames";

export function make_bot_data_monk(): BotMaker {
  return new BotMaker(OID.Monk).set_actions(
    // d>a
    bot_ball_dfa(100, void 0, 0, 400),
    // d>a+d>a
    bot_ball_dfa(100, 0.5, 0, 400)(a => {
      a.keys = [GK.Defend, 'F', GK.Attack]
      return a
    }),
  ).set_frames(
    [
      ...frames.standings,
      ...frames.walkings
    ],
    ["d>a"]
  ).set_frames(
    frames.punchs,
    ["d>a"]
  ).set_frames(
    range(240, 248),
    ["d>a+d>a"]
  ).set_dataset({ pick_weapon_f_x: 34, w_atk_x: 65, r_atk_x: 100, d_atk_min_x: 47, d_atk_max_x: 80 });
}

BotMaker.register(OID.Monk, make_bot_data_monk)
