import { Factory, type TCtrlFactory } from "../Factory";
import type { LFW } from "../LFW";
import type { World } from "../World";
import { Callbacks } from "../base";
import type { Buff } from "../buff/Buff";
import type { BaseController } from "../controller/BaseController";
import type { TControllerKind } from "../controller/IControllerSnapshot";
import { InvalidController } from "../controller/InvalidController";
import { acquire_ctrl_by_kind } from "../controller/create_ctrl_from_snapshot";
import {
  Defines,
  EMPTY_FRAME_INFO,
  EntityEnum,
  FacingFlag,
  FrameId,
  GK,
  GONE_FRAME_INFO,
  HitFlag,
  type IBdyInfo,
  type IEntityData,
  type IFrameInfo, type IItrInfo, type INextFrame, type INextFrameResult, type IOpointInfo,
  is_independent, ItrKind, type IVector3,
  type IVector3Like,
  type IVelocityInfo,
  OpointKind, OpointMultiEnum, OpointSpreading,
  SE,
  SpeedCtrl, SpeedMode,
  StateEnum,
  type TFace, type TNextFrame,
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
import { abs, clamp, eqlt, find, is_num, max, min, pow, rf, round } from "../utils";
import type { ByteReader } from "../utils/ByteReader";
import type { ByteWriter } from "../utils/ByteWriter";
import { CountdownValue } from '../utils/CountdownValue';
import { RecoveringValue } from '../utils/RecoveringValue';
import { Times } from "../utils/Times";
import { is_f_num, is_positive, is_str } from "../utils/type_check";
import { DrinkInfo } from "./DrinkInfo";
import { EnterFrameResult } from "./EnterFrameResult";
import { AFTER_BLINK_GONE, AFTER_BLINK_NONE, AFTER_BLINK_RESPAWN, FRAME_EMPTY, FRAME_GONE, FRAME_NONE } from "./EntitySnapshot";
import type { IEntityCallbacks } from "./IEntityCallbacks";
import { summary_mgr } from "./SummaryMgr";
import { calc_v } from "./calc_v";
import { as_key_role, auto_key_role, set_team } from "./entity_helper";
import { turn_face } from "./face_helper";
import { run_entity_actions } from "./entity_action_handlers";
import { is_ball_ctrl, is_fighter, is_human_ctrl } from "./type_check";
export interface IEntityRenderer {
  render(dt: number, dfactor: number): void;
}
/* TODO: Entity过于厚重了 -Gim */
export class Entity {
  static readonly TAG: string = 'Entity';
  static readonly MotionlessWaitTicks: u16 = 16;
  static readonly AirCtrlAccelRatio: f64 = 0.05;
  public lfw: LFW;
  public world: World;
  public id: u32 = 0;
  public wait: f64 = 0;
  public variant: u16 = 0;
  public transforms: [IEntityData, IEntityData] | null = null;
  public transform_index: u16 = 0
  public lifetime: f64 = 0;
  public _spawn_time: f64 = 0;
  public _render_effect_time: u32 = 0;
  public _outline_color: f64 = UNSET_NUMBER;
  public _outline_alpha: f64 = 0.8;
  public _outline_width: f64 = 1;
  public _outline_enabled: f64 = UNSET_NUMBER;
  public _mix_color: u32 = 0;
  public _mix_strength: f64 = 0;
  public _greyscale: f64 = 0;
  public prev_x: f64 = UNSET_NUMBER;
  public prev_y: f64 = UNSET_NUMBER;
  public prev_z: f64 = UNSET_NUMBER;
  public x: f64 = 0;
  public y: f64 = 0;
  public z: f64 = 0;
  public prev_vx: f64 = UNSET_NUMBER;
  public prev_vy: f64 = UNSET_NUMBER;
  public prev_vz: f64 = UNSET_NUMBER;
  public vx: f64 = 0;
  public vy: f64 = 0;
  public vz: f64 = 0;
  public land_vx: f64 = 0;
  public land_vy: f64 = 0;
  public land_vz: f64 = 0;

  /**
   * 影分身
   */
  protected readonly copies: u32[] = [];
  protected readonly vrests = new Map<u32, u32>();
  /* TODO: 我是否需要一个“物理引擎”来实现这个效果？ */
  readonly blockers = new Set<u32>();
  readonly superpunchs = new Set<u32>();
  readonly callbacks = new Callbacks<IEntityCallbacks>()
  readonly emitters: u32[] = [];

  public data: IEntityData;
  public _origin_data_uid: f64 = 0;
  public _reserve: f64 = 0;
  public mounted: u8 = 0;
  public ghosted: u8 = 0;
  public _landing_frame: string = '';
  public readonly _hp_r_tick: Times = new Times();
  public readonly _mp_r_tick: Times = new Times();
  public drink: DrinkInfo | null = null;
  public fuse_bys: Entity[] = [];
  public dismiss_time: f64 = UNSET_NUMBER;
  public dismiss_data: IEntityData | null = null;

  public stat_bar: u8 = 0;
  public _resting: CountdownValue = new CountdownValue();
  public _toughness_resting: CountdownValue = new CountdownValue();
  public _fall_value: RecoveringValue = new RecoveringValue();
  public _defend_value: RecoveringValue = new RecoveringValue();
  public _toughness_value: RecoveringValue = new RecoveringValue();

  public _defend_ratio: f64 = UNSET_NUMBER;
  public fallinjury: f64 = 0;
  public throwinjury: f64 = 0;
  /** TODO: 感觉可以考虑用scale来表达这个，这样还可以搞其他事情。 -Gim */
  public facing: TFace = 1;
  public frame: Readonly<IFrameInfo> = EMPTY_FRAME_INFO;
  public prev_frame: Readonly<IFrameInfo> = EMPTY_FRAME_INFO;
  public catching: Entity | null = null;
  public catcher: Entity | null = null;
  protected _states: States;
  protected readonly _next_frame_by_id: INextFrame = { id: '' };
  aabb_min_x: f64 = 0;
  aabb_max_x: f64 = 0;
  aabb_min_z: f64 = 0;
  aabb_max_z: f64 = 0;
  /** 在world中运算，左侧可见长度，用于判断出界 */
  l_len: f64 = 0;
  /** 在world中运算，右侧可见长度，用于判断出界 */
  r_len: f64 = 0;
  /**
   * 实体名称
   *
   * @protected
   * @type {string|null}
   */
  public _name: string | null = null;
  public _team: f64 = 0;
  public _mp: f64 = 0;
  public _mp_max: f64 = 0;
  public _hp: f64 = 0;
  public _hp_r: f64 = 0;
  public _hp_max: f64 = 0;
  public bearer: Entity | null = null;
  public holding: Entity | null = null;
  public _arest: f64 = 0;
  public motionless: f64 = 0;
  public shaking: f64 = 0;
  public _motionless_ticks: f64 = 0;

  /**
   * 燃烧/坠落状态中，本次是否已弹跳过（防止重复弹跳）
   */
  public bounced: u8 = 0;
  public lying_a_count: u32 = 0;
  public lying_d_count: u32 = 0;
  public lying_c_count: u32 = 0;
  public drop_hurted: u8 = 0;
  public dropping: u8 = 0;

  /**
   * 抓人剩余值
   *
   * 当抓住一个被击晕的人时，此值充满。
   */
  protected _catch_time: f64 = 0;
  protected _catch_time_max: f64 = UNSET_NUMBER;

  /**
   * 隐身计数，每帧-1
   *
   * @protected
   * @type {number}
   */
  protected _invisible: f64 = 0;

  /**
   * 无敌时间计数，每帧-1
   *
   * @protected
   * @type {number}
   */
  protected _invulnerable: f64 = 0;

  /**
   * 闪烁计数，每帧-1
   *
   * @protected
   * @type {number}
   */
  protected _blinking: f64 = 0;

  /**
   * 闪烁完毕后下一动作
   *
   * @protected
   * @type {string}
   */
  protected _after_blink: string = '';

  protected _state!: State_Base | null;
  public name_visible: u8 = 0;
  /** 是否有起身无敌 */
  public wakeup_invuln: u8 = 0;
  /** 死亡后是否消失 */
  public dead_gone: u8 = 0;
  public dead_join: u8 = 0;
  public dead_join_hp: f64 = UNSET_NUMBER;
  public dead_join_team: f64 = UNSET_NUMBER;
  public dead_join_reserve: f64 = UNSET_NUMBER;
  public ctrl_visible: u8 = 0;
  protected _ctrl!: BaseController;
  protected _opoints: [Readonly<IOpointInfo>, f64][] = [];
  public cpoint_dirty: u8 = 0;

  get foot_x(): f64 { return this.frame.centerx }
  get foot_y(): f64 { return this.frame.centery }

  /**
   * 当前tick碰撞信息
   *
   * - 会在update后置空
   *
   * @type {Collision[]}
   * @memberof Entity
   */
  readonly collision_ids: u32[] = [];

  /**
   * 当前tick被碰撞信息
   *
   * - 会在update后置空
   *
   * @type {Collision[]}
   * @memberof Entity
   */
  readonly collided_ids: u32[] = [];

  /**
   * 最近一次被碰撞的攻击方ID
   *
   * - 不随update清空，会一直保留到下次被碰撞或实体重置
   * - 只保留ID，不依赖 collision_store 中的碰撞对象存活
   *
   * @memberof Entity
   */
  latest_collided_attacker_id: u32 = 0;

  /**
   * 最近一次被碰撞的攻击方队伍
   *
   * - 攻击方实体已不存在时作为回退
   *
   * @memberof Entity
   */
  latest_collided_team: f64 = UNSET_NUMBER;

  public ground_y: f64 = 0;
  public prev_ground_y: f64 = 0;
  /** 是否在地面上 */
  is_on_ground: u8 = 0;

  readonly buffs = new Map<string, Buff>()
  readonly marks = new Map<string, string>();
  renderer: IEntityRenderer | undefined;
  get is_puppet(): boolean { return this.world.is_puppet(this) }
  jumping: { x: f64; y: f64; z: f64; t: f64 } = { x: 0, y: 0, z: 0, t: 0 }
  terrain: ITerrainInfo;
  protected _atom_time: f64;
  protected _from_wait_block: u8 = 0;
  get outline_color(): f64 { return this._outline_color };
  set outline_color(v: f64) { this._outline_color = v; this._render_effect_time++; }
  get outline_alpha(): f64 { return this._outline_alpha; }
  set outline_alpha(v: f64) { this._outline_alpha = v; this._render_effect_time++; }
  get outline_width(): f64 { return this._outline_width; }
  set outline_width(v: f64) { this._outline_width = v; this._render_effect_time++; }
  get outline_enabled(): f64 { return this._outline_enabled !== UNSET_NUMBER ? this._outline_enabled : this.world.settings.outline_enabled; }
  set outline_enabled(v: f64) { this._outline_enabled = v; this._render_effect_time++; }
  get mix_color(): u32 { return this._mix_color; }
  set mix_color(v: u32) { this._mix_color = v; this._render_effect_time++; }
  get mix_strength(): f64 { return this._mix_strength; }
  set mix_strength(v: f64) { this._mix_strength = v; this._render_effect_time++; }
  get greyscale(): f64 { return this._greyscale; }
  set greyscale(v: f64) { this._greyscale = v; this._render_effect_time++; }
  get origin_data_uid(): f64 { return this._origin_data_uid; };
  get group() { return this.data.base.group };
  get reserve(): f64 { return this._reserve; }
  set reserve(v: f64) { this._reserve = rf(v); }

  get toughness_resting_max(): f64 { return this._toughness_resting.max; }
  set toughness_resting_max(v: f64) { this._toughness_resting.max = rf(v); }
  get resting_max(): f64 { return this._resting.max; }
  set resting_max(v: f64) { this._resting.max = rf(v); }
  get resting(): f64 { return this._resting.value; }
  set resting(v: f64) { this._resting.value = rf(v); }
  get fall_value(): f64 { return this._fall_value.value; }
  set fall_value(v: f64) {
    const o = this._fall_value.value;
    if (o === v) return;
    this._fall_value.value = rf(v);
    if (v >= o) return;
    this.resting = this.resting_max;
    this.toughness_resting = this.toughness_resting_max;
  }

  get toughness(): f64 { return this._toughness_value.value; }
  set toughness(v: f64) {
    v = rf(v);
    if (v < 0) v = 0;
    const o = this._toughness_value.value;
    if (o === v) return;
    this._toughness_value.value = v;
    if (v < o) this.toughness_resting = this.toughness_resting_max;
  }

  get toughness_max(): f64 { return this._toughness_value.max; }
  set toughness_max(v: f64) { this._toughness_value.max = rf(v); }
  get toughness_resting(): f64 { return this._toughness_resting.value; }
  set toughness_resting(v: f64) {
    v = rf(v);
    const o = this._toughness_resting.value;
    if (o === v) return;
    this._toughness_resting.value = v;
  }
  get catch_time_max(): f64 { return this._catch_time_max !== UNSET_NUMBER ? this._catch_time_max : this.world.dataset.catch_time_max; }
  set catch_time_max(v: f64) { this._catch_time_max = rf(v); }
  get fall_value_max(): f64 { return this._fall_value.max; }
  set fall_value_max(v: f64) { this._fall_value.max = rf(v); }
  get defend_value(): f64 { return this._defend_value.value; }
  set defend_value(v: f64) {
    const o = this._defend_value.value;
    if (o === v) return;
    this._defend_value.value = rf(v);
    if (v < o) {
      this.resting = this.resting_max;
      this.toughness_resting = this.toughness_resting_max;
    }
  }
  get defend_value_max(): f64 { return this._defend_value.max; }
  set defend_value_max(v: f64) { this._defend_value.max = rf(v); }
  get defend_ratio(): f64 { return this._defend_ratio !== UNSET_NUMBER ? this._defend_ratio : this.world.dataset.defend_ratio; }
  set defend_ratio(v: f64) { this._defend_ratio = rf(v); }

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

  get mp(): f64 {
    return this._mp;
  }
  set mp(v: f64) {
    const o = this._mp;
    v = max(0, v)
    v = rf(v)
    if (o === v) return;
    this._mp = v
    if (v < o) summary_mgr.get_entity(this.id).mp_usage += o - v;
    if (v < o && !is_independent(this.team)) summary_mgr.get_team(this.team).mp_usage += o - v;
    this.callbacks.call("on_mp_changed", this, v, o);
    if (o > 0 && v <= 0) {
      const nf = this.frame.on_exhaustion ?? this.data.on_exhaustion;
      if (nf) this.enter_frame(nf);
    }
  }

  get hp_r(): f64 {
    return this._hp_r;
  }
  set hp_r(v: f64) {
    this._hp_r = rf(max(0, v))
  }

  get hp(): f64 {
    return this._hp;
  }
  set hp(v: f64) {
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
        this.data.base.brokens?.length
      ) {
        this.apply_opoints(this.data.base.brokens);
        this.play_sound(this.data.base.dead_sounds);
      }
      const nf = this.frame.on_dead ?? this.data.on_dead;
      if (nf) this.enter_frame(nf);
    }

    if (v > this._hp_r) {
      this.hp_r = v
    } else if (v <= 0) {
      this.hp_r = 0;
    }
  }
  get mp_max(): f64 {
    return this._mp_max ?? this.world.dataset.mp_max;
  }
  set mp_max(v: f64) {
    this._mp_max = rf(max(0, v))
  }

  get hp_max(): f64 {
    return this._hp_max ?? this.world.dataset.hp_max;
  }
  set hp_max(v: f64) {
    this._hp_max = rf(max(0, v))
  }

  /**
   * 所属队伍
   *
   * @type {string}
   * @memberof Entity
   */
  get team(): f64 {
    return this._team;
  }

  /**
   * 所属队伍
   *
   * @type {string}
   * @memberof Entity
   */
  set team(v: f64) {
    if (v == this._team) return;
    const o = this._team;
    this._team = v;
    this.variant = this._team >= 1 && this._team <= 8 ? this._team : 0
    this.callbacks.call("on_team_changed", this, v, o);
    ++this._render_effect_time;
  }

  get src_emitter(): u32 | undefined { return this.emitters[0] }
  get emitter(): u32 | undefined { return this.emitters[this.emitters.length - 1] }

  /**
   * 闪烁计数
   *
   * @readonly
   * @type {number}
   */
  get blinking(): f64 {
    return this._blinking;
  }
  set blinking(v: f64) {
    this._blinking = rf(max(0, v));
  }

  /**
   * 隐身计数
   *
   * @readonly
   * @type {number}
   */
  get invisible(): f64 {
    return this._invisible;
  }
  set invisible(v: f64) {
    this._invisible = rf(max(0, v));
  }

  /**
   * 无敌计数
   *
   * @readonly
   * @type {number}
   */
  get invulnerable(): f64 {
    return this._invulnerable;
  }
  set invulnerable(v: f64) {
    this._invulnerable = rf(max(0, v));
  }

  get bot_ignore(): f64 | undefined {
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

  get spawn_time(): f64 { return this._spawn_time }
  get gravity(): f64 {
    const g1 = this._state?.get_gravity?.(this);
    const g2 = this.ctrl.is_end(GK.Defend) ?
      this.dataset('gravity') :
      this.dataset('gravity_d')
    return g1 ?? g2
  }
  get itr_motionless(): f64 {
    if (this.data.type === EntityEnum.Ball)
      return this.dataset('ball_itr_motionless')
    return this.dataset('itr_motionless')
  }
  get arest(): f64 {
    return this._arest;
  }
  set arest(v: f64) {
    if (v == this._arest) return;
    this._arest = rf(v);
  }
  get weight(): f64 {
    return this.data.base.weight ?? 1;
  }
  get base_type(): u16 {
    return this.data.base.type ?? 0
  }

  get state() { return this.frame.state }
  constructor(world: World, data: IEntityData, states: States = ENTITY_STATES, make_ctrl?: TCtrlFactory) {
    this.world = world;
    this.lfw = world.lfw;
    this.data = data;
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
    this._spawn_time = 0;
    this._atom_time = world.dataset.atom_time;
    this.data = data;
    this._origin_data_uid = data.uid;
    this.id = lfw.new_id;
    this.wait = 0;
    this._motionless_ticks = 0;
    this.lifetime = 0;
    this.fallinjury = 0;
    this.ground_y = 0;
    this.prev_ground_y = 0;
    this.variant = 0;
    this.transforms = null;
    this.transform_index = 0;
    this._reserve = 0
    this.mounted = 0;
    this.ghosted = 0;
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
    this._toughness_resting.reset();
    this._toughness_resting.max = Defines.DEFAULT_TOUGHNESS_RESTING_MAX;
    this._resting.reset();
    this._resting.max = data.base.resting_max ?? this.world.dataset.resting_max;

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
    this.aabb_min_x = 0;
    this.aabb_max_x = 0;
    this.aabb_min_z = 0;
    this.aabb_max_z = 0;
    this.l_len = 0;
    this.r_len = 0;
    this.land_vx = 0;
    this.land_vy = 0;
    this.land_vz = 0;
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
    this._hp_r_tick.reborn();
    this._hp_r_tick.max = this.dataset('hp_r_ticks')
    this._hp_r_tick.value = 0;

    this._mp_r_tick.reborn();
    this._mp_r_tick.max = this.dataset('mp_r_ticks')
    this._mp_r_tick.value = 0;

    this._fall_value.reset();
    this._fall_value.max = data.base.fall_value_max ?? this.world.dataset.fall_value_max;
    this._fall_value.delta = this.dataset('fall_r_value');
    this._fall_value.ticks = this.dataset('fall_r_ticks');

    this._defend_value.reset();
    this._defend_value.max = data.base.defend_value_max ?? this.world.dataset.defend_value_max;
    this._defend_value.delta = this.dataset('defend_r_value');
    this._defend_value.ticks = this.dataset('defend_r_ticks');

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
    this.clear_latest_collided();
    this._outline_color = UNSET_NUMBER;
    this._outline_alpha = 0.8;
    this._outline_width = 1;
    this._outline_enabled = UNSET_NUMBER;
    this._mix_color = 0;
    this._mix_strength = 0;
    this._greyscale = 0;
    this._render_effect_time = 0;
    auto_key_role(this);
  }
  reset_armor() {
    const { armor } = this.data.base
    this._toughness_resting.reset();
    this.toughness_resting_max = armor?.toughness_resting ?? 0;
    this._toughness_value.reset();
    this._toughness_value.delta = armor?.toughness_r_value ?? this.dataset('toughness_r_value');
    this._toughness_value.ticks = armor?.toughness_r_tick ?? this.dataset('toughness_r_tick');
    this.toughness_max = armor?.toughness ?? 0;
    this.toughness = this.toughness_max;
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
    this._catch_time = v;
    return this;
  }
  find_auto_frame(): IFrameInfo {
    return (
      this._state?.get_auto_frame?.(this) ?? this.data.frames["0"] ?? this.frame
    );
  }

  set_state(state_code: number): void {
    const v = this._states.get(state_code) || this._states.fallback(this.data.type, state_code);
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
            enemies = this.world.alive_enemies(this.team);
            if (skip_zero && !enemies.length) break;
            count = clamp(enemies.length, min, max);
            break;
          case OpointMultiEnum.AccordingAllies:
            allies = this.world.alive_allies(this.team, this.src_emitter ?? this.id);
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
      const latest_id = emitter.collided_ids[emitter.collided_ids.length - 1];
      const last_collision = emitter.world.collision_store.get(latest_id);
      const attacker =
        emitter.world.find_entity(emitter.latest_collided_attacker_id) ??
        last_collision?.attacker;
      const attacker_id =
        attacker?.id ||
        emitter.latest_collided_attacker_id ||
        last_collision?.aid ||
        0;
      if (attacker_id) {
        this.emitters[0] = attacker_id;
        this.emitters.length = 1;
        set_team(
          this,
          attacker?.team ??
          (emitter.latest_collided_team !== UNSET_NUMBER
            ? emitter.latest_collided_team
            : emitter.team)
        );
      } else {
        this.emitters[0] = emitter.id;
        this.emitters.length = 1;
        set_team(this, emitter.team);
      }
      this.facing = emitter.facing;
    } else {
      this.emitters.push(...emitter.emitters, emitter.id);
      set_team(this, emitter.team);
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
    if (this.mounted) return this;
    this._spawn_time = this.world.game_time;
    this.mounted = 1;
    // 参数优先；未指定时使用数据里的 ghosted（残影数据）
    this.ghosted = (ghost ?? this.data.base.ghosted) ? 1 : 0;
    if (this.ghosted) this.motionless = this.shaking = 0;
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
  get dvx(): f64 | undefined {
    const { dvx: v } = this.frame;
    return v ? v * (this.dataset("fvx_f") as number) : v;
  }
  get dvy(): f64 | undefined {
    const { dvy: v } = this.frame;
    return v ? v * (this.dataset("fvy_f") as number) : v;
  }
  get dvz(): f64 | undefined {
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
  recover_toughness(): void {
    if (this._toughness_resting.value > 0) {
      this._toughness_resting.update(this._atom_time, !!this.frame.toughness_recover);
      return;
    }
    this._toughness_value.update(this._atom_time);
  }
  recover_defend_value(): void {
    this._defend_value.update(this._atom_time);
  }

  stat_recovering(): void {
    if (this._resting.value > 0) {
      this._resting.update(this._atom_time, !!this.frame.stat_recover);
      return;
    }
    this._fall_value.update(this._atom_time);
    this.recover_defend_value();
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
    set_team(holding, this.team);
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
    this.lifetime += this._atom_time;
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
    this.recover_toughness();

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
    const { result } = this.ctrl.update();
    if (result) {
      this.handle_next_frame_result(result);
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
    this.lifetime += this._atom_time;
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

      this.play_sound(this.data.base.drop_sounds);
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
      const { injury, shaking, motionless } = cp_a;
      if (injury) {
        const prev_hp = this.hp;
        this.hp -= injury;
        this.hp_r -= injury * (1 - this.dataset('hp_recoverability'))
        const damage = prev_hp - this.hp;
        if (damage > 0) summary_mgr.apply_damage(cer, damage, this, prev_hp);
      }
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
    const { cpoint: cpoint_a } = this.frame;

    if (!cpoint_a) {
      this.set_catching(null);
      this.enter_frame(Defines.NEXT_FRAME_AUTO);
      return true;
    }

    const { throwvx, throwvy, throwvz, decrease = 0, releasable } = cpoint_a;

    if (decrease) {
      this.add_catch_time(-decrease * this._atom_time * 0.5);
      if (releasable && this._catch_time < 0) {
        this.set_catching(null);
        this.enter_frame(Defines.NEXT_FRAME_AUTO);
        catching.catcher = null;
        catching.enter_frame(catching.get_caught_end_frame());
        return true;
      }
    }

    if (cpoint_a.actions?.length && run_entity_actions(cpoint_a.actions, this)) return true;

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
      [this.data, data] :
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
    this.clear_latest_collided();
    this.cpoint_dirty = 0;
    this.drink = null;
    this.frame = EMPTY_FRAME_INFO;
    this.prev_frame = EMPTY_FRAME_INFO;
    this._state = null;
    if (this._ctrl) this.lfw.factory.release_ctrl(this._ctrl);
    this._ctrl = this.lfw.factory.acquire_ctrl(InvalidController, "", this);
  }
  release(): void {
    if (!this.mounted) return;
    this.bearer?.drop_holding();
    this.catcher?.drop_catching();
    this.clean_holding()
    this.clean_catching()

    this.mounted = 0;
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
    return ret | this.data.type;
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
    set_team(this, bearer.team);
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
    const target = (weaponact && this.data.frames[weaponact])
      ? weaponact
      : this.data.indexes?.on_hands?.[0];
    if (target && target !== this.frame.id) {
      this.enter_frame_by_id(target);
    }

    const weight = this.data.base.weight || 1;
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

  private _write_frame_ref(w: ByteWriter, frame: Readonly<IFrameInfo>): void {
    if (frame === EMPTY_FRAME_INFO) { w.f64(FRAME_EMPTY); return; }
    if (frame === GONE_FRAME_INFO) { w.f64(FRAME_GONE); return; }
    const uid = frame.uid;
    w.f64(Number.isInteger(uid) && uid >= 0 ? uid : FRAME_NONE);
  }

  private _read_frame_ref(r: ByteReader, fallback: Readonly<IFrameInfo>): Readonly<IFrameInfo> {
    const uid = r.f64();
    if (uid === FRAME_EMPTY) return EMPTY_FRAME_INFO;
    if (uid === FRAME_GONE) return GONE_FRAME_INFO;
    if (uid < 0) return fallback;
    return this.lfw.datas.frame_by_uid(uid) ?? fallback;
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
    const ret = this.data.frames[id]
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
    const prev = this.data;
    this.data = data;
    this.reset_armor()
    this.callbacks.call("on_data_changed", this.data, prev, this)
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
  add_collided(uid: number, attacker_id: number = 0, team: number = UNSET_NUMBER) {
    const store = this.world.collision_store;
    store.retain(uid);
    this.collided_ids.push(uid);
    const c = store.get(uid);
    const aid = attacker_id || c?.aid || c?.attacker?.id || 0;
    if (!aid) return;
    this.latest_collided_attacker_id = aid;
    const t = team !== UNSET_NUMBER ? team : c?.attacker?.team;
    if (t !== undefined) this.latest_collided_team = t;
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
  private clear_latest_collided() {
    this.latest_collided_attacker_id = 0;
    this.latest_collided_team = UNSET_NUMBER;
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
    w.f64(this.lifetime);
    w.f64(this._spawn_time);
    w.f64(this._reserve);
    w.f64(this.mounted);
    w.f64(this.ghosted);
    this._resting.write(w);
    this._toughness_value.write(w);
    this._toughness_resting.write(w);
    this._fall_value.write(w);
    this._defend_value.write(w);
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
    w.f64(this._render_effect_time);
    w.f64(this._outline_color);
    w.f64(this._outline_alpha);
    w.f64(this._outline_width);
    w.f64(this._outline_enabled);
    w.f64(this._mix_color);
    w.f64(this._mix_strength);
    w.f64(this._greyscale);
    w.f64(this.catching?.id ?? 0);
    w.f64(this.catcher?.id ?? 0);
    w.f64(this.bearer?.id ?? 0);
    w.f64(this.holding?.id ?? 0);
    this._write_frame_ref(w, this.frame);
    this._write_frame_ref(w, this.prev_frame);
    w.str(this._landing_frame);
    w.f64(this._after_blink_code());
    w.f64(this.data.uid);
    w.f64(this._origin_data_uid);
    w.f64(this.dismiss_data ? this.dismiss_data.uid : -1);
    w.f64(this.transforms?.[0] ? this.transforms[0].uid : -1);
    w.f64(this.transforms?.[1] ? this.transforms[1].uid : -1);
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
    w.u32(this.latest_collided_attacker_id);
    w.f64(this.latest_collided_team);
    w.u32_set(this.blockers);
    w.u32_set(this.superpunchs);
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
    this.lifetime = r.f64();
    this._spawn_time = r.f64();
    this._reserve = r.f64();
    this.mounted = r.f64();
    this.ghosted = r.f64();
    this._resting.read(r);
    this._toughness_value.read(r);
    this._toughness_resting.read(r);
    this._fall_value.read(r);
    this._defend_value.read(r);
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
    this._render_effect_time = r.f64();
    this._outline_color = r.f64();
    this._outline_alpha = r.f64();
    this._outline_width = r.f64();
    this._outline_enabled = r.f64();
    this._mix_color = r.f64();
    this._mix_strength = r.f64();
    this._greyscale = r.f64();
    this.catching = this.world.find_entity(r.f64()) ?? null;
    this.catcher = this.world.find_entity(r.f64()) ?? null;
    this.bearer = this.world.find_entity(r.f64()) ?? null;
    this.holding = this.world.find_entity(r.f64()) ?? null;
    const frame = this._read_frame_ref(r, this.frame);
    const prev_frame = this._read_frame_ref(r, this.prev_frame);
    const landing_frame = r.str();
    const after_blink_code = r.f64();
    const data_num = r.f64();
    const origin_data_uid = r.f64();
    const dismiss_data_num = r.f64();
    const transform_0_num = r.f64();
    const transform_1_num = r.f64();
    this.dead_join = r.f64();
    this.dead_join_hp = r.f64();
    this.dead_join_team = r.f64();
    this.dead_join_reserve = r.f64();

    const data = this.lfw.datas.data_at(data_num);
    if (data) this.data = data;
    this._origin_data_uid = origin_data_uid;
    this.frame = frame;
    this.prev_frame = prev_frame;
    this._landing_frame = landing_frame;
    this._after_blink = this._after_blink_from(after_blink_code);
    this.dismiss_data = this.lfw.datas.data_at(dismiss_data_num) ?? null;
    const d0 = this.lfw.datas.data_at(transform_0_num);
    const d1 = this.lfw.datas.data_at(transform_1_num);
    this.transforms = d0 && d1 ? [d0, d1] : null;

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
    let ctrl = this.ctrl;
    if (ctrl.kind === ctrl_kind && ctrl.player_id === ctrl_player_id) {
      ctrl.read(r);
    } else {
      this.lfw.factory.release_ctrl(ctrl);
      ctrl = acquire_ctrl_by_kind(this.lfw.factory, this, ctrl_kind, ctrl_player_id);
      ctrl.read(r);
      this.adopt_ctrl(ctrl);
    }
    ctrl.player_id = ctrl_player_id;
    ctrl.player = this.lfw.players.get(ctrl_player_id);

    const state_tag = r.u8();
    if (state_tag === 0) this._state = null;
    else if (state_tag === 1) {
      const code = r.f64();
      this._state = this._states.get(code) ?? this._states.fallback(this.data.type, code);
    } else {
      this._state = this._states.get(r.str()) ?? null;
    }

    if (r.u8()) {
      if (!this.drink && this.data.base.drink) this.drink = new DrinkInfo(this.data.base.drink);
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
    this.latest_collided_attacker_id = r.u32();
    this.latest_collided_team = r.f64();
    r.u32_set(this.blockers);
    r.u32_set(this.superpunchs);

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
  adopt_ctrl(ctrl: BaseController): this {
    this._ctrl = ctrl;
    return this;
  }

  detach_for_rollback(): this {
    this.mounted = 0;
    this.callbacks.clear();
    this.buffs.clear();
    this.clear_collision_lists();
    this.clear_latest_collided();
    this.clear_v_rests();
    return this;
  }

  mount_for_rollback(): this {
    if (this.mounted) return this;
    this.mounted = 1;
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
