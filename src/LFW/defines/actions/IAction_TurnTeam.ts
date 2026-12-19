import type { ActionType } from "./ActionType";
import type { IAction_Base } from "./IAction_Base";
import type { TActionTarget } from "./ActionTarget";

export interface IAction_TurnTeam extends IAction_Base {
  type: ActionType.TURN_TEAM;
  data?: {
    target?: TActionTarget;
    source?: TActionTarget;
    team?: number;
  };
}
