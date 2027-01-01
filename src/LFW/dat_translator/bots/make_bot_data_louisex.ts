import { Difficulty, OID } from "../../defines";
import { BotMaker } from "./BotMaker";

export function make_bot_data_louisex(): BotMaker {
  return new BotMaker(OID.LouisEX)
    .set_dataset({
      w_atk_x: 100,
      j_atk_x: 90,
      d_atk_min_x: 0,
      d_atk_max_x: 36,
      r_atk_x: 150,
      pick_weapon_f_x: 32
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
      // d>a
      {
        action_id: "d>a",
        desire: 1332,
        eray: [{ x: 1, z: 0, min_x: 150, max_x: 400 }],
        expression: "mp>=100",
        keys: ["d", "F", "a"]
      },
      // d>a+a
      { action_id: "d>a+a", desire: 5000, expression: "mp>=100", eray: [{ x: 1, z: 0 }], keys: ["a"] },
      // dva
      {
        action_id: "dva",
        desire: 1998,
        eray: [{ x: 1, z: 0, min_x: -10, max_x: 120, max_d: 900 }],
        expression: "mp>=0",
        keys: ["d", "D", "a"]
      },
      // jump_atk
      {
        action_id: "jump_atk",
        desire: 1998,
        gain: -20,
        span: 2,
        eray: [{ x: 1, z: 0, min_x: 0, max_x: 90, min_z: 0, max_z: 60, max_d: 3600 }],
        expression: "enemy_diff_y>=-260&&enemy_diff_y<=260",
        keys: ["a"]
      }
    )
    .set_frames(["212"], ["jump_atk"])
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
    ], ["d>a", "dva"])
    .set_frames(["60", "61", "62", "63", "64", "65", "66", "67", "68", "69"], ["dva"])
    .set_frames(["260", "261", "262", "263", "264", "265", "266", "267", "268", "269"], ["d>a+a"]);
}

BotMaker.register(OID.LouisEX, make_bot_data_louisex);
