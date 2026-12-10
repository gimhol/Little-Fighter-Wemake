
import type { IArmorInfo, IDeadJoin, IVector3Like } from "../defines";
import type { ITimesSnapshot } from "../utils/ITimesSnapshot";
import type { IDrinkInfoSnapshot } from "./IDrinkInfoSnapshot";

export interface IEntitySnapshot {
  id: number;
  wait: number;
  variant: number;
  transforms: string[] | null,
  transform_index: number,
  lifetime: number,
  spawn_time: number,
  outline_color: string,
  outline_alpha: number,
  outline_width: number,
  outline_enabled: number | null,
  mix_color: string;
  mix_strength: number;
  greyscale: number;
  prev_x: number;
  prev_y: number;
  prev_z: number;
  x: number;
  y: number;
  z: number;
  prev_vx: number;
  prev_vy: number;
  prev_vz: number;
  vx: number;
  vy: number;
  vz: number;
  copies: number[],
  vrests: [number, string][],
  blockers: [number, string][]
  superpunchs: [number, string][]
  emitters: number[],
  data: string,
  reserve: number,
  mounted: number,
  ghosted: number,
  landing_frame: string | undefined,
  hp_r_tick: ITimesSnapshot,
  mp_r_tick: ITimesSnapshot,
  drink: IDrinkInfoSnapshot | null,
  fuse_bys: number[] | undefined,
  dismiss_time: number | null,
  dismiss_data: string | undefined;
  stat_bar_type: number | null;
  resting: number;
  resting_max: number | null;
  resting_tick: ITimesSnapshot;
  toughness: number;
  toughness_max: number;
  toughness_r_tick: ITimesSnapshot;
  toughness_r_value: number;
  toughness_resting: number;
  toughness_resting_max: number;
  fall_value: number;
  fall_value_max: number | null;
  fall_r_tick: ITimesSnapshot;
  fall_r_value: number;
  defend_value: number;
  defend_value_max: number | null;
  defend_r_tick: ITimesSnapshot;
  defend_r_value: number;
  defend_ratio: number | null;
  fallinjury: number;
  throwinjury: number;
  facing: -1 | 1;
  frame: string;
  prev_frame: string;
  catching: number | undefined;
  catcher: number | undefined;
  aabb_x1: number;
  aabb_x2: number;
  aabb_z1: number;
  aabb_z2: number;
  name: string | null;
  team: number;
  mp: number;
  mp_max: number | null;
  hp: number;
  hp_r: number;
  hp_max: number | null;
  bearer: number | null;
  holding: number | null;
  arest: number;
  motionless: number;
  shaking: number;
  bounced: boolean;
  lying_a_count: number;
  lying_d_count: number;
  lying_c_count: number;
  drop_hurted: boolean;
  catch_time: number;
  catch_time_max: number | null;
  invisible_duration: number;
  invulnerable_duration: number;
  blinking_duration: number;
  after_blink: string | null;
  key_role: boolean | null;
  name_visible: boolean | null;
  wakeup_invuln: boolean | null;
  dead_gone: boolean | null;
  dead_join: IDeadJoin | null;
  ctrl_visible: boolean | null;
  ground_y: number;
  prev_ground_y: number;
  is_on_ground: boolean;
  armor: IArmorInfo | null;
  jumping: { x: number, y: number, z: number, t: number }
}
