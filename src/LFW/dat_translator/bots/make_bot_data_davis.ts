import { OID } from "../../defines";
import { BotMaker } from "./BotMaker";

export function make_bot_data_davis(): BotMaker {
  return new BotMaker(OID.Davis)
    .set_dataset({ pick_weapon_f_x: 31, w_atk_x: 59, r_atk_x: 134, d_atk_min_x: 90, d_atk_max_x: 194 })
    .set_erays({
      ball_open: [{ x: 1, z: 0, min_x: 50 }],
      ball_open_back: [{ x: 1, z: 0, min_x: -10000, max_x: -50 }]
    })
    .set_actions(
      // dont_stop_run_attack
      { action_id: "dont_stop_run_attack", wait: true },
      // d>a_low
      {
        action_id: "d>a_low",
        desire: 666,
        eray_id: "ball_open",
        expression: "mp>=50&&mp<90",
        keys: ["d", "F", "a"]
      },
      // d>a
      {
        action_id: "d>a",
        desire: 1332,
        eray_id: "ball_open",
        expression: "mp>=90&&mp<130",
        keys: ["d", "F", "a"]
      },
      // d>a_high
      {
        action_id: "d>a_high",
        desire: 1998,
        eray_id: "ball_open",
        expression: "mp>=130&&mp<170",
        keys: ["d", "F", "a"]
      },
      // d>a_max
      {
        action_id: "d>a_max",
        desire: 2664,
        eray_id: "ball_open",
        expression: "mp>=170",
        keys: ["d", "F", "a"]
      },
      // d>a_back_low
      {
        action_id: "d>a_back_low",
        desire: 666,
        eray_id: "ball_open_back",
        expression: "mp>=50&&mp<90",
        keys: ["d", "B", "a"]
      },
      // d>a_back
      {
        action_id: "d>a_back",
        desire: 1332,
        eray_id: "ball_open_back",
        expression: "mp>=90&&mp<130",
        keys: ["d", "B", "a"]
      },
      // d>a_back_high
      {
        action_id: "d>a_back_high",
        desire: 1998,
        eray_id: "ball_open_back",
        expression: "mp>=130&&mp<170",
        keys: ["d", "B", "a"]
      },
      // d>a_back_max
      {
        action_id: "d>a_back_max",
        desire: 2664,
        eray_id: "ball_open_back",
        expression: "mp>=170",
        keys: ["d", "B", "a"]
      },
      // d>a+a
      { action_id: "d>a+a", desire: 4152, expression: "mp>=50", eray: [{ x: 1, z: 0 }], keys: ["a"] },
      // d^a
      {
        action_id: "d^a",
        desire: 7992,
        eray: [{ x: 1, z: 0, min_x: -10, max_x: 120, max_d: 900 }],
        expression: "mp>=225",
        keys: ["d", "U", "a"]
      },
      // dva
      {
        action_id: "dva",
        desire: 3330,
        eray: [{ x: 1, z: 0, min_x: -10, max_x: 120, max_d: 900 }],
        expression: "mp>=75",
        keys: ["d", "D", "a"],
        gain: -20,
        span: 1
      },
      // dva+j
      {
        action_id: "dva+j",
        desire: 1294,
        eray: [{ x: 1, z: 0, min_x: -10, max_x: 120, max_d: 900 }],
        expression: "mp>=25&&enemy_y>0",
        keys: ["j"]
      },
      // d^j
      {
        action_id: "d^j",
        desire: 1998,
        eray: [{ x: 1, z: 0, min_x: 120, max_x: 110, max_d: 900 }],
        expression: "mp>=25",
        keys: ["d", "U", "j"]
      },
      // d^j+a
      {
        action_id: "d^j+a",
        desire: 10000,
        eray: [{ x: 1, z: 0, min_x: -10, max_x: 40, max_d: 900 }],
        expression: "mp>=0",
        keys: ["a"]
      },
      // dva+run
      { action_id: "dva+run", desire: 943, keys: ["F", "F"] }
    )
    .set_states(["6"], ["d^a", "d^j"])
    .set_states(["9"], ["d^a", "dva"])
    .set_frames(["39"], ["dva+j", "d^a"])
    .set_frames(["282"], ["dva+run"])
    .set_frames(["85", "86", "87", "88", "89"], ["dont_stop_run_attack"])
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
    ], [
      "d^a",
      "d^j",
      "dva",
      "d>a_low",
      "d>a",
      "d>a_high",
      "d>a_max",
      "d>a_back_low",
      "d>a_back",
      "d>a_back_high",
      "d>a_back_max"
    ])
    .set_frames(["60", "61", "62", "63", "64", "65", "66", "67", "68", "69"], ["dva", "d^a"])
    .set_frames([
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
      "250",
      "251",
      "252",
      "253",
      "254",
      "255",
      "256",
      "257",
      "258",
      "259",
      "260",
      "261",
      "262",
      "263",
      "264",
      "265",
      "266",
      "267",
      "268",
      "269"
    ], ["d>a+a"])
    .set_frames([
      "270",
      "271",
      "272",
      "273",
      "274",
      "275",
      "276",
      "277",
      "278",
      "279",
      "280",
      "281",
      "282",
      "283",
      "284",
      "285",
      "286",
      "287",
      "288",
      "289"
    ], ["dva+j", "d^a"])
    .set_frames(["290", "291", "292"], ["d^j+a"]);
}

BotMaker.register(OID.Davis, make_bot_data_davis);
