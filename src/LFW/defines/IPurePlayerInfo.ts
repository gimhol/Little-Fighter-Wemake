import type { CtrlDevice } from "./CtrlDevice";
import type { GK } from "./GameKey";
import { todo, fields, int, str } from "../fields";

export interface IPurePlayerInfo {
  id: string;
  name: string;
  keys: Record<GK, string>;
  second_keys: Record<GK, string>;
  version: number;
  ctrl: CtrlDevice;
}

export const pure_player_info_fields = fields<IPurePlayerInfo>({
  id: str('ID'),
  name: str('名称'),
  keys: todo('按键映射'),
  second_keys: todo('第二按键映射'),
  version: int('版本'),
  ctrl: todo('控制器'),
});
