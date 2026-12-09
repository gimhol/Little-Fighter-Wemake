import type { ICollisionSnapshot } from "../collision/ICollisionSnapshot";
import type { IControllerSnapshot } from "../controller/IControllerSnapshot";
import type { ICpoint, IOpointInfo } from "../defines";
import type { ITerrainInfo } from "../defines/ITerrainInfo";
import type { IDrinkInfoSnapshot } from "./IDrinkInfoSnapshot";

export interface IEntityAuxSnapshot {
  ctrl: IControllerSnapshot;
  state: number | string | null;
  drink: IDrinkInfoSnapshot | null;
  vrests: ICollisionSnapshot[];
  opoints: [IOpointInfo, number][];
  lastest_collided: ICollisionSnapshot | null;
  collision_list: ICollisionSnapshot[];
  collided_list: ICollisionSnapshot[];
  prev_cpoint_a: ICpoint | null;
  terrain: ITerrainInfo | null;
}
