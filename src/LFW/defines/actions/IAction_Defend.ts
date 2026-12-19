import type { ActionType } from "./ActionType";
import type { IAction_NextFrame, TActionNextFrame } from "./IAction_NextFrame";

export interface IAction_Defend extends Omit<IAction_NextFrame, 'type'> {
  type: ActionType.DEFEND;
  data: TActionNextFrame;
}
