import { OID } from "../../defines";
import { BotMaker } from "./BotMaker";

export function make_bot_data_jan(): BotMaker {
  return new BotMaker(OID.Jan)
    .set_dataset({ pick_weapon_f_x: 30, w_atk_x: 55, r_atk_x: 104, d_atk_min_x: 45, d_atk_max_x: 156 })
    .set_actions(
      // d^a
      {
        action_id: "d^a",
        desire: 666,
        eray: [{ x: 1, z: 0, min_x: 50, max_x: 400, max_d: 25600000000 }],
        expression: "mp>=150",
        keys: ["d", "U", "a"],
        gain: -20,
        span: 1
      },
      // d^j
      {
        action_id: "d^j",
        desire: 1998,
        expression: "mp>=200&&team_hp_recoverable>=50&&avoiding==0&&spacing==0",
        keys: ["d", "U", "j"]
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
    ], ["d^a", "d^j"]);
}

BotMaker.register(OID.Jan, make_bot_data_jan);
