import { type IEntityData, TeamEnum } from "../../../defines";
import { SlotStep } from "./SlotStep";

export interface ISlotState {
  fighter: IEntityData | null;
  random: boolean;
  step: SlotStep;
  team: number;
}
export class SlotState {
  fighter: IEntityData | null = null;
  random: boolean = true;
  step: SlotStep = SlotStep.FighterSel;
  team: number = TeamEnum.Independent;
  constructor(o: Partial<ISlotState>) {
    Object.assign(this, o)
  }
}
