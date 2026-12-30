import { grant_buff } from "../buff/grant_buff";
import { UNSET_NUMBER, type TFace } from "../defines";
import { ActionTarget, type TActionTarget } from "../defines/actions/ActionTarget";
import { ActionType } from "../defines/actions/ActionType";
import type { IAction_Buff } from "../defines/actions/IAction_Buff";
import type { IAction_Drop } from "../defines/actions/IAction_Drop";
import type { IAction_Fusion } from "../defines/actions/IAction_Fusion";
import type { IAction_StealValue } from "../defines/actions/IAction_StealValue";
import type { IAction_Transform } from "../defines/actions/IAction_Transform";
import type { TSetVelocityFacing } from "../defines/actions/IAction_SetVelocity";
import type { IAction_TurnTeam } from "../defines/actions/IAction_TurnTeam";
import { HitFlag } from "../defines/HitFlag";
import { ensure, max, min, round } from "../utils";
import { pick_action_targets } from "./action_target_helper";
import type { Entity } from "./Entity";
import { set_team } from "./entity_helper";
import { is_bot_ctrl } from "./type_check";

export function resolve_action_facing(
  facing: TSetVelocityFacing = 0,
  source: TActionTarget | undefined,
  attacker: Entity,
  victim?: Entity | null,
): TFace | undefined {
  if (source != null) {
    const src = pick_action_targets(source, attacker, victim)[0];
    if (!src) return undefined;
    return (facing < 0 ? -src.facing : src.facing) as TFace;
  }
  if (facing === 1) return attacker.facing as TFace;
  if (facing === -1) return -attacker.facing as TFace;
  if (facing === 2) return victim?.facing as TFace | undefined;
  if (facing === -2) {
    const f = victim?.facing;
    return f == null ? undefined : -f as TFace;
  }
  return 1;
}

export function apply_value_steal(
  action: IAction_StealValue,
  attacker: Entity,
  victim: Entity | null | undefined,
  injury: number | null,
  real_injury: number | null,
): boolean {
  const d = action.data;
  if (!d) return false;
  const amount = (d.over_injury ? injury : real_injury) ?? 0;
  if (!amount && !d.hp && !d.hp_r && !d.mp) return false;
  let handled = false;
  for (const t of pick_action_targets(d.target ?? ActionTarget.Attacker, attacker, victim)) {
    if (!d.revive && t.hp <= 0) continue;
    if (d.mp) t.mp = min(t.mp + d.mp, t.mp_max);
    if (d.itr_mp_ratio) t.mp = min(t.mp + round(amount * d.itr_mp_ratio), t.mp_max);
    if (d.hp_r) t.hp_r = min(t.hp_r + d.hp_r, t.hp_max);
    if (d.itr_hp_r_ratio) t.hp_r = min(t.hp_r + round(amount * d.itr_hp_r_ratio), t.hp_max);
    if (d.over_hp_r) {
      if (d.hp) t.hp = min(t.hp + d.hp, t.hp_r);
      if (d.itr_hp_r_ratio) t.hp = min(t.hp + round(amount * d.itr_hp_r_ratio), t.hp_r);
    } else {
      if (d.hp) t.hp = min(t.hp + d.hp, t.hp_max);
      if (d.itr_hp_ratio) t.hp = min(t.hp + round(amount * d.itr_hp_ratio), t.hp_max);
    }
    t.hp_r = max(t.hp_r, t.hp);
    handled = true;
  }
  return handled;
}

export function apply_buff(
  action: IAction_Buff,
  attacker: Entity,
  victim?: Entity | null,
): boolean {
  const data = action.data;
  if (!data) return false;
  const { target = ActionTarget.Attacker, source, hitflag, duration = 0, buff = '' } = data;
  let handled = false;
  for (const t of pick_action_targets(target, attacker, victim)) {
    const src = source != null
      ? pick_action_targets(source, attacker, victim)[0]
      : (t === attacker ? victim ?? undefined : attacker);
    if (!src) continue;
    if (typeof hitflag == 'number') {
      if (!(hitflag & t.data.type)) continue;
      const ally_flag = src.is_ally(t) ? HitFlag.Ally : HitFlag.Enemy;
      if (!(hitflag & ally_flag)) continue;
    }
    grant_buff(buff, src, t, duration);
    handled = true;
  }
  return handled;
}

