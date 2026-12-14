import type { IControllerSnapshot } from "../controller/IControllerSnapshot";
import type { ICpoint, IOpointInfo } from "../defines";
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
  prev_cpoint_a: ICpoint | null;
  terrain: ITerrainInfo | null;
}
