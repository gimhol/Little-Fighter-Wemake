import { OID } from "../../defines";
import { BotMaker } from "./BotMaker";

export function make_bot_data_hunter(): BotMaker {
  return new BotMaker(OID.Hunter)
    .set_dataset({
      w_atk_m_x: 79,
      w_atk_r_x: 200,
      w_atk_x: 200,
      r_atk_x: 97,
      d_atk_min_x: 30,
      d_atk_max_x: 88,
      j_atk_x: 200,
      pick_weapon_f_x: 38,
    });
}

BotMaker.register(OID.Hunter, make_bot_data_hunter)