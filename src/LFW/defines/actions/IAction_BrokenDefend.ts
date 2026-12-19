import type { ActionType } from "./ActionType";
import type { IAction_NextFrame, TActionNextFrame } from "./IAction_NextFrame";

export interface IAction_BrokenDefend extends Omit<IAction_NextFrame, 'type'> {
  type: ActionType.BROKEN_DEFEND;
  data: TActionNextFrame;
}
