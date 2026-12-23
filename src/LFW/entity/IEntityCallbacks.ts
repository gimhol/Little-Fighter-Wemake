import type { BaseController } from "../controller";
import type { Entity } from "./Entity";
/** 
 * @deprecated 回调带来了管理混乱，我该再想想。- Gim
 */
export interface IEntityCallbacks<E extends Entity = Entity> {
  on_ctrl_changed?(v: BaseController, prev: BaseController, e: Entity): void;

  /**
   * 队伍变化
   *
   * @param {E} e
   * @param {string} value
   * @param {string} prev
   */
  on_team_changed?(e: E, value: number, prev: number): void;

  /**
   * 角色倒地死亡回调
   *
   * 当角色hp为0，且状态处于Lying时触发
   *
   * @see {StateEnum.Lying}
   * @param {E} e
   */
  on_dead?(e: E): void;
}
