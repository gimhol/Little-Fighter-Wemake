import { OID } from "../../defines";
import { BotMaker } from "./BotMaker";

export function make_bot_data_freeze(): BotMaker {
  return new BotMaker(OID.Freeze)
    .set_dataset({ pick_weapon_f_x: 26, w_atk_x: 62, r_atk_x: 88, d_atk_min_x: 45, d_atk_max_x: 109 })
    .set_actions(
      // d>a
      {
        action_id: "d>a",
        desire: 1332,
        eray: [
          { x: 1, z: 0, min_x: 50 },
          { x: 18, z: -7, min_x: 50, difficulty: 4 },
          { x: 18, z: 7, min_x: 50, difficulty: 4 }
        ],
        expression: "mp>=100",
        keys: ["d", "F", "a"]
      },
      // d>j
      {
        action_id: "d>j",
        desire: 1332,
        eray: [
          { x: 1, z: 0, min_x: 50, max_x: 300 },
          { x: 5, z: 1, min_x: 50, max_x: 300 },
          { x: 5, z: -1, min_x: 50, max_x: 300 }
        ],
        expression: "mp>=150&&enemy_state!=13&&enemy_state!=12",
        keys: ["d", "F", "j"],
        gain: -20,
        span: 1
      },
      // d>j_back
      {
        action_id: "d>j_back",
        desire: 1332,
        eray: [
          { x: 1, z: 0, min_x: -300, max_x: -50 },
          { x: 5, z: 1, min_x: -300, max_x: -50 },
          { x: 5, z: -1, min_x: -300, max_x: -50 }
        ],
        expression: "mp>=150&&enemy_state!=13&&enemy_state!=12",
        keys: ["d", "B", "j"],
        gain: -20,
        span: 1
      },
      // dvj
      {
        action_id: "dvj",
        desire: 56,
        expression: "mp>=150&&holdingHeavy!=1&&holdingOID!=213",
        keys: ["d", "D", "j"]
      },
      // d^j
      {
        action_id: "d^j",
        desire: 1998,
        eray: [{ x: 1, z: 0, min_x: -110, max_x: 150, max_d: 2560000 }],
        expression: "mp>=300",
        keys: ["d", "U", "j"],
        gain: -20,
        span: 1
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
    ], ["d>a", "d>j", "d^j", "dvj", "d>j_back"]);
}

BotMaker.register(OID.Freeze, make_bot_data_freeze);
