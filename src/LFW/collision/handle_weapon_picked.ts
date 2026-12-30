import { is_bot_ctrl } from "../entity/type_check";
import type { Collision } from "./Collision";

export function handle_weapon_picked(collision: Collision): void {
  const { victim, attacker } = collision;
  if (is_bot_ctrl(attacker.ctrl)) {
    const { weapons, hp_drinks, mp_drinks } = attacker.ctrl;
    const wants_pick =
      victim === weapons.get() ||
      victim === hp_drinks.get() ||
      victim === mp_drinks.get();
    if (!wants_pick) return;
  }
  attacker.pick(victim)
}
