import { Ditto } from "../ditto/Instance";
import type { Collision } from "./Collision";

export function handle_itr_catch(c: Collision) {
  const { itr, attacker, victim } = c;
  if (attacker.catching) return;
  if (victim.catcher) return;

  attacker.set_catch_time(attacker.catch_time_max);
  attacker.catching = victim;
  attacker.cpoint_dirty = 1;
  if (itr.catchingact) attacker.enter_frame(itr.catchingact);
  else Ditto.warn(`[handle_itr_catch] catchingact got ${itr.catchingact}`);

  victim.catcher = c.attacker;
  victim.resting = 0;
  victim.fall_value = victim.fall_value_max;
  victim.defend_value = victim.defend_value_max;
  if (itr.caughtact) victim.enter_frame(itr.caughtact);
  else Ditto.warn(`[handle_itr_catch] caughtact got ${itr.caughtact}`);
}
