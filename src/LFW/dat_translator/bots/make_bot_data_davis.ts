import { BotVal, GameKey, O_ID, StateEnum } from "../../defines";
import { range } from "../../utils";
import { bot_ball_continuation } from "./bot_ball_continuation";
import { bot_chasing_action } from "./bot_chasing_action";
import { bot_uppercut_dua } from "./bot_uppercut_dua";
import { bot_uppercut_dva } from "./bot_uppercut_dva";
import { BotMaker } from "./BotMaker";
import {
  DESIRE_RATIO_X_5,
  DESIRE_RATIO_X_12,
  DESIRE_X_1,
  DESIRE_X_2,
  DESIRE_X_3,
  DESIRE_X_4,
} from "./constants";
import { frames } from "./frames";

export function make_bot_data_davis(): BotMaker {
  return new BotMaker(O_ID.Davis)
    .set_dataset({
      pick_weapon_f_x: 31,
      w_atk_x: 59,
      r_atk_x: 134,
      d_atk_min_x: 90,
      d_atk_max_x: 194,
    })
    .set_erays({
      ball_open: [{ x: 1, z: 0, min_x: 50 }],
      ball_open_back: [{ x: 1, z: 0, min_x: -10000, max_x: -50 }],
    })
    .set_actions(
      // 跑攻中不按 A：87 帧按 A 会跳到 89，跳过 88 帧的 itr
      { action_id: 'dont_stop_run_attack', wait: true },

      // d>a：按够连几发分档
      {
        action_id: 'd>a_low',
        desire: DESIRE_X_1,
        eray_id: 'ball_open',
        expression: 'mp>=50&&mp<90',
        keys: [GameKey.d, 'F', GameKey.a],
      },
      {
        action_id: 'd>a',
        desire: DESIRE_X_2,
        eray_id: 'ball_open',
        expression: 'mp>=90&&mp<130',
        keys: [GameKey.d, 'F', GameKey.a],
      },
      {
        action_id: 'd>a_high',
        desire: DESIRE_X_3,
        eray_id: 'ball_open',
        expression: 'mp>=130&&mp<170',
        keys: [GameKey.d, 'F', GameKey.a],
      },
      {
        action_id: 'd>a_max',
        desire: DESIRE_X_4,
        eray_id: 'ball_open',
        expression: 'mp>=170',
        keys: [GameKey.d, 'F', GameKey.a],
      },
      {
        action_id: 'd>a_back_low',
        desire: DESIRE_X_1,
        eray_id: 'ball_open_back',
        expression: 'mp>=50&&mp<90',
        keys: [GameKey.d, 'B', GameKey.a],
      },
      {
        action_id: 'd>a_back',
        desire: DESIRE_X_2,
        eray_id: 'ball_open_back',
        expression: 'mp>=90&&mp<130',
        keys: [GameKey.d, 'B', GameKey.a],
      },
      {
        action_id: 'd>a_back_high',
        desire: DESIRE_X_3,
        eray_id: 'ball_open_back',
        expression: 'mp>=130&&mp<170',
        keys: [GameKey.d, 'B', GameKey.a],
      },
      {
        action_id: 'd>a_back_max',
        desire: DESIRE_X_4,
        eray_id: 'ball_open_back',
        expression: 'mp>=170',
        keys: [GameKey.d, 'B', GameKey.a],
      },

      // d>a+a
      bot_ball_continuation("d>a+a", 0.4152, 50),

      // d^a
      bot_uppercut_dua(225, DESIRE_RATIO_X_12, bot_uppercut_dua.MIN_X, bot_uppercut_dua.MAX_X),

      // dva
      bot_uppercut_dva(75, DESIRE_RATIO_X_5, bot_uppercut_dva.MIN_X, bot_uppercut_dva.MAX_X)((action) => {
        action.gain = -20;
        action.span = 1;
        return action;
      }),

      // dva+j
      bot_uppercut_dva(
        25,
        0.1294,
        bot_uppercut_dva.MIN_X,
        bot_uppercut_dva.MAX_X
      )((action, cond) => {
        action.action_id = 'dva+j';
        action.keys = [GameKey.j];
        action.expression = cond!.and(BotVal.EnemyY, '>', 0).done()
        return action;
      }),

      // "d^j"
      bot_uppercut_dva(25, void 0, bot_uppercut_dva.MAX_X, bot_uppercut_dva.MIN_X + bot_uppercut_dva.MAX_X)((action) => {
        action.action_id = "d^j";
        action.keys = [GameKey.d, GameKey.U, GameKey.j];
        return action;
      }),

      // "d^j+a"
      bot_uppercut_dva(0, 1, bot_uppercut_dva.MIN_X, 40)((action) => {
        action.action_id = "d^j+a";
        action.keys = [GameKey.a];
        return action;
      }),

      bot_chasing_action("dva+run", ["F", "F"], 0, 0.0943)
    ).set_states(
      [StateEnum.Rowing],
      ["d^a", "d^j"]
    ).set_states(
      [StateEnum.Catching],
      ["d^a", "dva"]
    ).set_frames(range(85, 89), ['dont_stop_run_attack']).set_frames(
      [
        ...frames.standings,
        ...frames.walkings,
        ...frames.runnings
      ],
      [
        "d^a", "d^j", "dva",
        'd>a_low', 'd>a', 'd>a_high', 'd>a_max',
        'd>a_back_low', 'd>a_back', 'd>a_back_high', 'd>a_back_max',
      ]
    ).set_frames(
      frames.punchs,
      ["dva", "d^a"]
    ).set_frames(
      range(240, 269),
      ["d>a+a"]
    ).set_frames(
      // many punch + >>
      [282],
      ["dva+run"]
    ).set_frames(
      // many punch
      [...range(270, 289, 1)],
      ["dva+j", "d^a"]
    ).set_frames(
      // super punch + j or d^a
      [39],
      ["dva+j", "d^a"]
    ).set_frames(
      // jumphit
      range(290, 292),
      ["d^j+a"]
    )
}
BotMaker.register(O_ID.Davis, make_bot_data_davis)
