import type { ActionType } from "./ActionType";
import type { IAction_Base } from "./IAction_Base";
import type { TAction } from "./TAction";

export interface IAction_Parallel extends IAction_Base {
  type: ActionType.PARALLEL;
  data: {
    /** 并发执行的动作 */
    actions: TAction[];
  }
}