export function apply_drop(
  action: IAction_Drop,
  attacker: Entity,
  victim?: Entity | null,
): boolean {
  const { target = ActionTarget.Attacker } = action.data ?? {};
  let handled = false;
  for (const e of pick_action_targets(target, attacker, victim)) {
    const holding = e.holding;
    if (!holding) continue;
    e.drop_holding();
    holding.lfw.mt.mark = "drop_weapon";
    holding.set_velocity(holding.lfw.mt.range(-6, 6) / 2, 6, 0);
    handled = true;
  }
  return handled;
}

export function apply_transform(
  action: IAction_Transform,
  attacker: Entity,
  victim?: Entity | null,
): boolean {
  const {
    target = ActionTarget.Attacker,
    source = ActionTarget.Victim,
    release,
  } = action.data ?? {};
  const src = pick_action_targets(source, attacker, victim)[0];
  if (!src) return false;
  let handled = false;
  for (const e of pick_action_targets(target, attacker, victim)) {
    const caught = e.catching;
    e.transfrom_to_next(src.data);
    if (release && caught === src) {
      e.drop_catching();
      caught.catcher = null;
      caught.enter_frame(caught.get_caught_end_frame());
    }
    handled = true;
  }
  return handled;
}

export function apply_turn_team(
  action: IAction_TurnTeam,
  attacker: Entity,
  victim?: Entity | null,
): boolean {
  const { target = ActionTarget.Attacker, source, team } = action.data ?? {};
  const src = source != null
    ? pick_action_targets(source, attacker, victim)[0]
    : attacker;
  if (!src) return false;
  let handled = false;
  for (const e of pick_action_targets(target, attacker, victim)) {
    set_team(e, team ? team : src.team);
    handled = true;
  }
  return handled;
}

export function apply_fusion(
  action: IAction_Fusion,
  attacker: Entity,
  victim?: Entity | null,
): boolean {
  const data = action.data;
  if (!data || !victim) return false;
  const { lfw } = attacker;
  lfw.mt.mark = `cact_${ActionType.FUSION}`;
  let fighter_1: Entity | undefined;
  let fighter_2: Entity | undefined;
  if (data.target != null || data.source != null) {
    fighter_1 = pick_action_targets(data.target ?? ActionTarget.Attacker, attacker, victim)[0];
    const sources = pick_action_targets(data.source ?? ActionTarget.Victim, attacker, victim);
    fighter_2 = sources.find(e => e !== fighter_1);
    if (!fighter_1 || !fighter_2) return false;
  } else {
    const a_v = is_bot_ctrl(attacker.ctrl) ? 0 : 1;
    const v_v = is_bot_ctrl(victim.ctrl) ? 0 : 1;
    if (a_v > v_v) {
      fighter_1 = attacker;
      fighter_2 = victim;
    } else if (a_v < v_v) {
      fighter_1 = victim;
      fighter_2 = attacker;
    } else if (lfw.mt.int() % 2) {
      fighter_1 = attacker;
      fighter_2 = victim;
    } else {
      fighter_1 = victim;
      fighter_2 = attacker;
    }
  }
  const nextData = data.oid ? lfw.datas.find(data.oid) : fighter_2.data;
  if (!nextData) return false;
  const hp = fighter_1.hp + fighter_2.hp;
  const hp_r = max(hp, fighter_1.hp_r, fighter_2.hp_r);
  fighter_1.dismiss_data = fighter_1.data;
  fighter_1.transform(nextData);
  fighter_1.hp = min(hp, fighter_1.hp_max);
  fighter_1.hp_r = min(hp_r, fighter_1.hp_max);
  fighter_1.fuse_bys = ensure(fighter_1.fuse_bys, fighter_2);
  fighter_1.dismiss_time = data.time ?? UNSET_NUMBER;
  fighter_1.mp = fighter_1.mp_max;
  fighter_2.invisible =
    fighter_2.motionless =
    fighter_2.invulnerable = 1000000;
  if (data.act) fighter_1.enter_frame(data.act);
  return true;
}
