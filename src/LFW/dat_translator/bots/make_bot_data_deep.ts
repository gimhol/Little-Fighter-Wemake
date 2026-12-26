import { OID } from "../../defines";
import { BotMaker } from "./BotMaker";

export function make_bot_data_deep(): BotMaker {
  return new BotMaker(OID.Deep)
    .set_dataset({ pick_weapon_f_x: 29, w_atk_x: 70, r_atk_x: 114, d_atk_min_x: 30, d_atk_max_x: 94 })
    .set_actions(
      // d>a
      {
        action_id: "d>a",
        desire: 1332,
        eray: [
          { x: 1, z: 0, min_x: 50, max_x: 200 },
          { x: 30, z: -7, min_x: 50, max_x: 200, difficulty: 4 },
          { x: 30, z: 7, min_x: 50, max_x: 200, difficulty: 4 }
        ],
        expression: "mp>=75",
        keys: ["d", "F", "a"]
      },
      // d>a+a
      {
        action_id: "d>a+a",
        desire: 5000,
        expression: "mp>=75",
        eray: [
          { x: 1, z: 0 },
          { x: 30, z: -7, difficulty: 4 },
          { x: 30, z: 7, difficulty: 4 }
        ],
        keys: ["a"]
      },
      // d>j
      {
        action_id: "d>j",
        desire: 1332,
        eray: [{ x: 1, z: 0, min_x: 50, max_x: 200 }],
        expression: "mp>=150&&en_oor!=1",
        keys: ["d", "F", "j"]
      },
      // d>j_back
      {
        action_id: "d>j_back",
        desire: 1332,
        eray: [{ x: 1, z: 0, min_x: -200, max_x: -50 }],
        expression: "mp>=150&&en_oor!=1",
        keys: ["d", "B", "j"]
      },
      // catching_d>j
      { action_id: "catching_d>j", desire: 666, expression: "mp>=150", keys: ["d", "F", "j"] },
      // dva
      {
        action_id: "dva",
        desire: 1998,
        eray: [{ x: 1, z: 0, min_x: -10, max_x: 120, max_d: 900 }],
        expression: "mp>=75",
        keys: ["d", "D", "a"]
      },
      // dva+a
      {
        action_id: "dva+a",
        desire: 10000,
        eray: [{ x: 1, z: 0, min_x: -10, max_x: 120, max_d: 900 }],
        expression: "mp>=75&&enemy_y<=0",
        keys: ["a"]
      },
      // dva+j
      {
        action_id: "dva+j",
        desire: 1591,
        eray: [{ x: 1, z: 0, min_x: 0.5, max_x: 120, max_d: 900 }],
        expression: "mp>=150&&enemy_y>0",
        keys: ["j"]
      },
      // d^j
      {
        action_id: "d^j",
        desire: 1998,
        eray: [{ x: 1, z: 0, min_x: 120, max_x: 110, max_d: 900 }],
        expression: "mp>=0",
        keys: ["d", "U", "j"]
      },
      // d^j+a
      {
        action_id: "d^j+a",
        desire: 10000,
        eray: [{ x: 1, z: 0, min_x: -10, max_x: 120, max_d: 900 }],
        expression: "mp>=150",
        keys: ["a"]
      }
    )
    .set_states(["6"], ["d>j", "d>j_back"])
    .set_states(["9"], ["catching_d>j"])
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
    ], ["d^j", "d>j", "d>a", "dva", "d>j_back"])
    .set_frames(["60", "61", "62", "63", "64", "65", "66", "67", "68", "69"], ["dva"])
    .set_frames([
      "235",
      "236",
      "237",
      "238",
      "239",
      "240",
      "241",
      "242",
      "243",
      "244",
      "245",
      "246",
      "247",
      "248",
      "249",
      "250"
    ], ["d>a+a"])
    .set_frames(["260", "261", "262", "263", "264", "265", "277", "278", "279", "280", "281", "282"], ["dva+a", "dva+j"])
    .set_frames(["266", "267"], ["d^j+a"]);
}

BotMaker.register(OID.Deep, make_bot_data_deep);
