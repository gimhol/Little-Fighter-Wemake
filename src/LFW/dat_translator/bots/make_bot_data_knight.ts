import { OID } from "../../defines";
import { BotMaker } from "./BotMaker";

export function make_bot_data_knight(): BotMaker {
  return new BotMaker(OID.Knight).set_dataset({
    w_atk_x: 93,
    j_atk_x: 90,
    d_atk_min_x: 69,
    d_atk_max_x: 108,
    r_atk_x: 144,
    pick_weapon_f_x: 38,
  })
}

BotMaker.register(OID.Knight, make_bot_data_knight)