import { GameKey as GK } from "../../defines";
import { bot_back_test } from "./bot_back_test";
import { DESIRE_RATIO_X_2 } from "./constants";
import type { IEditBotActionFunc } from "./IEditBotAction";

const MIN_X = 120 as const;
const ID = 'd>a_back' as const
/**
 * 前向检测，检测成功将会按下D>A
 *
 * @export
 * @param {number} min_mp 至少需要多少mp
 * @param {number} [desire=0.0666] 欲望值
 * @param {number} [min_x=120] 最小x，与敌人x距离小于此值将不会触发
 * @param {number} [max_x] 最大x，与敌人x距离大于此值将不会触发
 * @param {number} [max_x] 最大x，与敌人x距离大于此值将不会触发
 * @return {IEditBotActionFunc}
 * @deprecated 感觉还不如直接写，再想想 - Gim
 */
export function bot_ball_dba(
  min_mp: number,
  desire: number = DESIRE_RATIO_X_2,
  min_x: number = MIN_X,
  max_x?: number,
  zable?: number
): IEditBotActionFunc {
  return bot_back_test(
    ID,
    [GK.d, 'B', GK.a],
    min_mp,
    desire,
    min_x,
    max_x,
    zable,
  )
}

bot_ball_dba.ID = ID
bot_ball_dba.MIN_X = MIN_X
