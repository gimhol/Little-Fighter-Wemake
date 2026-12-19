import type { ActionType } from "./ActionType";
import type { IAction_Base } from "./IAction_Base";
import type { TSetVelocityFacing } from "./IAction_SetVelocity";
import type { TActionTarget } from "./ActionTarget";

export interface IAction_SetFacing extends IAction_Base {
  type: ActionType.SET_FACING;
  data: {
    target?: TActionTarget;
    /** 朝向来源，见 {@link TSetVelocityFacing}；0 或不填则不修改 */
    facing?: TSetVelocityFacing;
    facing_source?: TActionTarget;
  }
}
