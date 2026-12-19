import type { IAction_Base } from "./IAction_Base";
import type { ActionType } from "./ActionType";
import type { TActionTarget } from "./ActionTarget";

export interface IAction_ReboundVX extends IAction_Base {
  type: ActionType.REBOUND_VX;
  data?: { target?: TActionTarget };
}
