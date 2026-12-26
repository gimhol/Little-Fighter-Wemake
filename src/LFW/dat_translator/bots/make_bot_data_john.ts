import { BotStateEnum, OID } from "../../defines";
import { BotMaker } from "./BotMaker";

export function make_bot_data_john(): BotMaker {
  return new BotMaker(OID.John)
    .set_dataset({ pick_weapon_f_x: 33, w_atk_x: 75, r_atk_x: 74, d_atk_min_x: 60, d_atk_max_x: 126 })
    .set_actions(
      // d>a
      {
        action_id: "d>a",
        desire: 1332,
        eray: [
          { x: 1, z: 0, min_x: 100, max_x: 10000 },
          { x: 36, z: -7, min_x: 100, max_x: 10000, difficulty: 4 },
          { x: 36, z: 7, min_x: 100, max_x: 10000, difficulty: 4 }
        ],
        expression: "mp>=75",
        keys: ["d", "F", "a"]
      },
      // d>j
      {
        action_id: "d>j",
        desire: 1332,
        eray: [{ x: 1, z: 0, min_x: 100, max_x: 10000 }],
        expression: "mp>=100",
        keys: ["d", "F", "j"]
      },
      // d>j_back
      {
        action_id: "d>j_back",
        desire: 1332,
        eray: [{ x: 1, z: 0, min_x: -10000, max_x: -100 }],
        expression: "mp>=100",
        keys: ["d", "B", "j"]
      },
      // d^a
      { action_id: "d^a", desire: 666, expression: "mp>=250", keys: ["d", "U", "a"] },
      // dvj
      {
        action_id: "dvj",
        desire: 666,
        status: [BotStateEnum.Idle, BotStateEnum.Chasing, BotStateEnum.Avoiding, BotStateEnum.Spacing],
        expression: "mp>=350&&hp_recoverable>=100&&safe==1",
        keys: ["d", "D", "j"]
      },
      // d^j
      {
        action_id: "d^j",
        desire: 666,
        status: [BotStateEnum.Idle, BotStateEnum.Chasing, BotStateEnum.Avoiding, BotStateEnum.Spacing],
        expression: "mp>=350&&hp_recoverable>=100&&safe==1",
        keys: ["d", "U", "j"]
      },
      // s_punch+j
      { action_id: "s_punch+j", desire: 666, expression: "enemy_state==12", keys: ["j"] },
      // s_punch+d>a
      {
        action_id: "s_punch+d>a",
        desire: 666,
        expression: "mp>=100&&enemy_state==12",
        keys: ["d", "F", "a"]
      },
      // s_punch+d>j
      {
        action_id: "s_punch+d>j",
        desire: 666,
        expression: "mp>=100&&enemy_state==8",
        keys: ["d", "F", "j"]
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
    ], ["d>a", "d>j", "d^a", "d^j", "dvj", "d>j_back"])
    .set_frames(["70", "71", "72", "73", "74", "75", "76", "77", "78", "79"], ["s_punch+j", "s_punch+d>a", "s_punch+d>j"]);
}

BotMaker.register(OID.John, make_bot_data_john);
