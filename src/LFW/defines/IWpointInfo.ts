import { fields, flt, int, str, todo } from "../fields";
import type { IQubePair } from "./IQubePair";
import { AllWpointKinds, wpoint_kind_desc, wpoint_kind_name, WpointKind } from "./WpointKind";

export interface IWpointInfo {
  kind: number | WpointKind;
  x: number;
  y: number;
  z: number;
  weaponact: string;
  attacking?: string;
  dvx?: number;
  dvy?: number;
  dvz?: number;
  __indicator_info?: IQubePair;
}

export function wpoint_info_new(): IWpointInfo {
  return {
    kind: WpointKind.None,
    x: 0,
    y: 0,
    z: 0,
    weaponact: "",
  };
}

export const wpoint_info_fields = fields<IWpointInfo>({
  kind: int("类型", {
    options: AllWpointKinds.map(v => ({
      value: v,
      label: wpoint_kind_name(v),
      desc: wpoint_kind_desc(v),
    })),
  }),
  x: int("X"),
  y: int("Y"),
  z: int("Z"),
  weaponact: str("武器动作"),
  attacking: str("攻击动作"),
  dvx: flt("初速度X"),
  dvy: flt("初速度Y"),
  dvz: flt("初速度Z"),
  __indicator_info: todo,
})
