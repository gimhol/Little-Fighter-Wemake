import type { ActionType } from "./ActionType";
import type { IAction_Base } from "./IAction_Base";
import type { TActionTarget } from "./ActionTarget";

export interface IAction_TransformToCatching extends IAction_Base {
  type: ActionType.TRANSFORM_TO_CATCHING;
  data?: { target?: TActionTarget };
}
