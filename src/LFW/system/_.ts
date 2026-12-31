import { Factory } from "../Factory";
import { SystemBase } from "./SystemBase";
import { WeaponRainSystem } from "./WeaponRainSystem";
let _registed = false;
export const regist_systems = () => {
  if (_registed) return;
  _registed = true;
  [
    SystemBase,
    WeaponRainSystem
  ].map(v => Factory.register_system(v));
}