import type { BotVal} from "../../defines";
import { Defines, EntityVal, GK, OID, StateEnum } from "../../defines";
import { CondMaker } from "../CondMaker";
import { bot_ball_dbj } from "./bot_ball_dbj";
import { bot_ball_dfj } from "./bot_ball_dfj";
import { bot_chasing_action } from "./bot_chasing_action";
import { bot_chasing_skill_action } from "./bot_chasing_skill_action";
import { add_crazy_eray } from "./bot_crazy_eray";
import { bot_explosion_duj } from "./bot_explosion_duj";
import { bot_uppercut_dua } from "./bot_uppercut_dua";
import { BotMaker } from "./BotMaker";
import { DESIRE_RATIO_X_3 } from "./constants";
import { frames } from "./frames";

export function make_bot_data_julian(): BotMaker {
  return new BotMaker(OID.Julian)
    .set_dataset({
      pick_weapon_f_x: 50,
      w_atk_x: 76,
      r_atk_x: 137,
      d_atk_min_x: 60,
      d_atk_max_x: 252,
    })
    .set_actions(

      // ball
      bot_chasing_skill_action('d>a', void 0, 25, 1 / 60),

      // ball + ...a
      bot_chasing_action('d>a+a', ['a'], 25, 0.15),

      // super-ball
      bot_ball_dfj(125, void 0)(action => {
        if (action.eray) add_crazy_eray(action.eray, 18);
        action.gain = -20;
        action.span = "f2";
        return action;
      }),
      bot_ball_dbj(125, void 0)(action => {
        if (action.eray) add_crazy_eray(action.eray, 18);
        action.gain = -20;
        action.span = "f2";
        return action;
      }),

      // explosion
      bot_explosion_duj(100, DESIRE_RATIO_X_3, -120, 120, 100)(action => {
        action.gain = -20;
        action.span = 2;
        return action;
      }),

      // uppercut
      bot_uppercut_dua(0, void 0), {
      action_id: 'injured_dja',
      desire: Defines.desire(0.08),
      expression: new CondMaker<BotVal | EntityVal>()
        .add(EntityVal.MP, '>', 25)
        .done(),
      keys: [GK.d, GK.j, GK.a]
    }, {
      action_id: 'shaking_dja',
      desire: Defines.desire(0.08),
      expression: new CondMaker<BotVal | EntityVal>()
        .add(EntityVal.MP, '>', 25)
        .and(EntityVal.Shaking, '>', 0)
        .done(),
      keys: [GK.d, GK.j, GK.a]
    }).set_frames([
      ...frames.standings,
      ...frames.walkings,
      ...frames.runnings
    ], [
      'shaking_dja',
      'd^a',
      'd^j',
      'd>j',
      'd>a', 'd>j_back'
    ]).set_frames([
      ...frames.punchs,
    ], [
      'd^a', 'shaking_dja'
    ]).set_states(
      [StateEnum.Attacking],
      ['shaking_dja', 'd>a+a']
    )

}

BotMaker.register(OID.Julian, make_bot_data_julian)
