import type { IControllerSnapshot } from "../controller/IControllerSnapshot";
import type { IOpointInfo } from "../defines";
import type { ITerrainInfo } from "../defines/ITerrainInfo";
import type { IDrinkInfoSnapshot } from "./IDrinkInfoSnapshot";

export interface IEntityAuxSnapshot {
  ctrl: IControllerSnapshot;
  state: number | string | null;
  drink: IDrinkInfoSnapshot | null;
  vrests: [number, number][];
  opoints: [IOpointInfo, number][];
  collision_ids: number[];
  collided_ids: number[];
  cpoint_dirty: 0 | 1;
  terrain: ITerrainInfo | null;
}
