import type { Difficulty } from "./Difficulty";
import type { HitFlag } from "./HitFlag";

/**
 * XZ射线检测
 *
 * @export
 * @interface IBotRay
 */
export interface IBotRay {
  /**
   * 射线向量X值
   *
   * @type {number}
   * @memberof IBotRay
   */
  x: number;

  /**
   * 射线向量Z值
   *
   * @type {number}
   * @memberof IBotRay
   */
  z: number;

  /**
   * 最小X距离
   *
   * @type {number}
   * @memberof IBotRay
   */
  min_x?: number;

  /**
   * 最大X距离
   *
   * @type {number}
   * @memberof IBotRay
   */
  max_x?: number;

  /**
   * 最小Z距离
   *
   * @type {number}
   * @memberof IBotRay
   */
  min_z?: number;

  /**
   * 最大Z距离
   *
   * @type {number}
   * @memberof IBotRay
   */
  max_z?: number;

  /**
   * 目标在射线上的投影距离的二次方的最大值
   *
   * @type {number}
   * @memberof IBotRay
   */
  max_d?: number;

  /**
   * 反转判定结果
   *
   * @type {boolean}
   * @memberof IBotRay
   */
  reverse?: boolean;

  target?: BotRayTarget;

  hit_flag?: HitFlag;

  difficulty?: Difficulty;

  fan?: 0 | 1;
}


export const BotRayTarget = {
  Chasing: 0,
  Avoiding: 1,
  Defend: 2,
  Pickup: 3,
} as const;

export type BotRayTarget = (typeof BotRayTarget)[keyof typeof BotRayTarget];
export const BotActionTargetNames: Record<BotRayTarget, string> = {
  [BotRayTarget.Chasing]: "Chasing",
  [BotRayTarget.Avoiding]: "Avoiding",
  [BotRayTarget.Defend]: "Defend",
  [BotRayTarget.Pickup]: "Pickup",
};
export const BotActionTargetDescs: Record<BotRayTarget, string> = {
  [BotRayTarget.Chasing]: "Chasing",
  [BotRayTarget.Avoiding]: "Avoiding",
  [BotRayTarget.Defend]: "Defend",
  [BotRayTarget.Pickup]: "Pickup",
};
export const AllBotActionTargets: BotRayTarget[] = [
  BotRayTarget.Chasing,
  BotRayTarget.Avoiding,
  BotRayTarget.Defend,
  BotRayTarget.Pickup,
]
export function bot_ray_target_name(v: unknown): string {
  return BotActionTargetNames[v as BotRayTarget] || `unknown_` + v;
}
export function bot_ray_target_desc(v: unknown): string {
  return BotActionTargetDescs[v as BotRayTarget] || `unknown_` + v;
}
export function bot_ray_target_full_name(v: unknown): string {
  return `Kind.${bot_ray_target_name(v)}`
}
