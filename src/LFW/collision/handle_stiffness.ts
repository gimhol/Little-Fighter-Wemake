import type { Collision } from "../collision/Collision";
import { Defines } from "../defines";
import { round } from "../utils/math/base";


export function handle_stiffness(collision: Collision) {
  const { itr, attacker, victim } = collision;
  attacker.motionless = itr.motionless ?? attacker.itr_motionless;
  victim.shaking = itr.shaking ?? attacker.world.dataset.itr_shaking;
}

export function handle_defend_stiffness(collision: Collision) {
  const { itr, attacker, victim } = collision;
  const m = itr.motionless ?? attacker.itr_motionless;
  const s = itr.shaking ?? attacker.world.dataset.itr_shaking;
  attacker.motionless = round(Defines.DEFAULT_DEFNED_MOTIONLESS_RATIO * m);
  victim.shaking = round(Defines.DEFAULT_DEFEND_SHAKING_RATIO * s);
}
