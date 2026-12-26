import { Defines, Difficulty, GK, OID, StateEnum } from "../../defines";
import { range } from "../../utils";
import { DESIRE_X_2, DESIRE_X_4 } from "./constants";
import { BotMaker } from "./BotMaker";
import { frames } from "./frames";

export function make_bot_data_jack(): BotMaker {
  return new BotMaker(OID.Jack)
    .set_dataset({
      pick_weapon_f_x: 41,
      w_atk_x: 63,
      r_atk_x: 137,
      d_atk_min_x: 75,
      d_atk_max_x: 161,
    })
    .set_actions(
      {
        action_id: 'd>a',
        desire: DESIRE_X_2,
        eray: [
          { x: 1, z: 0, min_x: 50 },
          { x: 4, z: -1, min_x: 50, difficulty: Difficulty.Crazy },
          { x: 4, z: 1, min_x: 50, difficulty: Difficulty.Crazy },
        ],
        expression: 'mp>=40',
        keys: [GK.d, 'F', GK.a],
      },
      {
        action_id: 'd>a+d>a',
        desire: Defines.desire(0.1121),
        eray: [
          { x: 1, z: 0 },
          { x: 4, z: -1, difficulty: Difficulty.Crazy },
          { x: 4, z: 1, difficulty: Difficulty.Crazy },
        ],
        expression: 'mp>=40',
        keys: [GK.d, 'F', GK.a],
      },
      {
        action_id: 'd^a',
        desire: DESIRE_X_4,
        gain: -20,
        span: 1,
        eray: [{ x: 1, z: 0, min_x: -10, max_x: 120, max_d: 900 }],
        expression: 'mp>=225',
        keys: [GK.d, GK.U, GK.a],
      },
    ).set_states(
      [StateEnum.Rowing, StateEnum.Catching],
      ["d^a"]
    ).set_frames(
      [
        ...frames.standings,
        ...frames.walkings,
        ...frames.defends
      ],
      ["d^a", "d>a"]
    ).set_frames(
      range(240, 247),
      ["d>a+d>a"]
    );
}

BotMaker.register(OID.Jack, make_bot_data_jack)
