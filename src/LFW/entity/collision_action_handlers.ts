import { Ditto } from "../ditto/Instance";
import type { IActionHandler } from "../base/IActionHandler";
import { grant_buff } from "../buff/grant_buff";
import { UNSET_NUMBER, type TFace } from "../defines";
import { ActionType as AT } from "../defines/actions/ActionType";
import type { IAction_Buff } from "../defines/actions/IAction_Buff";
import type { TCollisionAction } from "../defines/actions/TAction";
import type { Collision } from "../collision/Collision";
import { ActionTarget, type TActionTarget } from "../defines/actions/ActionTarget";
import type { TSetVelocityFacing } from "../defines/actions/IAction_SetVelocity";
import { HitFlag } from "../defines/HitFlag";
import { ensure, max, min, round } from "../utils";
import type { Entity } from "./Entity";
import { set_team } from "./entity_helper";
import { turn_face } from "./face_helper";
import { is_bot_ctrl } from "./type_check";

export const collision_action_handlers: IActionHandler = {
  [AT.A_SOUND]: (a, c) => c.attacker.play_sound(a.data.path, a.data.pos),
  [AT.A_NEXT_FRAME]: (a, c) => c.attacker.enter_frame(a.data),
  [AT.A_SET_PROP]: (a, c) => {
    const name = a.data?.name;
    if (!name) return;
    (c.attacker as any)[name] = a.data?.value;
  },

  [AT.V_SOUND]: (a, c) => c.victim.play_sound(a.data.path, a.data.pos),
  [AT.V_NEXT_FRAME]: (a, c) => c.victim.enter_frame(a.data),
  [AT.V_SET_PROP]: (a, c) => {
    const name = a.data?.name;
    if (!name) return;
    (c.victim as any)[name] = a.data?.value;
  },
  [AT.SET_VELOCITY]: (a, { attacker, victim }) => {
    const { target = ActionTarget.Attacker, x, y, z, facing = 0 } = a.data;
    const dir = resolve_facing(facing, attacker, victim);
    const vx = x == null ? null : x * dir;
    const vz = z == null ? null : z * dir;
    for (const e of pick_action_targets(target, attacker, victim)) {
      e.set_velocity(vx, y, vz);
    }
  },
  [AT.SET_FACING]: (a, { attacker, victim }) => {
    const { target = ActionTarget.Attacker, facing = 0 } = a.data;
    if (!facing) return;
    const dir = resolve_facing(facing, attacker, victim);
    for (const e of pick_action_targets(target, attacker, victim)) {
      e.facing = dir;
    }
  },
  [AT.PARALLEL]: (a, c) => {
    const { actions } = a.data;
    if (!actions?.length) return;
    for (const child of actions) {
      if (child.tester && child.tester.run(c) === false) continue;
      const handler = collision_action_handlers[child.type] as
        ((action: TCollisionAction, collision: Collision) => unknown) | undefined;
      handler?.(child, c);
    }
  },

  /*
  NOTE: 
    以下四项其实相当于 A_NEXT_FRAME V_NEXT_FRAME

    但由于需要仅在击中防御中的对象时才能触发，此处留空
    并在 handle_itr_normal_bdy_defend 特殊处理
      -Gim
  */
  [AT.A_BROKEN_DEFEND]: () => 0, // 特殊对待，此处留空
  [AT.A_DEFEND]: () => 0, // 特殊对待，此处留空
  [AT.V_BROKEN_DEFEND]: () => 0, // 特殊对待，此处留空
  [AT.V_DEFEND]: () => 0, // 特殊对待，此处留空

  [AT.A_REBOUND_VX]: (a, { attacker }) => {
    attacker.set_velocity(-attacker.vx);
  },
  [AT.V_REBOUND_VX]: (a, { victim }) => {
    victim.set_velocity(-victim.vx);
  },
  [AT.V_TURN_FACE]: (a, { victim }) => {
    victim.facing = turn_face(victim.facing);
  },
  [AT.V_TURN_TEAM]: (a, { victim, attacker }) => {
    const team = a.data?.team;
        set_team(victim, team ? team : attacker.team);
  },
  [AT.FUSION]: (a, c) => {
    const { data: { oid, act, time } } = a;
    const { attacker, victim } = c;
    const { lfw } = c.attacker;
    lfw.mt.mark = `cact_${AT.FUSION}`
    const data = lfw.datas.find(oid);
    if (!data) return;

    const a_v = is_bot_ctrl(attacker.ctrl) ? 0 : 1;
    const v_v = is_bot_ctrl(victim.ctrl) ? 0 : 1;
    let fighter_1: Entity;
    let fighter_2: Entity;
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
    const hp = fighter_1.hp + fighter_2.hp;
    const hp_r = max(hp, fighter_1.hp_r, fighter_2.hp_r);
    fighter_1.dismiss_data = fighter_1.data;
    fighter_1.transform(data);
    fighter_1.hp = min(hp, fighter_1.hp_max);
    fighter_1.hp_r = min(hp_r, fighter_1.hp_max);
    fighter_1.fuse_bys = ensure(fighter_1.fuse_bys, fighter_2);
    fighter_1.dismiss_time = time ?? UNSET_NUMBER;
    fighter_1.mp = fighter_1.mp_max;
    fighter_2.invisible =
      fighter_2.motionless =
      fighter_2.invulnerable = 1000000;
    if (act) fighter_1.enter_frame(act);
  },
  [AT.BROADCAST]: (a, { lfw }) => {
    lfw.broadcast(a.data.msg);
  },
  [AT.VALUE_STEAL]: (a, c) => {
    const { data: d } = a;
    if (!d) return;
    const { real_injury, injury } = c;
    const { over_injury } = d;
    const itr_value = over_injury ? injury : real_injury;
    if (!itr_value) return;

    let t: Entity | undefined | null;
    const { attacker } = c;
    switch (a.data.target) {
      case 1: t = attacker.src_emitter ? c.world.find_entity(attacker.src_emitter) : void 0; break;
      case 2: t = attacker.emitter ? c.world.find_entity(attacker.emitter) : void 0; break;
      case 3: t = attacker.bearer; break;
      case 0: default: t = attacker; break;
    }
    if (!t) return;

    if (!d.revive && t.hp <= 0) return;

    if (d.mp) t.mp = min(t.mp + d.mp, t.mp_max);
    if (d.itr_mp_ratio) t.mp = min(t.mp + round(itr_value * d.itr_mp_ratio), t.mp_max);

    if (d.hp_r) t.hp_r = min(t.hp_r + d.hp_r, t.hp_max);
    if (d.itr_hp_r_ratio) t.hp_r = min(t.hp_r + round(itr_value * d.itr_hp_r_ratio), t.hp_max);

    if (d.over_hp_r) {
      if (d.hp) t.hp = min(t.hp + d.hp, t.hp_r);
      if (d.itr_hp_r_ratio) t.hp = min(t.hp + round(itr_value * d.itr_hp_r_ratio), t.hp_r);
    } else {
      if (d.hp) t.hp = min(t.hp + d.hp, t.hp_max);
      if (d.itr_hp_ratio) t.hp = min(t.hp + round(itr_value * d.itr_hp_ratio), t.hp_max);
    }
    t.hp_r = max(t.hp_r, t.hp);
  },
  [AT.BUFF]: (a, c) => apply_buff(a, c.attacker, c.victim),
  [AT.ERROR]: (a) => Ditto.alert(a.data.msg),
  [AT.NONE]: () => void 0
};

