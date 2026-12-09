import type { IFSMSnapshot } from "../base/IFSMSnapshot";
import type { ITimesSnapshot } from "../utils/ITimesSnapshot";
import type { IControllerDoubleClicksSnapshot } from "./IControllerDoubleClicksSnapshot";

export type TControllerKind = 'invalid' | 'local' | 'ball' | 'bot';

export interface IBallControllerSnapshot {
  chasing: string | null;
  chase_point: [number, number, number] | null;
  frame: string;
  gave_up: boolean;
  dir_x: number;
  dir_y: number;
  dir_z: number;
  leave_dir: number;
}

export interface IBotControllerSnapshot {
  fsm: IFSMSnapshot<string | number>;
  behavior: string;
  goingto: [number, number, number] | null;
  following: string | null;
  watching: string | null;
  en_out_of_range: boolean;
  idle_min_x: number;
  idle_max_x: number;
  idle_min_z: number;
  idle_max_z: number;
  dummy: string;
  stuck_time: number;
  stuck_side: number;
  climb_cd: number;
  jump_hold: number;
  unreachable: string | null;
  unreachable_until: number;
  last_x: number;
  last_z: number;
  bot_id: string | null;
  chasings: string[];
  avoidings: string[];
  defends: string[];
  pickups: string[];
}

export interface IControllerSnapshot {
  kind: TControllerKind;
  player_id: string;
  disabled: boolean;
  time: ITimesSnapshot;
  key_list: string;
  readable_key_list: string;
  keys: number[][];
  double_clicks: IControllerDoubleClicksSnapshot;
  seq_keys: { idx: number; hit: number }[];
  queue: [number, string, number][];
  ball?: IBallControllerSnapshot;
  bot?: IBotControllerSnapshot;
}
