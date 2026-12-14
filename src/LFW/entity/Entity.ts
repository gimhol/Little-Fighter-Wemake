import { Factory, type TCtrlFactory } from "../Factory";
import type { LFW } from "../LFW";
import type { World } from "../World";
import { Callbacks } from "../base";
import type { Buff } from "../buff/Buff";
import type { BaseController } from "../controller/BaseController";
import { InvalidController } from "../controller/InvalidController";
import { acquire_ctrl_by_kind } from "../controller/create_ctrl_from_snapshot";
import type { TControllerKind } from "../controller/IControllerSnapshot";
import {
  Defines,
  EMPTY_FRAME_INFO,
  EntityEnum,
  FacingFlag,
  FrameId,
  GK,
  GONE_FRAME_INFO,
  HitFlag,
  type IArmorInfo,
  type IBdyInfo,
  type IEntityData,
  type IFrameInfo, type IItrInfo, type INextFrame, type INextFrameResult, type IOpointInfo,
  is_independent, is_survival_rank_mode, ItrKind, type IVector3,
  type IVector3Like,
  type IVelocityInfo,
  OpointKind, OpointMultiEnum, OpointSpreading,
  SE,
  SpeedCtrl, SpeedMode,
  StateEnum, type TEntityEnum, type TFace, type TNextFrame,
  UNSET_NUMBER,
  WpointKind
} from "../defines";
import type { ITerrainInfo } from "../defines/ITerrainInfo";
import type { IWorldDataset } from "../defines/IWorldDataset";
import { Ditto } from "../ditto";
import type { States } from "../state";
import { ENTITY_STATES } from "../state/ENTITY_STATES";
import type { State_Base } from "../state/State_Base";
import { TerrainWorld } from "../terrain/TerrainWorld";
import { abs, clamp, clamp_add, eqlt, find, is_num, max, min, pow, round_float as rf, round } from "../utils";
import { Times } from "../utils/Times";
import { is_f_num, is_positive, is_str } from "../utils/type_check";
import { DrinkInfo } from "./DrinkInfo";
import { EnterFrameResult } from "./EnterFrameResult";
import type { ByteReader } from "../utils/ByteReader";
import type { ByteWriter } from "../utils/ByteWriter";
import { AFTER_BLINK_GONE, AFTER_BLINK_NONE, AFTER_BLINK_RESPAWN, FRAME_EMPTY, FRAME_GONE, FRAME_NONE, from_str_str_map, NSlot, read_str_str_map, SSlot } from "./EntitySnapshot";
import type { IEntityAuxSnapshot } from "./IEntityAuxSnapshot";
import type { IEntityCallbacks } from "./IEntityCallbacks";
import { summary_mgr } from "./SummaryMgr";
import { calc_v } from "./calc_v";
import { as_key_role, auto_key_role } from "./entity_helper";
import { turn_face } from "./face_helper";
import { is_ball_ctrl, is_boss, is_fighter, is_human_ctrl } from "./type_check";
export interface IEntityRenderer {
  render(dt: number, dfactor: number): void;
}
/* TODO: Entity过于厚重了 -Gim */
export class Entity {
  static readonly TAG: string = 'Entity';
  static readonly MotionlessWaitTicks: number = 16;
  static readonly AirCtrlAccelRatio: number = 0.05;
  lfw: LFW;
  world: World;
  id: number = 0;
  wait: number = 0;
  variant: number = 0;
  transforms: [IEntityData, IEntityData] | null = null;
  transform_index: number = 0
  protected _lifetime: number = 0;
  protected _spawn_time: number = 0;

  protected _render_effect_time: number = 0;
  protected _outline_color: string = '';
  protected _outline_alpha: number = 0.8;
  protected _outline_width: number = 1;
  protected _outline_enabled: number = UNSET_NUMBER;
  protected _mix_color: string = '';
  protected _mix_strength: number = 0;
  protected _greyscale: number = 0;

  prev_x: number = UNSET_NUMBER;
  prev_y: number = UNSET_NUMBER;
  prev_z: number = UNSET_NUMBER;
  x: number = 0;
  y: number = 0;
  z: number = 0;
  prev_vx: number = UNSET_NUMBER;
  prev_vy: number = UNSET_NUMBER;
  prev_vz: number = UNSET_NUMBER;
  vx: number = 0;
  vy: number = 0;
  vz: number = 0;
  land_vx: number = 0;
  land_vy: number = 0;
  land_vz: number = 0;

  /**
   * 影分身
   */
  protected readonly copies: number[] = [];
  protected readonly vrests = new Map<number, number>();
  /* TODO: 我是否需要一个“物理引擎”来实现这个效果？ */
  readonly blockers = new Set<number>();
  readonly superpunchs = new Set<number>();
  readonly callbacks = new Callbacks<IEntityCallbacks>()
  readonly emitters: number[] = [];

  protected _data: IEntityData;
  protected _origin_data_id: string = '';
  protected _reserve: number = 0;
  protected _mounted: number = 0;
  protected _ghosted: number = 0;
  protected _landing_frame: string = '';
  protected readonly _hp_r_tick: Times = new Times();
  protected readonly _mp_r_tick: Times = new Times();
  public drink: DrinkInfo | null = null;
  public fuse_bys: Entity[] = [];
  public dismiss_time: number = UNSET_NUMBER;
  public dismiss_data: IEntityData | null = null;

  public stat_bar: number = 0;
  protected _resting: number = 0;
  protected _resting_max: number = UNSET_NUMBER;
  protected readonly _resting_tick: Times = new Times();
  protected _toughness: number = 0;
  protected _toughness_max: number = 0;
  protected readonly _toughness_r_tick: Times = new Times();
  protected _toughness_r_value: number = 0;
  protected _toughness_resting: number = 0;
  protected _toughness_resting_max: number = 0;
  protected _fall_value: number = 0;
  protected _fall_value_max: number = UNSET_NUMBER;
  protected readonly _fall_r_tick: Times = new Times();
  protected _fall_r_value: number = 0;
  protected _defend_value: number = 0;
  protected _defend_value_max: number = UNSET_NUMBER
  protected readonly _defend_r_tick: Times = new Times();
  protected _defend_r_value: number = 0;
  protected _defend_ratio: number = UNSET_NUMBER;
  public fallinjury: number = 0;
  public throwinjury: number = 0;
  /** TODO: 感觉可以考虑用scale来表达这个，这样还可以搞其他事情。 -Gim */
  public facing: TFace = 1;
  public frame: Readonly<IFrameInfo> = EMPTY_FRAME_INFO;
  public prev_frame: Readonly<IFrameInfo> = EMPTY_FRAME_INFO;
  public catching: Entity | null = null;
  public catcher: Entity | null = null;
  protected _states: States;
  protected readonly _next_frame_by_id: INextFrame = { id: '' };
  aabb_min_x: number = 0;
  aabb_max_x: number = 0;
  aabb_min_z: number = 0;
  aabb_max_z: number = 0;
  /** 在world中运算，左侧可见长度，用于判断出界 */
  l_len: number = 0;
  /** 在world中运算，右侧可见长度，用于判断出界 */
  r_len: number = 0;
  /**
   * 实体名称
   *
   * @protected
   * @type {string|null}
   */
  protected _name: string | null = null;

  /**
   * 所属队伍
   *
   * @protected
   * @type {string}
   */
  protected _team: number = 0;
  protected _mp: number = 0;
  protected _mp_max: number = 0;
  protected _hp: number = 0;
  protected _hp_r: number = 0;
  protected _hp_max: number = 0;
  public bearer: Entity | null = null;
  public holding: Entity | null = null;
  protected _arest: number = 0;
  public motionless: number = 0;
  public shaking: number = 0;
  protected _motionless_ticks: number = 0;

  /**
   * 燃烧/坠落状态中，本次是否已弹跳过（防止重复弹跳）
   */
  public bounced: number = 0;
  public lying_a_count: number = 0;
  public lying_d_count: number = 0;
  public lying_c_count: number = 0;
  public drop_hurted: number = 0;
  public dropping: number = 0;

  /**
   * 抓人剩余值
   *
   * 当抓住一个被击晕的人时，此值充满。
   */
  protected _catch_time: number = 0;
  protected _catch_time_max: number = UNSET_NUMBER;

  /**
   * 隐身计数，每帧-1
   *
   * @protected
   * @type {number}
   */
  protected _invisible: number = 0;

  /**
   * 无敌时间计数，每帧-1
   *
   * @protected
   * @type {number}
   */
  protected _invulnerable: number = 0;

  /**
   * 闪烁计数，每帧-1
   *
   * @protected
   * @type {number}
   */
  protected _blinking: number = 0;

  /**
   * 闪烁完毕后下一动作
   *
   * @protected
   * @type {string}
   */
  protected _after_blink: string = '';

  protected _state!: State_Base | null;
  public name_visible: number = 0;
  /** 是否有起身无敌 */
  public wakeup_invuln: number = 0;
  /** 死亡后是否消失 */
  public dead_gone: number = 0;
  public dead_join: number = 0;
  public dead_join_hp: number = UNSET_NUMBER;
  public dead_join_team: number = UNSET_NUMBER;
  public dead_join_reserve: number = UNSET_NUMBER;
  public ctrl_visible: number = 0;
  protected _ctrl!: BaseController;
  armor!: Readonly<IArmorInfo> | null;
  protected _opoints: [Readonly<IOpointInfo>, number][] = [];
  cpoint_dirty: 0 | 1 = 0;

  get foot_x() { return this.frame.centerx }
  get foot_y() { return this.frame.centery }

  /**
   * 当前tick碰撞信息
   *
   * - 会在update后置空
   *
   * @type {Collision[]}
   * @memberof Entity
   */
  readonly collision_ids: number[] = [];

  /**
   * 当前tick被碰撞信息
   *
   * - 会在update后置空
   *
   * @type {Collision[]}
   * @memberof Entity
   */
  readonly collided_ids: number[] = [];

  public ground_y: number = 0;
  public prev_ground_y: number = 0;
  /** 是否在地面上 */
  is_on_ground: number = 0;

  readonly buffs = new Map<string, Buff>()
  readonly marks = new Map<string, string>();
  renderer: IEntityRenderer | undefined;
  get is_puppet(): boolean { return this.world.is_puppet(this) }
  jumping = { x: 0, y: 0, z: 0, t: 0 }
  terrain: ITerrainInfo;
  protected _atom_time: number;
  protected _from_wait_block: number = 0;


  get lifetime() {
    return this._lifetime
  }
  get render_effect_time() {
    return this._render_effect_time
  }
  get outline_color(): string {
    return this._outline_color || Defines.TeamInfoMap[this.team]?.outline_color || ''
  };
  set outline_color(v: string) { this._outline_color = v; this._render_effect_time++; }
  get outline_alpha(): number { return this._outline_alpha; }
  set outline_alpha(v: number) { this._outline_alpha = v; this._render_effect_time++; }
  get outline_width(): number { return this._outline_width; }
  set outline_width(v: number) { this._outline_width = v; this._render_effect_time++; }
  get outline_enabled(): number { return this._outline_enabled !== UNSET_NUMBER ? this._outline_enabled : this.world.settings.outline_enabled; }
  set outline_enabled(v: number) { this._outline_enabled = v; this._render_effect_time++; }
  get mix_color(): string { return this._mix_color; }
  set mix_color(v: string) { this._mix_color = v; this._render_effect_time++; }
  get mix_strength(): number { return this._mix_strength; }
  set mix_strength(v: number) { this._mix_strength = v; this._render_effect_time++; }
  get greyscale(): number { return this._greyscale; }
  set greyscale(v: number) { this._greyscale = v; this._render_effect_time++; }
  get data(): IEntityData { return this._data };
  get origin_data_id(): string { return this._origin_data_id || this._data.id };
  get group() { return this._data.base.group };
  get mounted() { return this._mounted }
  get ghosted() { return this._ghosted }
  get reserve(): number { return this._reserve; }
  set reserve(v: number) {
    v = rf(v);
    const o = this._reserve;
    if (o === v) return;
    this._reserve = v;
    this.callbacks.call("on_reserve_changed", this, v, o);
  }

  get type(): TEntityEnum { return this._data.type; }
  get itr(): IItrInfo[] | undefined { return this.frame.itr; }
  get bdy(): IBdyInfo[] | undefined { return this.frame.bdy; }
  get toughness_resting_max(): number { return this._toughness_resting_max; }
  set toughness_resting_max(v: number) { this._toughness_resting_max = rf(v); }
  get resting_max(): number { return this._resting_max !== UNSET_NUMBER ? this._resting_max : this.world.dataset.resting_max; }
  set resting_max(v: number) { this._resting_max = rf(v); }
  get resting() { return this._resting; }
  set resting(v: number) { this._resting = rf(v); }
  get fall_value(): number { return this._fall_value; }
  set fall_value(v: number) {
    const o = this._fall_value;
    if (o === v) return;
    this._fall_value = rf(v);
    if (v < o) {
      this.resting = this.resting_max;
      this.toughness_resting = this.toughness_resting_max;
    }
  }

  get toughness(): number { return this._toughness; }
  set toughness(v: number) {
    v = rf(v);
    if (v < 0) v = 0;
    const o = this._toughness;
    if (o === v) return;
    this._toughness = v;
    if (v < o) this.toughness_resting = this.toughness_resting_max;
  }

  get toughness_max(): number { return this._toughness_max; }
  set toughness_max(v: number) { this._toughness_max = rf(v); }
  get toughness_resting() { return this._toughness_resting; }
  set toughness_resting(v: number) {
    v = rf(v);
    const o = this._toughness_resting;
    if (o === v) return;
    this._toughness_resting = v;
  }
  get catch_time_max(): number { return this._catch_time_max !== UNSET_NUMBER ? this._catch_time_max : this.world.dataset.catch_time_max; }
  set catch_time_max(v: number) { this._catch_time_max = rf(v); }
  get fall_value_max(): number { return this._fall_value_max !== UNSET_NUMBER ? this._fall_value_max : this.world.dataset.fall_value_max; }
  set fall_value_max(v: number) { this._fall_value_max = rf(v); }
  get defend_value(): number { return this._defend_value; }
  set defend_value(v: number) {
    const o = this._defend_value;
    if (o === v) return;
    this._defend_value = rf(v);
    if (v < o) {
      this.resting = this.resting_max;
      this.toughness_resting = this.toughness_resting_max;
    }
  }
  get defend_value_max(): number { return this._defend_value_max !== UNSET_NUMBER ? this._defend_value_max : this.world.dataset.defend_value_max }
  set defend_value_max(v: number) { this._defend_value_max = rf(v); }
  get defend_ratio(): number { return this._defend_ratio !== UNSET_NUMBER ? this._defend_ratio : this.world.dataset.defend_ratio; }
  set defend_ratio(v: number) { this._defend_ratio = rf(v); }

  get name(): string {
    if (this._name !== null)
      return this._name;
    const { ctrl } = this;
    if (is_human_ctrl(ctrl))
      return ctrl.player.name;
    return this.data.base.name ?? ''
  }

  set name(v: string | null) {
    if (v === this.name) return;
    const o = this._name;
    this._name = v;
    this.callbacks.call("on_name_changed", this, v || '', o);
  }

  get mp(): number {
    return this._mp;
  }
  set mp(v: number) {
    const o = this._mp;
    v = max(0, v)
    v = rf(v)
    if (o === v) return;
    this._mp = v
    if (v < o) summary_mgr.get_entity(this.id).mp_usage += o - v;
    if (v < o && !is_independent(this.team)) summary_mgr.get_team(this.team).mp_usage += o - v;
    this.callbacks.call("on_mp_changed", this, v, o);
    if (o > 0 && v <= 0) {
      const nf = this.frame.on_exhaustion ?? this._data.on_exhaustion;
      if (nf) this.enter_frame(nf);
    }
  }

  get hp_r(): number {
    return this._hp_r;
  }
  set hp_r(v: number) {
    this._hp_r = rf(max(0, v))
  }

