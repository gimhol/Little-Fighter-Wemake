import { BotVal, EntityVal, OID, StateEnum } from "../../defines";
import { bot_ball_dba } from "./bot_ball_dba";
import { bot_ball_dbj } from "./bot_ball_dbj";
import { bot_ball_dfa } from "./bot_ball_dfa";
import { bot_ball_dfj } from "./bot_ball_dfj";
import { bot_chasing_skill_action } from "./bot_chasing_skill_action";
import { bot_explosion_duj } from "./bot_explosion_duj";
import { BotMaker } from "./BotMaker";
import { DESIRE_RATIO_X_3 } from "./constants";
import { frames } from "./frames";


export function make_bot_data_freeze(): BotMaker {
  return new BotMaker(OID.Freeze)
    .set_dataset({
      pick_weapon_f_x: 26,
      w_atk_x: 62,
      r_atk_x: 88,
      d_atk_min_x: 45,
      d_atk_max_x: 109,
    })
    .set_actions(
      // d>a
      bot_ball_dfa(100, void 0, 50)(e => {
        e.eray?.push(
          { ...e.eray![0], z: 0.3 },
          { ...e.eray![0], z: -0.3 }
        );
        return e;
      }),
      bot_ball_dba(100, void 0, 50)(e => {
        e.eray?.push(
          { ...e.eray![0], z: 0.3 },
          { ...e.eray![0], z: -0.3 }
        );
        return e;
      }),

      // d>j
      bot_ball_dfj(150, void 0, 50, 300)((a, c) => {
        a.eray?.push(
          { ...a.eray![0], z: 0.2 },
          { ...a.eray![0], z: -0.2 }
        );
        a.expression = c
          .and(BotVal.EnemyState, '!=', StateEnum.Frozen)
          .and(BotVal.EnemyState, '!=', StateEnum.Falling)
          .done();
        a.gain = -20;
        a.span = 1;
        return a;
      }),
      bot_ball_dbj(150, void 0, 50, 300)((a, c) => {
        a.eray?.push(
          { ...a.eray![0], z: 0.2 },
          { ...a.eray![0], z: -0.2 }
        );
        a.expression = c
          .and(BotVal.EnemyState, '!=', StateEnum.Frozen)
          .and(BotVal.EnemyState, '!=', StateEnum.Falling)
          .done();
        a.gain = -20;
        a.span = 1;
        return a;
      }),

      // dvj
      bot_chasing_skill_action('dvj', void 0, 150, 1 / 180)((action, cond) => {
        action.expression = cond
          .and(EntityVal.HoldingHeavy, '!=', 1)
          .and(EntityVal.HoldingOID, '!=', OID.Weapon_IceSword)
          .done()
        return action
      }),

      // d^j
      bot_explosion_duj(300, DESIRE_RATIO_X_3, -110, 150, 1600)((action) => {
        action.gain = -20;
        action.span = 1;
        return action;
      }),

    ).set_frames(
      [
        ...frames.standings,
        ...frames.walkings
      ],
      ['d>a', 'd>j', 'd^j', 'dvj', 'd>a_back', 'd>j_back']
    );
}

BotMaker.register(OID.Freeze, make_bot_data_freeze)
