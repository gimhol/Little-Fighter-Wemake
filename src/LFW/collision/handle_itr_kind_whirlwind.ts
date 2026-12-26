import { StateEnum, WT } from "../defines";
import { is_ball, is_weapon } from "../entity";
import { set_team } from "../entity/entity_helper";
import type { Collision } from "./Collision";

export function handle_itr_kind_whirlwind(c: Collision) {
  const { attacker, victim } = c;
  if (is_ball(victim)) return;

  let { vx, vy, vz } = victim;
  const is_weapon_victim = is_weapon(victim);
  const x_direction = attacker.x < victim.x ? -1 : 1;
  const z_direction = attacker.z < victim.z ? -1 : 1;
  const max_vy = attacker.dataset('whirlwind_vy_max');
  const atom_time = attacker.dataset('atom_time');
  const lift_acc_y = is_weapon_victim && victim.base_type === WT.Heavy
    ? attacker.dataset('whirlwind_heavy_acc_y')
    : attacker.dataset('whirlwind_acc_y');
  const acc_y = lift_acc_y * atom_time;
  const acc_x = attacker.dataset('whirlwind_acc_x') * atom_time;
  const acc_z = attacker.dataset('whirlwind_acc_z') * atom_time;

  if (victim.y - victim.ground_y < 3) {
    vy = max_vy;
  } else if (vy < max_vy) {
    vy += acc_y;
  }
  vx += x_direction * acc_x;
  vz += z_direction * acc_z;
  victim.set_velocity(vx, vy, vz);

  if (!is_weapon_victim) return;
  if (!victim.bearer && victim.base_type !== WT.Heavy) {
        set_team(victim, attacker.team);
  }

  switch (victim.state) {
    case StateEnum.Weapon_OnHand:
    case StateEnum.HeavyWeapon_OnHand:
    case StateEnum.HeavyWeapon_InTheSky:
    case StateEnum.Weapon_InTheSky:
      break;
    default:
      victim.enter_frame_by_id(victim.data.indexes?.in_the_skys?.[0]);
      break;
  }

}
