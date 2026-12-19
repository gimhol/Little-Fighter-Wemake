import type { IAction_Base } from "./IAction_Base";
import type { ActionType } from "./ActionType";
import type { IVector3Like } from "../IVector3Like";
import type { TActionTarget } from "./ActionTarget";

export interface IAction_Sound extends IAction_Base {
  type: ActionType.SOUND;
  data: {
    target?: TActionTarget;
    path: string[];
    pos?: IVector3Like;
  };
}