  get hp(): number {
    return this._hp;
  }
  set hp(v: number) {
    const o = this._hp;
    v = max(0, v)
    v = rf(v)
    if (o === v) return;
    this._hp = v;
    if (v < o) summary_mgr.get_entity(this.id).hp_lost += o - v;
    if (v < o && !is_independent(this.team)) summary_mgr.get_team(this.team).hp_lost += o - v;

    this.callbacks.call("on_hp_changed", this, v, o);
    if (o > 0 && v <= 0) {
      this.callbacks.call("on_dead", this);
      this._state?.on_dead?.(this);
      /* TODO: 要想办法尽量摆脱 State 判定，保持数据行为透明 - Gim*/
      if (
        this.state !== StateEnum.Gone &&
        this.frame.id !== FrameId.Gone &&
        this._data.base.brokens?.length
      ) {
        this.apply_opoints(this._data.base.brokens);
        this.play_sound(this._data.base.dead_sounds);
      }
      const nf = this.frame.on_dead ?? this._data.on_dead;
      if (nf) this.enter_frame(nf);
    }

    if (v > this._hp_r) {
      this.hp_r = v
    } else if (v <= 0) {
      this.hp_r = 0;
    }
  }
  get mp_max(): number {
    return this._mp_max ?? this.world.dataset.mp_max;
  }
  set mp_max(v: number) {
    this._mp_max = rf(max(0, v))
  }

  get hp_max(): number {
    return this._hp_max ?? this.world.dataset.hp_max;
  }
  set hp_max(v: number) {
    this._hp_max = rf(max(0, v))
  }

  /**
   * 所属队伍
   *
   * @type {string}
   * @memberof Entity
   */
  get team(): number {
    return this._team;
  }

  /**
   * 所属队伍
   *
   * @type {string}
   * @memberof Entity
   */
  set team(v) {
    if (v == this._team) return;
    const o = this._team;
    this._team = v;
    this.variant = this._team >= 1 && this._team <= 8 ? this._team : 0
    this.callbacks.call("on_team_changed", this, v, o);
    ++this._render_effect_time;
  }

  get src_emitter(): number | undefined { return this.emitters[0] }
  get emitter(): number | undefined { return this.emitters[this.emitters.length - 1] }

  /**
   * 闪烁计数
   *
   * @readonly
   * @type {number}
   */
  get blinking() {
    return this._blinking;
  }
  set blinking(v: number) {
    this._blinking = rf(max(0, v));
  }

  /**
   * 隐身计数
   *
   * @readonly
   * @type {number}
   */
  get invisible() {
    return this._invisible;
  }
  set invisible(v: number) {
    this._invisible = rf(max(0, v));
  }

  /**
   * 无敌计数
   *
   * @readonly
   * @type {number}
   */
  get invulnerable() {
    return this._invulnerable;
  }
  set invulnerable(v: number) {
    this._invulnerable = rf(max(0, v));
  }

  get bot_ignore(): number | undefined {
    return this.frame.bot_ignore ?? this.data.base.bot_ignore;
  }

  get ctrl(): BaseController {
    return this._ctrl;
  }
  set ctrl(v: BaseController | undefined) {
    if (!v) return;
    if (this._ctrl === v) return;
    const prev = this._ctrl
    this._ctrl = v;
    this.callbacks.call('on_ctrl_changed', v, prev, this)
    if (prev) this.lfw.factory.release_ctrl(prev);
  }

  get spawn_time() { return this._spawn_time }
  get gravity(): number {
    const g1 = this._state?.get_gravity?.(this);
    const g2 = this.ctrl.is_end(GK.Defend) ?
      this.dataset('gravity') :
      this.dataset('gravity_d')
    return g1 ?? g2
  }
  get itr_motionless(): number {
    if (this.type === EntityEnum.Ball)
      return this.dataset('ball_itr_motionless')
    return this.dataset('itr_motionless')
  }
  get arest(): number {
    return this._arest;
  }
  set arest(v: number) {
    if (v == this._arest) return;
    this._arest = rf(v);
  }
  get weight(): number {
    return this.data.base.weight ?? 1;
  }
  get base_type(): number {
    return this.data.base.type ?? 0
  }

  get state() { return this.frame.state }
  constructor(world: World, data: IEntityData, states: States = ENTITY_STATES, make_ctrl?: TCtrlFactory) {
    this.world = world;
    this.lfw = world.lfw;
    this._data = data;
    this._states = states;
    this._atom_time = world.dataset.atom_time;
    this.terrain = TerrainWorld.horizon;
    this.reset(data, states, make_ctrl)
  }
  reset(data: IEntityData, states: States = ENTITY_STATES, make_ctrl?: TCtrlFactory) {
    this.marks.clear();
    for (const buf of this.buffs.values()) buf.del_victim(this)
    this.buffs.clear();
    const { world, lfw } = this;
    this.is_on_ground = 0;
    this.terrain = TerrainWorld.horizon;
    this._data = data;
    this._origin_data_id = data.id;
    this.id = lfw.new_id;
    this.wait = 0;
    this._motionless_ticks = 0;
    this._lifetime = 0;
    this.fallinjury = 0;
    this.ground_y = 0;
    this.variant = 0;
    this.transforms = null;
    this.transform_index = 0;
    this._reserve = 0
    this._mounted = 0;
    this._ghosted = 0;
    this.prev_x = UNSET_NUMBER
    this.prev_y = UNSET_NUMBER
    this.prev_z = UNSET_NUMBER
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.fuse_bys.length = 0;
    this.dismiss_time = UNSET_NUMBER;
    this.dismiss_data = null;
    this.copies.length = 0
    this.stat_bar = 0;
    this._toughness_resting_max = Defines.DEFAULT_TOUGHNESS_RESTING_MAX;
    this._resting_max = data.base.resting_max ?? UNSET_NUMBER;
    this._resting = 0;
    this._toughness = 0;
    this._toughness_max = 0;
    this._toughness_resting = 0;
    this._fall_value_max = data.base.fall_value_max ?? UNSET_NUMBER;
    this._defend_value_max = data.base.defend_value_max ?? UNSET_NUMBER;
    this._defend_ratio = data.base.defend_ratio ?? UNSET_NUMBER;
    this._catch_time_max = data.base.catch_time_max ?? UNSET_NUMBER;
    this.throwinjury = 0;
    this.facing = 1;
    this.frame = EMPTY_FRAME_INFO;
    this.prev_frame = EMPTY_FRAME_INFO;
    this.set_catching(null)
    this.catcher = null
    this.wakeup_invuln = 0;
    this.name_visible = 0;
    this._outline_alpha = 0.8;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.prev_vx = 0;
    this.prev_vy = 0;
    this.prev_vz = 0;
    this.callbacks.clear();
    this._name = null
    this._team = world.lfw.new_team;
    this._landing_frame = '';
    this.bearer = null;
    this.holding = null;
    this.emitters.length = 0;
    this._arest = 0;
    this.clear_v_rests()
    this.motionless = 0;
    this.shaking = 0;
    this.bounced = 0;
    this.lying_a_count = 0;
    this.lying_d_count = 0;
    this.lying_c_count = 0;
    this.drop_hurted = 0;
    this.dropping = 0;
    this._states = states;
    this._hp_r_tick.max = this.dataset('hp_r_ticks')
    this._hp_r_tick.value = 0;

    this._mp_r_tick.max = this.dataset('mp_r_ticks')
    this._mp_r_tick.value = 0;

    this._fall_r_tick.max = this.dataset('fall_r_ticks')
    this._fall_r_tick.value = 0;

    this._defend_r_tick.max = this.dataset('defend_r_ticks');
    this._defend_r_tick.value = 0;

    this._toughness_r_value = this.dataset('toughness_r_value');
    this._defend_r_value = this.dataset('defend_r_value');
    this._fall_r_value = this.dataset('fall_r_value');

    this._hp_max = this.dataset('hp_max');
    this._mp_max = this.dataset('mp_max');
    this._defend_ratio = data.base.defend_ratio ?? UNSET_NUMBER
    this.jumping.x = 0
    this.jumping.y = 0
    this.jumping.z = 0
    this.jumping.t = 0
    const next_ctrl = make_ctrl?.(this);
    if (next_ctrl) {
      if (this._ctrl) this.lfw.factory.release_ctrl(this._ctrl);
      this._ctrl = next_ctrl;
    } else if (this._ctrl instanceof InvalidController) {
      this._ctrl.reset("", this);
    } else {
      if (this._ctrl) this.lfw.factory.release_ctrl(this._ctrl);
      this._ctrl = this.lfw.factory.acquire_ctrl(InvalidController, "", this);
    }
    this.reset_armor();

    this.fall_value = this.fall_value_max;
    this.defend_value = this.defend_value_max;
    this._hp = this._hp_r = this.hp_max;
    this._mp = this.mp_max;
    this.set_catch_time(this.catch_time_max)
    this._invisible = 0;
    this._invulnerable = 0;
    this._blinking = 0;
    this._after_blink = '';
    this._state = null;
    this.dead_gone = 0;
    this.dead_join = 0;
    this.dead_join_hp = UNSET_NUMBER;
    this.dead_join_team = UNSET_NUMBER;
    this.dead_join_reserve = UNSET_NUMBER;
    this.ctrl_visible = 0;
    this.drink = data.base.drink ? new DrinkInfo(data.base.drink) : null
    this._opoints.length = 0;
    this.cpoint_dirty = 0;
    this.clear_collision_lists();
    this._outline_color = '';
    this._outline_alpha = 0.8;
    this._outline_width = 1;
    this._outline_enabled = UNSET_NUMBER;
    this._mix_color = '';
    this._mix_strength = 0;
    this._greyscale = 0;
    this._render_effect_time = 0;
    auto_key_role(this);
  }
  reset_armor() {
    const { armor } = this._data.base
    this.armor = armor || null;
    this.toughness = this.toughness_max = armor?.toughness ?? 0;
    this.toughness_resting = 0;
    this.toughness_resting_max = armor?.toughness_resting ?? 0;
    this._toughness_r_value = armor?.toughness_r_value ?? this.dataset('toughness_r_value')
    this._toughness_r_tick.max = armor?.toughness_r_tick ?? this.dataset('toughness_r_tick');
    this._toughness_r_tick.value = 0;
  }
  reset_hp(hp_max: number, hp_r: number = hp_max, hp: number = hp_r): void {
    this.hp_max = hp_max;
    this.hp_r = hp_r;
    this.hp = hp;
  }
  reset_mp(mp_max: number, mp: number = mp_max): void {
    this.mp_max = mp_max;
    this.mp = mp;
  }
  set_catching(v: Entity | null): this {
    if (this.catching === v) return this;
    this.catching = v;
    if (!v) this.cpoint_dirty = 0;
    return this;
  }
  add_catch_time(value: number): this {
    if (!value) return this;
    return this.set_catch_time(this._catch_time + value);
  }
  set_catch_time(value: number): this {
    const v = rf(value)
    if (this._catch_time == v) return this;
    this._catch_time = clamp(v, 0, this.catch_time_max);
    return this;
  }
  find_auto_frame(): IFrameInfo {
    return (
      this._state?.get_auto_frame?.(this) ?? this._data.frames["0"] ?? this.frame
    );
  }

  set_state(state_code: number): void {
    const v = this._states.get(state_code) || this._states.fallback(this._data.type, state_code);
    if (this._state === v) return;
    this._state?.leave?.(this);
    this._state = v || null;
    this._state?.enter?.(this);
  }

  set_frame(v: IFrameInfo) {
    this._motionless_ticks = 0;
    if (v.id === GONE_FRAME_INFO.id) {
      this._opoints.length = 0
    } else if (this._opoints.length) {
      const opoints = this._opoints;
      const len = opoints.length;
      let slow = 0;
      for (let fast = 0; fast < len; ++fast) {
        const { interval_mode, interval_id } = opoints[fast]![0];
        if (interval_mode !== 1) continue;
        const exists = !!find(v.opoint, o => o.interval_id === interval_id);
        if (!exists) continue;
        opoints[slow++] = opoints[fast]!;
      }
      opoints.length = slow;
    }
    if (this.catching && v.cpoint && this.frame.cpoint !== v.cpoint)
      this.cpoint_dirty = 1;
    this.prev_frame = this.frame;
    this._landing_frame = '';
    this.frame = v;
    if (!v.itr?.length) this.arest = 0
    const prev_state_code = this.prev_frame.state;
    const next_state_code = this.state;
    if (prev_state_code !== next_state_code) {
      this.set_state(next_state_code)
    }
    if (v.invisible) this.invisible = v.invisible;
    if (v.blinking) this.blinking = v.blinking;
    if (v.invulnerable) this._invulnerable = v.invulnerable
    if (v.opoint) this.apply_opoints(v.opoint);
    if (!v.cpoint) {
      this.set_catching(null);
      this.catcher = null;
    }
    if (v.broadcasts?.length)
      for (const m of v.broadcasts)
        this.lfw.broadcast(m)
    this.holding?.follow_bearer();
    this.catching?.follow_catcher();
  }

  apply_opoints(opoints: IOpointInfo[]): void {
    for (const opoint of opoints) {
      const { interval = 0, interval_id, interval_mode } = opoint;
      const interval_info = this._opoints.find(
        (v) => v[0].interval_id === interval_id,
      );
      if (interval_info && interval_mode === 1) {
        if (interval_info[1] !== opoint.interval) continue;
      } else if (interval > 0) {
        if (!this.lfw.datas.opoint_num(opoint)) this.lfw.datas.register_opoint(opoint);
        this._opoints.push([opoint, 0]);
      }
      let enemies: ReadonlyArray<Entity> = [];
      let allies: ReadonlyArray<Entity> = [];
      let multi_type: OpointMultiEnum | undefined = void 0;
      let count = 0;
      const multi = opoint.multi ?? 1;
      if (is_num(multi)) {
        count = multi;
      } else if (multi) {
        const { type, min = 0, max = 355, skip_zero } = multi;
        switch ((multi_type = type)) {
          case OpointMultiEnum.AccordingEnemies:
            enemies = this.world.list_entities(`ef_${this.team}`, (o) => is_fighter(o) && this.team != o.team && o.hp > 0);
            if (skip_zero && !enemies.length) break;
            count = clamp(enemies.length, min, max);
            break;
          case OpointMultiEnum.AccordingAllies:
            allies = this.world.list_entities(`af_${this.team}`, (o) => {
              if (!is_fighter(o)) return false;
              if (this.team != o.team) return false;
              if (o.hp <= 0) return false;
              if (o == this) return false;
              if (o.id == this.src_emitter) return false;
              return true
            });
            if (skip_zero && !allies.length) break;
            count = clamp(allies.length, min, max);
            break;
          case OpointMultiEnum.Emitter: {
            const { emitter } = this;
            if (!emitter) break;
            const e = this.world.find_entity(emitter);
            if (!e) break;
            allies = [e];
            count = 1;
            break;
          }
        }
      }
      let facing = this.facing;
      for (let i = 0; i < count; ++i) {
        const v = Ditto.vec3(0, 0, 0);
        switch (opoint.spreading) {
          case void 0:
          case OpointSpreading.Normal:
            v.z = (i - (count - 1) / 2) * 2.5;
            break;
          case OpointSpreading.Spreading:
            v.x = opoint.__gen_spread_x?.get(this) ?? v.x;
            v.y = opoint.__gen_spread_y?.get(this) ?? v.y;
            v.z = opoint.__gen_spread_z?.get(this) ?? v.z;
            facing = v.x < 0 ? -1 : v.x > 0 ? 1 : facing;
            break;
        }
        const e = this.spawn(opoint, v, facing);
        if (!e) return;
        switch (opoint.spreading) {
          case OpointSpreading.FloatRange: {
            let x = e.vx, y = e.vy, z = e.vz;
            x = opoint.__gen_spread_x?.get(this) ?? x;
            y = opoint.__gen_spread_y?.get(this) ?? y;
            z = opoint.__gen_spread_z?.get(this) ?? z;
            e.set_velocity(x, y, z);
            break;
          }
        }
        switch (multi_type) {
          case OpointMultiEnum.AccordingEnemies:
            if (is_ball_ctrl(e.ctrl))
              e.ctrl.chasing = enemies[i % enemies.length];
            break;
          case OpointMultiEnum.AccordingAllies:
            if (is_ball_ctrl(e.ctrl))
              e.ctrl.chasing = allies[i % allies.length];
            break;
          case OpointMultiEnum.Emitter:
            if (is_ball_ctrl(e.ctrl))
              e.ctrl.chasing = allies[0];
            break;
        }
        const x = opoint.inherit_speed_x ? e.vx + this.vx * opoint.inherit_speed_x : null;
        const y = opoint.inherit_speed_y ? e.vy + this.vy * opoint.inherit_speed_y : null;
        const z = opoint.inherit_speed_z ? e.vz + this.vz * opoint.inherit_speed_z : null;
        e.set_velocity(x, y, z);
      }
    }
  }

