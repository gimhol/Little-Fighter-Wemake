import { OID } from "../../defines";
import { BotMaker } from "./BotMaker";

export function make_bot_data_mark(): BotMaker {
  return new BotMaker(OID.Mark)
    .set_dataset({ pick_weapon_f_x: 34, w_atk_x: 69, r_atk_x: 82, d_atk_min_x: 30, d_atk_max_x: 231 })
    .set_actions(
      // d>a
      {
        action_id: "d>a",
        desire: 67,
        eray: [
          { x: 1, z: 0, min_x: 0, max_x: 80, max_d: 1600 },
          { x: 10, z: -1, min_x: 0, max_x: 80, max_d: 1600 },
          { x: 10, z: 1, min_x: 0, max_x: 80, max_d: 1600 }
        ],
        keys: ["d", "F", "a"]
      },
      // d>a+a
      { action_id: "d>a+a", desire: 667, keys: ["a"] },
      // d>j
      {
        action_id: "d>j",
        desire: 56,
        eray: [
          { x: 1, z: 0, min_x: 20, max_x: 200, max_d: 1600 },
          { x: 10, z: -1, min_x: 20, max_x: 200, max_d: 1600 },
          { x: 10, z: 1, min_x: 20, max_x: 200, max_d: 1600 }
        ],
        expression: "mp>=50&&en_oor!=1",
        keys: ["d", "F", "j"],
        gain: -20,
        span: "f2"
      },
      // d>j_back
      {
        action_id: "d>j_back",
        desire: 56,
        eray: [
          { x: 1, z: 0, min_x: -200, max_x: -20, max_d: 1600 },
          { x: 10, z: -1, min_x: -200, max_x: -20, max_d: 1600 },
          { x: 10, z: 1, min_x: -200, max_x: -20, max_d: 1600 }
        ],
        expression: "mp>=50&&en_oor!=1",
        keys: ["d", "B", "j"],
        gain: -20,
        span: "f2"
      },
      // cancel_d>j
      {
        action_id: "cancel_d>j",
        desire: 1332,
        eray: [{ x: 1, z: 0, min_x: 0, max_x: 300, max_d: 1600, reverse: true }],
        keys: ["j"]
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
    ], ["d>j", "d>a", "d>j_back"])
    .set_frames(["60", "61", "62", "63", "64", "65", "66", "67", "68", "69"], ["d>j", "d>a", "d>j_back"])
    .set_frames(["240", "241", "242", "243", "244"], ["cancel_d>j"])
    .set_frames(["85", "86", "87", "88", "89"], ["d>a+a"]);
}

BotMaker.register(OID.Mark, make_bot_data_mark);
