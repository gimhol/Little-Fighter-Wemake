import { OID } from "../../defines";
import { BotMaker } from "./BotMaker";

export function make_bot_data_louis(): BotMaker {
  return new BotMaker(OID.Louis)
    .set_dataset({ pick_weapon_f_x: 28, w_atk_x: 59, r_atk_x: 110, d_atk_min_x: 0, d_atk_max_x: 35 })
    .set_actions(
      // d>a
      {
        action_id: "d>a",
        desire: 1332,
        eray: [{ x: 1, z: 0, min_x: 120, max_x: 800 }],
        expression: "mp>=150",
        keys: ["d", "F", "a"]
      },
      // d>j
      {
        action_id: "d>j",
        desire: 1332,
        eray: [{ x: 1, z: 0, min_x: 120, max_x: 250 }],
        expression: "mp>=50",
        keys: ["d", "F", "j"]
      },
      // d>j_back
      {
        action_id: "d>j_back",
        desire: 1332,
        eray: [{ x: 1, z: 0, min_x: -250, max_x: -120 }],
        expression: "mp>=50",
        keys: ["d", "B", "j"]
      },
      // d^j
      {
        action_id: "d^j",
        desire: 1998,
        eray: [{ x: 1, z: 0, min_x: -10, max_x: 120 }],
        expression: "mp>=100",
        keys: ["d", "U", "j"]
      },
      // dja
      { action_id: "dja", desire: 100, expression: "hp_p<33", keys: ["d", "j", "a"] }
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
    ], ["d^j", "d>a", "d>j", "dja", "d>j_back"])
    .set_frames(["60", "61", "62", "63", "64", "65", "66", "67", "68", "69"], ["d^j"]);
}

BotMaker.register(OID.Louis, make_bot_data_louis);
