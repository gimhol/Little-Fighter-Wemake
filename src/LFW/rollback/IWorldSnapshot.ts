import type { IBuffSnapshot } from "../buff/IBuffSnapshot";
import type { GameMode, IWorldDataset } from "../defines";
import type { IDialogInfo } from "../defines/IDialogInfo";
import type { IEntityAuxSnapshot } from "../entity/IEntityAuxSnapshot";
import type { ISummarySnapshot } from "../entity/Summary";
import type { ISummaryMgrSnapshot } from "../entity/SummaryMgr";
import type { IFSMSnapshot } from "../base/IFSMSnapshot";
import type { IRandomingSnapshot, TRandomingPoolKind } from "../helper/Randoming";
import type { ITimesSnapshot } from "../utils/ITimesSnapshot";
import type { IMersenneTwisterInfo } from "../utils/math/MersenneTwister";

export interface IEntityRecordSnapshot {
  nums: number[];
  strs: string[];
  aux: IEntityAuxSnapshot;
}

export interface IBuffRecordSnapshot {
  kind: string | number;
  id: string;
  snapshot: IBuffSnapshot;
}

export interface ICameraSnapshot {
  bg_id: string;
  px: number;
  py: number;
  dx: number;
  dy: number;
  vx: number;
  vy: number;
  locked: [number, number] | null;
  dested: [number, number] | null;
  content_left: number | null;
  content_right: number | null;
}

export interface IItemSnapshot {
  phase_idx: number;
  object_idx: number;
  times: number | null;
  data_id: string | null;
  released: boolean;
  end_delay: ITimesSnapshot;
  objects: number[];
  randomings: IRandomingSnapshot[];
}

export interface IStageSnapshot {
  id: string;
  phase_idx: number;
  phase_time: number;
  dialog_time: number;
  dialog_index: number;
  dialogs: IDialogInfo[];
  is_stage_finish: boolean;
  is_chapter_finish: boolean;
  fsm: IFSMSnapshot<string | number>;
  team: number;
  player_l: number;
  player_r: number;
  cam_l: number;
  cam_r: number;
  enemy_l: number;
  enemy_r: number;
  drink_l: number;
  drink_r: number;
  items: IItemSnapshot[];
}

export interface IWorldSnapshot {
  frame: number;
  lifetime: number;
  game_time: ITimesSnapshot;
  dataset: IWorldDataset;
  paused: 0 | 1 | 2;
  fn_locked: 0 | 1;
  game_mode?: GameMode;
  next_id: number;
  next_team: number;
  rng: IMersenneTwisterInfo;
  entities: IEntityRecordSnapshot[];
  ghosts: IEntityRecordSnapshot[];
  buffs: IBuffRecordSnapshot[];
  alive_players_count: number;
  alive_players_count_by_team: [number, number][];
  team_situations: [number, unknown][];
  alive_teams: number[];
  ground_weapon_counts: [number, number][];
  summary: ISummaryMgrSnapshot;
  camera: ICameraSnapshot;
  stage: IStageSnapshot;
  player_fighters: [string, number][];
  cmds: string[];
  sim_uis: [string, unknown][];
  randomings: [TRandomingPoolKind, string, IRandomingSnapshot][];
  safe: boolean;
}
