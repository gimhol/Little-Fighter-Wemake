import type { IAction_Base } from "./IAction_Base";
import type { ActionType } from "./ActionType";
import type { TActionTarget } from "./ActionTarget";

export interface IAction_Drop extends IAction_Base {
  type: ActionType.DROP;
  data?: { target?: TActionTarget };
}
