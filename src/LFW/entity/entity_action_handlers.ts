import type { IActionHandler } from "../base/IActionHandler";
import { ActionTarget, type TActionTarget } from "../defines/actions/ActionTarget";
import { ActionType as AT } from "../defines/actions/ActionType";
import type { IAction_BrokenDefend } from "../defines/actions/IAction_BrokenDefend";
import type { IAction_Defend } from "../defines/actions/IAction_Defend";
import type { IAction_NextFrame } from "../defines/actions/IAction_NextFrame";
import type { TAction } from "../defines/actions/TAction";
import type { INextFrame } from "../defines/INextFrame";
import { Ditto } from "../ditto/Instance";
import {
  apply_buff,
  apply_fusion,
  apply_transform,
  apply_turn_team,
  apply_value_steal,
  resolve_action_facing,
} from "./action_effect_helper";
import { pick_action_targets } from "./action_target_helper";
import type { Entity } from "./Entity";
import { turn_face } from "./face_helper";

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
    const { target = ActionTarget.Attacker, x, y, z, facing = 0, facing_source } = a.data;
    const dir = resolve_action_facing(facing, facing_source, entity, entity.catching);
    if (!dir) return;
    const vx = x == null ? null : x * dir;
    const vz = z == null ? null : z * dir;
    for (const e of pick_action_targets(target, entity, entity.catching)) {
      e.set_velocity(vx, y, vz);
    }
  },
  [AT.SET_FACING]: (a, entity) => {
    const { target = ActionTarget.Attacker, facing = 0, facing_source } = a.data;
    if (!facing) return;
    const dir = resolve_action_facing(facing, facing_source, entity, entity.catching);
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
  [AT.BROKEN_DEFEND]: (a, entity) => apply_next_frame(a, entity),
  [AT.DEFEND]: (a, entity) => apply_next_frame(a, entity),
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
  [AT.TURN_TEAM]: (a, entity) => apply_turn_team(a, entity, entity.catching),
  [AT.TRANSFORM]: (a, entity) => apply_transform(a, entity, entity.catching),
  [AT.FUSION]: (a, entity) => apply_fusion(a, entity, entity.catching),
  [AT.BROADCAST]: (a, entity) => {
    entity.lfw.broadcast(a.data.msg);
  },
  [AT.VALUE_STEAL]: (a, entity) => apply_value_steal(a, entity, entity.catching, 0, 0),
  [AT.BUFF]: (a, entity) => apply_buff(a, entity, entity.catching),
  [AT.ERROR]: (a) => Ditto.alert(a.data.msg),
  [AT.NONE]: () => void 0,
  [AT.SPAWN]: (a, entity) => {
    const targets = pick_action_targets(a.data.target, entity, entity.catching);
    for (const t of targets) t.apply_opoints(a.data.opints);
  },
  [AT.DROP]: (a, entity) => {
    const { target = ActionTarget.Attacker } = a.data ?? {};
    for (const t of pick_action_targets(target, entity, entity.catching))
      t.drop_holding();
  }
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
