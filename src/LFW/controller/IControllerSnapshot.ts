import type { IFSMSnapshot } from "../base/IFSMSnapshot";
import type { ITimesSnapshot } from "../utils/ITimesSnapshot";
import type { IDoubleClickGroupSnapshot } from "./IDoubleClickGroupSnapshot";

export enum ControllerKind {
  Invalid = 0,
  Local = 1,
  Ball = 2,
  Bot = 3,
}
export type TControllerKind = ControllerKind;

export interface IBallControllerSnapshot {
  chasing: number;
  chase_x: number;
  chase_y: number;
  chase_z: number;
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
  goingto_x: number;
  goingto_y: number;
  goingto_z: number;
  following: number;
  watching: number;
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
  unreachable: number;
  unreachable_until: number;
  last_x: number;
  last_z: number;
  bot_id: string | null;
  chasings: number[];
  avoidings: number[];
  defends: number[];
  pickups: number[];
}

export interface IControllerSnapshot {
  kind: TControllerKind;
  player_id: string;
  disabled: boolean;
  time: ITimesSnapshot;
  key_list: string;
  readable_key_list: string;
  keys: number[][];
  double_clicks: IDoubleClickGroupSnapshot;
  seq_keys: { idx: number; hit: number }[];
  queue: [number, string, number][];
  ball?: IBallControllerSnapshot;
  bot?: IBotControllerSnapshot;
}
