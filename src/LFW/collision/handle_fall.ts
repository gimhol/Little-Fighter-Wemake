
import { Defines, ItrEffect, SparkEnum, type TFace, WeaponEnum } from "../defines";
import { turn_face } from "../entity";
import { is_fighter } from "../entity/type_check";
import { calc_itr_velocity } from "./calc_itr_velocity";
import type { Collision } from "./Collision";

export function handle_fall(collision: Collision) {
  const { itr, bdy, victim, a_cube, b_cube } = collision;
  victim.toughness = 0;
  victim.fall_value = 0;
  victim.defend_value = 0;
  victim.resting = 0;
  const [vx, vy, vz, facing] = calc_itr_velocity(collision)
  victim.set_velocity(vx, vy, vz)
  const is_critical = !!(itr.fall && itr.fall >= Defines.DEFAULT_FALL_VALUE_CRITICAL)
  const v_is_fighter = is_fighter(victim);
  const is_sharp = itr.effect === ItrEffect.Sharp;
  const spark_oid = itr.spark_oid ?? bdy.spark_oid ?? Defines.SPARK_OID;
  let spark_fid: string = SparkEnum.Hit;
  if (itr.spark_fid)
    spark_fid = itr.spark_fid;
  else if (bdy.spark_fid)
    spark_fid = bdy.spark_fid;
  else if (v_is_fighter && is_sharp && is_critical)
    spark_fid = SparkEnum.CriticalBleed;
  else if (v_is_fighter && is_sharp)
    spark_fid = SparkEnum.BleedFall;
  else if (is_critical)
    spark_fid = SparkEnum.CriticalHit;
  else
    spark_fid = SparkEnum.HitFall;

  victim.world.spark2(a_cube, b_cube, spark_fid, spark_oid)

  const { fire, critical_hit } = victim.data.indexes || {}

  const normal_fall_act = () => {
    if (!critical_hit) return;
    const direction: TFace = victim.vx / victim.facing >= 0 ? 1 : -1;
    victim.enter_frame_by_id(critical_hit[direction][0]);
  }

  switch (itr.effect) {
    case ItrEffect.Fire:
    case ItrEffect.MFire2:
      if (fire) {
        if (victim.holding?.base_type === WeaponEnum.Heavy)
          victim.drop_holding()
        victim.enter_frame({
          id: fire[0],
          facing: turn_face(facing),
        });
      } else {
        normal_fall_act()
      }
      break;
    case ItrEffect.MFire1:
    case ItrEffect.FireExplosion:
      if (fire) {
        if (victim.holding?.base_type === WeaponEnum.Heavy)
          victim.drop_holding()
        victim.enter_frame({
          id: fire[0],
          facing: facing,
        });
      } else {
        normal_fall_act()
      }
      break;
    default:
      normal_fall_act()
      break;
  }

}
