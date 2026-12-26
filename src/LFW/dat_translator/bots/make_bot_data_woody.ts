import { OID } from "../../defines";
import { BotMaker } from "./BotMaker";

export function make_bot_data_woody(): BotMaker {
  return new BotMaker(OID.Woody)
    .set_dataset({
      pick_weapon_f_x: 26,
      w_atk_x: 65,
      r_atk_x: 87,
      d_atk_min_x: 45,
      d_atk_max_x: 125,
      dash_desire: 2000
    })
    .set_actions(
      // d>a
      {
        action_id: "d>a",
        desire: 333,
        eray: [{ x: 34, z: 9, min_x: 50, fan: 1 }],
        expression: "mp>=125",
        keys: ["d", "F", "a"]
      },
      // d>j
      {
        action_id: "d>j",
        desire: 1998,
        eray: [
          { x: 1, z: 0, min_x: 100, max_x: 250 },
          { x: 5, z: 1, min_x: 100, max_x: 250 },
          { x: 5, z: -1, min_x: 100, max_x: 250 }
        ],
        expression: "mp>=200&&en_oor!=1",
        keys: ["d", "F", "j"],
        gain: -20,
        span: 1
      },
      // d>j_back
      {
        action_id: "d>j_back",
        desire: 1998,
        eray: [
          { x: 1, z: 0, min_x: -250, max_x: -100 },
          { x: 5, z: 1, min_x: -250, max_x: -100 },
          { x: 5, z: -1, min_x: -250, max_x: -100 }
        ],
        expression: "mp>=200&&en_oor!=1",
        keys: ["d", "B", "j"],
        gain: -20,
        span: 1
      },
      // c_d>j
      {
        action_id: "c_d>j",
        desire: 2664,
        eray: [
          { x: 1, z: 0, min_x: 100, max_x: 250 },
          { x: 5, z: 1, min_x: 100, max_x: 250 },
          { x: 5, z: -1, min_x: 100, max_x: 250 }
        ],
        expression: "mp>=200&&en_oor!=1",
        keys: ["d", "F", "j"],
        gain: -20,
        span: 1
      },
      // c_d>j_back
      {
        action_id: "c_d>j_back",
        desire: 2664,
        eray: [
          { x: 1, z: 0, min_x: -250, max_x: -100 },
          { x: 5, z: 1, min_x: -250, max_x: -100 },
          { x: 5, z: -1, min_x: -250, max_x: -100 }
        ],
        expression: "mp>=200&&en_oor!=1",
        keys: ["d", "B", "j"],
        gain: -20,
        span: 1
      },
      // d^a
      {
        action_id: "d^a",
        desire: 2664,
        eray: [{ x: 1, z: 0, min_x: -10, max_x: 120, max_d: 900 }],
        keys: ["d", "U", "a"]
      },
      // d^j
      {
        action_id: "d^j",
        desire: 33,
        expression: "mp>=50&&en_oor!=1&&mp>=250",
        keys: ["d", "U", "j"]
      },
      // d^j_low
      {
        action_id: "d^j_low",
        desire: 10,
        expression: "mp>=50&&en_oor!=1&&mp<250",
        keys: ["d", "U", "j"]
      },
      // dvj
      { action_id: "dvj", desire: 33, expression: "mp>=50", keys: ["d", "D", "j"] },
      // catching_d^a
      { action_id: "catching_d^a", desire: 2664, keys: ["d", "U", "a"] },
      // dva
      {
        action_id: "dva",
        desire: 1998,
        eray: [{ x: 1, z: 0, min_x: 80, max_x: 120, max_d: 900 }],
        expression: "mp>=50",
        keys: ["d", "D", "a"]
      }
    )
    .set_states(["4"], ["d^j", "d^j_low", "dvj"])
    .set_states(["9"], ["catching_d^a"])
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
    ], ["d>a", "d^a", "dva", "d>j", "d^j", "d^j_low", "dvj", "d>j_back"])
    .set_frames(["103", "104", "105", "106", "107"], ["dva"])
    .set_frames(["286", "287", "288", "301", "302", "303", "271"], ["c_d>j", "d^a", "c_d>j_back"])
    .set_frames(["215", "219"], ["c_d>j", "d^a", "c_d>j_back"]);
}

BotMaker.register(OID.Woody, make_bot_data_woody);
