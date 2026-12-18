import { EntityEnum, ItrKind, SpeedMode, StateEnum } from "../defines";
import { calc_v } from "../entity/calc_v";
import { summary_mgr } from "../entity/SummaryMgr";
import type { Entity } from "../entity/Entity";
import { set_team } from "../entity/entity_helper";
import { Buff } from "./Buff";

export class Buff_MagicFlute2 extends Buff {
  static override readonly KIND: string | number = ItrKind.MagicFlute2;
  readonly injury = 1;
  readonly injury_r = 0.5;

  override init(): void {
    this.ticks = 3;
    this.duration = 3;
  }
  override on_tick(attacker?: Entity, victim?: Entity): void {
    if (!victim) return;
    const prev_hp = victim.hp;
    victim.hp_r -= this.injury_r;
    victim.hp -= this.injury;
    victim.fallinjury = 20;
    victim.toughness = 0;
    if (attacker) summary_mgr.apply_damage(attacker, this.injury, victim, prev_hp);
    return;
  }

  override on_update(attacker?: Entity, victim?: Entity): void {
    if (!victim) return;
    const vy = calc_v(victim.vy, 1.5, SpeedMode.AccTo, 1.5, 1);
    victim.set_velocity(null, vy);
    victim.handle_velocity_decay(0.25);
    switch (victim.data.type) {
      case EntityEnum.Fighter:
        if (victim.state !== StateEnum.Falling) {
          victim.enter_frame_by_id(victim.data.indexes?.falling?.[-1][0]);
        }
        break;
      case EntityEnum.Weapon:
        switch (victim.state) {
          case StateEnum.Weapon_InTheSky:
          case StateEnum.HeavyWeapon_InTheSky:
            break;
          default:
                if (attacker) set_team(victim, attacker.team);
            victim.enter_frame_by_id(victim.data.indexes?.in_the_skys?.[0]);
            break;
        }
    }
    return;
  }
}
