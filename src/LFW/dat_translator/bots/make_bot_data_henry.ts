import { OID } from "../../defines";
import { BotMaker } from "./BotMaker";

export function make_bot_data_henry(): BotMaker {
  return new BotMaker(OID.Henry)
    .set_dataset({
      w_atk_m_x: 120,
      w_atk_r_x: 250,
      w_atk_x: 350,
      r_atk_x: 123,
      d_atk_min_x: 30,
      d_atk_max_x: 88,
      pick_weapon_f_x: 42
    })
    .set_actions(
      // d>a
      {
        action_id: "d>a",
        desire: 1332,
        eray: [{ x: 5, z: 1, min_x: 120, max_x: 800, fan: 1 }],
        expression: "mp>=150",
        keys: ["d", "F", "a"],
        gain: -20,
        span: "f2"
      },
      // d>j
      {
        action_id: "d>j",
        desire: 1332,
        eray: [
          { x: 1, z: 0, min_x: 120, max_x: 1000 },
          { x: 44, z: -7, min_x: 120, max_x: 1000, difficulty: 4 },
          { x: 44, z: 7, min_x: 120, max_x: 1000, difficulty: 4 }
        ],
        expression: "mp>=200",
        keys: ["d", "F", "j"],
        gain: -20,
        span: "f2"
      },
      // d>j_back
      {
        action_id: "d>j_back",
        desire: 1332,
        eray: [
          { x: 1, z: 0, min_x: -1000, max_x: -120 },
          { x: 44, z: -7, min_x: -1000, max_x: -120, difficulty: 4 },
          { x: 44, z: 7, min_x: -1000, max_x: -120, difficulty: 4 }
        ],
        expression: "mp>=200",
        keys: ["d", "B", "j"],
        gain: -20,
        span: "f2"
      },
      // dja_1
      {
        action_id: "dja_1",
        desire: 1332,
        eray: [
          { x: 1, z: 0, min_x: 120, max_x: 300, max_d: 40000 },
          { x: 44, z: -7, min_x: 120, max_x: 300, max_d: 40000, difficulty: 4 },
          { x: 44, z: 7, min_x: 120, max_x: 300, max_d: 40000, difficulty: 4 }
        ],
        expression: "mp>=150",
        keys: ["d", "j", "a"]
      },
      // dja_1_back
      {
        action_id: "dja_1_back",
        desire: 1332,
        eray: [
          { x: 1, z: 0, min_x: -300, max_x: -120, max_d: 40000 },
          { x: 44, z: -7, min_x: -300, max_x: -120, max_d: 40000, difficulty: 4 },
          { x: 44, z: 7, min_x: -300, max_x: -120, max_d: 40000, difficulty: 4 }
        ],
        expression: "mp>=150",
        keys: ["d", "j", "a"]
      },
      // dja_2
      {
        action_id: "dja_2",
        desire: 1332,
        eray: [
          { x: 1, z: 0, min_x: 300, max_x: 500, max_d: 160000 },
          { x: 44, z: -7, min_x: 300, max_x: 500, max_d: 160000, difficulty: 4 },
          { x: 44, z: 7, min_x: 300, max_x: 500, max_d: 160000, difficulty: 4 }
        ],
        expression: "mp>=150",
        keys: ["d", "j", "a"]
      },
      // dja_2_back
      {
        action_id: "dja_2_back",
        desire: 1332,
        eray: [
          { x: 1, z: 0, min_x: -500, max_x: -300, max_d: 160000 },
          { x: 44, z: -7, min_x: -500, max_x: -300, max_d: 160000, difficulty: 4 },
          { x: 44, z: 7, min_x: -500, max_x: -300, max_d: 160000, difficulty: 4 }
        ],
        expression: "mp>=150",
        keys: ["d", "j", "a"]
      },
      // d^j
      {
        action_id: "d^j",
        desire: 666,
        eray: [{ x: 1, z: 0, min_x: -250, max_x: 250, max_d: 8100000000 }],
        expression: "mp>=350",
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
    ], ["d>a", "d>j", "dja_1", "dja_2", "d^j", "d>j_back", "dja_1_back", "dja_2_back"]);
}

BotMaker.register(OID.Henry, make_bot_data_henry);
