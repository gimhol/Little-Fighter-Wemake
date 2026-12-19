import type { ActionType } from "./ActionType";
import type { IAction_Base } from "./IAction_Base";
import type { TActionTarget } from "./ActionTarget";

export interface IAction_Transform extends IAction_Base {
  type: ActionType.TRANSFORM;
  data?: {
    target?: TActionTarget;
    source?: TActionTarget;
    release?: number;
  };
}
