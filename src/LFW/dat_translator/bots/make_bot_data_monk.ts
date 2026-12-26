import { OID } from "../../defines";
import { BotMaker } from "./BotMaker";

export function make_bot_data_monk(): BotMaker {
  return new BotMaker(OID.Monk)
    .set_dataset({ pick_weapon_f_x: 34, w_atk_x: 63, r_atk_x: 113, d_atk_min_x: 60, d_atk_max_x: 254 })
    .set_actions(
      // d>a
      {
        action_id: "d>a",
        desire: 5000,
        eray: [{ x: 1, z: 0, min_x: 0, max_x: 400 }],
        expression: "mp>=100",
        keys: ["d", "F", "a"],
        gain: -20,
        span: "f2"
      }
    )
    .set_frames([
      "0",
      "1",
      "2",
      "3",
      "4",
      "walking_0",
      "walking_1",
      "walking_2",
      "walking_3",
      "walking_4",
      "walking_5"
    ], ["d>a"])
    .set_frames(["60", "61", "62", "63", "64", "65", "66", "67", "68", "69"], ["d>a"])
    .set_frames(["240", "241", "242", "243", "244", "245", "246", "247", "248"], ["d>a+d>a"]);
}

BotMaker.register(OID.Monk, make_bot_data_monk);
