import type { ActionType } from "./ActionType";
import type { IAction_Base } from "./IAction_Base";
import type { TSetVelocityFacing, TSetVelocityTarget } from "./IAction_SetVelocity";

export interface IAction_SetFacing extends IAction_Base {
  type: ActionType.SET_FACING;
  data: {
    /** 作用目标（位标志），见 {@link TSetVelocityTarget} */
    target?: TSetVelocityTarget;
    /** 朝向来源，见 {@link TSetVelocityFacing}；0 或不填则不修改 */
    facing?: TSetVelocityFacing;
  }
}
