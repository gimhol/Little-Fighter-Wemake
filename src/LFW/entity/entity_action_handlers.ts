import type { IActionHandler } from "../base/IActionHandler";
import { grant_buff } from "../buff/grant_buff";
import { is_survival_rank_mode, type TFace } from "../defines";
import { ActionTarget, type TActionTarget } from "../defines/actions/ActionTarget";
import { ActionType as AT } from "../defines/actions/ActionType";
import type { IAction_BrokenDefend } from "../defines/actions/IAction_BrokenDefend";
import type { IAction_Buff } from "../defines/actions/IAction_Buff";
import type { IAction_Defend } from "../defines/actions/IAction_Defend";
import type { IAction_NextFrame } from "../defines/actions/IAction_NextFrame";
import type { TSetVelocityFacing } from "../defines/actions/IAction_SetVelocity";
import type { TAction } from "../defines/actions/TAction";
import { HitFlag } from "../defines/HitFlag";
import type { INextFrame } from "../defines/INextFrame";
import { Ditto } from "../ditto/Instance";
import { pick_action_targets } from "./action_target_helper";
import type { Entity } from "./Entity";
import { set_team } from "./entity_helper";
import { turn_face } from "./face_helper";
import { is_boss } from "./type_check";

export const entity_action_handlers: IActionHandler<Entity> = {
  [AT.SOUND]: (a, entity) => {
    for (const e of pick_action_targets(a.data.target ?? ActionTarget.Attacker, entity, entity.catching))
      e.play_sound(a.data.path, a.data.pos);
  },
  [AT.NEXT_FRAME]: (a, entity) => apply_next_frame(a, entity),
  [AT.SET_PROP]: (a, entity) => {
    const { name, value, target = ActionTarget.Attacker } = a.data ?? {};
    if (!name) return;
    for (const e of pick_action_targets(target, entity, entity.catching))
      (e as any)[name] = value;
  },
  [AT.SET_VELOCITY]: (a, entity) => {
    const { target = ActionTarget.Attacker, x, y, z, facing = 0 } = a.data;
    const dir = resolve_facing(facing, entity);
    if (!dir) return;
    const vx = x == null ? null : x * dir;
    const vz = z == null ? null : z * dir;
    for (const e of pick_action_targets(target, entity, entity.catching)) {
      e.set_velocity(vx, y, vz);
    }
  },
  [AT.SET_FACING]: (a, entity) => {
    const { target = ActionTarget.Attacker, facing = 0 } = a.data;
    if (!facing) return;
    const dir = resolve_facing(facing, entity);
    if (!dir) return;
    for (const e of pick_action_targets(target, entity, entity.catching)) {
      e.facing = dir;
    }
  },
  [AT.PARALLEL]: (a, entity) => {
    const { actions } = a.data;
    if (!actions?.length) return;
    for (const child of actions) {
      run_entity_action(child, entity);
    }
  },
  [AT.BROKEN_DEFEND]: () => 0,
  [AT.DEFEND]: () => 0,
  [AT.REBOUND_VX]: (a, entity) => {
    const { target = ActionTarget.Attacker } = a.data ?? {};
    for (const e of pick_action_targets(target, entity, entity.catching))
      e.set_velocity(-e.vx);
  },
  [AT.TURN_FACE]: (a, entity) => {
    const { target = ActionTarget.Attacker } = a.data ?? {};
    for (const e of pick_action_targets(target, entity, entity.catching))
      e.facing = turn_face(e.facing);
  },
  [AT.TURN_TEAM]: (a, entity) => {
    const { target = ActionTarget.Attacker, team } = a.data ?? {};
    for (const e of pick_action_targets(target, entity, entity.catching))
      set_team(e, team ? team : entity.team);
  },
  [AT.TRANSFORM_TO_CATCHING]: (a, entity) => {
    const { target = ActionTarget.Attacker } = a.data ?? {};
    let handled = false;
    for (const e of pick_action_targets(target, entity, entity.catching)) {
      const caught = e.catching;
      if (!caught) continue;
      if (is_survival_rank_mode(e.lfw.game_mode) && is_boss(caught)) continue;
      e.transfrom_to_next(caught.data);
      e.drop_catching();
      caught.catcher = null;
      caught.enter_frame(caught.get_caught_end_frame());
      handled = true;
    }
    return handled;
  },
  [AT.FUSION]: () => 0,
  [AT.BROADCAST]: (a, entity) => {
    entity.lfw.broadcast(a.data.msg);
  },
  [AT.VALUE_STEAL]: () => 0,
  [AT.BUFF]: (a, entity) => apply_buff(a, entity),
  [AT.ERROR]: (a) => Ditto.alert(a.data.msg),
  [AT.NONE]: () => void 0
};

export function run_entity_action(action: TAction, entity: Entity): unknown {
  if (action.tester && action.tester.run(entity) === false) return;
  const handler = entity_action_handlers[action.type] as
    ((action: TAction, entity: Entity) => unknown) | undefined;
  return handler?.(action, entity);
}

export function run_entity_actions(actions: TAction[] | undefined, entity: Entity): boolean {
  if (!actions?.length) return false;
  let handled = false;
  for (const action of actions) {
    if (run_entity_action(action, entity)) handled = true;
  }
  return handled;
}

function resolve_facing(
  facing: TSetVelocityFacing,
  entity: Entity,
): TFace | undefined {
  if (facing === 1) return entity.facing as TFace;
  if (facing === -1) return -entity.facing as TFace;
  if (facing === 2) return entity.catching?.facing as TFace | undefined;
  if (facing === -2) {
    const f = entity.catching?.facing;
    return f == null ? undefined : -f as TFace;
  }
  return 1;
}

function apply_next_frame(
  action: IAction_NextFrame | IAction_Defend | IAction_BrokenDefend,
  entity: Entity
) {
  const items = Array.isArray(action.data) ? action.data : [action.data];
  const groups = new Map<TActionTarget, INextFrame[]>();
  for (const item of items) {
    const target = item.target ?? ActionTarget.Attacker;
    const frames = groups.get(target);
    if (frames) frames.push(item);
    else groups.set(target, [item]);
  }
  let handled = false;
  for (const [target, frames] of groups) {
    for (const e of pick_action_targets(target, entity, entity.catching)) {
      e.enter_frame(frames.length === 1 ? frames[0] : frames);
      handled = true;
    }
  }
  return handled;
}

function apply_buff(
  action: IAction_Buff,
  entity: Entity
) {
  const { data } = action;
  if (!data) return;
  const victim = entity.catching;
  const { target = ActionTarget.Attacker, hitflag, duration = 0, buff = '' } = data;
  for (const t of pick_action_targets(target, entity, victim)) {
    const src = t === entity ? victim : entity;
    if (!src) continue;
    if (typeof hitflag == 'number') {
      if (!(hitflag & t.data.type)) continue;
      const ally_flag = src.is_ally(t) ? HitFlag.Ally : HitFlag.Enemy;
      if (!(hitflag & ally_flag)) continue;
    }
    grant_buff(buff, src, t, duration);
  }
}
