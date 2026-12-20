import { ActionTarget, type TActionTarget } from "../defines/actions/ActionTarget";
import type { Entity } from "./Entity";

export function pick_action_targets(
  target: TActionTarget = ActionTarget.Attacker,
  attacker?: Entity | null,
  victim?: Entity | null
): Entity[] {
  const ret: Entity[] = [];
  const add = (e: Entity | null | undefined) => {
    if (e && !ret.includes(e)) ret.push(e);
  };
  if (target & ActionTarget.Attacker) add(attacker);
  if (target & ActionTarget.Victim) add(victim);
  if (target & ActionTarget.Holder) add(attacker?.bearer ?? victim?.bearer);
  if (target & ActionTarget.Catcher) add(victim?.catcher ?? attacker?.catcher);
  if (target & ActionTarget.Holding) add(attacker?.holding ?? victim?.holding);
  if (target & ActionTarget.Catching) add(attacker?.catching ?? victim?.catching);
  if (target & ActionTarget.SourceEmitter) add(attacker?.src_emitter != null ? attacker.world.find_entity(attacker.src_emitter) : undefined);
  if (target & ActionTarget.Emitter) add(attacker?.emitter != null ? attacker.world.find_entity(attacker.emitter) : undefined);
  return ret;
}
