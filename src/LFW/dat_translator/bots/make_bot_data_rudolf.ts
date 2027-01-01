import { Difficulty, OID } from "../../defines";
import { BotMaker } from "./BotMaker";

export function make_bot_data_rudolf(): BotMaker {
  return new BotMaker(OID.Rudolf)
    .set_dataset({
      w_atk_m_x: 20,
      w_atk_r_x: 150,
      w_atk_x: 300,
      r_atk_x: 124,
      d_atk_min_x: 60,
      d_atk_max_x: 125,
      r_desire_min: 500,
      r_desire_max: 3000,
      pick_weapon_f_x: 28
    })
    .set_difficulty_dataset(Difficulty.Difficult, {
      dash_desire: 2500,
      random_dash_desire: 2500
    })
    .set_difficulty_dataset(Difficulty.Crazy, {
      dash_desire: 5000,
      random_dash_desire: 5000
    })
    .set_actions(
      // d>a_1
      {
        action_id: "d>a_1",
        desire: 1332,
        eray: [{ x: 17, z: 7, min_x: 120, max_x: 300, fan: 1 }],
        expression: "mp>=100",
        keys: ["d", "F", "a"]
      },
      // d>a_2
      {
        action_id: "d>a_2",
        desire: 1332,
        eray: [{ x: 17, z: 7, min_x: 300, max_x: 500, fan: 1 }],
        expression: "mp>=100",
        keys: ["d", "F", "a"]
      },
      // d>j
      {
        action_id: "d>j",
        desire: 1332,
        eray: [{ x: 1, z: 0, min_x: 79, max_x: 120 }],
        keys: ["d", "F", "j"]
      },
      // d^j_1
      {
        action_id: "d^j_1",
        desire: 500,
        eray: [{ x: 1, z: 0, min_x: -300, max_x: 300, max_d: 250000, reverse: true }],
        expression: "mp>=350",
        keys: ["d", "U", "j"]
      },
      // d^j_2
      {
        action_id: "d^j_2",
        desire: 50,
        eray: [{ x: 1, z: 0, min_x: -150, max_x: 150, max_d: 250000, reverse: true }],
        expression: "mp>=350",
        keys: ["d", "U", "j"]
      },
      // dvj_1
      {
        action_id: "dvj_1",
        desire: 500,
        eray: [{ x: 1, z: 0, min_x: -300, max_x: 300, max_d: 250000, reverse: true }],
        expression: "mp>=350",
        keys: ["d", "D", "j"]
      },
      // dvj_2
      {
        action_id: "dvj_2",
        desire: 50,
        eray: [{ x: 1, z: 0, min_x: -150, max_x: 150, max_d: 250000, reverse: true }],
        expression: "mp>=350",
        keys: ["d", "D", "j"]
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
    ], ["d>a_1", "d>a_2", "d>j", "d^j_1", "dvj_1", "d^j_2", "dvj_2"]);
}

BotMaker.register(OID.Rudolf, make_bot_data_rudolf);
