import { EG } from "../defines/EntityGroup";
import type { Entity } from "./Entity";

export function as_key_role(entity: Entity, v: unknown): void {
  entity.name_visible = v ? 1 : 0;
  entity.wakeup_invuln = v ? 1 : 0;
  entity.dead_gone = v ? 0 : 1;
}
export function auto_key_role(entity: Entity): void {
  const v = entity.data.base.group?.some(v => {
    return v == EG.Regular || v == EG.Boss
  });
  as_key_role(entity, v == true);
}