  spawn(
    opoint: IOpointInfo,
    offset_velocity: IVector3 = Ditto.vec3(0, 0, 0),
    facing: TFace = this.facing,
  ): Entity | undefined {
    if (opoint.unimportant && this.world.entities.length + this.world.ghosts.length > 355) return void 0;
    this.lfw.mt.mark = "se_1";
    const oid = this.lfw.mt.pick(opoint.oid);
    if (!oid) {
      Ditto.warn(`[Entity::spawn] failed, oid: ${oid}, opoint: `, opoint);
      // eslint-disable-next-line no-debugger
      debugger;
      return;
    }
    const data = this.lfw.datas.find(oid);
    if (!data) {
      Ditto.warn(`[Entity::spawn] failed, oid: ${oid}, data: ${data}, opoint: `, opoint);
      // eslint-disable-next-line no-debugger
      debugger;
      return;
    }
    /*
       unimportant 的多为烟雾、冰屑、拖尾这类纯表现实体：它们的帧里没有 chase，
       也不吃任何输入，没必要给它们再挂一个 BallController。
       保留 reset 时的 InvalidController 即可，省掉一次 ctrl 的取出/归还。
    */
    const entity = opoint.unimportant
      ? this.lfw.factory.create_entity(this.world, data)
      : this.lfw.factory.create_entity_with_bot("", this.world, data);
    if (!entity) {
      Ditto.warn(`[Entity::spawn] failed, oid: ${oid}, data: `, data, `,opoint: `, opoint);
      // eslint-disable-next-line no-debugger
      debugger;
      return;
    }
    if (opoint.unimportant) entity.ctrl.disabled = true;
    entity
      .on_spawn(this, opoint, offset_velocity, facing)
      .attach(opoint.ghost);
    if (entity.data.id === this.data.id && !this.copies.includes(entity.id)) this.copies.push(entity.id);
    as_key_role(entity, false);
    for (const uid of this.vrests.values()) entity.add_v_rest(this.world.collision_store.copy(uid));

    return entity;
  }

  on_spawn(
    emitter: Entity,
    opoint: IOpointInfo,
    offset_velocity: IVector3 = Ditto.vec3(0, 0, 0),
    facing: TFace,
  ): this {
    const emitter_frame = emitter.frame;
    /* TODO: 要想办法尽量摆脱 State 判定，保持数据行为透明 - Gim*/
    if (emitter.state === StateEnum.Ball_Rebounding) {
      const lastest = emitter.collided_ids[emitter.collided_ids.length - 1];
      const attacker = emitter.world.collision_store.get(lastest)?.attacker ?? emitter;
      this.emitters[0] = attacker.id;
      this.emitters.length = 1;
      this.team = attacker.team;
      this.facing = emitter.facing;
    } else {
      this.emitters.push(...emitter.emitters, emitter.id);
      this.team = emitter.team;
      this.facing = emitter.facing;
    }
    const { pos_type } = opoint;
    const { x: ax, y: ay, z: az } = emitter;
    const opoint_y = (opoint.__gen_y ? opoint.__gen_y.get(emitter) : opoint.y) ?? 0;
    const opoint_x = (opoint.__gen_x ? opoint.__gen_x.get(emitter) : opoint.x) ?? 0;
    const opoint_z = (opoint.__gen_z ? opoint.__gen_z.get(emitter) : opoint.z) ?? 2;

    let x = ax;
    let y = ay;
    let z = az + opoint_z;
    if (pos_type === 1) {
      x = round(x + emitter.facing * opoint_x);
      y = round(y - opoint_y);
    } else {
      x = round(x - emitter.facing * (emitter_frame.centerx - opoint_x));
      y = round(y + emitter_frame.centery - opoint_y);
    }
    const { terrain } = this.world;
    const dx = ax - x;
    const dy = ay - y + (emitter.foot_y * 0.5);
    const dz = az - z;
    const r = terrain.push_out(x, y, z, dx, dy, dz)
    x = r.x;
    y = r.y;
    z = r.z;

    this.set_position(x, y, z);
    this.prev_x = x;
    this.prev_y = y;
    this.prev_z = z;

    const result = this.get_next_frame(opoint.action);
    const which = result?.which;
    const nf_facing = which?.__gen_facing ? which.__gen_facing.get(emitter) : which?.facing;
    facing = nf_facing ? this.handle_facing_flag(nf_facing) : emitter.facing;

    if (result) this.enter_frame(result.which);
    else this.enter_frame(Defines.NEXT_FRAME_AUTO);

    const { speedz: speedz_field } = opoint;
    const spawn_state = result?.frame?.state;
    const o_speedz =
      speedz_field ??
      (spawn_state === StateEnum.Ball_Flying ||
        spawn_state === StateEnum.Ball_3006 ||
        spawn_state === StateEnum.Weapon_Throwing ||
        spawn_state === StateEnum.HeavyWeapon_InTheSky
        ? Defines.DEFAULT_OPOINT_SPEED_Z
        : 0);
    let o_dvx = (opoint.__gen_dvx ? opoint.__gen_dvx.get(emitter) : opoint.dvx) ?? 0
    let o_dvy = (opoint.__gen_dvy ? opoint.__gen_dvy.get(emitter) : opoint.dvy) ?? 0
    const o_dvz = (opoint.__gen_dvz ? opoint.__gen_dvz.get(emitter) : opoint.dvz) ?? 0

    const { weight } = this;
    o_dvy = o_dvy / weight;
    const ud = is_fighter(emitter) ? emitter.ctrl.UD : 0;

    const {
      max_hp = this.hp_max, hp = max_hp, hp_r = hp,
      max_mp = this.mp_max, mp = max_mp
    } = opoint;
    this.reset_hp(max_hp, hp_r, hp)
    this.reset_mp(max_mp, mp)
    const { dvy = 0, dvz = 0, dvx = 0 } = this;
    const {
      vxm,
      vym,
      vzm,
      acc_x = 0,
      acc_y = 0,
      acc_z = 0,
    } = this.frame;

    /* TODO: 要想办法尽量摆脱 State 判定，保持数据行为透明 - Gim*/
    const z_disabled =
      spawn_state === StateEnum.Normal ||
      spawn_state === StateEnum.Burning;

    const { x: ovx, y: ovy, z: ovz } = offset_velocity;
    if (o_dvx > 0) o_dvx = o_dvx / weight - abs(ovz / 2);
    else o_dvx = o_dvx / weight + abs(ovz / 2);
    let vx = ovx + o_dvx * facing;
    let vy = ovy + o_dvy + dvy;
    let vz = z_disabled ? 0 : ovz + o_dvz + o_speedz * ud;
    if (vxm === SpeedMode.Fixed) vx = dvx;
    if (vym === SpeedMode.Fixed) vy = dvy;
    if (vzm === SpeedMode.Fixed) vz = dvz;
    if (vxm == SpeedMode.Extra && acc_x) vx += acc_x;
    if (vym == SpeedMode.Extra && acc_y) vy += acc_y;
    if (vzm == SpeedMode.Extra && acc_z) vz += acc_z;

    this.prev_vx = this.vx = rf(vx);
    this.prev_vy = this.vy = rf(vy);
    this.prev_vz = this.vz = rf(vz);
    switch (opoint.kind) {
      case OpointKind.Pick:
        emitter.drop_holding();
        this.bearer = emitter;
        this.bearer.holding = this;
        break;
    }
    this.motionless = opoint.motionless ?? 2;
    return this;
  }

  attach(ghost?: unknown): this {
    if (this._mounted) return this;
    this._spawn_time = this.world.game_time;
    this._mounted = 1;
    // 参数优先；未指定时使用数据里的 ghosted（残影数据）
    this._ghosted = (ghost ?? this._data.base.ghosted) ? 1 : 0;
    if (this._ghosted) this.motionless = this.shaking = 0;
    this.world.add_entities(this);

    this.set_state(this.frame.state)

    this.set_position(this.x, this.y, this.z)
    if (this.y > this.ground_y) this.leave_ground();
    else this.is_on_ground = 1;
    if (this.frame.id == FrameId.None)
      this.enter_frame(Defines.NEXT_FRAME_AUTO);

    return this;
  }

  /**
   * 实体响应地面速度衰减（x轴方向与z轴方向的速度）的衰减
   *
   * 速度衰减逻辑如下，
   * - ```v *= 当前衰减系数*世界摩擦系数```
   * - ```v -= 世界摩擦力（使v向0的方向变化，直至归0）```
   *
   * 以下情况不响应:
   * - 实体处于地面以上(不含地面，即：position.y > ground_y）
   * - 角色处于shaking中（即实体被某物击中, see IItrInfo.shaking）
   * - 角色处于motionless中，（即实体击中某物时, see IItrInfo.motionless）
   *
   * @see {IItrInfo.shaking} 目标停顿值
   * @see {IItrInfo.motionless} 自身停顿值
   * @see {World.friction_factor} 世界摩擦系数
   * @see {World.friction} 世界摩擦力
   *
   * @param {number} [factor=1] 当前衰减系数
   */
  handle_ground_velocity_decay(factor: number = 1): void {
    if (
      this.y > this.ground_y ||
      this.shaking ||
      this.motionless
    )
      return;
    const landing = this._landing_frame === this.frame.id;
    factor *=
      landing
        ? this.dataset("land_friction_factor")
        : this.dataset("friction_factor");
    const fx = landing
      ? this.dataset("land_friction_x")
      : this.dataset("friction_x");
    const fz = landing
      ? this.dataset("land_friction_z")
      : this.dataset("friction_z");
    this.handle_velocity_decay(fx, fz, factor);
  }

  handle_velocity_decay(accx: number, accz: number = accx, factor: number = 1): void {
    let x = this.vx, z = this.vz;
    const { atom_time } = this.world.dataset;
    x = rf(x * pow(factor, atom_time));
    z = rf(z * pow(factor, atom_time));
    accx = rf(accx * atom_time);
    accz = rf(accz * atom_time);
    const { ctrl_x, ctrl_z } = this.frame;
    let { dvx = 0, dvz = 0 } = this;
    const { UD, LR } = this.ctrl;
    if (ctrl_x && !LR) dvx = 0;
    if (ctrl_z && !UD) dvz = 0;
    if (x > dvx) {
      x -= accx;
      if (x < dvx) x = dvx;
    } else if (x < -dvx) {
      x += accx;
      if (x > -dvx) x = -dvx;
    }
    if (z > dvz) {
      z -= accz;
      if (z < dvz) z = dvz;
    } else if (z < -dvz) {
      z += accz;
      if (z > -dvz) z = -dvz;
    }
    this.set_velocity(x, null, z);
  }

  handle_gravity(): void {
    if (this.bearer || this.catcher || this.shaking || this.motionless) return;
    const { gravity_enabled = true } = this.frame;
    if (this.y <= this.ground_y || !gravity_enabled) return;
    this.vy = rf(
      this.vy - this.gravity * this._atom_time,
    );
  }
  handle_air_control(): void {
    if (this.is_on_ground || this.bearer || this.catcher || this.ghosted) return;
    if (this.shaking || this.motionless) return;
    if (!is_fighter(this)) return;
    if (this.state !== SE.Jump) return;
    const map_dataset = this.world.bg.data.dataset;
    const allow = this.dataset('air_ctrl');
    const char_accel = this.dataset('air_ctrl_accel');
    const accel_x_cfg = this.dataset('air_ctrl_accel_x');
    const accel_z_cfg = this.dataset('air_ctrl_accel_z');
    const map_speed_x = map_dataset?.air_ctrl_max_speed_x ?? 0;
    const map_speed_z = map_dataset?.air_ctrl_max_speed_z ?? 0;
    const max_x = this.dataset('air_ctrl_max_speed_x');
    const max_z = this.dataset('air_ctrl_max_speed_z');
    const accel_x = (accel_x_cfg > 0
      ? accel_x_cfg
      : (allow > 0 || map_speed_x > 0
        ? (char_accel > 0 ? char_accel : max_x * Entity.AirCtrlAccelRatio)
        : 0)) * this._atom_time;
    const accel_z = (accel_z_cfg > 0
      ? accel_z_cfg
      : (allow > 0 || map_speed_z > 0
        ? (char_accel > 0 ? char_accel : max_z * Entity.AirCtrlAccelRatio)
        : 0)) * this._atom_time;
    if (accel_x > 0 && max_x > 0) {
      const lr = this.ctrl.LR;
      if (lr) {
        const vx = this.vx;
        this.vx = lr > 0
          ? min(vx + accel_x, max(vx, max_x))
          : max(vx - accel_x, min(vx, -max_x));
      }
    }
    if (accel_z > 0 && max_z > 0) {
      const ud = this.ctrl.UD;
      if (ud) {
        const vz = this.vz;
        this.vz = ud > 0
          ? min(vz + accel_z, max(vz, max_z))
          : max(vz - accel_z, min(vz, -max_z));
      }
    }
  }
  get dvx(): number | undefined {
    const { dvx: v } = this.frame;
    return v ? v * (this.dataset("fvx_f") as number) : v;
  }
  get dvy(): number | undefined {
    const { dvy: v } = this.frame;
    return v ? v * (this.dataset("fvy_f") as number) : v;
  }
  get dvz(): number | undefined {
    const { dvz: v } = this.frame;
    return v ? v * (this.dataset("fvz_f") as number) : v;
  }
  update_velocity(vinfo: IVelocityInfo): void {
    if (this.bearer || this.catcher || this.shaking || this.motionless) return;
    const atom_time = this._atom_time;

    let { dvx, dvy, dvz } = vinfo;
    if (dvx) dvx = rf(dvx * this.dataset("fvx_f"));
    if (dvy) dvy = rf(dvy * this.dataset("fvy_f"));
    if (dvz) dvz = rf(dvz * this.dataset("fvz_f"));
    const {
      vxm = SpeedMode.Default,
      vym = SpeedMode.AccTo,
      vzm = SpeedMode.Default,
      ctrl_x = 0,
      ctrl_y = 0,
      ctrl_z = 0,
    } = vinfo;

    let {
      acc_x,
      acc_y,
      acc_z,
    } = vinfo;

    if (
      (vxm == SpeedMode.AccTo || vxm == SpeedMode.FixedAccTo) &&
      acc_x == void 0 &&
      dvx
    )
      acc_x = dvx;
    if (
      (vym == SpeedMode.AccTo || vym == SpeedMode.FixedAccTo) &&
      acc_y == void 0 &&
      dvy
    )
      acc_y = dvy;
    if (
      (vzm == SpeedMode.AccTo || vzm == SpeedMode.FixedAccTo) &&
      acc_z == void 0 &&
      dvz
    )
      acc_z = dvz;
    if (acc_x) acc_x = rf(acc_x * atom_time);
    if (acc_y) acc_y = rf(acc_y * atom_time);
    if (acc_z) acc_z = rf(acc_z * atom_time);

    let vx = this.vx, vy = this.vy, vz = this.vz;
    const { UD, LR, jd } = this._ctrl;
    const { facing } = this;
    if (dvx == void 0) {
      /* noop */
    } else if (!ctrl_x) vx = calc_v(vx, dvx, vxm, acc_x, facing);
    else if (LR != 0 && SpeedCtrl.Control == ctrl_x)
      vx = calc_v(vx, dvx, vxm, acc_x, LR);
    else if (LR != 0 && SpeedCtrl.Enable == ctrl_x)
      vx = calc_v(vx, dvx, vxm, acc_x, 1);
    else if (LR == 0 && SpeedCtrl.Disable == ctrl_x)
      vx = calc_v(vx, dvx, vxm, acc_x, 1);

    if (dvy == void 0) {
      /* noop */
    } else if (!ctrl_y) vy = calc_v(vy, dvy, vym, acc_y, 1);
    else if (jd != 0 && SpeedCtrl.Control == ctrl_y)
      vy = calc_v(vy, dvy, vym, acc_y, jd);
    else if (jd != 0 && SpeedCtrl.Enable == ctrl_y)
      vy = calc_v(vy, dvy, vym, acc_y, 1);
    else if (jd == 0 && SpeedCtrl.Disable == ctrl_y)
      vy = calc_v(vy, dvy, vym, acc_y, 1);

    if (dvz == void 0) {
      /* noop */
    } else if (!ctrl_z) vz = calc_v(vz, dvz, vzm, acc_z, 1);
    else if (UD != 0 && SpeedCtrl.Control == ctrl_z)
      vz = calc_v(vz, dvz, vzm, acc_z, UD);
    else if (UD != 0 && SpeedCtrl.Enable == ctrl_z)
      vz = calc_v(vz, dvz, vzm, acc_z, 1);
    else if (UD == 0 && SpeedCtrl.Disable == ctrl_z)
      vz = calc_v(vz, dvz, vzm, acc_z, 1);

    this.vx = rf(vx);
    this.vy = rf(vy);
    this.vz = rf(vz);
  }

