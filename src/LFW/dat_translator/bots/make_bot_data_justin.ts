import { OID } from "../../defines";
import { BotMaker } from "./BotMaker";

export function make_bot_data_justin(): BotMaker {
  return new BotMaker(OID.Justin)
    .set_dataset({ pick_weapon_f_x: 31, w_atk_x: 55, r_atk_x: 95, d_atk_min_x: 75, d_atk_max_x: 180 })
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
      // dva
      {
        action_id: "dva",
        desire: 666,
        eray: [{ x: 1, z: 0, min_x: -10, max_x: 100 }],
        expression: "mp>=75",
        keys: ["d", "D", "a"]
      },
      // d>a+a
      { action_id: "d>a+a", desire: 666, expression: "mp>=75", keys: ["a"] }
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
    ], ["dva", "d>a"])
    .set_frames(["60", "61", "62", "63", "64", "65", "66", "67", "68", "69"], ["dva"])
    .set_frames(["240", "241", "242", "243", "244", "245", "246"], ["d>a+a"]);
}

BotMaker.register(OID.Justin, make_bot_data_justin);
