import type { ActionType } from "./ActionType";
import type { IAction_Base } from "./IAction_Base";
import type { TActionTarget } from "./ActionTarget";

/**
 * x/z 的方向系数
 * - 0: 不乘朝向（默认）
 * - 1: 攻方朝向
 * - -1: 攻方朝向的反方向
 * - 2: 受方朝向
 * - -2: 受方朝向的反方向
 */
export type TSetVelocityFacing = 0 | 1 | 2 | -1 | -2;

export interface IAction_SetVelocity extends IAction_Base {
  type: ActionType.SET_VELOCITY;
  data: {
    target?: TActionTarget;
    /** x 轴速度，null 或不填则不修改 */
    x?: number | null;
    /** y 轴速度，null 或不填则不修改 */
    y?: number | null;
    
    z?: number | null;
    /** 方向系数，见 {@link TSetVelocityFacing} */
    facing?: TSetVelocityFacing;
    facing_source?: TActionTarget;
  }
}