  dismiss_fusion(frame_id: string): void {
    if (!this.fuse_bys.length) return;
    const size = this.fuse_bys.length + 1;
    const hp = round(this.hp / size);
    const hp_r = round(this.hp_r / size);
    const mp = round(this.mp / size);
    let facing = this.facing;
    this.hp = hp;
    this.mp = mp;
    this.hp_r = hp_r;
    for (const fighter of this.fuse_bys) {
      fighter.hp = hp;
      fighter.mp = mp;
      fighter.hp_r = hp_r;
      fighter.facing = facing = turn_face(facing);
      fighter.enter_frame_by_id(frame_id, true);
      fighter.invisible = fighter.motionless = fighter.invulnerable = 0;
    }
    if (this.dismiss_data) this.transform(this.dismiss_data);
    this.enter_frame_by_id(frame_id, true);
    this.dismiss_time = UNSET_NUMBER;
    this.dismiss_data = null;
    this.fuse_bys.length = 0;
  }

  find_align_frame(
    frame_id: string,
    src: string[] | undefined | null,
    dst: string[] | undefined | null
  ): INextFrame {
    if (dst?.length && src?.length) {
      const src_idx = src.indexOf(frame_id);
      const dst_idx = (src_idx + 1) % dst.length;
      return { id: dst[dst_idx] };
    } else if (dst?.length) {
      return { id: dst[0] };
    } else {
      return this.find_auto_frame();
    }
  }
  toughness_recovering(): void {
    if (this.toughness_resting > 0) {
      if (!this.frame.toughness_recover)
        return
      this.toughness_resting = clamp_add(
        this.toughness_resting,
        -this._atom_time,
        0,
        this._toughness_resting_max,
      );
      return;
    }

    if (this.toughness >= this.toughness_max) return;
    if (!this._toughness_r_tick.add(this._atom_time)) return;
    this.toughness = clamp_add(this.toughness, this._toughness_r_value, 0, this._toughness_max);
  }

  fall_value_recovering(): void {
    if (this.fall_value >= this.fall_value_max) return;
    if (!this._fall_r_tick.add(this._atom_time)) return;
    this.fall_value = clamp_add(this.fall_value, this._fall_r_value, 0, this.fall_value_max,);
  }
  defend_value_recovering(): void {
    if (this.defend_value >= this.defend_value_max) return;
    if (!this._defend_r_tick.add(this._atom_time)) return;
    this.defend_value = clamp_add(
      this.defend_value,
      this._defend_r_value,
      0,
      this.defend_value_max,
    );
  }

  stat_recovering(): void {
    if (this.resting > 0) {
      if (!this.frame.stat_recover) return;
      this.resting = clamp_add(this.resting, -this._atom_time, 0, this.resting_max);
      return;
    }
    this.fall_value_recovering();
    this.defend_value_recovering();
  }

  private follow_wpoint(is_hold: 0 | 1) {
    const { bearer } = this;
    if (!bearer) return;
    const bearer_frame = bearer.frame;
    const wp_a = bearer_frame.wpoint;
    const wa_x = wp_a?.x ?? 0;
    const wa_y = wp_a?.y ?? 0;
    const wa_z = wp_a?.z ?? 0;
    const cx_a = bearer_frame.centerx ?? 0;
    const cy_a = bearer_frame.centery ?? 0;
    const weapon_frame = this?.frame;
    const wp_b = weapon_frame?.wpoint;
    const cx_b = weapon_frame.centerx ?? 0;
    const cy_b = weapon_frame.centery ?? 0;
    const wb_x = wp_b?.x ?? 0;
    const wb_y = wp_b?.y ?? 0;
    const wb_z = wp_b?.z ?? 0;
    const ax = bearer.x;
    const ay = bearer.y;
    const az = bearer.z;
    let x = ax;
    let y = ay;
    let z = az;
    if (is_hold) {
      x = round(x + bearer.facing * (wa_x - cx_a + cx_b - wb_x));
      y = round(y + cy_a - wa_y - cy_b + wb_y);
      z = round(z + wa_z - wb_z);
    } else {
      x = round(x + bearer.facing * (wa_x - cx_a));
      y = round(y + cy_a - wa_y);
      z = round(z + wa_z);
      const { terrain } = this.world;
      const vx = ax - x;
      const vy = ay - y + (cy_a * 0.5);
      const vz = az - z;
      const r = terrain.push_out(x, y, z, vx, vy, vz);
      x = r.x;
      y = r.y;
      z = r.z;
    }
    this.set_position(x, y, z);
    this.prev_x = x;
    this.prev_y = y;
    this.prev_z = z;
  }

  drop_holding(): void {
    if (!this.holding) return;
    this.lfw.mt.mark = "dh_1";
    const { holding } = this;

    holding.dropping = 1;
    holding.bearer = null;
    this.holding = null;

    this.follow_wpoint(0);
    const on_hands = holding.data.indexes?.on_hands;
    const in_the_skys = holding.data.indexes?.in_the_skys

    const nf = this.find_align_frame(
      holding.frame.id,
      on_hands,
      in_the_skys,
    ) ?? {
      id: FrameId.Auto,
    };
    holding.enter_frame(nf);
    holding.team = this.team;
    /*
    避免掉落的武器能被相同攻击对象立刻打中
    */
    for (const uid of this.vrests.values())
      holding.add_v_rest(this.world.collision_store.copy(uid));
  }

  hp_recovering(): void {
    if (this._hp <= 0 || this._hp >= this._hp_r) return;
    this._hp_r_tick.max = this.dataset("hp_r_ticks");
    if (!this._hp_r_tick.add(this._atom_time)) return;
    this.hp = min(this._hp_r, this._hp + this.dataset("hp_r_value"));
  }

  mp_recovering(): void {
    if (
      this._hp <= 0 ||
      this._mp >= this.mp_max ||
      this._blinking ||
      this._invisible
    )
      return;
    this._mp_r_tick.max = this.dataset("mp_r_ticks");
    if (!this._mp_r_tick.add(this._atom_time)) return;
    /*
    TODO: 
      按目前算法，血特别多时，MP恢复速度在很长时间都很慢，
      游戏体验其实很差，再想想？
        -Gim
    */
    const r_ratio = this.dataset("mp_r_ratio");
    let { hp_max: a, _hp: b } = this;
    if (a > 500) a = 500;
    if (b > 500) b = 500;
    const value = 1 + rf(
      (a - min(r_ratio * b, a)) / 100,
    );
    this.mp = min(this.mp_max, this._mp + value);
  }

  check_fusion_dismissing(): boolean {
    if (!this.fuse_bys.length) return false;

    const { x, y, z } = this;
    for (const fighter of this.fuse_bys) {
      fighter.x = x;
      fighter.y = y;
      fighter.z = z;
    }

    if (this.dismiss_time <= 0) return false;
    const prev = this.dismiss_time;
    this.dismiss_time = rf(prev - this._atom_time);
    const should_dismiss =
      (
        this.dismiss_time <= 0 ||
        this.ctrl.sametime_keys_test("dja") ||
        this.ctrl.sequence_keys_test("ja")
      )
    if (should_dismiss) this.dismiss_fusion("112");
    return should_dismiss;
  }
  // debug_step_check() {
  //   if (is_f_num(this.x) || is_f_num(this.y) || is_f_num(this.z))
  //     debugger;
  // }
  update(): void {
    if (this.lfw.mt.debugging)
      this.lfw.mt.case(`e_${this.id}_${this.name}_start`)
    this._atom_time = this.world.dataset.atom_time;
    this._lifetime += this._atom_time;
    if (this.frame.facing) this.facing = this.handle_facing_flag(this.frame.facing)
    if (this.check_fusion_dismissing()) return;
    this.hp_recovering()
    this.mp_recovering();

    if (this.frame.hp) this.hp -= this.frame.hp * this._atom_time;
    if (this.frame.mp) this.mp -= this.frame.mp * this._atom_time;

    if (this.shaking <= 0 || 0 == this.dataset('vrest_after_shaking'))
      for (const [k, uid] of this.vrests) {
        const v = this.world.collision_store.get(uid);
        if (!v) {
          this.del_v_rest(k);
          continue;
        }
        if (v.rest > 0) {
          v.rest = rf(v.rest - this._atom_time);
          if (v.rest < 0) v.rest = 0;
        } else {
          this.del_v_rest(k)
        }
      }

    if (0 == this.dataset('arest_after_motionless') || this.motionless <= 0) {
      if (this.arest > 0) {
        this.arest = rf(this.arest - this._atom_time);
        if (this.arest < 0) this.arest = 0;
      } else {
        this.arest = 0
      }
    }

    if (this._invisible > 0) {
      this._invisible = rf(this._invisible - this._atom_time);
      if (this._invisible <= 0) this._invisible = 0;
    }
    if (this._invulnerable > 0) {
      this._invulnerable = rf(this._invulnerable - this._atom_time);
      if (this._invulnerable < 0) this._invulnerable = 0;
    }
    if (this._blinking > 0) {
      this._blinking = rf(this._blinking - this._atom_time);
      if (this._blinking <= 0) {
        this._blinking = 0;
        this.on_blinking_end();
      }
    }
    this.update_ongoing_opoints();
    this.stat_recovering();
    this.toughness_recovering();

    this._state?.pre_update?.(this);

    this.update_wait();
    const tick_atom_time = this._atom_time;
    const sub_steps =
      Number.isInteger(tick_atom_time) && tick_atom_time > 1 && tick_atom_time <= 8
        ? tick_atom_time
        : 1;
    if (sub_steps > 1) this._atom_time = rf(tick_atom_time / sub_steps);
    for (let i = 0; i < sub_steps; ++i) {
      this.handle_gravity();
      this.update_velocity(this.frame);
      this.handle_air_control();
      if (!i) this._state?.update(this);
      this.update_position();
    }
    this._atom_time = tick_atom_time;
    if (this.motionless > 0) {
      this.motionless = rf(this.motionless - this._atom_time);
      if (this.motionless < 0) this.motionless = 0
    }
    if (this.shaking > 0) {
      this.shaking = rf(this.shaking - this._atom_time);
      if (this.shaking < 0) this.shaking = 0
    }
    if (this.update_catching()) return;
    if (this.update_caught()) return;
    const { result, keys } = this.ctrl.update();
    if (result) {
      const r = this.handle_next_frame_result(result);
      if (r >= EnterFrameResult.Entered && keys != GK.a) {
        /*
        FIXME: 
          此处为了Louis的抓人逻辑，简单粗暴的重置了抓人时间计算。
          这大概不是合适的实现。
            -Gim
        */
        this.set_catch_time(this.catch_time_max)
      }
    }

    if (!this.shaking && !this.motionless && !this.bearer && !this.catcher)
      this.update_landable();
    this.holding?.follow_bearer();
    this.clear_collision_lists();
    this.prev_x = this.x;
    this.prev_y = this.y;
    this.prev_z = this.z;
    this.update_aabb();
    if (this.lfw.mt.debugging)
      this.lfw.mt.case(`e_${this.id}_${this.name}_end`)
  }

  on_blinking_end(): void {
    switch (this._after_blink) {
      case FrameId.Gone: {
        this.frame = GONE_FRAME_INFO;
        this.arest = 0;
        break;
      }
      case FrameId.Respawn: {
        this.hp = this.hp_r = this.hp_max;
        let max_distance = Number.MAX_SAFE_INTEGER
        let friend: Entity | undefined;
        for (const e of this.world.puppets.values()) {
          if (e.hp <= 0) continue;
          const d =
            abs(round(e.x - this.x)) +
            abs(round(e.z - this.z));
          if (d > max_distance) continue;
          max_distance = d;
          friend = e;
        }
        if (friend) {
          this.lfw.mt.mark = 'u_1'
          const x = this.lfw.mt.range(
            max(round(friend.x - 100), this.world.stage.player_l),
            min(round(friend.x + 100), this.world.stage.player_r)
          )
          this.lfw.mt.mark = 'u_2'
          const z = this.lfw.mt.range(
            min(round(friend.z - 100), this.world.stage.far),
            max(round(friend.z + 100), this.world.stage.near)
          )
          this.set_position(x, 300, z)
        } else {
          this.set_position(null, 300)
        }
        this.enter_frame(Defines.NEXT_FRAME_AUTO)
        break;
      }
    }
  }

  update_ongoing_opoints(): void {
    const options = this._opoints;
    for (let i = 0; i < options.length; i++) {
      const pair = options[i];
      const [opoint, time] = pair;
      if (time !== opoint.interval) {
        pair[1] = time + 1;
        continue;
      }
      this.apply_opoints([pair[0]])
      pair[1] = 0;
    }
  }

  update_wait(): void {
    this._from_wait_block = 1;
    const wait_delta = this._state?.get_wait?.(this) ?? this._atom_time;
    if (this.wait > 0) {
      if (
        this.motionless <= 0 &&
        this.shaking <= 0 &&
        !this.catcher &&
        !this.bearer
      ) {
        this._motionless_ticks = 0;
        this.wait = rf(this.wait - wait_delta)
        if (this.wait < 0) this.wait = 0;
      } else if (this.motionless > 0 && !this.catcher && !this.bearer) {
        this._motionless_ticks = rf(this._motionless_ticks + this._atom_time)
        if (this._motionless_ticks >= Entity.MotionlessWaitTicks) {
          this._motionless_ticks = 0;
          this.wait = rf(this.wait - wait_delta)
          if (this.wait < 0) this.wait = 0;
        }
      }
    } else if (this.frame.next) {
      this.enter_frame(this.frame.next)
    } else {
      this.set_frame(this.find_auto_frame())
    }
    this._from_wait_block = 0;
  }

  update_ghost(): void {
    this._atom_time = this.world.dataset.atom_time;
    this._lifetime += this._atom_time;
    if (this.frame.facing) this.facing = this.handle_facing_flag(this.frame.facing)
    if (this.frame.hp) this.hp -= this.frame.hp * this._atom_time;
    if (this.frame.mp) this.mp -= this.frame.mp * this._atom_time;
    if (this._invisible > 0) {
      this._invisible = rf(this._invisible - this._atom_time);
      if (this._invisible <= 0) this._invisible = 0;
    }
    if (this._blinking > 0) {
      this._blinking = rf(this._blinking - this._atom_time);
      if (this._blinking <= 0) this._blinking = 0;
    }
    this._state?.pre_update?.(this);
    this._from_wait_block = 1;
    const wait_delta = this._state?.get_wait?.(this) ?? this._atom_time;
    if (this.wait > 0) {
      this.wait = rf(this.wait - wait_delta)
      if (this.wait < 0) this.wait = 0;
    } else if (this.frame.next) {
      this.enter_frame(this.frame.next)
    } else {
      this.set_frame(this.find_auto_frame())
    }
    this._from_wait_block = 0;

    const tick_atom_time = this._atom_time;
    const sub_steps =
      Number.isInteger(tick_atom_time) && tick_atom_time > 1 && tick_atom_time <= 8
        ? tick_atom_time
        : 1;
    if (sub_steps > 1) this._atom_time = rf(tick_atom_time / sub_steps);
    for (let i = 0; i < sub_steps; ++i) {
      this.handle_gravity();
      this.update_velocity(this.frame);
      this.handle_air_control();
      if (!i) this._state?.update(this);
      this.update_position();
    }
    this._atom_time = tick_atom_time;
    if (!this.bearer && !this.catcher)
      this.update_landable();
    this.prev_x = this.x
    this.prev_y = this.y
    this.prev_z = this.z
  }

