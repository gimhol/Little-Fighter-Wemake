import { BotStateEnum, OID } from "../../defines";
import { BotMaker } from "./BotMaker";

export function make_bot_data_sorcerer(): BotMaker {
  return new BotMaker(OID.Sorcerer)
    .set_dataset({ pick_weapon_f_x: 33, w_atk_x: 70, r_atk_x: 115, d_atk_min_x: 60, d_atk_max_x: 157 })
    .set_actions(
      // d>a
      {
        action_id: "d>a",
        desire: 1332,
        eray: [
          { x: 1, z: 0, min_x: 100, max_x: 10000 },
          { x: 46, z: -7, min_x: 100, max_x: 10000, difficulty: 4 },
          { x: 46, z: 7, min_x: 100, max_x: 10000, difficulty: 4 }
        ],
        expression: "mp>=75",
        keys: ["d", "F", "a"]
      },
      // d>j
      {
        action_id: "d>j",
        desire: 1332,
        eray: [
          { x: 1, z: 0, min_x: 100, max_x: 10000 },
          { x: 18, z: -7, min_x: 100, max_x: 10000, difficulty: 4 },
          { x: 18, z: 7, min_x: 100, max_x: 10000, difficulty: 4 }
        ],
        expression: "mp>=125",
        keys: ["d", "F", "j"]
      },
      // d>j_back
      {
        action_id: "d>j_back",
        desire: 1332,
        eray: [
          { x: 1, z: 0, min_x: -10000, max_x: -100 },
          { x: 18, z: -7, min_x: -10000, max_x: -100, difficulty: 4 },
          { x: 18, z: 7, min_x: -10000, max_x: -100, difficulty: 4 }
        ],
        expression: "mp>=125",
        keys: ["d", "B", "j"]
      },
      // dvj
      {
        action_id: "dvj",
        desire: 666,
        status: [BotStateEnum.Idle, BotStateEnum.Chasing, BotStateEnum.Avoiding, BotStateEnum.Spacing],
        expression: "mp>=350&&hp_recoverable>=50&&safe==1",
        keys: ["d", "D", "j"]
      },
      // d^j
      {
        action_id: "d^j",
        desire: 666,
        status: [BotStateEnum.Idle, BotStateEnum.Chasing, BotStateEnum.Avoiding, BotStateEnum.Spacing],
        expression: "mp>=350&&hp_recoverable>=50&&safe==1",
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
    ], ["d>a", "d>j", "d^j", "dvj", "d>j_back"]);
}

BotMaker.register(OID.Sorcerer, make_bot_data_sorcerer);
