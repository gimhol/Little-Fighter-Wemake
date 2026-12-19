import type { HitFlag } from "../HitFlag";
import type { ActionType } from "./ActionType";
import type { IAction_Base } from "./IAction_Base";
import type { TActionTarget } from "./ActionTarget";

export interface IAction_Buff extends IAction_Base {
  type: ActionType.BUFF;
  data?: {
    target?: TActionTarget;
    source?: TActionTarget;
    hitflag?: HitFlag;
    duration?: number;
    buff?: string;
  };
}
