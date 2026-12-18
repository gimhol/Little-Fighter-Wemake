import { StateEnum } from "../defines/StateEnum";
import { WeaponEnum } from "../defines/WeaponType";
import type { Entity } from "../entity/Entity";
import { set_team } from "../entity/entity_helper";
import { CharacterState_Base } from "./CharacterState_Base";

export class CharacterState_Injured extends CharacterState_Base {
  constructor(state: StateEnum = StateEnum.Injured) {
    super(state);
  }
  override enter(e: Entity): void {
    super.enter?.(e);
    const holding = e.holding
    if (holding?.base_type === WeaponEnum.Heavy) {
      e.drop_holding()
      set_team(holding, e.team);
    }
  }
}
