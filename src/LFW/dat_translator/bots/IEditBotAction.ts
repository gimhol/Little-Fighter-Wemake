import type { BotVal, EntityVal} from "../../defines";
import { type IBotAction } from "../../defines";
import type { CondMaker } from "../CondMaker";

export interface IEditBotAction {
  (action: IBotAction, cond: CondMaker<BotVal | EntityVal>): IBotAction;
}
export interface IEditBotActionFunc {
  (e?: IEditBotAction): IBotAction
}