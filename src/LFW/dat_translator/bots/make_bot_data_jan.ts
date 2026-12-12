import { BotVal, OID } from "../../defines";
import { bot_explosion_dua } from "./bot_explosion_dua";
import { bot_explosion_duj } from "./bot_explosion_duj";
import { BotMaker } from "./BotMaker";
import { DESIRE_RATIO_X_3 } from "./constants";
import { frames } from "./frames";

export function make_bot_data_jan(): BotMaker {
  return new BotMaker(OID.Jan).set_actions(
    // d^a
    bot_explosion_dua(150, void 0, 50, 400, 160000),

    // d^j
    bot_explosion_duj(200, DESIRE_RATIO_X_3)((a, c) => {
      a.status = void 0;
      a.eray = void 0;
      a.expression = c
        .and(BotVal.TeamHpRecoverable, '>=', 50)
        .and(BotVal.Avoiding, '==', 0)
        .done();
      return a;
    }),

  ).set_frames(
    [
      ...frames.standings,
      ...frames.walkings
    ],
    ['d^a', 'd^j']
  ).set_dataset({ pick_weapon_f_x: 30, w_atk_x: 57, r_atk_x: 148, d_atk_min_x: 42, d_atk_max_x: 63 });
}

BotMaker.register(OID.Jan, make_bot_data_jan)
