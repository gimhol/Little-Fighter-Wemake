import { Ditto } from "../ditto/Instance";
import type { IActionHandler } from "../base/IActionHandler";
import type { Collision } from "../collision/Collision";
import { ActionTarget, type TActionTarget } from "../defines/actions/ActionTarget";
import { ActionType as AT } from "../defines/actions/ActionType";
import type { IAction_BrokenDefend } from "../defines/actions/IAction_BrokenDefend";
import type { IAction_Defend } from "../defines/actions/IAction_Defend";
import type { IAction_NextFrame } from "../defines/actions/IAction_NextFrame";
import type { TAction } from "../defines/actions/TAction";
import type { INextFrame } from "../defines/INextFrame";
import {
  apply_buff,
  apply_fusion,
  apply_transform,
  apply_turn_team,
  apply_value_steal,
  resolve_action_facing,
} from "./action_effect_helper";
import { pick_action_targets } from "./action_target_helper";
import { turn_face } from "./face_helper";

export const collision_action_handlers: IActionHandler<Collision> = {
  [AT.SOUND]: (a, c) => {
    for (const e of pick_action_targets(a.data.target ?? ActionTarget.Attacker, c.attacker, c.victim))
      e.play_sound(a.data.path, a.data.pos);
  },
  [AT.NEXT_FRAME]: (a, c) => apply_next_frame(a, c),
  [AT.SET_PROP]: (a, c) => {
    const { name, value, target = ActionTarget.Attacker } = a.data ?? {};
    if (!name) return;
    for (const e of pick_action_targets(target, c.attacker, c.victim))
      (e as any)[name] = value;
  },
  [AT.SET_VELOCITY]: (a, { attacker, victim }) => {
    const { target = ActionTarget.Attacker, x, y, z, facing = 0, facing_source } = a.data;
    const dir = resolve_action_facing(facing, facing_source, attacker, victim);
    if (!dir) return;
    const vx = x == null ? null : x * dir;
    const vz = z == null ? null : z * dir;
    for (const e of pick_action_targets(target, attacker, victim)) {
      e.set_velocity(vx, y, vz);
    }
  },
  [AT.SET_FACING]: (a, { attacker, victim }) => {
    const { target = ActionTarget.Attacker, facing = 0, facing_source } = a.data;
    if (!facing) return;
    const dir = resolve_action_facing(facing, facing_source, attacker, victim);
    if (!dir) return;
    for (const e of pick_action_targets(target, attacker, victim)) {
      e.facing = dir;
    }
  },
  [AT.PARALLEL]: (a, c) => {
    const { actions } = a.data;
    if (!actions?.length) return;
    for (const child of actions) {
      if (child.tester && child.tester.run(c) === false) continue;
      if (child.type === AT.DEFEND || child.type === AT.BROKEN_DEFEND) continue;
      const handler = collision_action_handlers[child.type] as
        ((action: TAction, collision: Collision) => unknown) | undefined;
      handler?.(child, c);
    }
  },
  [AT.BROKEN_DEFEND]: (a, c) => apply_next_frame(a, c),
  [AT.DEFEND]: (a, c) => apply_next_frame(a, c),
  [AT.REBOUND_VX]: (a, { attacker, victim }) => {
    const { target = ActionTarget.Attacker } = a.data ?? {};
    for (const e of pick_action_targets(target, attacker, victim))
      e.set_velocity(-e.vx);
  },
  [AT.TURN_FACE]: (a, { attacker, victim }) => {
    const { target = ActionTarget.Attacker } = a.data ?? {};
    for (const e of pick_action_targets(target, attacker, victim))
      e.facing = turn_face(e.facing);
  },
  [AT.TURN_TEAM]: (a, { attacker, victim }) =>
    apply_turn_team(a, attacker, victim),
  [AT.TRANSFORM]: (a, { attacker, victim }) =>
    apply_transform(a, attacker, victim),
  [AT.FUSION]: (a, { attacker, victim }) =>
    apply_fusion(a, attacker, victim),
  [AT.BROADCAST]: (a, { lfw }) => {
    lfw.broadcast(a.data.msg);
  },
  [AT.VALUE_STEAL]: (a, c) =>
    apply_value_steal(a, c.attacker, c.victim, c.injury, c.real_injury),
  [AT.BUFF]: (a, c) => apply_buff(a, c.attacker, c.victim),
  [AT.ERROR]: (a) => Ditto.alert(a.data.msg),
  [AT.NONE]: () => void 0,
  [AT.SPAWN]: (a, c) => {
    const targets = pick_action_targets(a.data.target, c.attacker, c.victim);
    for (const t of targets) t.apply_opoints(a.data.opints);
  },
  [AT.DROP]: (a, c) => {
    const { target = ActionTarget.Attacker } = a.data ?? {};
    for (const t of pick_action_targets(target, c.attacker, c.victim))
      t.drop_holding();
  }
};

function apply_next_frame(
  action: IAction_NextFrame | IAction_Defend | IAction_BrokenDefend,
  { attacker, victim }: Collision
) {
  const items = Array.isArray(action.data) ? action.data : [action.data];
  const groups = new Map<TActionTarget, INextFrame[]>();
  for (const item of items) {
    const target = item.target ?? ActionTarget.Attacker;
    const frames = groups.get(target);
    if (frames) frames.push(item);
    else groups.set(target, [item]);
  }
  for (const [target, frames] of groups) {
    for (const e of pick_action_targets(target, attacker, victim))
      e.enter_frame(frames.length === 1 ? frames[0] : frames);
  }
}
