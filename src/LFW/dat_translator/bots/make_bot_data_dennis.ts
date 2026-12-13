import { BotVal, GameKey, OID, StateEnum } from "../../defines";
import { range } from "../../utils";
import { bot_ball_continuation } from "./bot_ball_continuation";
import { bot_ball_dba } from "./bot_ball_dba";
import { bot_ball_dbj } from "./bot_ball_dbj";
import { bot_ball_dfa } from "./bot_ball_dfa";
import { bot_ball_dfj } from "./bot_ball_dfj";
import { bot_chasing_skill_action } from "./bot_chasing_skill_action";
import { bot_explosion_dua } from "./bot_explosion_dua";
import { bot_uppercut_dva } from "./bot_uppercut_dva";
import { BotMaker } from "./BotMaker";
import { frames } from "./frames";


export function make_bot_data_dennis(): BotMaker {
  return new BotMaker(OID.Dennis)
    .set_dataset({
      pick_weapon_f_x: 26,
      w_atk_x: 66,
      r_atk_x: 92,
      d_atk_min_x: 45,
      d_atk_max_x: 125,
    })
    .set_actions(
      // d>a
      bot_ball_dfa(40, void 0, 50),
      bot_ball_dba(40, void 0, 50),

      // d>a+a
      bot_ball_continuation("d>a+a", 0.8, 40),

      // dva
      bot_uppercut_dva(75, 1 / 60),

      // d>j
      bot_ball_dfj(75, 1 / 60, 50, 300)((a, c) => {
        a.eray?.push(
          { ...a.eray![0], z: 0.3 },
          { ...a.eray![0], z: -0.3 }
        )
        a.expression = c.and(BotVal.EnemyOutOfRange, '!=', 1).done()
        return a;
      }),
      bot_ball_dbj(75, 1 / 60, 50, 300)((a, c) => {
        a.eray?.push(
          { ...a.eray![0], z: 0.3 },
          { ...a.eray![0], z: -0.3 }
        )
        a.expression = c.and(BotVal.EnemyOutOfRange, '!=', 1).done()
        return a;
      }),

      // run_atk+dva
      bot_uppercut_dva(75, 0.3)(e => {
        e.action_id = 'run_atk+dva'
        return e
      }),
      // run_atk+d>j
      bot_ball_dfj(75, 0.0365, 10, 100)(e => {
        e.action_id = 'run_atk+d>j'
        e.eray?.push(
          { ...e.eray![0], z: 0.3 },
          { ...e.eray![0], z: -0.3 }
        )
        return e;
      }),
      bot_ball_dbj(75, 0.0365, 10, 100)(e => {
        e.action_id = 'run_atk+d>j_back'
        e.eray?.push(
          { ...e.eray![0], z: 0.3 },
          { ...e.eray![0], z: -0.3 }
        )
        return e;
      }),

      // cancel_d>j
      bot_ball_dfj(0, void 0, 0, 1000)((action, cond) => {
        action.action_id = 'cancel_d>j'
        const ray = action.eray![0]
        ray.reverse = true
        action.eray?.push(
          { ...ray, z: 0.2 },
          { ...ray, z: -0.2 }
        );
        action.expression = cond.or(BotVal.EnemyDiffX, "<", -100).done();
        action.keys = [GameKey.Jump]
        return action;
      }),

      // d^a
      bot_explosion_dua(100, 1 / 60, bot_explosion_dua.MAX_X, 2000, 1000),

      // catching_d>j
      bot_chasing_skill_action('d>j', 'catching_d>j', 75),

      // catching_dva
      bot_chasing_skill_action('dva', 'catching_dva', 75),

    ).set_states(
      [StateEnum.Catching],
      ['catching_d>j', 'catching_dva', 'd^a']
    ).set_frames(
      [
        ...frames.standings,
        ...frames.walkings
      ],
      ['d>a', 'd^a', 'dva', 'd>j', 'd>a_back', 'd>j_back']
    ).set_frames(
      [...frames.punchs],
      ['dva', 'd>j', 'd>j_back']
    ).set_frames(
      [88, 89],
      ['run_atk+dva', 'run_atk+d>j', 'run_atk+d>j_back']
    ).set_frames(
      range(235, 262),
      ["d>a+a"]
    ).set_frames(
      range(280, 290),
      ["cancel_d>j"]
    );
}

BotMaker.register(OID.Dennis, make_bot_data_dennis)