import type { BotVal} from "../../defines";
import {
  BotStateEnum, Defines, EntityVal, GK, type IBotAction
} from "../../defines";
import { CondMaker } from "../CondMaker";
import { DESIRE_RATIO_X_3 } from "./constants";
import type { IEditBotActionFunc } from "./IEditBotAction";
const MIN_X = -10 as const;
const MAX_X = 120 as const;
const ID = 'dva' as const

/**
 * 矩形范围，检测成功将会按下D^A
 *
 * @export
 * @deprecated 感觉还不如直接写，再想想 - Gim
 * @param {number} min_mp 至少需要多少mp
 * @param {number} [desire=0.0666] 欲望值
 * @param {number} [min_x=90] 最小距离 
 * @param {number} [max_x=120] 最大距离
 * @param {number} [max_d=30] Z距离
 * @return {IBotAction}
 */
export function bot_uppercut_dva(
  min_mp: number,
  desire: number = DESIRE_RATIO_X_3,
  min_x: number = MIN_X,
  max_x: number = MAX_X,
  max_d: number = 30,
): IEditBotActionFunc {
  return (edit): IBotAction => {
    const cond = new CondMaker<BotVal | EntityVal>()
      .add(EntityVal.MP, '>=', min_mp)
    const ret: IBotAction = {
      action_id: ID,
      desire: Defines.desire(desire),
      status: [BotStateEnum.Chasing],
      eray: [{ x: 1, z: 0, min_x, max_x, max_d: max_d * max_d }],
      expression: cond.done(),
      keys: [GK.d, GK.D, GK.a]
    }
    if (!edit) return ret
    return edit(ret, cond)
  };
}
bot_uppercut_dva.ID = ID
bot_uppercut_dva.MIN_X = MIN_X
bot_uppercut_dva.MAX_X = MAX_X