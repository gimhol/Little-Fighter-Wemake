import type { TNextFrame } from "../INextFrame";
import type { ActionType } from "./ActionType";
import type { IAction_NextFrame } from "./IAction_NextFrame";

export interface IAction_Defend extends Omit<IAction_NextFrame, 'type'> {
  type: ActionType.A_DEFEND | ActionType.V_DEFEND;
  data: TNextFrame;
}
