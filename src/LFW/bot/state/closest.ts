import type { Entity } from "../../entity";
import { round, abs } from '../../utils/math/base';


export function closest(me: Entity, ...list: (Entity | undefined)[]): Entity | undefined {
  let ret: Entity | undefined;
  let distance = 0;
  const len = list.length;
  for (let i = 0; i < len; i++) {
    const it = list[i];
    if (!it) continue;
    const d = round(
      abs(me.x - it.x) +
      abs(me.z - it.z)
    );
    if (!ret || d < distance) {
      ret = it;
      distance = d;
    }
  }
  return ret;
}