  protected update_aabb() {
    const {
      __aabb_x1: bx1 = 0, __aabb_x2: fx1 = 0,
      __aabb_z1: bz1 = -12, __aabb_z2: bz2 = 12,
      width, centerx
    } = this.frame;
    this.aabb_min_x = round(this.x + (this.facing > 0 ? bx1 : -fx1))
    this.aabb_max_x = round(this.x + (this.facing > 0 ? fx1 : -bx1))
    this.aabb_min_z = round(this.z + bz1)
    this.aabb_max_z = round(this.z + bz2)
    this.l_len = this.facing > 0 ? centerx : width - centerx;
    this.r_len = this.facing > 0 ? width - centerx : centerx;
  }

  /**
   * 处理与地面的交互
   */
  protected update_landable() {
    const { ground_y: _ground_y, is_on_ground } = this;

    /** itr/bdy与地面的碰撞 */
    const { __hit_ground_bdys, __hit_ground_itrs } = this.frame
    if (__hit_ground_bdys) this.update_itr_bdy_hit_ground(__hit_ground_bdys);
    if (__hit_ground_itrs) this.update_itr_bdy_hit_ground(__hit_ground_itrs);

    if (!this.frame.landable) return;

    /** 
     是否本帧落地.

     向上运动时（velocity.y > 0）不判落地：贴着地形起跳时，坡面/平台顶面
     可能因为水平移动跑到脚下，但这时人还在上升，提前接住会直接中断跳跃。
     等升到顶点/开始下落（velocity.y <= 0）再判并贴回地面。
    */
    const just_land = !is_on_ground &&
      this.vy <= 0 &&
      this.y <= _ground_y

    // 落地
    if (just_land) {
      this.is_on_ground = 1;
      this.y = _ground_y;
      this.land_vx = this.vx
      this.land_vy = this.vy
      this.land_vz = this.vz
      this.vy = 0;
      this.prev_vy = 0;
      this._state?.on_landing?.(this);

      this.play_sound(this._data.base.drop_sounds);
      if (this.throwinjury) this.throwinjury = 0;
      if (this.fallinjury) {
        this.hp -= this.fallinjury;
        this.hp_r -= round(this.fallinjury * (1 - this.dataset('hp_recoverability')))
        this.fallinjury = 0;
      }
      this._landing_frame = this.frame.id
    } else if (is_on_ground) {

      if (this.y - _ground_y > this.world.terrain.step) {
        // 离地面太高
        this.handle_leave_ground();
      } else if (_ground_y - this.y > this.world.terrain.step) {
        // 地面突然出现在上方一大截（单向平台/地形切换的意外情况），不要把人闪上去，按离地处理
        this.handle_leave_ground();
      } else {
        // 视为 斜坡/楼梯
        this.y = _ground_y;
      }
    }
  }

  protected handle_leave_ground(): void {
    const { on_leave_ground } = this.frame;
    this.leave_ground();
    if (on_leave_ground)
      this.enter_frame(on_leave_ground)
    this._state?.on_leave_ground?.(this);
  }

  update_itr_bdy_hit_ground(itrs: (IItrInfo | IBdyInfo)[]): void {
    if (!itrs?.length) return;
    for (const itr of itrs) {
      if (!itr.on_hit_ground) continue;
      const { y = 0, h = 0 } = itr;
      if ((this.y + this.frame.centery - y - h) > this.ground_y)
        continue;
      this.enter_frame(itr.on_hit_ground);
    }
  }
  update_position(): void {
    if (this.bearer || this.catcher || this.shaking || this.motionless) return;
    let vx = this.vx, vz = this.vz;
    const vy = this.vy;
    const atom_time = this._atom_time;
    for (const aid of this.blockers) {
      const uid = this.vrests.get(aid);
      const v = uid === undefined ? undefined : this.world.collision_store.get(uid);
      if (!v) continue;
      if (
        (vx < 0 && v.attacker.x < this.x) ||
        (vx > 0 && v.attacker.x > this.x)
      ) {
        vx = 0;
        this.prev_vx = 0;
      }
      if (
        (vz < 0 && v.attacker.z < this.z) ||
        (vz > 0 && v.attacker.z > this.z)
      ) {
        vz = 0;
        this.prev_vz = 0;
      }
    }
    if (!this.shaking && !this.motionless) {
      let { x, y, z } = this;
      x += (vx + this.prev_vx) * 0.5 * atom_time
      y += (vy + this.prev_vy) * 0.5 * atom_time;
      z += (vz + this.prev_vz) * 0.5 * atom_time;
      this.set_position(x, y, z);
    }
    this.prev_vx = vx;
    this.prev_vy = vy;
    this.prev_vz = vz;
  }

  /**
   * hp意外归0时，应该去的地方
   *
   * @see {IFrameInfo.on_sudden_death}
   * @returns
   */
  get_sudden_death_frame(): TNextFrame {
    if (is_fighter(this)) {
      this.set_velocity(2 * this.facing, 2);
    }
    return this.frame.on_sudden_death ?? Defines.NEXT_FRAME_AUTO;
  }

  /**
   * 获取“被抓结束”帧
   *
   * 被抓后，抓人者的“抓取值”降至0时，视为“被抓结束”，
   * 此时被抓者跳去的帧即为“被抓结束”帧
   *
   * @see {IFrameInfo.on_caught_end}
   * @returns 下帧信息
   */
  get_caught_end_frame(): TNextFrame {
    if (this.y < this.ground_y) this.y = this.ground_y + 1;
    if (is_fighter(this)) {
      const cvx = this.dataset('cvx_d');
      const cvy = this.dataset('cvy_d');
      this.set_velocity(-1 * cvx * this.facing, cvy);
    }
    return this.frame.on_caught_end ?? Defines.NEXT_FRAME_AUTO;
  }

  update_caught(): boolean {
    const cer = this.catcher;
    if (!cer) return false;
    /** "对齐颗粒度" */
    this.follow_catcher();
    if (!cer._catch_time) {
      this.catcher = null;
      this.enter_frame(this.get_caught_end_frame());
      return true;
    }

    const frame_a = cer.frame;
    const { cpoint: cp_a } = frame_a;
    if (!cp_a) {
      this.catcher = null;
      this.set_velocity(null, 3);
      if (this.y <= this.ground_y)
        this.y = this.ground_y + 1;
      this.enter_frame(Defines.NEXT_FRAME_AUTO);
      return true;
    }

    if (cer.cpoint_dirty) {
      cer.cpoint_dirty = 0;
      const { injury } = cp_a;
      if (injury) {
        const prev_hp = this.hp;
        this.hp -= injury;
        this.hp_r -= injury * (1 - this.dataset('hp_recoverability'))
        summary_mgr.apply_damage(cer, injury, this, prev_hp);
      }
      const { shaking, motionless } = cp_a
      if (shaking) this.shaking = max(shaking, this.shaking);
      if (motionless) cer.motionless = max(motionless, cer.motionless);
    }

    const { throwvx: tx = 0, throwvy: ty = 0, throwvz: tz = 0, throwinjury: ti = 0 } = cp_a;
    if (ti > 0) this.throwinjury = this.fallinjury = ti;

    if (tx || ty || tz) {
      this.follow_catcher();
      this.catcher = null;
    }
    if (cp_a.vaction) {
      return this.enter_frame(cp_a.vaction) >= EnterFrameResult.Entered;
    };
    return false
  }
  drop_catching(): boolean {
    if (!this.catching) return false;
    if (this.catching.catcher === this)
      this.catching.catcher = null;
    this.set_catching(null);
    this.enter_frame(Defines.NEXT_FRAME_AUTO);
    return true;
  }
  update_catching(): boolean {
    const { catching } = this;
    if (!catching) return false;
    if (!this._catch_time) {
      this.set_catching(null);
      this.enter_frame(Defines.NEXT_FRAME_AUTO);
      return true;
    }
    const { cpoint: cpoint_a } = this.frame;

    if (!cpoint_a) {
      this.set_catching(null);
      this.enter_frame(Defines.NEXT_FRAME_AUTO);
      return true;
    }

    const { throwvx, throwvy, throwvz, throwinjury = 0, decrease = 0 } = cpoint_a;

    if (decrease)
      this.add_catch_time(decrease * this._atom_time)

    if (throwinjury < -1) {
      this.enter_frame(Defines.NEXT_FRAME_GONE);
      return true;
    }
    if (throwinjury === -1 && (!is_survival_rank_mode(this.lfw.game_mode) || !is_boss(this.catching))) {
      this.transfrom_to_next(catching._data);
      this.drop_catching()
      catching.catcher = null;
      catching.enter_frame(catching.get_caught_end_frame());
      return true;
    }
    if (throwvx || throwvy || throwvz) {
      this.set_catching(null);
      return false;
    }

    /** "对齐颗粒度" */
    catching.follow_catcher();
    return false;
  }

  follow_catcher() {
    const a = this.catcher;
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const b = this;
    if (!a) return;
    const { centerx: afx, centery: afy, cpoint: ac, } = a.frame;
    if (!ac) return;
    const { throwvx: tx = 0, throwvy: ty = 0, throwvz: tz = 0 } = ac;
    const { centerx: bfx, centery: bfy, cpoint: bc } = this.frame;
    const { x: ax, y: ay, z: az } = a;
    const a_face = a.facing;
    const { x: acx = 0, y: acy = 0, z: acz = 0 } = ac
    if (tx || ty || tz) {
      const vx = tx * this.dataset('tvx_f') * a_face
      const vy = ty * this.dataset('tvy_f')
      const vz = tz * this.dataset('tvz_f') * (a.ctrl.UD || 0)
      this.set_velocity(vx, vy, vz)
      this.set_position(
        (2 * vx) + ax - a_face * (afx - acx),
        (2 * vy) + ay + afy - acy,
        (2 * vz) + az + acz,
      )
      return;
    }
    const b_face = b.facing;
    const { x: bcx = 0, y: bcy = 0, z: bcz = 0 } = bc || {}
    this.set_position(
      ax - a_face * (afx - acx) + b_face * (bfx - bcx),
      ay + afy - acy + bcy - bfy,
      az + acz - bcz,
    )

  }

  transfrom_to_next(data?: IEntityData): boolean {
    const datas = this.transforms = data ?
      [this._data, data] :
      this.transforms;
    if (!datas?.length) return false;
    const curr_idx = this.transform_index;
    const next_idx = (curr_idx + 1) % datas.length;
    const next_data = datas[next_idx]
    if (!next_data) return false;
    this.transform_index = next_idx;
    this.transform(next_data);
    if (next_idx === 0) {
      /*
      TODO: 让数据决定变身后跳转的帧 -Gim
      */
      this.enter_frame_by_id("245", true);
    }
    if (this.copies.length) {
      let n = 0;
      for (let i = 0; i < this.copies.length; i++) {
        const id = this.copies[i];
        const copy = this.world.entity_map.get(id);
        if (copy?.mounted) {
          copy.transform(next_data);
          this.copies[n++] = id;
        }
      }
      this.copies.length = n;
    }
    return true;
  }
  clean_holding() {
    if (!this.holding) return;
    if (this.holding.bearer == this)
      this.holding.bearer = null;
    this.holding = null;
  }
  clean_catching() {
    if (!this.catching) return;
    if (this.catching.catcher == this)
      this.catching.catcher = null;
    this.catching = null;
  }
  /**
   * 出池前的轻量清理。
   *
   * 回收流程是 release → recycle_entity → 下次取出时 common_creator 再 reset 一次，
   * 所以这里不做字段/状态初始化（那是白做），只做两件事：
   * 1. 断开与其它实体/世界的引用（buffs、holding、collision 等）；
   * 2. 把 controller 换成 InvalidController（归还真实的 ctrl）。
   */
  private dispose(): void {
    this.marks.clear();
    for (const buf of this.buffs.values()) buf.del_victim(this);
    this.buffs.clear();
    this.fuse_bys.length = 0;
    this.dismiss_time = UNSET_NUMBER;
    this.dismiss_data = null;
    this.copies.length = 0;
    this.catcher = null;
    this.bearer = null;
    this.clean_holding();
    this.clean_catching();
    this.emitters.length = 0;
    this.clear_v_rests();
    this._opoints.length = 0;
    this.clear_collision_lists();
    this.cpoint_dirty = 0;
    this.drink = null;
    this.frame = EMPTY_FRAME_INFO;
    this.prev_frame = EMPTY_FRAME_INFO;
    this._state = null;
    if (this._ctrl) this.lfw.factory.release_ctrl(this._ctrl);
    this._ctrl = this.lfw.factory.acquire_ctrl(InvalidController, "", this);
  }
  release(): void {
    if (!this._mounted) return;
    this.bearer?.drop_holding();
    this.catcher?.drop_catching();
    this.clean_holding()
    this.clean_catching()

    this._mounted = 0;
    this.callbacks.call("on_disposed", this);
    this.callbacks.clear()
    this.dispose();
    this.world.del_entity(this);
  }

  /**
   * 开始闪烁,闪烁完成后移除自己
   *
   * @param {number} duration 闪烁持续帧数
   */
  blink_and_gone(duration: number) {
    this._blinking = duration;
    this._after_blink = FrameId.Gone;
  }
  blink_and_respawn(duration: number) {
    this._blinking = duration;
    this._after_blink = FrameId.Respawn;
  }

  get_flag(other: Entity): number {
    let ret = this.team === other.team ? HitFlag.Ally : HitFlag.Enemy;
    if (this.hp <= 0) ret |= HitFlag.Dead;
    return ret | this.type;
  }
  is_ally(other: Entity): boolean {
    return this.team === other.team;
  }

  pick(weapon: Entity) {
    if (weapon.bearer) return;
    if (this.holding) return;
    this.holding = weapon;
    weapon.bearer = this;
    weapon.dropping = 0;
    weapon.follow_bearer()
    summary_mgr.get_entity(this.id).picking_sum += 1
    if (!is_independent(this.team))
      summary_mgr.get_team(this.team).picking_sum += 1;
  }

  follow_bearer() {
    const { bearer } = this;
    if (!bearer) return;
    this.team = bearer.team;
    if (this.hp <= 0 && this.bearer) {
      this.drop_holding()
      return;
    }
    const wp_a = bearer.frame.wpoint;
    this.facing = bearer.facing;

    if (wp_a?.kind === WpointKind.Drop) {
      bearer.drop_holding();
      this.lfw.mt.mark = 'dh_v'
      const vy = 3
      const vx = this.lfw.mt.range(-10, 10) / 10
      const vz = this.lfw.mt.range(-10, 10) / 20;
      this.set_velocity(vx, vy, vz)
      return;
    }

    const weaponact = wp_a?.weaponact;
    const target = (weaponact && this._data.frames[weaponact])
      ? weaponact
      : this._data.indexes?.on_hands?.[0];
    if (target && target !== this.frame.id) {
      this.enter_frame_by_id(target);
    }

    const weight = this._data.base.weight || 1;
    let dvx = wp_a?.dvx;
    let dvy = wp_a?.dvy;
    let dvz = wp_a?.dvz;

    // 武器被丢
    if (dvx !== void 0 || dvy !== void 0 || dvz !== void 0) {

      dvx = dvx ? dvx * this.dataset('wvx_f') : 0
      dvy = dvy ? dvy * this.dataset('wvy_f') : 0
      dvz = dvz ? dvz * this.dataset('wvz_f') : 0
      const nf = this.find_align_frame(
        this.frame.id,
        this.data.indexes?.on_hands,
        this.data.indexes?.throwings
      )

      const vz = bearer.ctrl ? bearer.ctrl.UD * (dvz || 0) : 0;
      dvx = dvx / weight;
      dvy = dvy / weight;
      const vx = (dvx - abs(vz / 2)) * this.facing;
      this.set_velocity(vx, dvy, vz);
      this.enter_frame(nf);
      this.follow_wpoint(0);

      bearer.holding = null;
      this.bearer = null;
      this.dropping = 0;
      return;
    }

    this.follow_wpoint(1)
  }

