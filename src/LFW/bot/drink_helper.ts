import { StateEnum } from "../defines";
import type { Entity } from "../entity/Entity";

export function can_drink_entity(me: Entity): boolean {
  const drink = me.holding?.drink;
  if (!drink) return false;
  return (!drink.hp_h_empty && me.hp < me.hp_max)
    || (!drink.hp_r_empty && me.hp_r < me.hp_max)
    || (!drink.mp_h_empty && me.mp < me.mp_max);
}

export function is_drink_full_for(me: Entity): boolean {
  const drink = me.holding?.drink;
  if (!drink) return false;
  const has_hp = !drink.hp_h_empty || (drink.hp_h_value ?? 0) > 0;
  const has_hp_r = !drink.hp_r_empty || (drink.hp_r_value ?? 0) > 0;
  const has_mp = !drink.mp_h_empty || (drink.mp_h_value ?? 0) > 0;
  return (!has_hp || me.hp >= me.hp_max)
    && (!has_hp_r || me.hp_r >= me.hp_max)
    && (!has_mp || me.mp >= me.mp_max);
}

export function should_drop_drink_for(me: Entity): boolean {
  const drink = me.holding?.drink;
  if (!drink) return false;
  const has_hp = !drink.hp_h_empty || (drink.hp_h_value ?? 0) > 0;
  if (has_hp && me.hp >= me.hp_max) return true;
  return !can_drink_entity(me) && is_drink_full_for(me);
}

export function can_drop_key_for(me: Entity): boolean {
  switch (me.state) {
    case StateEnum.Standing:
    case StateEnum.Walking:
    case StateEnum.Running:
    case StateEnum.Jump:
    case StateEnum.Dash:
    case StateEnum.Rowing:
      return true;
    default:
      return false;
  }
}
