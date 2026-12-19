import type { ActionType } from "./ActionType";
import type { IAction_Base } from "./IAction_Base";
import type { TActionTarget } from "./ActionTarget";

export interface IAction_SetProp extends IAction_Base {
  type: ActionType.SET_PROP;
  data?: {
    target?: TActionTarget;
    name?: string;
    value?: unknown;
  }
}
