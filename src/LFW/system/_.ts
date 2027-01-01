import { Factory } from "../Factory";
import { LittleFunnyAutoGameSystem } from "./LittleFunnyAutoGameSystem";
import { WeaponRainSystem } from "./WeaponRainSystem";
let _registed = false;
export const regist_systems = () => {
  if (_registed) return;
  _registed = true;
  [
    LittleFunnyAutoGameSystem,
    WeaponRainSystem
  ].map(v => Factory.register_system(v));
}
