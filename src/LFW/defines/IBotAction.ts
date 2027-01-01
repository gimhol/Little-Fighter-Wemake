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
   */
  desire?: number;
  /**
   * 按难度覆盖的欲望值，下标 = Difficulty - 1
   *
   * 配置后优先于 desire；下标越界时取最后一项。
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