  enter_frame_by_id(id: string | undefined, fallback: boolean = false): EnterFrameResult {
    if (id == void 0 && fallback) id = FrameId.Auto;
    this._next_frame_by_id.id = id;
    return this.enter_frame(this._next_frame_by_id, fallback);
  }

  enter_frame(nfs: TNextFrame, fallback: boolean = false): EnterFrameResult {
    if (this.frame.id === FrameId.Gone)
      return EnterFrameResult.Gone;

    const result = this.get_next_frame(nfs);
    if (!result && fallback) {
      const frame = this.find_auto_frame()
      this.set_frame(frame);
      this.wait = this.handle_wait_flag(void 0, frame);
      return EnterFrameResult.Fallback;
    }
    if (!result) return EnterFrameResult.NotFound;
    return this.handle_next_frame_result(result);
  }

  handle_next_frame_result(result: INextFrameResult, fallback: boolean = false) {
    const { frame, which: flags } = result;
    if (!this.world.dataset.infinity_mp) {
      const { mp, hp } = flags;
      if (mp) this.mp -= mp;
      if (hp) this.hp -= hp;
    }
    if (frame) {
      this.play_sound(frame.sound)
      this.set_frame(frame);
    } else if (this.frame === EMPTY_FRAME_INFO || fallback) {
      this.set_frame(this.find_auto_frame());
    }
    if (flags.facing != void 0) this.facing = this.handle_facing_flag(flags.facing);
    if (frame) this.wait = this.handle_wait_flag(flags.wait, frame);
    if (Array.isArray(flags.sound)) this.play_sound(flags.sound);
    if (flags.blink_time) this.blinking = flags.blink_time;
    if (flags.reset_keys) this.ctrl.reset_key_list();
    if (flags.transfrom_to_next) this.transfrom_to_next();
    return frame ? EnterFrameResult.Entered : EnterFrameResult.Fallback;
  }

  handle_wait_flag(wait: string | number | undefined, frame?: IFrameInfo): number {
    if (wait == void 0 && frame) return this.get_frame_wait(frame);
    if (is_positive(wait)) return wait;
    if (wait === "i" || !frame) return this.wait;
    if (wait === "d") return max(0, frame.wait - this.frame.wait + this.wait);
    return this.get_frame_wait(frame);
  }

  get_frame_wait(frame: IFrameInfo): number {
    const d = frame.wait + this.world.dataset.wait_offset;
    return this._from_wait_block ? d - this._atom_time : d;
  }

  /**
   * 进入下一帧时，需要处理朝向
   *
   * @see {FacingFlag}
   * @param facing 目标朝向, 可参考FacingFlag
   * @param frame 帧
   * @returns 返回新的朝向
   */
  handle_facing_flag(facing: number | undefined): -1 | 1 {
    switch (facing) {
      case FacingFlag.Ctrl:
        return this.ctrl?.LR || this.facing;
      case FacingFlag.AntiCtrl:
        return this.ctrl?.LR
          ? turn_face(this.ctrl.LR)
          : this.facing;
      case FacingFlag.SameAsCatcher:
        return this.catcher?.facing || this.facing;
      case FacingFlag.OpposingCatcher:
        return turn_face(this.catcher?.facing) || this.facing;
      case FacingFlag.Backward:
        return turn_face(this.facing);
      case FacingFlag.Left:
      case FacingFlag.Right:
        return facing;
      case FacingFlag.VX: {
        const vx = this.vx
        return vx > 0 ? 1 : vx < 0 ? -1 : this.facing
      }
      case FacingFlag.AntiVX: {
        const vx = this.vx
        return vx > 0 ? -1 : vx < 0 ? 1 : this.facing
      }
      case FacingFlag.Trend: {
        const { LR } = this.ctrl;
        if (LR) return LR;
        const vx = this.vx;
        return vx > 0 ? 1 : vx < 0 ? -1 : this.facing;
      }
      case FacingFlag.SameAsBearer:
        return this.bearer?.facing || this.facing;
      case FacingFlag.OpposingBearer:
        return turn_face(this.bearer?.facing) || this.facing;
    }
    return this.facing;
  }

  get_next_frame(which: TNextFrame): INextFrameResult | undefined {
    if (Array.isArray(which)) {
      const l = which.length;
      const remains: INextFrame[] = []
      for (let i = 0; i < l; ++i) {
        const nf: INextFrame | undefined = which[i];
        if (!nf) continue;
        if (!nf.__judger) {
          remains.push(nf)
          continue;
        }
        const f = this.get_next_frame(nf);
        if (f) return f;
      }
      this.lfw.mt.mark = 'gnf_0';
      const next = this.lfw.mt.pick(remains)
      if (!next) return;
      return this.get_next_frame(next);
    }
    const id = which.id;
    const judger = which.__judger;
    const use_hp = which.hp;
    const use_mp = which.mp;
    const { mp_mode } = which;
    if (judger && !judger.run(this)) {
      return void 0;
    }
    let frame: IFrameInfo | undefined;
    if (id) {
      this.lfw.mt.mark = 'gnf_1'
      frame = this.find_frame_by_id(this.lfw.mt.pick(id));
      if (!frame) return void 0;
    }
    if (!this.world.dataset.infinity_mp && frame) {
      if (this.frame.next === which) {
        // 用next 进入此动作，负数表示消耗，无视正数。若消耗完毕跳至按下防御键的指定跳转动作
        if (use_mp && this._mp < use_mp)
          return this.get_next_frame(frame.hit?.d ?? Defines.NEXT_FRAME_AUTO);
        if (use_hp && this._hp <= use_hp)
          return this.get_next_frame(frame.hit?.d ?? Defines.NEXT_FRAME_AUTO);
      } else {
        if (use_mp && this._mp < use_mp && mp_mode != 1) return void 0;
        if (use_hp && this._hp <= use_hp) return void 0;
      }
    }
    let w: INextFrame;
    if (is_str(which)) {
      w = { id: which };
    } else {
      w = which;
    }
    return { frame, which: w };
  }

  private _frame_num(frame: Readonly<IFrameInfo>): number {
    if (frame === EMPTY_FRAME_INFO) return FRAME_EMPTY;
    if (frame === GONE_FRAME_INFO) return FRAME_GONE;
    const n = this.lfw.datas.frame_num(this._data, frame);
    return n < 0 ? FRAME_NONE : n;
  }

  private _frame_num_by_id(id: string | undefined): number {
    if (!id) return FRAME_NONE;
    if (id === EMPTY_FRAME_INFO.id) return FRAME_EMPTY;
    if (id === GONE_FRAME_INFO.id) return FRAME_GONE;
    const n = this.lfw.datas.frame_index(this._data, id);
    return n < 0 ? FRAME_NONE : n;
  }

  private _frame_at(num: number, fallback: Readonly<IFrameInfo>): Readonly<IFrameInfo> {
    if (num === FRAME_EMPTY) return EMPTY_FRAME_INFO;
    if (num === FRAME_GONE) return GONE_FRAME_INFO;
    if (num === FRAME_NONE) return fallback;
    return this.lfw.datas.frame_at(this._data, num) ?? fallback;
  }

  private _frame_id_at(num: number): string {
    if (num === FRAME_NONE || num === FRAME_EMPTY) return '';
    if (num === FRAME_GONE) return GONE_FRAME_INFO.id;
    return this.lfw.datas.frame_at(this._data, num)?.id ?? '';
  }

  private _after_blink_code(): number {
    if (this._after_blink === FrameId.Gone) return AFTER_BLINK_GONE;
    if (this._after_blink === FrameId.Respawn) return AFTER_BLINK_RESPAWN;
    return AFTER_BLINK_NONE;
  }

  private _after_blink_from(code: number): string {
    if (code === AFTER_BLINK_GONE) return FrameId.Gone;
    if (code === AFTER_BLINK_RESPAWN) return FrameId.Respawn;
    return '';
  }
  find_frame_by_id(id: string | undefined): IFrameInfo | undefined {
    if (
      this.hp <= 0 &&
      this.y <= this.ground_y &&
      this.state === StateEnum.Lying &&
      !this.dead_join
    ) {
      // 尸体躺在原地：忽略任何帧跳转，避免按 lying 帧的 next 站起来
      return this.frame;
    }

    switch (id) {
      case void 0:
      case FrameId.None:
      case FrameId.Self:
        return this.frame;
      case FrameId.Auto:
        return this.find_auto_frame();
      case FrameId.Gone:
        return GONE_FRAME_INFO;
    }
    const ret = this._data.frames[id]
    if (ret) return ret;
    Ditto.warn(`[${Entity.TAG}::find_frame_by_id] frame not find! id: ${id}`);
    return this.find_auto_frame();
  }

  set_velocity(_x?: number | null, _y?: number | null, _z?: number | null) {
    // eslint-disable-next-line no-debugger
    if (is_f_num(_x) || is_f_num(_y) || is_f_num(_z)) debugger;
    if (_x !== null && _x !== void 0) this.prev_vx = this.vx = rf(_x)
    if (_y !== null && _y !== void 0) this.prev_vy = this.vy = rf(_y)
    if (_z !== null && _z !== void 0) this.prev_vz = this.vz = rf(_z)
    if (this.vy > 0) this.leave_ground();
  }
  set_position(_x?: number | null, _y?: number | null, _z?: number | null) {
    // eslint-disable-next-line no-debugger
    if (is_f_num(_x) || is_f_num(_y) || is_f_num(_z)) debugger;
    if (_x !== null && _x !== void 0) this.x = rf(_x)
    if (_y !== null && _y !== void 0) this.y = rf(_y)
    if (_z !== null && _z !== void 0) this.z = rf(_z)
    this.restrict();
    if (this.prev_x === UNSET_NUMBER) {
      this.prev_x = this.x
      this.prev_y = this.y
      this.prev_z = this.z
    }
  }
  restrict() {
    const { x, y, z, terrain } = this.world.restrict(this);
    const moved_x = this.x !== x;
    const moved_y = this.y !== y;
    const moved_z = this.z !== z;
    this.terrain = terrain
    if (moved_x || moved_y || moved_z) {
      this.x = rf(x);
      this.y = rf(y);
      this.z = rf(z);
    }
    if (moved_x && this.frame.on_x_restrict)
      this.enter_frame(this.frame.on_x_restrict)
    if (moved_z && this.frame.on_z_restrict)
      this.enter_frame(this.frame.on_z_restrict)
    if (moved_y && this.frame.on_y_restrict)
      this.enter_frame(this.frame.on_y_restrict)
    if (moved_x || moved_y || moved_z) {
      if (this.frame.on_restrict)
        this.enter_frame(this.frame.on_restrict)
      this._state?.on_restrict?.(this, x, y, z);
    }
    this.ground_y = this.world.terrain.y(this.terrain, this.x, this.z);
  }

  /** 离地 */
  leave_ground(): void {
    if (eqlt(this.y, this.ground_y))
      this.y = rf(this.ground_y + 0.1);
    this.is_on_ground = 0;
  }

  transform(data: IEntityData) {
    if (!is_human_ctrl(this.ctrl)) {
      this.ctrl = this.lfw.factory.create_ctrl(data.id, this.ctrl.player_id, this);
    }
    const prev = this._data;
    this._data = data;
    this.reset_armor()
    this.callbacks.call("on_data_changed", this._data, prev, this)
    if (prev !== data && !this.world.restoring) this.world.callbacks.call("on_entity_changed", this, prev);
  }

  play_sound(sounds: string | string[] | undefined, pos: IVector3Like = this): void {
    if (!sounds?.length) return;
    let { x } = pos;
    const { y, z } = pos;
    const { frame } = this;
    /* TODO: 要想办法尽量摆脱 State 判定，保持数据行为透明 - Gim*/
    if (frame.state === StateEnum.Message) {
      const { centerx, width } = frame;
      let { camera: { x: cam_x } } = this.world;
      let cam_r = cam_x + this.world.camera.world_w;
      const offset_x = this.facing === 1 ? centerx : width - centerx;
      cam_r -= width - offset_x;
      cam_x += offset_x;
      x = clamp(x, cam_x, cam_r);
    }
    if (Array.isArray(sounds)) {
      for (const sound of sounds) {
        this.lfw.sounds.play(sound, x, y, z);
      }
    } else {
      this.lfw.sounds.play(sounds, x, y, z);
    }
  }

  get_emitter(idx: number): Entity | undefined {
    const emittier_id = this.emitters[idx];
    if (!emittier_id) return;
    return this.world.entity_map.get(emittier_id);
  }

  get_v_rest(a_id: number): number {
    const uid = this.vrests.get(a_id);
    if (uid === undefined) return 0;
    return this.world.collision_store.get(uid)?.rest || 0;
  }
  add_v_rest(uid: number) {
    const store = this.world.collision_store;
    const c = store.get(uid);
    if (!c) return;
    const prev = this.vrests.get(c.aid);
    if (prev === uid) return;
    if (prev !== undefined) store.release(prev);
    store.retain(uid);
    this.vrests.set(c.aid, uid);
    if (c.itr.kind === ItrKind.Block) this.blockers.add(c.aid);
    if (c.itr.kind === ItrKind.SuperPunchMe) this.superpunchs.add(c.aid);
  }
  del_v_rest(a_id: number) {
    const uid = this.vrests.get(a_id);
    if (uid === undefined) return;
    this.world.collision_store.release(uid);
    this.vrests.delete(a_id);
    this.blockers.delete(a_id);
    this.superpunchs.delete(a_id);
  }
  add_collided(uid: number) {
    this.world.collision_store.retain(uid);
    this.collided_ids.push(uid);
  }
  add_collision_hit(uid: number) {
    this.world.collision_store.retain(uid);
    this.collision_ids.push(uid);
  }
  private clear_collision_lists() {
    const store = this.world.collision_store;
    for (let i = 0; i < this.collision_ids.length; i++) store.release(this.collision_ids[i]);
    for (let i = 0; i < this.collided_ids.length; i++) store.release(this.collided_ids[i]);
    this.collision_ids.length = 0;
    this.collided_ids.length = 0;
  }
  private clear_v_rests() {
    const store = this.world.collision_store;
    for (const uid of this.vrests.values()) store.release(uid);
    this.vrests.clear();
    this.blockers.clear();
    this.superpunchs.clear();
  }
  dataset<K extends keyof IWorldDataset>(name: K): IWorldDataset[K] {
    return (
      this.frame.dataset?.[name] ??
      this.data.base[name] ??
      this.world.bg.data.dataset?.[name] ??
      this.world.dataset[name]
    )
  }
  itr_fall(itr: IItrInfo): number {
    return itr.fall ?? this.dataset('itr_fall')
  }

