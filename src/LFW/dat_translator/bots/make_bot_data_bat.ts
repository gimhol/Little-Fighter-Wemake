import { OID } from "../../defines";
import { BotMaker } from "./BotMaker";

export function make_bot_data_bat(): BotMaker {
  return new BotMaker(OID.Bat)
    .set_dataset({ pick_weapon_f_x: 31, w_atk_x: 60, r_atk_x: 65, d_atk_min_x: 45, d_atk_max_x: 142 })
    .set_actions(
      // d>a
      {
        action_id: "d>a",
        desire: 1332,
        eray: [{ x: 1, z: 0, min_x: 80 }],
        expression: "mp>=125",
        keys: ["d", "F", "a"]
      },
      // d>j
      {
        action_id: "d>j",
        desire: 1332,
        eray: [{ x: 1, z: 0, min_x: 0, max_x: 120 }],
        expression: "mp>=50",
        keys: ["d", "F", "j"],
        gain: -60,
        span: "f1"
      },
      // d>j_back
      {
        action_id: "d>j_back",
        desire: 1332,
        eray: [{ x: 1, z: 0, min_x: -120, max_x: 0 }],
        expression: "mp>=50",
        keys: ["d", "B", "j"],
        gain: -60,
        span: "f1"
      },
      // d^j
      { action_id: "d^j", desire: 500, expression: "mp>=200", keys: ["d", "U", "j"] },
      // dva
      { action_id: "dva", desire: 666, keys: ["d", "D", "a"] }
    )
    .set_states(["9"], ["dva"])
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
      "walking_5",
      "running_0",
      "running_1",
      "running_2",
      "running_3"
    ], ["d^j", "d>j", "d>a", "d>j_back"]);
}

BotMaker.register(OID.Bat, make_bot_data_bat);
