import type { IAction_Base } from "./IAction_Base";
import type { ActionType } from "./ActionType";
import type { INextFrame } from "../INextFrame";
import type { TActionTarget } from "./ActionTarget";

export type TActionNextFrame =
  | (INextFrame & { target?: TActionTarget })
  | (INextFrame & { target?: TActionTarget })[];

export interface IAction_NextFrame extends IAction_Base {
  type: ActionType.NEXT_FRAME;
  data: TActionNextFrame;
}