  write(w: ByteWriter): void {
    w.f64(this.wait);
    w.f64(this.variant);
    w.f64(this.transform_index);
    w.f64(this._lifetime);
    w.f64(this._spawn_time);
    w.f64(this._reserve);
    w.f64(this._mounted);
    w.f64(this._ghosted);
    w.f64(this._resting);
    w.f64(this._resting_max);
    w.f64(this._toughness);
    w.f64(this._toughness_max);
    w.f64(this._toughness_r_value);
    w.f64(this._toughness_resting);
    w.f64(this._toughness_resting_max);
    w.f64(this._fall_value);
    w.f64(this._fall_value_max);
    w.f64(this._fall_r_value);
    w.f64(this._defend_value);
    w.f64(this._defend_value_max);
    w.f64(this._defend_r_value);
    w.f64(this._defend_ratio);
    w.f64(this.fallinjury);
    w.f64(this.throwinjury);
    w.f64(this.facing);
    w.f64(this.x);
    w.f64(this.y);
    w.f64(this.z);
    w.f64(this.prev_x);
    w.f64(this.prev_y);
    w.f64(this.prev_z);
    w.f64(this.vx);
    w.f64(this.vy);
    w.f64(this.vz);
    w.f64(this.prev_vx);
    w.f64(this.prev_vy);
    w.f64(this.prev_vz);
    w.f64(this._mp);
    w.f64(this._mp_max);
    w.f64(this._hp);
    w.f64(this._hp_r);
    w.f64(this._hp_max);
    w.f64(this._arest);
    w.f64(this.motionless);
    w.f64(this.shaking);
    w.f64(this._catch_time);
    w.f64(this._catch_time_max);
    w.f64(this.dismiss_time);
    w.f64(this._invisible);
    w.f64(this._invulnerable);
    w.f64(this._blinking);
    w.f64(this.jumping.x);
    w.f64(this.jumping.y);
    w.f64(this.jumping.z);
    w.f64(this.jumping.t);
    w.f64(this.ground_y);
    w.f64(this.prev_ground_y);
    w.f64(this.aabb_min_x);
    w.f64(this.aabb_max_x);
    w.f64(this.aabb_min_z);
    w.f64(this.aabb_max_z);
    w.f64(this.l_len);
    w.f64(this.r_len);
    w.f64(this.stat_bar ?? NaN);
    this._hp_r_tick.write(w);
    this._mp_r_tick.write(w);
    this._resting_tick.write(w);
    this._toughness_r_tick.write(w);
    this._fall_r_tick.write(w);
    this._defend_r_tick.write(w);
    w.f64(this.bounced);
    w.f64(this.lying_a_count);
    w.f64(this.lying_d_count);
    w.f64(this.lying_c_count);
    w.f64(this.drop_hurted);
    w.f64(this.is_on_ground);
    w.f64(this.name_visible);
    w.f64(this.wakeup_invuln);
    w.f64(this.dead_gone);
    w.f64(this.ctrl_visible);
    w.f64(this.dropping);
    w.f64(this._motionless_ticks);
    w.f64(this.land_vx);
    w.f64(this.land_vy);
    w.f64(this.land_vz);
    w.f64(this.id);
    w.f64(this._team);
    w.f64(this.catching?.id ?? 0);
    w.f64(this.catcher?.id ?? 0);
    w.f64(this.bearer?.id ?? 0);
    w.f64(this.holding?.id ?? 0);
    w.f64(this._frame_num(this.frame));
    w.f64(this._frame_num(this.prev_frame));
    w.f64(this._frame_num_by_id(this._landing_frame));
    w.f64(this._after_blink_code());
    w.f64(this.lfw.datas.data_num(this._data));
    w.f64(this.dismiss_data ? this.lfw.datas.data_num(this.dismiss_data) : -1);
    w.f64(this.transforms?.[0] ? this.lfw.datas.data_num(this.transforms[0]) : -1);
    w.f64(this.transforms?.[1] ? this.lfw.datas.data_num(this.transforms[1]) : -1);
    w.f64(this.dead_join);
    w.f64(this.dead_join_hp);
    w.f64(this.dead_join_team);
    w.f64(this.dead_join_reserve);
    w.u32_arr(this.copies)
    w.u32_arr(this.emitters)
    w.u16(this.fuse_bys.length);
    for (const e of this.fuse_bys) w.u32(e.id);
    w.str(this._name ?? '');
    w.u16(this.marks.size);
    for (const [k, v] of this.marks) {
      w.str(k);
      w.str(v);
    }
    w.u8(this.ctrl.kind);
    w.str(this.ctrl.player_id ?? "");
    this.ctrl.write(w);

    const state_code = this._state?.state ?? null;
    if (state_code === null) w.u8(0);
    else if (typeof state_code === "number") { w.u8(1); w.f64(state_code); }
    else { w.u8(2); w.str(state_code); }

    if (this.drink) { w.u8(1); this.drink.write(w); } else w.u8(0);

    w.u16(this.vrests.size);
    for (const [aid, uid] of this.vrests) { w.u32(aid); w.u32(uid); }

    w.u32_arr(this.collision_ids);
    w.u32_arr(this.collided_ids);
    w.u32(this.blockers.size);
    for (const id of this.blockers) w.u32(id);
    w.u32(this.superpunchs.size);
    for (const id of this.superpunchs) w.u32(id);
    w.u8(this.cpoint_dirty);
    w.u16(this._opoints.length);
    for (const [opoint, elapsed] of this._opoints) {
      w.f64(this.lfw.datas.opoint_num(opoint));
      w.f64(elapsed);
    }
    w.u32(this.world.terrain.terrain_num(this.terrain));
  }
  read(r: ByteReader): void {
    this.wait = r.f64();
    this.variant = r.f64();
    this.transform_index = r.f64();
    this._lifetime = r.f64();
    this._spawn_time = r.f64();
    this._reserve = r.f64();
    this._mounted = r.f64();
    this._ghosted = r.f64();
    this._resting = r.f64();
    this._resting_max = r.f64();
    this._toughness = r.f64();
    this._toughness_max = r.f64();
    this._toughness_r_value = r.f64();
    this._toughness_resting = r.f64();
    this._toughness_resting_max = r.f64();
    this._fall_value = r.f64();
    this._fall_value_max = r.f64();
    this._fall_r_value = r.f64();
    this._defend_value = r.f64();
    this._defend_value_max = r.f64();
    this._defend_r_value = r.f64();
    this._defend_ratio = r.f64();
    this.fallinjury = r.f64();
    this.throwinjury = r.f64();
    this.facing = r.f64() as TFace;
    this.x = r.f64();
    this.y = r.f64();
    this.z = r.f64();
    this.prev_x = r.f64();
    this.prev_y = r.f64();
    this.prev_z = r.f64();
    this.vx = r.f64();
    this.vy = r.f64();
    this.vz = r.f64();
    this.prev_vx = r.f64();
    this.prev_vy = r.f64();
    this.prev_vz = r.f64();
    this._mp = r.f64();
    this._mp_max = r.f64();
    this._hp = r.f64();
    this._hp_r = r.f64();
    this._hp_max = r.f64();
    this._arest = r.f64();
    this.motionless = r.f64();
    this.shaking = r.f64();
    this._catch_time = r.f64();
    this._catch_time_max = r.f64();
    this.dismiss_time = r.f64();
    this._invisible = r.f64();
    this._invulnerable = r.f64();
    this._blinking = r.f64();
    this.jumping.x = r.f64();
    this.jumping.y = r.f64();
    this.jumping.z = r.f64();
    this.jumping.t = r.f64();
    this.ground_y = r.f64();
    this.prev_ground_y = r.f64();
    this.aabb_min_x = r.f64();
    this.aabb_max_x = r.f64();
    this.aabb_min_z = r.f64();
    this.aabb_max_z = r.f64();
    this.l_len = r.f64();
    this.r_len = r.f64();
    this.stat_bar = r.f64();
    this._hp_r_tick.read(r);
    this._mp_r_tick.read(r);
    this._resting_tick.read(r);
    this._toughness_r_tick.read(r);
    this._fall_r_tick.read(r);
    this._defend_r_tick.read(r);
    this.bounced = r.f64();
    this.lying_a_count = r.f64();
    this.lying_d_count = r.f64();
    this.lying_c_count = r.f64();
    this.drop_hurted = r.f64();
    this.is_on_ground = r.f64();
    this.name_visible = r.f64();
    this.wakeup_invuln = r.f64();
    this.dead_gone = r.f64();
    this.ctrl_visible = r.f64();
    this.dropping = r.f64();
    this._motionless_ticks = r.f64();
    this.land_vx = r.f64();
    this.land_vy = r.f64();
    this.land_vz = r.f64();
    this.id = r.f64();
    this._team = r.f64();
    this.catching = this.world.find_entity(r.f64()) ?? null;
    this.catcher = this.world.find_entity(r.f64()) ?? null;
    this.bearer = this.world.find_entity(r.f64()) ?? null;
    this.holding = this.world.find_entity(r.f64()) ?? null;
    const frame_num = r.f64();
    const prev_frame_num = r.f64();
    const landing_frame_num = r.f64();
    const after_blink_code = r.f64();
    const data_num = r.f64();
    const dismiss_data_num = r.f64();
    const transform_0_num = r.f64();
    const transform_1_num = r.f64();
    this.dead_join = r.f64();
    this.dead_join_hp = r.f64();
    this.dead_join_team = r.f64();
    this.dead_join_reserve = r.f64();

    const data = this.lfw.datas.data_at(data_num);
    if (data) this._data = data;
    this.frame = this._frame_at(frame_num, this.frame);
    this.prev_frame = this._frame_at(prev_frame_num, this.prev_frame);
    this._landing_frame = this._frame_id_at(landing_frame_num);
    this._after_blink = this._after_blink_from(after_blink_code);
    this.dismiss_data = this.lfw.datas.data_at(dismiss_data_num) ?? null;
    const d0 = this.lfw.datas.data_at(transform_0_num);
    const d1 = this.lfw.datas.data_at(transform_1_num);
    this.transforms = d0 && d1 ? [d0, d1] : null;
    this.armor = this._data.base.armor || null;

    r.u32_arr(this.copies);
    r.u32_arr(this.emitters);

    const fuse_bys_n = r.u16();
    this.fuse_bys.length = 0;
    for (let i = 0; i < fuse_bys_n; i++) {
      const e = this.world.find_entity(r.u32());
      if (e) this.fuse_bys.push(e);
    }
    const name = r.str();
    this._name = name || null;
    const marks_n = r.u16();
    this.marks.clear();
    for (let i = 0; i < marks_n; i++) {
      const k = r.str();
      const v = r.str();
      this.marks.set(k, v);
    }
    const ctrl_kind = r.u8() as TControllerKind;
    const ctrl_player_id = r.str();
    const curr = this.ctrl;
    if (curr.kind === ctrl_kind && curr.player_id === ctrl_player_id) {
      curr.read(r);
    } else {
      this.lfw.factory.release_ctrl(curr);
      const next = acquire_ctrl_by_kind(this.lfw.factory, this, ctrl_kind, ctrl_player_id);
      next.read(r);
      this.adopt_ctrl(next);
    }

    const state_tag = r.u8();
    if (state_tag === 0) this._state = null;
    else if (state_tag === 1) {
      const code = r.f64();
      this._state = this._states.get(code) ?? this._states.fallback(this._data.type, code);
    } else {
      this._state = this._states.get(r.str()) ?? null;
    }

    if (r.u8()) {
      if (!this.drink && this._data.base.drink) this.drink = new DrinkInfo(this._data.base.drink);
      this.drink!.read(r);
    } else {
      this.drink = null;
    }

    const vrests_n = r.u16();
    this.vrests.clear();
    for (let i = 0; i < vrests_n; i++) {
      const aid = r.u32();
      const uid = r.u32();
      this.vrests.set(aid, uid);
    }
    r.u32_arr(this.collision_ids);
    r.u32_arr(this.collided_ids);
    const blockers_n = r.u32();
    this.blockers.clear();
    for (let i = 0; i < blockers_n; i++) this.blockers.add(r.u32());
    const superpunchs_n = r.u32();
    this.superpunchs.clear();
    for (let i = 0; i < superpunchs_n; i++) this.superpunchs.add(r.u32());
    this.cpoint_dirty = r.u8() ? 1 : 0;
    const opoints_n = r.u16();
    this._opoints.length = 0;
    for (let i = 0; i < opoints_n; i++) {
      const opoint_num = r.f64();
      const elapsed = r.f64();
      const opoint = this.lfw.datas.opoint_at(opoint_num);
      if (opoint) this._opoints.push([opoint, elapsed]);
    }
    this.terrain = this.world.terrain.terrain_at(r.u32()) ?? this.world.terrain.base;
  }
  to_list_snapshot(copies: number[], emitters: number[], fuse_bys: number[]): void {
    copies.length = 0;
    for (const id of this.copies) copies.push(id);
    emitters.length = 0;
    for (let i = 0; i < this.emitters.length; i++) emitters.push(this.emitters[i]);
    fuse_bys.length = 0;
    for (const e of this.fuse_bys) fuse_bys.push(e.id);
  }

  read_list_snapshot(copies: readonly number[], emitters: readonly number[], fuse_bys: readonly number[]): void {
    this.copies.length = 0;
    for (const id of copies) this.copies.push(id);
    this.emitters.length = 0;
    for (const id of emitters) this.emitters.push(id);
    this.fuse_bys.length = 0;
    for (const id of fuse_bys) {
      const e = this.world.find_entity(id);
      if (e) this.fuse_bys.push(e);
    }
  }

