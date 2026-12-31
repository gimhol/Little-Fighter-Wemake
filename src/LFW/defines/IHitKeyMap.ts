import { fields, obj_custom_func } from "../fields";
import type { TNextFrame } from "./INextFrame";
import { obj_next_frame } from "./INextFrame";

export interface IHitKeyMap {
  /** 攻击键 */
  a?: TNextFrame;

  /** 跳跃键 */
  j?: TNextFrame;

  /** 防御键 */
  d?: TNextFrame;

  /** 丢弃键 */
  s?: TNextFrame;

  /** 重击键 */
  h?: TNextFrame;

  /** 上方向键 */
  U?: TNextFrame;

  /** 下方向键 */
  D?: TNextFrame;

  /** 左方向键 */
  L?: TNextFrame;

  /** 右方向键 */
  R?: TNextFrame;

  /** 正向键 */
  F?: TNextFrame;

  /** 反向键 */
  B?: TNextFrame;

  /** 双击跳跃键 */
  aa?: TNextFrame;

  /** 双击跳跃键 */
  jj?: TNextFrame;

  /** 双击防御键 */
  dd?: TNextFrame;

  /** 双击正向键 */
  FF?: TNextFrame;

  /** 双击反向键 */
  BB?: TNextFrame;

  /** 双击上方向键 */
  UU?: TNextFrame;

  /** 双击下方向键 */
  DD?: TNextFrame;
}

export const hit_key_map_fields = fields<IHitKeyMap>({
  a: obj_next_frame('攻击键', { nullable: true, array: 'auto' }),
  j: obj_next_frame('跳跃键', { nullable: true, array: 'auto' }),
  d: obj_next_frame('防御键', { nullable: true, array: 'auto' }),
  s: obj_next_frame('丢弃键', { nullable: true, array: 'auto' }),
  h: obj_next_frame('重击键', { nullable: true, array: 'auto' }),
  U: obj_next_frame('上方向键', { nullable: true, array: 'auto' }),
  D: obj_next_frame('下方向键', { nullable: true, array: 'auto' }),
  L: obj_next_frame('左方向键', { nullable: true, array: 'auto' }),
  R: obj_next_frame('右方向键', { nullable: true, array: 'auto' }),
  F: obj_next_frame('正向键', { nullable: true, array: 'auto' }),
  B: obj_next_frame('反向键', { nullable: true, array: 'auto' }),
  aa: obj_next_frame('双击攻击键', { nullable: true, array: 'auto' }),
  jj: obj_next_frame('双击跳跃键', { nullable: true, array: 'auto' }),
  dd: obj_next_frame('双击防御键', { nullable: true, array: 'auto' }),
  FF: obj_next_frame('双击正向键', { nullable: true, array: 'auto' }),
  BB: obj_next_frame('双击反向键', { nullable: true, array: 'auto' }),
  UU: obj_next_frame('双击上方向键', { nullable: true, array: 'auto' }),
  DD: obj_next_frame('双击下方向键', { nullable: true, array: 'auto' }),
})
export const hit_key_map_new = (): IHitKeyMap => {
  return {}
}
export const obj_hit_key_map = obj_custom_func(hit_key_map_fields, hit_key_map_new)
