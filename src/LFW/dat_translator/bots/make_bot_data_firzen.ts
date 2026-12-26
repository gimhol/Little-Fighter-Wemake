import { OID } from "../../defines";
import { BotMaker } from "./BotMaker";

export function make_bot_data_firzen(): BotMaker {
  return new BotMaker(OID.Firzen)
    .set_dataset({
      pick_weapon_f_x: 28,
      w_atk_x: 55,
      r_atk_x: 152,
      d_atk_min_x: 60,
      d_atk_max_x: 188,
      r_desire_min: 1000,
      r_desire_max: 4000,
      dash_desire: 1000,
      r_stop_desire: 5
    })
    .set_actions(
      // d>j
      {
        action_id: "d>j",
        desire: 1332,
        eray: [{ x: 1, z: 0, min_x: 120 }],
        expression: "mp>=50",
        keys: ["d", "F", "j"]
      },
      // d>j_back
      {
        action_id: "d>j_back",
        desire: 1332,
        eray: [{ x: 1, z: 0, min_x: -10000, max_x: -120 }],
        expression: "mp>=50",
        keys: ["d", "B", "j"]
      },
      // d^j
      {
        action_id: "d^j",
        desire: 1998,
        eray: [{ x: 1, z: 0, min_x: -500, max_x: 500, max_d: 250000 }],
        expression: "mp>=250",
        keys: ["d", "U", "j"],
        gain: -20
      },
      // d^j_2
      {
        action_id: "d^j_2",
        desire: 1998,
        eray: [{ x: 1, z: 0, min_x: -250, max_x: 250, max_d: 62500 }],
        expression: "mp>=250",
        keys: ["d", "U", "j"],
        gain: -20
      },
      // cancel_d>j
      { action_id: "cancel_d>j", desire: 666, eray: [{ x: 1, z: 0, reverse: true }], keys: ["j"] },
      // d^a
      {
        action_id: "d^a",
        desire: 1998,
        eray: [{ x: 1, z: 0, min_x: -700, max_x: 700, max_d: 250000 }],
        expression: "mp>=100",
        keys: ["d", "U", "a"],
        gain: -20,
        span: 1
      },
      // d^a+a
      { action_id: "d^a+a", desire: 1998, keys: ["a"], gain: -20, span: 1 }
    )
    .set_frames(["270", "271", "272", "273"], ["cancel_d>j"])
    .set_frames(["243", "244", "246"], ["d^a+a"])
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
      "110",
      "111"
    ], ["d^j", "d^j_2", "d^a", "d>j", "d>j_back"]);
}

BotMaker.register(OID.Firzen, make_bot_data_firzen);
