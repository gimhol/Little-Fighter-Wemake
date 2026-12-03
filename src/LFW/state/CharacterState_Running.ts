import { StateEnum } from "../defines";
import type { Entity } from "../entity/Entity";
import { abs } from "../utils/math/base";
import { round_float } from "../utils/math/round_float";
import { CharacterState_Base } from "./CharacterState_Base";

export class CharacterState_Running extends CharacterState_Base {
  constructor(state: StateEnum = StateEnum.Running) {
    super(state)
  }
  override update(e: Entity): void {
    super.update(e);
    if (e.ctrl.UD) {
      const vz = round_float(e.velocity.z * e.ctrl.UD_factor);
      e.velocity.z = e.prev_velocity.z = vz;
    }
    let { z: vz, x: vx } = e.velocity;
    if (vz) {
      const dz = abs(vz / 4);
      if (vx > dz) vx -= dz;
      if (vx < -dz) vx += dz;
      e.set_velocity(vx);
    }

    if (e.hp <= 0) {
      e.enter_frame(e.get_sudden_death_frame());
    }
  }
}
