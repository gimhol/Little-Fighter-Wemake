import type { ActionType } from "./ActionType";
import type { IAction_Base } from "./IAction_Base";
import type { TActionTarget } from "./ActionTarget";

export interface IAction_TurnFace extends IAction_Base {
  type: ActionType.TURN_FACE;
  data?: { target?: TActionTarget };
}
