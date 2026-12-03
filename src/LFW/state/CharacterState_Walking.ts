import { StateEnum, WeaponEnum } from "../defines";
import type { Entity } from "../entity/Entity";
import { is_weapon } from "../entity/type_check";
import { round_float } from "../utils/math/round_float";
import { CharacterState_Base } from "./CharacterState_Base";

export class CharacterState_Walking extends CharacterState_Base {
  constructor(state: StateEnum = StateEnum.Walking) {
    super(state)
  }

  override get_wait(e: Entity): number {
    const { LR, UD } = e.ctrl;
    if (!LR && !UD) return e.world.dataset.atom_time;
    const fx = LR ? e.ctrl.LR_factor : 0;
    const fz = UD ? e.ctrl.UD_factor : 0;
    const dvx = Math.abs(e.frame.dvx ?? 0);
    const dvz = Math.abs(e.frame.dvz ?? 0);
    const full = Math.hypot(dvx, dvz);
    const factor = full > 0
      ? Math.hypot(dvx * fx, dvz * fz) / full
      : LR && UD
        ? Math.hypot(fx, fz) / Math.SQRT2
        : LR ? fx : fz;
    return e.world.dataset.atom_time * (factor > 0 ? factor : 1);
  }

  override update(e: Entity): void {
    super.update(e);
    const { LR, UD } = e.ctrl;
    if (LR) {
      const vx = round_float(e.velocity.x * e.ctrl.LR_factor);
      e.velocity.x = e.prev_velocity.x = vx;
    }
    if (UD) {
      const vz = round_float(e.velocity.z * e.ctrl.UD_factor);
      e.velocity.z = e.prev_velocity.z = vz;
    }

    if (!UD && !LR && !e.wait) {
      if (
        is_weapon(e.holding) &&
        e.holding?.base_type === WeaponEnum.Heavy
      ) {
        e.wait = e.handle_wait_flag(void 0, e.frame);
      } else {
        e.enter_frame_by_id(e.data.indexes?.default, true);
      }
    }

    if (e.hp <= 0) {
      e.enter_frame(e.get_sudden_death_frame());
    } else if (e.position.y > e.ground_y && e.holding?.base_type !== WeaponEnum.Heavy) {
      e.enter_frame_by_id(e.data.indexes?.in_the_skys?.[0]);
    }
  }
}