function resolve_facing(
  facing: TSetVelocityFacing,
  attacker: Entity,
  victim: Entity,
): TFace {
  if (facing === 1) return attacker.facing as TFace;
  if (facing === -1) return -attacker.facing as TFace;
  if (facing === 2) return victim.facing as TFace;
  if (facing === -2) return -victim.facing as TFace;
  return 1;
}

function pick_action_targets(
  target: TActionTarget,
  attacker: Entity,
  victim: Entity,
): Entity[] {
  const ret: Entity[] = [];
  if (target & ActionTarget.Attacker) ret.push(attacker);
  if (target & ActionTarget.Victim) ret.push(victim);
  if (target & ActionTarget.Holder) {
    const e = attacker.bearer ?? victim.bearer;
    if (e) ret.push(e);
  }
  if (target & ActionTarget.Catcher) {
    const e = victim.catcher ?? attacker.catcher;
    if (e) ret.push(e);
  }
  if (target & ActionTarget.Holding) {
    const e = attacker.holding ?? victim.holding;
    if (e) ret.push(e);
  }
  if (target & ActionTarget.Catching) {
    const e = attacker.catching ?? victim.catching;
    if (e) ret.push(e);
  }
  return ret;
}

function apply_buff(
  action: IAction_Buff,
  attacker: Entity,
  victim: Entity
) {
  const { data } = action;
  if (!data) return;
  const { target = ActionTarget.Attacker, hitflag, duration = 0, buff = '' } = data;
  for (const t of pick_action_targets(target, attacker, victim)) {
    const src = t === attacker ? victim : attacker;
    if (typeof hitflag == 'number') {
      if (!(hitflag & t.data.type)) continue;
      const ally_flag = src.is_ally(t) ? HitFlag.Ally : HitFlag.Enemy;
      if (!(hitflag & ally_flag)) continue;
    }
    grant_buff(buff, src, t, duration);
  }
}