  to_snapshot(nums: number[], i: number, strs: string[], j: number): void {
    nums[i + NSlot.WAIT] = this.wait;
    nums[i + NSlot.VARIANT] = this.variant;
    nums[i + NSlot.TRANSFORM_INDEX] = this.transform_index;
    nums[i + NSlot.LIFETIME] = this._lifetime;
    nums[i + NSlot.SPAWN_TIME] = this._spawn_time;
    nums[i + NSlot.RESERVE] = this._reserve;
    nums[i + NSlot.MOUNTED] = this._mounted;
    nums[i + NSlot.GHOSTED] = this._ghosted;
    nums[i + NSlot.RESTING] = this._resting;
    nums[i + NSlot.RESTING_MAX] = this._resting_max;
    nums[i + NSlot.TOUGHNESS] = this._toughness;
    nums[i + NSlot.TOUGHNESS_MAX] = this._toughness_max;
    nums[i + NSlot.TOUGHNESS_R_VALUE] = this._toughness_r_value;
    nums[i + NSlot.TOUGHNESS_RESTING] = this._toughness_resting;
    nums[i + NSlot.TOUGHNESS_RESTING_MAX] = this._toughness_resting_max;
    nums[i + NSlot.FALL_VALUE] = this._fall_value;
    nums[i + NSlot.FALL_VALUE_MAX] = this._fall_value_max;
    nums[i + NSlot.FALL_R_VALUE] = this._fall_r_value;
    nums[i + NSlot.DEFEND_VALUE] = this._defend_value;
    nums[i + NSlot.DEFEND_VALUE_MAX] = this._defend_value_max;
    nums[i + NSlot.DEFEND_R_VALUE] = this._defend_r_value;
    nums[i + NSlot.DEFEND_RATIO] = this._defend_ratio;
    nums[i + NSlot.FALLINJURY] = this.fallinjury;
    nums[i + NSlot.THROWINJURY] = this.throwinjury;
    nums[i + NSlot.FACING] = this.facing;
    nums[i + NSlot.POS_X] = this.x;
    nums[i + NSlot.POS_Y] = this.y;
    nums[i + NSlot.POS_Z] = this.z;
    nums[i + NSlot.PREV_POS_X] = this.prev_x;
    nums[i + NSlot.PREV_POS_Y] = this.prev_y;
    nums[i + NSlot.PREV_POS_Z] = this.prev_z;
    nums[i + NSlot.VEL_X] = this.vx;
    nums[i + NSlot.VEL_Y] = this.vy;
    nums[i + NSlot.VEL_Z] = this.vz;
    nums[i + NSlot.PREV_VEL_X] = this.prev_vx;
    nums[i + NSlot.PREV_VEL_Y] = this.prev_vy;
    nums[i + NSlot.PREV_VEL_Z] = this.prev_vz;
    nums[i + NSlot.MP] = this._mp;
    nums[i + NSlot.MP_MAX] = this._mp_max;
    nums[i + NSlot.HP] = this._hp;
    nums[i + NSlot.HP_R] = this._hp_r;
    nums[i + NSlot.HP_MAX] = this._hp_max;
    nums[i + NSlot.AREST] = this._arest;
    nums[i + NSlot.MOTIONLESS] = this.motionless;
    nums[i + NSlot.SHAKING] = this.shaking;
    nums[i + NSlot.CATCH_TIME] = this._catch_time;
    nums[i + NSlot.CATCH_TIME_MAX] = this._catch_time_max;
    nums[i + NSlot.DISMISS_TIME] = this.dismiss_time;
    nums[i + NSlot.INVISIBLE_DURATION] = this._invisible;
    nums[i + NSlot.INVULNERABLE_DURATION] = this._invulnerable;
    nums[i + NSlot.BLINKING_DURATION] = this._blinking;
    nums[i + NSlot.JUMP_X] = this.jumping.x;
    nums[i + NSlot.JUMP_Y] = this.jumping.y;
    nums[i + NSlot.JUMP_Z] = this.jumping.z;
    nums[i + NSlot.JUMP_T] = this.jumping.t;
    nums[i + NSlot.GROUND_Y] = this.ground_y;
    nums[i + NSlot.PREV_GROUND_Y] = this.prev_ground_y;
    nums[i + NSlot.AABB_MIN_X] = this.aabb_min_x;
    nums[i + NSlot.AABB_MAX_X] = this.aabb_max_x;
    nums[i + NSlot.AABB_MIN_Z] = this.aabb_min_z;
    nums[i + NSlot.AABB_MAX_Z] = this.aabb_max_z;
    nums[i + NSlot.L_LEN] = this.l_len;
    nums[i + NSlot.R_LEN] = this.r_len;
    nums[i + NSlot.STAT_BAR_TYPE] = this.stat_bar ?? NaN;
    this._hp_r_tick.write_nums(nums, i + NSlot.HP_R_TICK_VALUE);
    this._mp_r_tick.write_nums(nums, i + NSlot.MP_R_TICK_VALUE);
    this._resting_tick.write_nums(nums, i + NSlot.RESTING_TICK_VALUE);
    this._toughness_r_tick.write_nums(nums, i + NSlot.TOUGHNESS_R_TICK_VALUE);
    this._fall_r_tick.write_nums(nums, i + NSlot.FALL_R_TICK_VALUE);
    this._defend_r_tick.write_nums(nums, i + NSlot.DEFEND_R_TICK_VALUE);
    nums[i + NSlot.BOUNCED] = this.bounced;
    nums[i + NSlot.LYING_A_COUNT] = this.lying_a_count;
    nums[i + NSlot.LYING_D_COUNT] = this.lying_d_count;
    nums[i + NSlot.LYING_C_COUNT] = this.lying_c_count;
    nums[i + NSlot.DROP_HURTED] = this.drop_hurted;
    nums[i + NSlot.DROPPING] = this.dropping;
    nums[i + NSlot.IS_ON_GROUND] = this.is_on_ground;
    nums[i + NSlot.NAME_VISIBLE] = this.name_visible;
    nums[i + NSlot.WAKEUP_INVULN] = this.wakeup_invuln;
    nums[i + NSlot.DEAD_GONE] = this.dead_gone;
    nums[i + NSlot.CTRL_VISIBLE] = this.ctrl_visible;
    nums[i + NSlot.MOTIONLESS_TICKS] = this._motionless_ticks;
    nums[i + NSlot.LANDING_VEL_X] = this.land_vx;
    nums[i + NSlot.LANDING_VEL_Y] = this.land_vy;
    nums[i + NSlot.LANDING_VEL_Z] = this.land_vz;
    nums[i + NSlot.ID] = this.id;
    nums[i + NSlot.CATCHING_ID] = this.catching?.id ?? 0;
    nums[i + NSlot.CATCHER_ID] = this.catcher?.id ?? 0;
    nums[i + NSlot.BEARER_ID] = this.bearer?.id ?? 0;
    nums[i + NSlot.HOLDING_ID] = this.holding?.id ?? 0;
    nums[i + NSlot.TEAM] = this._team;

    nums[i + NSlot.DATA] = this.lfw.datas.data_num(this._data);
    nums[i + NSlot.DISMISS_DATA] = this.dismiss_data ? this.lfw.datas.data_num(this.dismiss_data) : -1;
    nums[i + NSlot.TRANSFORM_0] = this.transforms?.[0] ? this.lfw.datas.data_num(this.transforms[0]) : -1;
    nums[i + NSlot.TRANSFORM_1] = this.transforms?.[1] ? this.lfw.datas.data_num(this.transforms[1]) : -1;
    strs[j + SSlot.NAME] = this._name ?? '';
    nums[i + NSlot.FRAME] = this._frame_num(this.frame);
    nums[i + NSlot.PREV_FRAME] = this._frame_num(this.prev_frame);
    nums[i + NSlot.LANDING_FRAME] = this._frame_num_by_id(this._landing_frame);
    nums[i + NSlot.AFTER_BLINK] = this._after_blink_code();
    nums[i + NSlot.DEAD_JOIN] = this.dead_join;
    nums[i + NSlot.DEAD_JOIN_HP] = this.dead_join_hp;
    nums[i + NSlot.DEAD_JOIN_TEAM] = this.dead_join_team;
    nums[i + NSlot.DEAD_JOIN_RESERVE] = this.dead_join_reserve;
    strs[j + SSlot.MARKS] = from_str_str_map(this.marks)
  }

  read_snapshot(nums: number[], i: number, strs: string[], j: number): void {
    this.wait = nums[i + NSlot.WAIT];
    this.variant = nums[i + NSlot.VARIANT];
    this.transform_index = nums[i + NSlot.TRANSFORM_INDEX];
    this._lifetime = nums[i + NSlot.LIFETIME];
    this._spawn_time = nums[i + NSlot.SPAWN_TIME];
    this._reserve = nums[i + NSlot.RESERVE];
    this._mounted = nums[i + NSlot.MOUNTED];
    this._ghosted = nums[i + NSlot.GHOSTED];
    this._resting = nums[i + NSlot.RESTING];
    this._resting_max = nums[i + NSlot.RESTING_MAX];
    this._toughness = nums[i + NSlot.TOUGHNESS];
    this._toughness_max = nums[i + NSlot.TOUGHNESS_MAX];
    this._toughness_r_value = nums[i + NSlot.TOUGHNESS_R_VALUE];
    this._toughness_resting = nums[i + NSlot.TOUGHNESS_RESTING];
    this._toughness_resting_max = nums[i + NSlot.TOUGHNESS_RESTING_MAX];
    this._fall_value = nums[i + NSlot.FALL_VALUE];
    this._fall_value_max = nums[i + NSlot.FALL_VALUE_MAX];
    this._fall_r_value = nums[i + NSlot.FALL_R_VALUE];
    this._defend_value = nums[i + NSlot.DEFEND_VALUE];
    this._defend_value_max = nums[i + NSlot.DEFEND_VALUE_MAX];
    this._defend_r_value = nums[i + NSlot.DEFEND_R_VALUE];
    this._defend_ratio = nums[i + NSlot.DEFEND_RATIO];
    this.fallinjury = nums[i + NSlot.FALLINJURY];
    this.throwinjury = nums[i + NSlot.THROWINJURY];
    this.facing = nums[i + NSlot.FACING] as TFace;
    this.x = nums[i + NSlot.POS_X]
    this.y = nums[i + NSlot.POS_Y]
    this.z = nums[i + NSlot.POS_Z]
    this.prev_x = nums[i + NSlot.PREV_POS_X]
    this.prev_y = nums[i + NSlot.PREV_POS_Y]
    this.prev_z = nums[i + NSlot.PREV_POS_Z]
    this.vx = nums[i + NSlot.VEL_X];
    this.vy = nums[i + NSlot.VEL_Y];
    this.vz = nums[i + NSlot.VEL_Z];
    this.prev_vx = nums[i + NSlot.PREV_VEL_X];
    this.prev_vy = nums[i + NSlot.PREV_VEL_Y];
    this.prev_vz = nums[i + NSlot.PREV_VEL_Z];
    this._mp = nums[i + NSlot.MP];
    this._mp_max = nums[i + NSlot.MP_MAX];
    this._hp = nums[i + NSlot.HP];
    this._hp_r = nums[i + NSlot.HP_R];
    this._hp_max = nums[i + NSlot.HP_MAX];
    this._arest = nums[i + NSlot.AREST];
    this.motionless = nums[i + NSlot.MOTIONLESS];
    this.shaking = nums[i + NSlot.SHAKING];
    this._catch_time = nums[i + NSlot.CATCH_TIME];
    this._catch_time_max = nums[i + NSlot.CATCH_TIME_MAX];
    this.dismiss_time = nums[i + NSlot.DISMISS_TIME];
    this._invisible = nums[i + NSlot.INVISIBLE_DURATION];
    this._invulnerable = nums[i + NSlot.INVULNERABLE_DURATION];
    this._blinking = nums[i + NSlot.BLINKING_DURATION];
    this.jumping.x = nums[i + NSlot.JUMP_X];
    this.jumping.y = nums[i + NSlot.JUMP_Y];
    this.jumping.z = nums[i + NSlot.JUMP_Z];
    this.jumping.t = nums[i + NSlot.JUMP_T];
    this.ground_y = nums[i + NSlot.GROUND_Y];
    this.prev_ground_y = nums[i + NSlot.PREV_GROUND_Y];
    this.aabb_min_x = nums[i + NSlot.AABB_MIN_X];
    this.aabb_max_x = nums[i + NSlot.AABB_MAX_X];
    this.aabb_min_z = nums[i + NSlot.AABB_MIN_Z];
    this.aabb_max_z = nums[i + NSlot.AABB_MAX_Z];
    this.l_len = nums[i + NSlot.L_LEN];
    this.r_len = nums[i + NSlot.R_LEN];
    this.stat_bar = nums[i + NSlot.STAT_BAR_TYPE];
    this._hp_r_tick.read_nums(nums, i + NSlot.HP_R_TICK_VALUE);
    this._mp_r_tick.read_nums(nums, i + NSlot.MP_R_TICK_VALUE);
    this._resting_tick.read_nums(nums, i + NSlot.RESTING_TICK_VALUE);
    this._toughness_r_tick.read_nums(nums, i + NSlot.TOUGHNESS_R_TICK_VALUE);
    this._fall_r_tick.read_nums(nums, i + NSlot.FALL_R_TICK_VALUE);
    this._defend_r_tick.read_nums(nums, i + NSlot.DEFEND_R_TICK_VALUE);
    this.bounced = nums[i + NSlot.BOUNCED];
    this.lying_a_count = nums[i + NSlot.LYING_A_COUNT];
    this.lying_d_count = nums[i + NSlot.LYING_D_COUNT];
    this.lying_c_count = nums[i + NSlot.LYING_C_COUNT];
    this.drop_hurted = nums[i + NSlot.DROP_HURTED];
    this.dropping = nums[i + NSlot.DROPPING];
    this.is_on_ground = nums[i + NSlot.IS_ON_GROUND];
    this.name_visible = nums[i + NSlot.NAME_VISIBLE];
    this.wakeup_invuln = nums[i + NSlot.WAKEUP_INVULN];
    this.dead_gone = nums[i + NSlot.DEAD_GONE];
    this.ctrl_visible = nums[i + NSlot.CTRL_VISIBLE];
    this._motionless_ticks = nums[i + NSlot.MOTIONLESS_TICKS];
    this.land_vx = nums[i + NSlot.LANDING_VEL_X];
    this.land_vy = nums[i + NSlot.LANDING_VEL_Y];
    this.land_vz = nums[i + NSlot.LANDING_VEL_Z];
    this.id = nums[i + NSlot.ID];
    this.catching = this.world.find_entity(nums[i + NSlot.CATCHING_ID]) ?? null;
    this.catcher = this.world.find_entity(nums[i + NSlot.CATCHER_ID]) ?? null;
    this.bearer = this.world.find_entity(nums[i + NSlot.BEARER_ID]) ?? null;
    this.holding = this.world.find_entity(nums[i + NSlot.HOLDING_ID]) ?? null;
    this._team = nums[i + NSlot.TEAM];

    const data = this.lfw.datas.data_at(nums[i + NSlot.DATA]);
    if (data) this._data = data;
    this.frame = this._frame_at(nums[i + NSlot.FRAME], this.frame);
    this.prev_frame = this._frame_at(nums[i + NSlot.PREV_FRAME], this.prev_frame);
    this._landing_frame = this._frame_id_at(nums[i + NSlot.LANDING_FRAME]);
    this._name = strs[j + SSlot.NAME] || null;
    this._after_blink = this._after_blink_from(nums[i + NSlot.AFTER_BLINK]);
    this.dismiss_data = this.lfw.datas.data_at(nums[i + NSlot.DISMISS_DATA]) ?? null;
    const d0 = this.lfw.datas.data_at(nums[i + NSlot.TRANSFORM_0]);
    const d1 = this.lfw.datas.data_at(nums[i + NSlot.TRANSFORM_1]);
    this.transforms = d0 && d1 ? [d0, d1] : null;

    this.dead_join = nums[i + NSlot.DEAD_JOIN];
    this.dead_join_hp = nums[i + NSlot.DEAD_JOIN_HP];
    this.dead_join_team = nums[i + NSlot.DEAD_JOIN_TEAM];
    this.dead_join_reserve = nums[i + NSlot.DEAD_JOIN_RESERVE];
    read_str_str_map(strs[j + SSlot.MARKS], this.marks)
    this.armor = this._data.base.armor || null;
  }

  to_aux_snapshot(): IEntityAuxSnapshot {
    const vrests: [number, number][] = [];
    for (const [aid, uid] of this.vrests) vrests.push([aid, uid]);
    const opoints: [IOpointInfo, number][] = [];
    for (const [o, t] of this._opoints) opoints.push([o, t]);
    return {
      ctrl: this._ctrl.to_snapshot(),
      state: this._state?.state ?? null,
      drink: this.drink?.to_snapshot() ?? null,
      vrests,
      opoints,
      collision_ids: [...this.collision_ids],
      collided_ids: [...this.collided_ids],
      cpoint_dirty: this.cpoint_dirty,
      terrain: this.terrain,
    };
  }

  read_aux_snapshot(s: IEntityAuxSnapshot): this {
    if (s.drink) {
      if (!this.drink && this._data.base.drink)
        this.drink = new DrinkInfo(this._data.base.drink);
      this.drink?.from_snapshot(s.drink);
    } else {
      this.drink = null;
    }

    this.clear_v_rests();
    for (const [, uid] of s.vrests) this.add_v_rest(uid);

    this._opoints.length = 0;
    for (const [o, t] of s.opoints) this._opoints.push([o, t]);

    this.clear_collision_lists();
    for (const uid of s.collision_ids) this.add_collision_hit(uid);
    for (const uid of s.collided_ids) this.add_collided(uid);

    this.cpoint_dirty = s.cpoint_dirty ? 1 : 0;
    this.terrain = s.terrain ?? TerrainWorld.horizon;

    const state_code = s.state;
    if (state_code == null) {
      this._state = null;
    } else {
      this._state = this._states.get(state_code)
        ?? (typeof state_code === 'number'
          ? this._states.fallback(this._data.type, state_code)
          : null);
    }
    return this;
  }

  adopt_ctrl(ctrl: BaseController): this {
    this._ctrl = ctrl;
    return this;
  }

  detach_for_rollback(): this {
    this._mounted = 0;
    this.callbacks.clear();
    this.buffs.clear();
    return this;
  }

  mount_for_rollback(): this {
    if (this._mounted) return this;
    this._mounted = 1;
    this.world.add_entities(this);
    return this;
  }

  set_mark(key: string, value: string, prev?: string): boolean {
    if (prev == void 0 || this.marks.get(key) == prev) {
      this.marks.set(key, value);
      return true;
    }
    return false;
  }
  del_mark(key: string, value?: string): boolean {
    if (value == void 0 || this.marks.get(key) == value) {
      return this.marks.delete(key);
    }
    return false;
  }
}

const common_creator = (world: World, data: IEntityData, states?: States, make_ctrl?: TCtrlFactory) => {
  let ret = world.lfw.factory.acquire_entity(data.type)
  if (!ret) ret = new Entity(world, data, states, make_ctrl)
  else ret.reset(data, states, make_ctrl)
  return ret
}
Factory.register_entity(EntityEnum.Ball, common_creator);
Factory.register_entity(EntityEnum.Weapon, common_creator);
Factory.register_entity(EntityEnum.Entity, common_creator);
Factory.register_entity(EntityEnum.Fighter, common_creator);