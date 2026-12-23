import { TeamInfoMap } from "../defines";
import { UNSET_NUMBER } from "../defines/defines";
import { EG } from "../defines/EntityGroup";
import type { IBounding } from "../defines/IBounding";
import { cross_bounding } from "../utils/cross_bounding";
import { max, round } from "../utils/math/base";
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
export interface IRangeGetter {
  range(l: number, r: number): number;
}

const _ret_spark_point: [number, number, number] = [0, 0, 0]
export function spark_point(r0: IBounding, r1: IBounding, mt: IRangeGetter): readonly [number, number, number] {
  const cross: IBounding = cross_bounding(r0, r1);
  const {
    left: l,
    right: r,
    top: t,
    bottom: b,
    near: n,
    far: f,
  } = cross
  _ret_spark_point[0] = mt.range(l, r);
  _ret_spark_point[1] = round(2 + (b + t) / 2);
  _ret_spark_point[2] = round(max(f, n) + 3);
  return _ret_spark_point;
}

export function set_team(e: Entity, team: number): void {
  e.team = team;
  e.outline_color = TeamInfoMap[team]?.outline_color ?? UNSET_NUMBER
}