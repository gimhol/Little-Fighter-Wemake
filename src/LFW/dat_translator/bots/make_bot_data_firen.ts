import { OID } from "../../defines";
import { BotMaker } from "./BotMaker";

export function make_bot_data_firen(): BotMaker {
  return new BotMaker(OID.Firen)
    .set_dataset({ pick_weapon_f_x: 31, w_atk_x: 57, r_atk_x: 102, d_atk_min_x: 60, d_atk_max_x: 130 })
    .set_erays({
      ball_open: [
        { x: 1, z: 0, min_x: 50 },
        { x: 46, z: -7, min_x: 50, difficulty: 4 },
        { x: 46, z: 7, min_x: 50, difficulty: 4 }
      ],
      ball_next: [
        { x: 1, z: 0 },
        { x: 46, z: -7, difficulty: 4 },
        { x: 46, z: 7, difficulty: 4 }
      ]
    })
    .set_actions(
      // d>a
      {
        action_id: "d>a",
        keys: ["d", "F", "a"],
        eray_id: "ball_open",
        desire: 2500,
        expression: "mp>=300"
      },
      // d>a_low
      {
        action_id: "d>a_low",
        keys: ["d", "F", "a"],
        eray_id: "ball_open",
        desire: 500,
        expression: "mp>=75&&mp<300"
      },
      // d>a+a1
      { action_id: "d>a+a1", keys: ["a"], eray_id: "ball_next", desire: 9000, expression: "mp>=225" },
      // d>a+a1_low
      {
        action_id: "d>a+a1_low",
        keys: ["a"],
        eray_id: "ball_next",
        desire: 2000,
        expression: "mp>=75&&mp<225"
      },
      // d>a+a2
      { action_id: "d>a+a2", keys: ["a"], eray_id: "ball_next", desire: 9000, expression: "mp>=150" },
      // d>a+a2_low
      {
        action_id: "d>a+a2_low",
        keys: ["a"],
        eray_id: "ball_next",
        desire: 2000,
        expression: "mp>=75&&mp<150"
      },
      // d>a+a3
      { action_id: "d>a+a3", keys: ["a"], eray_id: "ball_next", desire: 9000, expression: "mp>=75" },
      // d>j
      {
        action_id: "d>j",
        desire: 1332,
        eray: [
          { x: 1, z: 0, min_x: 50, max_x: 1000 },
          { x: 5, z: 1, min_x: 50, max_x: 1000 },
          { x: 5, z: -1, min_x: 50, max_x: 1000 }
        ],
        expression: "mp>=75&&en_oor!=1",
        keys: ["d", "F", "j"]
      },
      // d>j_back
      {
        action_id: "d>j_back",
        desire: 1332,
        eray: [
          { x: 1, z: 0, min_x: -1000, max_x: -50 },
          { x: 5, z: 1, min_x: -1000, max_x: -50 },
          { x: 5, z: -1, min_x: -1000, max_x: -50 }
        ],
        expression: "mp>=75&&en_oor!=1",
        keys: ["d", "B", "j"]
      },
      // cancel_d>j
      {
        action_id: "cancel_d>j",
        desire: 1332,
        eray: [
          { x: 1, z: 0, min_x: 0, max_x: 1000, reverse: true },
          { x: 5, z: 1, min_x: 0, max_x: 1000, reverse: true },
          { x: 5, z: -1, min_x: 0, max_x: 1000, reverse: true }
        ],
        expression: "enemy_diff_x<-100",
        keys: ["j"]
      },
      // dvj
      {
        action_id: "dvj",
        desire: 1332,
        eray: [
          { x: 1, z: 0, min_x: 50, max_x: 200 },
          { x: 20, z: 1, min_x: 50, max_x: 200 },
          { x: 10, z: -1, min_x: 50, max_x: 200 }
        ],
        expression: "mp>=75",
        keys: ["d", "D", "j"]
      },
      // dvj_back
      {
        action_id: "dvj_back",
        desire: 1332,
        eray: [
          { x: 1, z: 0, min_x: -200, max_x: -50 },
          { x: 20, z: 1, min_x: -200, max_x: -50 },
          { x: 10, z: -1, min_x: -200, max_x: -50 }
        ],
        expression: "mp>=75",
        keys: ["d", "D", "j"]
      },
      // cancel_dvj
      {
        action_id: "cancel_dvj",
        desire: 1332,
        eray: [
          { x: 1, z: 0, min_x: 50, max_x: 200, reverse: true },
          { x: 20, z: 1, min_x: 50, max_x: 200, reverse: true },
          { x: 20, z: -1, min_x: 50, max_x: 200, reverse: true }
        ],
        keys: ["j"]
      },
      // d^j
      {
        action_id: "d^j",
        desire: 167,
        eray: [{ x: 1, z: 0, min_x: -110, max_x: 110, max_d: 810000 }],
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
    ], ["d>a", "d>a_low", "d>j", "d^j", "dvj", "d>j_back", "dvj_back"])
    .set_frames(["255", "256", "257", "258", "259", "260", "261"], ["cancel_d>j"])
    .set_frames(["267", "268", "269", "270", "271", "272", "273", "274", "275"], ["cancel_dvj"])
    .set_frames(["235", "236", "237", "238", "239", "240"], ["d>a+a1", "d>a+a1_low"])
    .set_frames(["241", "242", "243", "244", "245", "246"], ["d>a+a2", "d>a+a2_low"])
    .set_frames(["247", "248", "249", "250", "251", "252"], ["d>a+a3"]);
}

BotMaker.register(OID.Firen, make_bot_data_firen);
