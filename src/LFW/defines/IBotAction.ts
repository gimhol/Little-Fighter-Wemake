import type { BotStateEnum } from "./BotStateEnum";
import type { Difficulty } from "./Difficulty";
import type { LGK } from "./GameKey";
import type { IBotRay } from "./IBotRay";
import type { IExpression } from "./IExpression";

/**
 * BOT动作
 *
 * @export
 * @interface IBotAction
 */
export interface IBotAction {
  action_id: string;
  /** 生效的最低难度（含） */
  min_difficulty?: Difficulty;
  /** 生效的最高难度（含） */
  max_difficulty?: Difficulty;
  /**
   * 动作欲望值，范围 [0, 10000]
   *
   * 只有当前随机到的欲望值小于等于desire时，该Action才可能触发
   *
   * 用于生成/补齐同难度的 desires；运行时优先使用 desires。
   */
  desire?: number;
  /**
   * 按难度预设的欲望值，下标 = Difficulty - 1
   *
   * 生成/加载数据时会补齐为四项，缺失项由 desire 换算后写入。
   */
  desires?: number[];

  /**
   * 按当前区段优劣势修正欲望：desire += advantage * gain
   * advantage 范围 [-100, 100]，最终 desire 限制在 [0, 10000]
   */
  gain?: number;

  /** gain 使用的优势区间：1=当前区段，2=当前+更近相邻，3=左中右，f1/f2/f3=前向N段，默认 3 */
  span?: 1 | 2 | 3 | "front" | "f1" | "f2" | "f3";

  /**
   * 针对敌人的XZ射线检测
   *
   * 需要符合其中之一时，该Action才可能触发
   */
  eray?: IBotRay[];

  /**
   * 引用 BotData.erays 中注册的射线组，加载时解析为 eray
   */
  eray_id?: string;

  /**
   * 判定式
   *
   * 判定成立时，该Action才可能触发
   *
   * ``` typescript
   * // 用代码来生成的例子
   * action.expression = new CondMaker<EntityVal | BotVal>().add(EntityVal.Shaking,">",0).done()
   * ```
   *
   * @type {(string)}
   * @memberof IBotAction
   */
  expression?: string;

  /**
   * 判定器
   * 在读取数据时，根据判定式生成
   *
   * @type {IExpression<any>}
   * @memberof IBotAction
   */
  judger?: IExpression<any>;

  status?: BotStateEnum[];

  /**
   * 该action触发时，bot按下的键
   *
   * @type {(('F' | 'B' | LGK)[])}
   * @memberof IBotAction
   */
  keys?: ('F' | 'B' | LGK)[];

  frame?: string;

  /** 本帧不按键，并优先于同帧的其他动作 */
  wait?: boolean;

}

/**
 * 旧版动作欲望计算会在低难度额外执行若干次 `ret += random(0, ret)`。
 * 这里把该随机加成按概率等效换算为阈值：难度 d 对应因子 (ln 2)^(4 - d)。
 * Crazy 使用 desire 原值。
 */
const ACTION_DESIRE_FACTORS = [
  Math.LN2 ** 3,
  Math.LN2 ** 2,
  Math.LN2,
  1,
] as const;

/**
 * 为 BotAction 补齐四档难度的 desires。
 *
 * 已提供的项保持不变；缺失项由 desire 按旧实现的等效概率换算后写入。
 * 没有 desire 时，缺失项沿用前一项（首项为 0）。
 */
export function complete_bot_action_desires(action: IBotAction): IBotAction {
  const source = Array.isArray(action.desires) ? action.desires : void 0;
  const length = Math.max(4, source?.length ?? 0);
  const desires = new Array<number>(length);
  for (let i = 0; i < length; i++) {
    const provided = source?.[i];
    if (typeof provided === "number") {
      desires[i] = provided;
    } else if (
      i < ACTION_DESIRE_FACTORS.length &&
      typeof action.desire === "number"
    ) {
      desires[i] = Math.round(action.desire * ACTION_DESIRE_FACTORS[i]);
    } else {
      desires[i] = desires[i - 1] ?? 0;
    }
  }
  action.desires = desires;
  return action;
}
