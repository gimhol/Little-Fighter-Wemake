import type { ActionType } from "./ActionType";
import type { IAction_Base } from "./IAction_Base";

/**
 * 作用目标（位标志，可用 | 组合，如 `Attacker | Victim`）
 * - Attacker: 攻方（默认）
 * - Victim: 受方
 * - Holder: 拿着攻方的人（没有则受方的）
 * - Catcher: 抓着受方的人（没有则攻方的）
 * - Holding: 攻方/受方手里的东西
 * - Catching: 攻方/受方抓着的人
 */
export enum SetVelocityTarget {
  Attacker = 1 << 0,
  Victim = 1 << 1,
  Holder = 1 << 2,
  Catcher = 1 << 3,
  Holding = 1 << 4,
  Catching = 1 << 5,
}

export type TSetVelocityTarget = number;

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
    /** 作用目标（位标志），见 {@link SetVelocityTarget} */
    target?: TSetVelocityTarget;
    /** x 轴速度，null 或不填则不修改 */
    x?: number | null;
    /** y 轴速度，null 或不填则不修改 */
    y?: number | null;
    /** z 轴速度，null 或不填则不修改 */
    z?: number | null;
    /** 方向系数，见 {@link TSetVelocityFacing} */
    facing?: TSetVelocityFacing;
  }
}
