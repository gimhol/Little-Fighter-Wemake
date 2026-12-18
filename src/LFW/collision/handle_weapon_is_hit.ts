import type { Collision } from "../collision/Collision";
import { Defines, EE, SparkEnum, WT } from "../defines";
import { set_team } from "../entity/entity_helper";
import { calc_itr_velocity } from "./calc_itr_velocity";
import { handle_injury } from "./handle_injury";
import { handle_rest } from "./handle_rest";
import { handle_stiffness } from "./handle_stiffness";

const HEAVY_WEAPON_BOUNCE_VX = 1;
const HEAVY_WEAPON_BOUNCE_VY = 3;
const WEAPON_BOUNCE_VX = 2;
const WEAPON_BOUNCE_VY = 4;

export function handle_weapon_is_hit(collision: Collision): void {
  handle_rest(collision)
  handle_stiffness(collision)
  handle_injury(collision)
  const { itr, bdy, attacker, victim } = collision;

  victim.dropping = 0;
  if (itr.bdefend && itr.bdefend >= Defines.DEFAULT_FORCE_BREAK_DEFEND_VALUE) {
    victim.hp = victim.hp_r = 0;
  }

  const is_fly = itr.fall && itr.fall >= Defines.DEFAULT_FALL_VALUE_CRITICAL;
  const spark_fid = itr.spark_fid ?? bdy.spark_fid ?? is_fly ? SparkEnum.SilentCriticalHit : SparkEnum.SilentHit
  const spark_oid = itr.spark_oid ?? bdy.spark_oid ?? Defines.SPARK_OID;
  victim.world.spark3(collision, spark_fid, spark_oid);

  const h_on_h = (
    attacker.base_type === WT.Heavy &&
    victim.base_type === WT.Heavy
  );
  const w_on_w = !h_on_h && (
    attacker.data.type === EE.Weapon &&
    victim.data.type === EE.Weapon
  );
  let vx: number, vy: number, vz: number;
  if (h_on_h) {
    const dx = victim.x - attacker.x;
    const dir = dx > 0 ? 1 : dx < 0 ? -1 : (attacker.vx >= 0 ? 1 : -1);
    vx = dir * HEAVY_WEAPON_BOUNCE_VX;
    vy = HEAVY_WEAPON_BOUNCE_VY;
    vz = 0;
    attacker.facing = vx > 0 ? 1 : -1
    attacker.set_velocity(-vx, vy, 0);
  } else if (w_on_w && collision.mutual) {
    const dx = victim.x - attacker.x;
    const dir = dx > 0 ? 1 : dx < 0 ? -1 : (attacker.vx >= 0 ? 1 : -1);
    vx = dir * WEAPON_BOUNCE_VX;
    vy = WEAPON_BOUNCE_VY;
    vz = 0;
    attacker.facing = vx > 0 ? 1 : -1
    attacker.set_velocity(-vx, vy, 0);
  } else {
    [vx, vy, vz] = calc_itr_velocity(collision)
  }


  if (h_on_h || victim.base_type !== WT.Heavy || is_fly) {
    victim.set_velocity(vx, vy, vz);
    victim.leave_ground();
  }
  if (victim.base_type !== WT.Heavy) {
    const nid = victim.lfw.mt.pick(victim.data.indexes?.in_the_skys);
    victim.enter_frame_by_id(nid);
  }


  if (h_on_h) {
    if (!collision.mutual) {
          set_team(victim, attacker.team);
    }
  } else if (!victim.is_on_ground) {
        set_team(victim, attacker.team);
  }
}
