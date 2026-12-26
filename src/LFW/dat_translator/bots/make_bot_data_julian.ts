import { OID } from "../../defines";
import { BotMaker } from "./BotMaker";

export function make_bot_data_julian(): BotMaker {
  return new BotMaker(OID.Julian)
    .set_dataset({ pick_weapon_f_x: 50, w_atk_x: 76, r_atk_x: 137, d_atk_min_x: 60, d_atk_max_x: 252 })
    .set_actions(
      // d>a
      { action_id: "d>a", desire: 167, expression: "mp>=25", keys: ["d", "F", "a"] },
      // d>a+a
      { action_id: "d>a+a", desire: 1500, expression: "mp>=25", keys: ["a"] },
      // d>j
      {
        action_id: "d>j",
        desire: 1332,
        eray: [
          { x: 1, z: 0, min_x: 120 },
          { x: 36, z: -7, min_x: 120, difficulty: 4 },
          { x: 36, z: 7, min_x: 120, difficulty: 4 }
        ],
        expression: "mp>=125",
        keys: ["d", "F", "j"],
        gain: -20,
        span: "f2"
      },
      // d>j_back
      {
        action_id: "d>j_back",
        desire: 1332,
        eray: [
          { x: 1, z: 0, min_x: -10000, max_x: -120 },
          { x: 36, z: -7, min_x: -10000, max_x: -120, difficulty: 4 },
          { x: 36, z: 7, min_x: -10000, max_x: -120, difficulty: 4 }
        ],
        expression: "mp>=125",
        keys: ["d", "B", "j"],
        gain: -20,
        span: "f2"
      },
      // d^j
      {
        action_id: "d^j",
        desire: 1998,
        eray: [{ x: 1, z: 0, min_x: -120, max_x: 120, max_d: 10000 }],
        expression: "mp>=100",
        keys: ["d", "U", "j"],
        gain: -20,
        span: 2
      },
      // d^a
      {
        action_id: "d^a",
        desire: 1998,
        eray: [{ x: 1, z: 0, min_x: -10, max_x: 120, max_d: 900 }],
        keys: ["d", "U", "a"]
      },
      // injured_dja
      { action_id: "injured_dja", desire: 800, expression: "mp>25", keys: ["d", "j", "a"] },
      // shaking_dja
      { action_id: "shaking_dja", desire: 800, expression: "mp>25&&shaking>0", keys: ["d", "j", "a"] }
    )
    .set_states(["3"], ["shaking_dja", "d>a+a"])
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
    ], ["shaking_dja", "d^a", "d^j", "d>j", "d>a", "d>j_back"])
    .set_frames(["60", "61", "62", "63", "64", "65", "66", "67", "68", "69"], ["d^a", "shaking_dja"]);
}

BotMaker.register(OID.Julian, make_bot_data_julian);
