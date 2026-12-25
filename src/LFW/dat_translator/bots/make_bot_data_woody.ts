import { BotVal, EntityVal, OID, StateEnum } from "../../defines";
import { bot_ball_dba } from "./bot_ball_dba";
import { bot_ball_dbj } from "./bot_ball_dbj";
import { bot_ball_dfa } from "./bot_ball_dfa";
import { bot_ball_dfj } from "./bot_ball_dfj";
import { bot_chasing_skill_action } from "./bot_chasing_skill_action";
import { bot_uppercut_dua } from "./bot_uppercut_dua";
import { bot_uppercut_dva } from "./bot_uppercut_dva";
import { BotMaker } from "./BotMaker";
import { DESIRE_RATIO_X_3, DESIRE_RATIO_X_4 } from "./constants";
import { frames } from "./frames";

const DASH_MIN_X = 100;
const DASH_MAX_X = 250;

export function make_bot_data_woody(): BotMaker {
  return new BotMaker(OID.Woody)
    .set_dataset({
      pick_weapon_f_x: 26,
      w_atk_x: 65,
      r_atk_x: 87,
      d_atk_min_x: 45,
      d_atk_max_x: 125,
      dash_desire: 2000,
    })
    .set_actions(
      // d>a
      bot_ball_dfa(125, 0.0333, 50)(e => {
        const ray = e.eray![0]
        ray.z = 4.5 / 17;
        ray.fan = 1;
        return e;
      }),
      bot_ball_dba(125, 0.0333, 50)(e => {
        const ray = e.eray![0]
        ray.z = 4.5 / 17;
        ray.fan = 1;
        return e;
      }),

      // d>j
      bot_ball_dfj(200, DESIRE_RATIO_X_3, DASH_MIN_X, DASH_MAX_X)((a, c) => {
        const ray = a.eray![0]
        a.eray?.push(
          { ...ray, z: 0.2 },
          { ...ray, z: -0.2 }
        )
        a.expression = c.and(BotVal.EnemyOutOfRange, '!=', 1).done()
        a.gain = -20;
        a.span = 1;
        return a;
      }),
      bot_ball_dbj(200, DESIRE_RATIO_X_3, DASH_MIN_X, DASH_MAX_X)((a, c) => {
        const ray = a.eray![0]
        a.eray?.push(
          { ...ray, z: 0.2 },
          { ...ray, z: -0.2 }
        )
        a.expression = c.and(BotVal.EnemyOutOfRange, '!=', 1).done()
        a.gain = -20;
        a.span = 1;
        return a;
      }),

      // c_d>j
      bot_ball_dfj(200, DESIRE_RATIO_X_4, DASH_MIN_X, DASH_MAX_X)((a, c) => {
        a.action_id = 'c_d>j'
        const ray = a.eray![0]
        a.eray?.push(
          { ...ray, z: 0.2 },
          { ...ray, z: -0.2 }
        )
        a.expression = c.and(BotVal.EnemyOutOfRange, '!=', 1).done()
        a.gain = -20;
        a.span = 1;
        return a;
      }),
      bot_ball_dbj(200, DESIRE_RATIO_X_4, DASH_MIN_X, DASH_MAX_X)((a, c) => {
        a.action_id = 'c_d>j_back'
        const ray = a.eray![0]
        a.eray?.push(
          { ...ray, z: 0.2 },
          { ...ray, z: -0.2 }
        )
        a.expression = c.and(BotVal.EnemyOutOfRange, '!=', 1).done()
        a.gain = -20;
        a.span = 1;
        return a;
      }),

      // d^a
      bot_uppercut_dua(0, DESIRE_RATIO_X_4),

      // d^j
      bot_chasing_skill_action('d^j', void 0, 50, 0.0033)((a, c) => {
        a.expression = c
          .and(BotVal.EnemyOutOfRange, '!=', 1)
          .and(EntityVal.MP, '>=', 250)
          .done()
        return a;
      }),
      bot_chasing_skill_action('d^j', 'd^j_low', 50, 0.001)((a, c) => {
        a.expression = c
          .and(BotVal.EnemyOutOfRange, '!=', 1)
          .and(EntityVal.MP, '<', 250)
          .done()
        return a;
      }),

      // dvj
      bot_chasing_skill_action('dvj', void 0, 50, 0.0033),

      // catching_d^a
      bot_chasing_skill_action('d^a', 'catching_d^a', 0, DESIRE_RATIO_X_4),

      // dva
      bot_uppercut_dva(50, void 0, 80, bot_uppercut_dua.MAX_X),

    ).set_states(
      [StateEnum.Catching],
      ['catching_d^a']
    ).set_frames(
      [
        ...frames.standings,
        ...frames.walkings
      ],
      ['d>a', 'd^a', 'dva', 'd>j', 'd^j', 'd^j_low', 'dvj', 'd>a_back', 'd>j_back']
    ).set_states(
      [StateEnum.Jump],
      ['d^j', 'd^j_low', 'dvj']
    ).set_frames(
      [...frames.rowings],
      ['dva']
    ).set_frames(
      [286, 287, 288, 301, 302, 303, 271],
      ['c_d>j', 'd^a', 'c_d>j_back']
    ).set_frames(
      [215, 219],
      ['c_d>j', 'd^a', 'c_d>j_back']
    );
}

BotMaker.register(OID.Woody, make_bot_data_woody)
