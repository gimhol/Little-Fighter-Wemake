import type { IOpointInfo } from "../IOpointInfo";
import type { ActionTarget } from "./ActionTarget";
import type { ActionType } from "./ActionType";
import type { IAction_Base } from "./IAction_Base";


export interface IAction_Spawn extends IAction_Base {
  type: ActionType.SPAWN;
  data: {
    target?: ActionTarget;
    opints: IOpointInfo[];
  };
}
