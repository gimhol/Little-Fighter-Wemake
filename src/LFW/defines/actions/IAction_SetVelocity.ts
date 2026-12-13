import type { ActionType } from "./ActionType";
import type { IAction_Base } from "./IAction_Base";

export type TSetVelocityTarget = 0 | 1;

export interface IAction_SetVelocity extends IAction_Base {
  type: ActionType.SET_VELOCITY;
  data: {
    target: TSetVelocityTarget;
    x?: number | null;
    y?: number | null;
    z?: number | null;
    facing?: boolean;
  }
}
