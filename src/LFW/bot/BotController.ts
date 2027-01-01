import { FSM } from "../base/FSM";
import { BaseController } from "../controller/BaseController";
import { ControllerKind, type TControllerKind } from "../controller/IControllerSnapshot";
import {
  AGK,
  BotDataSet,
  BotRayTarget as BRT,
  BSE,
  Defines as D,
  Difficulty,
  DIFFICULTY_MAX,
  GK,
  HitFlag,
  OID,
  StateEnum,
  UNSET_NUMBER,
  WT,
  type IBotAction, type IBotData, type IBotRay,
  type LGK,
  type TFace
} from "../defines";
import { ThreatKind as TK } from "../defines/ThreatKind";
import type { Entity } from "../entity/Entity";
import { is_ball, is_fighter, is_human_ctrl, is_weapon } from "../entity/type_check";
import { closer_one } from "../helper";
import { manhattan_xz } from "../helper/manhattan_xz";
import type { ByteReader } from "../utils/ByteReader";
import type { ByteWriter } from "../utils/ByteWriter";
import { abs, between, max, round } from '../utils/math/base';
import { clamp } from '../utils/math/clamp';
import { rf } from '../utils/math/round_float';
import { NearestTargets } from "./NearestTargets";
import {
  can_drink_entity,
  can_drop_key_for,
  is_drink_full_for,
  should_drop_drink_for,
} from "./drink_helper";
import { BotState_Avoiding } from './state/BotState_Avoiding';
import { BotState_Attacking } from './state/BotState_Attacking';
import { BotState_Chasing } from './state/BotState_Chasing';
import { BotState_Dead } from "./state/BotState_Dead";
import { BotState_Drinking } from "./state/BotState_Drinking";
import { BotState_Following } from "./state/BotState_Following";
import { BotState_Idle } from './state/BotState_Idle';
import { BotState_Lying } from './state/BotState_Lying';
import { BotState_Picking } from './state/BotState_Picking';
import { BotState_Spacing } from './state/BotState_Spacing';
import { BotState_StageEnd } from "./state/BotState_StageEnd";
import { BotTerrain, step_probe_new } from "./terrain/BotTerrain";
import { is_ray_hit } from "./utils/is_ray_hit";

export enum BotBehavior {
  Stay = 'Stay',
  Move = 'Move',
  Follow = 'Follow',
}
const NEAR_SCAN_RADIUS = 250;
/** 近处探测距离：查墙、查台阶 */
const PROBE_NEAR = 8;
/** 远处探测距离：只查悬崖、大落差（斜坡的坡度会被误判成墙，所以远处不查 blocked） */
const PROBE_FAR = 28;
/** 允许直接走下去的最大落差；再大就当成深渊，不主动往下跳 */
const MAX_STEP_DOWN = 160;
/** 连续卡住多少帧开始绕行 */
const STUCK_TIME = 8;
/** 连续卡住多少帧尝试起跳爬台 */
const STUCK_CLIMB_TIME = 16;
/** 连续卡住多少帧放弃目标 */
const STUCK_GIVEUP_TIME = 45;
/** 起跳需要保持按跳键的帧数（角色时长决定跳跃高度） */
const JUMP_HOLD_FRAMES = 6;
/** 判定为不可达后，多少帧内不再追同一个目标 */
const UNREACHABLE_COOLDOWN = 120;
/** 尝试爬台时向前探测的距离（身体有宽度，别只探脚底那一点） */
const CLIMB_PROBES = [12, 24, 36] as const;
const Z_ALIGN_RANGE = 20;
export class BotController extends BaseController {
  override readonly kind: TControllerKind = ControllerKind.Bot;
  readonly fsm = new FSM<BSE>()
    .add(
      new BotState_Idle(this),
      new BotState_Chasing(this),
      new BotState_Attacking(this),
      new BotState_Picking(this),
      new BotState_Drinking(this),
      new BotState_Avoiding(this),
      new BotState_Spacing(this),
      new BotState_Following(this),
      new BotState_StageEnd(this),
      new BotState_Lying(this),
      new BotState_Dead(this)
    )

  readonly __is_bot_ctrl__ = true;

  /** 追击对象 */
  readonly chasings: NearestTargets;

  /** 躲避对象 */
  readonly avoidings: NearestTargets;

  /** 防御对象  */
  readonly defends: NearestTargets;

  /** 待拾取的武器 */
  readonly weapons: NearestTargets;

  /** 待拾取补血道具 */
  readonly hp_drinks: NearestTargets;

  /** 待拾取补蓝道具 */
  readonly mp_drinks: NearestTargets;

  behavior: BotBehavior = BotBehavior.Move;
  goingto_x: number = UNSET_NUMBER;
  goingto_y: number = UNSET_NUMBER;
  goingto_z: number = UNSET_NUMBER;
  following: Entity | null = null;
  watching: Entity | null = null;
  en_out_of_range: boolean = false;
  idle_min_x: number = Number.MIN_SAFE_INTEGER;
  idle_max_x: number = Number.MAX_SAFE_INTEGER;
  idle_min_z: number = Number.MIN_SAFE_INTEGER;
  idle_max_z: number = Number.MAX_SAFE_INTEGER;
  bot_id: string | undefined;
  bot: IBotData | undefined;
  _datasets: BotDataSet[] = BotDataSet.resolve();
  bot_frame: string | undefined;

  /** 地形探针（世界地形变化后自动跟随） */
  _terrain?: BotTerrain;
  /** 连续“想走却没走成”的帧数 */
  stuck_time: number = 0;
  /** 卡住时优先绕行的方向 */
  stuck_side: 1 | -1 = 1;
  /** 爬台尝试的冷却帧数 */
  climb_cd: number = 0;
  /** 跳键还需保持按下的帧数 */
  jump_hold: number = 0;
  /** 暂时判定为不可达的目标 */
  unreachable: Entity | null = null;
  /** 不可达判定的解除时间 */
  unreachable_until: number = 0;
  /** 上次采样的位置，用于判断有没有真的走动 */
  last_x: number = 0;
  last_z: number = 0;
  /** 复用的探测结果对象 */
  private readonly _probe_b = step_probe_new();

  refresh_difficulty(): void {
    if (this.world.stage.id !== D.VOID_STAGE.id) {
      for (const [, f] of this.world.puppets)
        if (f !== this.entity && f.team === this.team && is_human_ctrl(f.ctrl)) {
          this.difficulty = Difficulty.Difficult;
          return;
        }
    }
    this.difficulty = this.world.dataset.difficulty;
  }
  set_difficulty(difficulty: Difficulty): void {
    this.difficulty = difficulty;
  }
  get facing() { return this.entity.facing }
  get team(): number { return this.entity.team }
  get me(): Entity { return this.entity }
  get advantage(): number {
    return this.world.fighter_counts.advantage3(this.entity.x, this.team);
  }
  get advantage1(): number {
    return this.world.fighter_counts.advantage(this.entity.x, this.team);
  }
  get advantage2(): number {
    const target = this.chasings.get();
    if (!target) return this.advantage;
    return this.world.fighter_counts.advantage2(this.entity.x, this.team, target.x);
  }
  get advantage_front(): number {
    return this.f1;
  }
  get f1(): number {
    return this.world.fighter_counts.f1(this.entity.x, this.team, this.entity.facing);
  }
  get f2(): number {
    return this.world.fighter_counts.f2(this.entity.x, this.team, this.entity.facing);
  }
  get f3(): number {
    return this.world.fighter_counts.f3(this.entity.x, this.team, this.entity.facing);
  }
  get en(): Entity | undefined { return this.chasings.get() }
  get av(): Entity | undefined { return this.avoidings.get() }
  get bot_state(): BSE { return this.fsm.state?.key || BSE.Idle }
  get dataset(): BotDataSet {
    const datasets = this._datasets;
    if (!datasets?.length) return BotDataSet.Default;
    const index = Math.min(
      Math.max(this.difficulty - 1, 0),
      datasets.length - 1,
    );
    return datasets[index] ?? BotDataSet.Default;
  }
  /** 地形探针 */
  get terrain(): BotTerrain {
    return (this._terrain ??= new BotTerrain(this.world));
  }
  /** 地形段之间的可达关系（跳跃/方向移动/坠落） */
  get reach() { return this.terrain.reach; }
  /** 一次跳跃大约能升高多少（留 20% 余量） */
  get jump_reach(): number {
    const vy = this.me.dataset('jump_height') * this.me.dataset('jump_h_f');
    const gravity = this.me.dataset('gravity');
    if (!(vy > 0) || !(gravity > 0)) return 0;
    return (vy * vy) / (2 * gravity) * 0.8;
  }

  get atk_f_x() {
    switch (this.entity.state) {
      case StateEnum.Running: return this.r_atk_x;
      case StateEnum.Dash: return this.d_atk_max_x;
      case StateEnum.Jump: return this.j_atk_x;
    }
    return this.w_atk_f_x;
  }
  get atk_b_x() {
    switch (this.entity.state) {
      case StateEnum.Running: return -8;
      case StateEnum.Dash: return this.d_atk_min_x;
      case StateEnum.Jump: return -8;
    }
    return this.w_atk_b_x;
  }

  /** 地面攻击触发范围X */
  get w_atk_f_x() {
    const en = this.chasings.get();
    if (!en) return 0;

    const wt = this.entity.holding?.base_type
    if (
      wt === WT.Baseball ||
      wt === WT.Drink
    ) return 800;
    if (
      wt === WT.Stick ||
      wt === WT.Knife
    ) return 90;
    if (
      wt === WT.Heavy
    ) return 200;
    return this.dataset.w_atk_x
  }

  get w_atk_b_x() {
    const en = this.chasings.get();
    if (!en) return 0;
    return -8; // TODO?
  }

  /** 跑攻触发范围X */
  get r_atk_x() {
    const en = this.chasings.get();
    if (!en) return 0;
    const wt = this.entity.holding?.base_type
    if (
      wt === WT.Baseball ||
      wt === WT.Drink
    ) return 800;
    if (
      wt === WT.Heavy
    ) return 200;

    if (
      wt === WT.Stick ||
      wt === WT.Knife
    ) return 100;
    return this.dataset.r_atk_x;
  }

  /** 冲跳攻触发范围X */
  get d_atk_max_x() {
    const chasing = this.chasings.get();
    if (!chasing) return 0;
    const wt = this.entity.holding?.base_type;
    const sp = this.entity.facing * this.entity.vx * 8
    if (
      wt === WT.Baseball ||
      wt === WT.Drink
    ) return sp + 100;
    if (
      wt === WT.Stick ||
      wt === WT.Knife
    ) return 100;
    return sp + this.dataset.d_atk_max_x;
  }
  get d_atk_min_x() {
    const chasing = this.chasings.get();
    if (!chasing) return 0;
    const wt = this.entity.holding?.base_type;
    if (wt) return 0;
    return this.dataset.d_atk_min_x;
  }


  /** 跳攻触发范围X */
  get j_atk_x() {
    const chasing = this.chasings.get();
    if (!chasing) return 0;
    const wt = this.entity.holding?.base_type;
    if (
      wt === WT.Baseball ||
      wt === WT.Drink
    ) return 200;
    if (
      wt === WT.Stick ||
      wt === WT.Knife
    ) return 110;
    return this.dataset.j_atk_x;
  }

  /**
   * 站立攻击距离死区
   *
   * 意味着当 敌人X - 我X < w_atk_m_x 时，Bot应拉开距离
   */
  get w_atk_m_x() {
    return this.entity.holding?.data.base.w_atk_m_x ?? this.dataset.w_atk_m_x
  }

  /**
   * 站立攻击最大距离
   */
  get w_atk_r_x() {
    return this.entity.holding?.data.base.w_atk_r_x ?? this.dataset.w_atk_r_x
  }

  get stage() { return this.world.stage }

  get defend_desire() {
    return this.dataset.defend_desire;
  }

  get dash_desire(): number {
    return this.dataset.dash_desire;
  }
  get random_dash_desire(): number {
    return this.dataset.random_dash_desire;
  }

  constructor(player_id: string, entity: Entity) {
    super(player_id, entity);
    this.refresh_difficulty();
    this.fsm.reset(BSE.Idle);
    this.chasings = new NearestTargets(entity, D.AI_MAX_CHASINGS_ENEMIES);
    this.avoidings = new NearestTargets(entity, D.AI_MAX_AVOIDING_ENEMIES);
    this.defends = new NearestTargets(entity, D.AI_MAX_DEFENDS_ENEMIES);
    this.weapons = new NearestTargets(entity, 1);
    this.hp_drinks = new NearestTargets(entity, 2);
    this.mp_drinks = new NearestTargets(entity, 2);
  }

  override reset(player_id: string, entity: Entity): void {
    super.reset(player_id, entity);
    this.chasings.clear();
    this.avoidings.clear();
    this.defends.clear();
    this.weapons.clear();
    this.hp_drinks.clear();
    this.mp_drinks.clear();
    this.goingto_x = UNSET_NUMBER;
    this.goingto_y = UNSET_NUMBER;
    this.goingto_z = UNSET_NUMBER;
    this.following = null;
    this.watching = null;
    this.behavior = BotBehavior.Move;
    this.en_out_of_range = false;
    this.idle_min_x = Number.MIN_SAFE_INTEGER;
    this.idle_max_x = Number.MAX_SAFE_INTEGER;
    this.idle_min_z = Number.MIN_SAFE_INTEGER;
    this.idle_max_z = Number.MAX_SAFE_INTEGER;
    this.bot_frame = void 0;
    this.bot_id = void 0;
    this.bot = void 0;
    this._datasets = BotDataSet.resolve();
    this._terrain = void 0;
    this.stuck_time = 0;
    this.stuck_side = 1;
    this.climb_cd = 0;
    this.jump_hold = 0;
    this.unreachable = null;
    this.unreachable_until = 0;
    this.last_x = entity.x;
    this.last_z = entity.z;
    this.refresh_difficulty();
    this.fsm.reset(BSE.Idle);
  }

  w_atk_too_far(o: Entity) {
    const { w_atk_r_x: atk_r_x } = this;
    const abs_dx = abs(this.me.x - o.x)
    return atk_r_x > 0 && atk_r_x < abs_dx
  }
  w_atk_too_close(o: Entity) {
    const { w_atk_m_x: atk_m_x } = this;
    const abs_dx = abs(this.me.x - o.x)
    return atk_m_x > 0 && atk_m_x > abs_dx
  }
  can_back_off(o: Entity) {
    const { x } = this.me;
    const { x: en_x } = o;
    const abs_dx = abs(x - en_x);
    const [l, r] = this.world.get_bound(this.me);
    const reach = en_x > x ? en_x - l : r - en_x;
    if (reach > this.w_atk_r_x) return true;
    if (this.cornered(o)) return true;
    const atk_m_x = this.w_atk_m_x;
    return atk_m_x > 0 && abs_dx < atk_m_x && reach > atk_m_x;
  }
  cornered(o: Entity) {
    const { x } = this.me;
    const { x: en_x } = o;
    const abs_dx = abs(x - en_x);
    const atk_m_x = this.w_atk_m_x;
    if (!(atk_m_x > 0) || atk_m_x <= abs_dx) return false;
    const [l, r] = this.world.get_bound(this.me);
    const reach = en_x > x ? en_x - l : r - en_x;
    if (reach > atk_m_x) return false;
    return en_x > x ? x < r : x > l;
  }

  should_run(where: string, target_x: number): -1 | 1 | 0 {
    this.desire(where)
    const dx = round(abs(this.entity.x - target_x) - this.dataset.r_x_min)
    const r_x_r = this.dataset.r_x_max - this.dataset.r_x_min
    let should_run = false
    if (r_x_r === 0) {
      should_run = this.desire(`${where}1`) < this.dataset.r_x_min;
    } else {
      const ratio = clamp(dx, 0, r_x_r) / r_x_r
      const min = this.dataset.r_desire_min + (this.dataset.r_desire_max - this.dataset.r_desire_min) * ratio
      should_run = this.desire(`${where}#${ratio}`) < min;
    }
    if (dx < 0) should_run = false;
    if (!should_run) return 0;
    return this.entity.x > target_x ? -1 : 1
  }

  /** 是否已进入目标区域 */
  is_enter_goto_range(entity: Entity): boolean {
    const en_x = this.following?.x ?? this.goingto_x;
    const en_z = this.following?.z ?? this.goingto_z;
    if (en_x == UNSET_NUMBER || en_z == UNSET_NUMBER)
      return false;
    const { x, z } = entity;
    let offset_x: number = 0;
    let offset_z: number = 0;
    if (this.fsm.state?.key === BSE.Following) {
      offset_x = D.AI_FOLLOWING_RANGE_IN_X
      offset_z = D.AI_FOLLOWING_RANGE_IN_Z
    } else {
      offset_x = D.AI_COME_RANGE_IN_X
      offset_z = D.AI_COME_RANGE_IN_Z
    }
    const bound_l = round(en_x - offset_x);
    const bound_r = round(en_x + offset_x);
    const bound_t = round(en_z - offset_z);
    const bound_b = round(en_z + offset_z);
    return (
      between(x, bound_l, bound_r) &&
      between(z, bound_t, bound_b)
    )
  }

  /** 是否已远离目标区域 */
  is_leave_goto_range(entity: Entity): boolean {
    const en_x = this.following?.x ?? this.goingto_x;
    const en_z = this.following?.z ?? this.goingto_z;
    if (en_x == UNSET_NUMBER || en_z == UNSET_NUMBER)
      return false;
    const { x, z } = entity;

    let offset_x: number = 0;
    let offset_z: number = 0;
    if (this.fsm.state?.key === BSE.Following) {
      offset_x = D.AI_FOLLOWING_RANGE_OUT_X
      offset_z = D.AI_FOLLOWING_RANGE_OUT_Z
    } else {
      offset_x = D.AI_COME_RANGE_OUT_X
      offset_z = D.AI_COME_RANGE_OUT_Z
    }

    const bound_l = round(en_x - offset_x);
    const bound_r = round(en_x + offset_x);
    const bound_t = round(en_z - offset_z);
    const bound_b = round(en_z + offset_z);
    return !(
      between(x, bound_l, bound_r) &&
      between(z, bound_t, bound_b)
    )
  }

  is_leave_chase_range(target: Entity): boolean {
    const en_x = this.following?.x ?? this.goingto_x;
    const en_z = this.following?.z ?? this.goingto_z;
    if (en_x == UNSET_NUMBER || en_z == UNSET_NUMBER)
      return false;
    const { x, z } = target;
    let offset_x: number = 0;
    let offset_z: number = 0;
    if (this.fsm.state?.key === BSE.Following) {
      offset_x = D.AI_FOLLOWING_RANGE_OUT_X
      offset_z = D.AI_FOLLOWING_RANGE_OUT_Z
    } else {
      offset_x = D.AI_COME_RANGE_OUT_X
      offset_z = D.AI_COME_RANGE_OUT_Z
    }
    offset_x += D.AI_STAY_CHASING_RANGE;
    offset_z += D.AI_STAY_CHASING_RANGE;
    const bound_l = round(en_x - offset_x);
    const bound_r = round(en_x + offset_x);
    const bound_t = round(en_z - offset_z);
    const bound_b = round(en_z + offset_z);
    return !(
      between(x, bound_l, bound_r) &&
      between(z, bound_t, bound_b)
    )
  }

  is_in_reach(target: Entity): boolean {
    const { x: en_x } = target;
    const { player_l, player_r } = this.world;
    if (en_x < player_l || en_x > player_r) return false;
    const [l, r] = this.world.get_bound(this.entity);
    return between(en_x, l, r);
  }

  face_to(target: Entity): void {
    const dx = target.x - this.entity.x;
    if (!dx) return;
    const facing: TFace = dx > 0 ? 1 : -1;
    if (this.entity.facing !== facing) this.entity.facing = facing;
  }

  /**
   * 判断是否应该追击某个对象
   *
   * @param {Entity} [e]
   * @return {*}  {boolean}
   * @memberof BotController
   */
  readonly should_chase = (e: Entity): boolean => {
    if (this.entity.catching)
      return this.entity.catching == e;

    /* 刚判定过“够不着”的目标，先晾一会儿，别一直撞墙 */
    if (e === this.unreachable) {
      if (this.time < this.unreachable_until) return false;
      this.unreachable = null;
    }

    // 正在注视的对象已失效(死亡/消失/回到可追击范围)时置空
    if (this.watching === e) {
      if (!e.mounted || e.hp <= 0 || !this.is_leave_chase_range(e))
        this.watching = null;
    }
    const { entity: me } = this;
    if (!me.mounted) return false
    if (!e.mounted) return false
    if (me.hp <= 0) return false;
    if (e.hp <= 0) return false;
    if (e.bot_ignore == 1) return false;
    if (e == me.holding) return false;
    if (e == me.catching) return true;
    if (me.catching && me.catching.hp > 0) return false;


    if (me.holding?.base_type == WT.Drink) return false;
    if (is_fighter(e) && e.team == this.team) return false;

    const e_state = e.state;

    if (e_state == StateEnum.Lying)
      return false;
    if (e.invisible) return false
    if (e.invulnerable) return false
    if (!me.is_on_ground) return true

    if (this.is_leave_chase_range(e)) {
      this.watching = e;
      return false
    }
    return true
  }

  readonly should_pick = (e: Entity): boolean => {
    if (this.entity.catching) return false;
    if (e === this.unreachable) {
      if (this.time < this.unreachable_until) return false;
      this.unreachable = null;
    }
    const { entity: me } = this;
    if (!me.mounted || !e.mounted) return false;
    if (me.hp <= 0 || e.hp <= 0) return false;
    if (e.bot_ignore == 1) return false;
    if (e == me.holding || me.holding) return false;

    const { x: en_x, z: en_z } = e;
    const { player_l, player_r } = this.world;
    if (en_x < player_l || en_x > player_r) return false;
    const [l, r] = this.world.get_bound(me);
    if (!between(en_x, l, r)) return false;

    if (this.difficulty === Difficulty.Easy) return false;

    const abs_dx = abs(me.x - en_x);
    if (abs_dx > D.AI_PICK_WEAPON_RANGE_X) return false;
    if (abs(en_z - me.z) > D.AI_PICK_WEAPON_RANGE_Z) return false;
    if (this.is_leave_goto_range(e)) return false;

    return e.state == StateEnum.Weapon_OnGround ||
      e.state == StateEnum.HeavyWeapon_OnGround;
  }

  readonly should_pick_weapon = (e: Entity): boolean => {
    return e.base_type !== WT.Drink && this.should_pick(e);
  }

  /**
   * 判断是否应该躲避某个对象
   *
   * @param {(Entity | null)} [av]
   * @return {*}  {boolean}
   * @memberof BotController
   */
  readonly should_avoid = (av: Entity): boolean => {
    const { me } = this;
    if (!me.mounted) return false
    if (this.box_gap(av) > NEAR_SCAN_RADIUS) return false
    if (!av.mounted) return false
    if (me.hp <= 0) return false
    if (av.hp <= 0) return false;
    if (av == me.holding) return false;
    if (av == me.catching) return false;
    const in_zone = this.avoidings.targets.includes(av) ?
      !this.is_leave_avoid_zone(av) :
      this.is_enter_avoid_zone(av);

    if (av.state === StateEnum.Lying && av.wakeup_invuln)
      return in_zone;
    if (av.invulnerable) return in_zone;
    if (me.holding?.base_type === WT.Drink) return in_zone;
    return false;
  }

  should_space(e: Entity, sticky: boolean = false): boolean {
    const { me } = this;
    if (this.difficulty === Difficulty.Normal) return false;
    if (!me.mounted || !e.mounted) return false;
    if (me.hp <= 0 || e.hp <= 0) return false;
    if (e == me.holding || e == me.catching) return false;
    if (this.box_gap(e) > NEAR_SCAN_RADIUS) return false;
    if (me.holding?.base_type === WT.Drink) return false;
    if (me.ground_y != me.y) return false;
    if (!this.can_back_off(e)) return false;
    if (sticky)
      return this.w_atk_r_x > 0 && !this.w_atk_too_far(e);
    return this.w_atk_too_close(e);
  }

  /**
   * 是否已离开躲避触发范围
   *
   * @param {Entity} target 躲避对象
   * @returns {boolean} 不需要躲避时，返回true，否则返回false
   */
  is_leave_avoid_zone(target: Entity): boolean {
    const { avoid_out_x, avoid_out_z } = this.dataset;
    const { me } = this
    const abs_x = abs(target.x - me.x);
    const abs_z = abs(target.z - me.z);
    return abs_x > avoid_out_x || abs_z > avoid_out_z;
  }

  /**
   * 是否已进入躲避触发范围
   *
   * @param {Entity} target 躲避对象
   * @returns {boolean} 需要躲避时，返回true，否则返回false
   */
  is_enter_avoid_zone(target: Entity): boolean {
    const { avoid_in_x, avoid_in_z } = this.dataset;
    const { me } = this
    const abs_x = abs(target.x - me.x);
    const abs_z = abs(target.z - me.z);
    return abs_x < avoid_in_x && abs_z < avoid_in_z;
  }


  private _defend_ray: IBotRay = {
    x: 0,
    z: 0,
    min_x: -20,
    max_x: 0,
    min_z: -2 * D.DAFUALT_QUBE_LENGTH,
    max_z: 0
  }
  /**
   * 判断是否应该防御某个对象
   *
   * @param {(Entity | null)} [e]
   * @return {boolean} 
   * @memberof BotController
   */
  readonly should_defend = (e: Entity): boolean => {
    const { entity: me } = this;
    if (!me.mounted) return false;
    if (!e.mounted) return false;
    if (
      e.invisible ||
      this.entity.toughness ||
      this.entity.invulnerable
    ) return false;
    const { threat } = e.frame;
    if (!threat) return false;
    if (this.box_gap(e) > NEAR_SCAN_RADIUS) return false;


    switch (threat) {
      case TK.CARest: return !!e.throwinjury && !e.arest;
      case TK.CVRest: return !!e.throwinjury;
      case TK.ARest: return !e.arest;
      case TK.VRest: break;
    }

    this._defend_ray.x = abs(e.vx);
    this._defend_ray.z = e.vz;
    this._defend_ray.max_x = max(abs(10 * e.vx), 60);
    this._defend_ray.max_z = max(abs(10 * e.vz), 2 * D.DAFUALT_QUBE_LENGTH)
    return is_ray_hit(e, this.entity, this._defend_ray);
  }

  box_gap(other: Entity): number {
    return manhattan_xz(this.entity, other)
  }

  /**
   * 朝目标移动一帧（带地形保护）
   *
   * @param rx 目标相对X（已乘朝向；正数=正面）
   * @param rz 目标相对Z（正数=下方）
   * @param x_min 背向死区
   * @param x_max 正向死区
   * @param z_min 上方死区
   * @param z_max 下方死区
   */
  move_to(
    rx: number,
    rz: number,
    x_min: number,
    x_max: number,
    z_min: number,
    z_max: number,
  ): void {
    const forward: 1 | -1 = this.facing > 0 ? 1 : -1;
    const dx: -1 | 0 | 1 = rx < x_min ? (forward > 0 ? -1 : 1) : rx > x_max ? forward : 0;
    const dz: -1 | 0 | 1 = rz < z_min ? -1 : rz > z_max ? 1 : 0;
    this._drive(dx, dz);
  }

  /**
   * 靠近一个世界坐标（带地形保护）
   *
   * @param tx 目标X
   * @param tz 目标Z
   * @param deadzonex 死区
   * @param deadzonez 死区
   */
  walk_toward(tx: number, tz: number, deadzonex: number = 10, deadzonez: number = deadzonex): void {
    const { x, z } = this.me;
    const dx: -1 | 0 | 1 = tx > x + deadzonex ? 1 : tx < x - deadzonex ? -1 : 0;
    const dz: -1 | 0 | 1 = tz > z + deadzonez ? 1 : tz < z - deadzonez ? -1 : 0;
    this._drive(dx, dz);
  }

  move_z_to(tz: number): void {
    this.key_up(GK.L, GK.R);
    const rz = round(tz - this.me.z);
    const dz: -1 | 0 | 1 = rz < -Z_ALIGN_RANGE ? -1 : rz > Z_ALIGN_RANGE ? 1 : 0;
    if (!dz || !this._can_move(0, dz)) {
      this.key_up(GK.U, GK.D);
      return;
    }
    if (dz > 0) this.key_down(GK.D).key_up(GK.U);
    else this.key_down(GK.U).key_up(GK.D);
  }

  /**
   * 该方向近处能不能走（墙、悬崖、过大的落差都算不能走）
   *
   * 给躲避、奔跑等自己算方向的逻辑用。
   */
  step_safe(dx: -1 | 0 | 1, dz: -1 | 0 | 1): boolean {
    return this._can_move(dx, dz);
  }

  /**
   * 该方向远处是否有悬崖/过大落差
   *
   * 用于奔跑刹车：跑起来速度快，近处再探就来不及了。
   */
  danger_ahead(dx: -1 | 0 | 1, dz: -1 | 0 | 1): boolean {
    if (!dx && !dz) return false;
    const { x, y, z, vx, vz } = this.me;
    const dist = max(PROBE_FAR, round((abs(vx) + abs(vz)) * 3));
    const probe = this.terrain.probe(x + dx * dist, z + dz * dist, y, this._probe_b);
    return probe.cliff || probe.dy < -MAX_STEP_DOWN;
  }

  /** 该方向能不能迈一步 */
  private _can_move(dx: -1 | 0 | 1, dz: -1 | 0 | 1): boolean {
    if (!dx && !dz) return true;
    const { x, y, z } = this.me;
    return this.terrain.can_step(
      x, z, y, dx, dz,
      PROBE_NEAR, PROBE_FAR, MAX_STEP_DOWN
    );
  }

  /**
   * 输出移动按键；走不动时依次尝试绕行、跳上台阶、放弃目标。
   */
  private _drive(dx: -1 | 0 | 1, dz: -1 | 0 | 1): void {
    const { me } = this;
    if (me.hp <= 0) return;
    const state = me.state;
    /* 受伤、倒地、被击飞时不参与地形判定（但按键照旧输出，保持原有手感） */
    const hurt = (
      state === StateEnum.Injured ||
      state === StateEnum.Lying ||
      state === StateEnum.Falling ||
      state === StateEnum.BrokenDefend
    );

    const { x, z } = me;
    /* 只看“朝目标方向”的位移：贴着墙侧滑不算进展，否则永远绕不过去 */
    const moved_x = x - this.last_x;
    const moved_z = z - this.last_z;
    this.last_x = x;
    this.last_z = z;
    if (this.climb_cd > 0) --this.climb_cd;

    const want_x = dx;
    const want_z = dz;
    const on_ground = me.is_on_ground;

    /* 空中不做地形过滤：方向键就是空中操控 */
    let blocked_x = false;
    let blocked_z = false;
    if (on_ground && !hurt) {
      if (dx && !this._can_move(dx, 0)) { dx = 0; blocked_x = true; }
      if (dz && !this._can_move(0, dz)) { dz = 0; blocked_z = true; }
    }

    const can_walk = !hurt && on_ground &&
      (state === StateEnum.Standing || state === StateEnum.Walking);
    const wanted = want_x !== 0 || want_z !== 0;
    const progress = want_x * moved_x + want_z * moved_z;

    if (!wanted || !can_walk) {
      this.stuck_time = 0;
    } else if (blocked_x || blocked_z || progress < 0.05) {
      ++this.stuck_time;
      if (this.stuck_time >= STUCK_GIVEUP_TIME) {
        this._give_up();
      } else {
        if (this.stuck_time >= STUCK_CLIMB_TIME && this.climb_cd <= 0) {
          if (this._try_climb(want_x, want_z)) return;
          this.climb_cd = 20;
        }
        /*
          侧移绕行：只在“不需要对齐 Z”时轻轻挪一下，贴墙找缺口。
          不能压过状态自己的 Z 意愿，否则会和重新对齐打架。
        */
        if (this.stuck_time >= STUCK_TIME && want_z === 0 && !blocked_z) {
          const side = this._pick_side();
          if (this._can_move(0, side)) dz = side;
        }
      }
    } else {
      this.stuck_time = 0;
    }

    if (dx > 0) this.key_down(GK.R).key_up(GK.L);
    else if (dx < 0) this.key_down(GK.L).key_up(GK.R);
    else this.key_up(GK.L, GK.R);

    if (dz > 0) this.key_down(GK.D).key_up(GK.U);
    else if (dz < 0) this.key_down(GK.U).key_up(GK.D);
    else this.key_up(GK.U, GK.D);
  }

  /** 卡住时往哪边绕 */
  private _pick_side(): 1 | -1 {
    const up_ok = this._can_move(0, -1);
    const down_ok = this._can_move(0, 1);
    if (up_ok !== down_ok) return up_ok ? -1 : 1;
    const en = this.chasings.get();
    if (en) return en.z >= this.me.z ? 1 : -1;
    return this.stuck_side;
  }

  /**
   * 尝试跳上面前（或侧面）比自己高的台子
   *
   * @returns 已经按下起跳键时返回 true
   */
  private _try_climb(dx: -1 | 0 | 1, dz: -1 | 0 | 1): boolean {
    if ((!dx && !dz) || !this.me.is_on_ground) return false;
    const reach = this.jump_reach;
    if (reach <= this.terrain.step) return false;
    const { x, y, z } = this.me;

    let top: number | null = null;
    for (const dist of CLIMB_PROBES) {
      top = this.terrain.climbable_top(x + dx * dist, z + dz * dist, y, reach);
      if (top !== null) break;
    }
    if (top === null) return false;

    if (dx > 0) this.key_down(GK.R).key_up(GK.L);
    else if (dx < 0) this.key_down(GK.L).key_up(GK.R);
    if (dz > 0) this.key_down(GK.D).key_up(GK.U);
    else if (dz < 0) this.key_down(GK.U).key_up(GK.D);

    this.jump_hold = JUMP_HOLD_FRAMES;
    this.key_down(GK.j);
    if (this.lfw.mt.debugging) this._case('bot_climb', top, round(top - y));
    return true;
  }

  /** 放弃当前追击目标：短时间内不再把它当目标 */
  private _give_up(): void {
    const en = this.chasings.get() ?? this.weapons.get();
    if (en) {
      this.unreachable = en;
      this.unreachable_until = this.time + UNREACHABLE_COOLDOWN;
      this.chasings.clear();
      this.weapons.clear();
      if (this.lfw.mt.debugging) this._case('bot_give_up', en.id);
    }
    this.stuck_time = 0;
    this.climb_cd = 0;
  }

  check(other: Entity): void {
    const { entity: me } = this;
    if (!me.mounted || !other.mounted) {
      this.avoidings.clear();
      this.chasings.clear();
      this.weapons.clear();
      this.defends.clear();
      if (other == this.watching)
        this.watching = null;
      return
    }
    if (is_fighter(other)) {
      if (this.entity.is_ally(other)) {
        return;
      }
      if (this.should_avoid(other)) {
        this.avoidings.check(other)
        return;
      }
      const dd = this.should_defend(other)
      if (dd) {
        this.defends.check(other)
        return;
      }
      if (this.should_chase(other)) {
        this.chasings.check(other)
        return;
      }
    } else if (is_weapon(other)) {
      if (this.should_pick_weapon(other)) {
        this.weapons.check(other)
        return;
      }
      if (this.entity.is_ally(other)) {
        return;
      }
      const dd = this.should_defend(other)
      if (dd) {
        this.defends.check(other)
        return;
      }
    } else if (is_ball(other)) {
      if (this.entity.is_ally(other)) {
        return;
      }
      const dd = this.should_defend(other)
      if (dd) {
        this.defends.check(other)
        return;
      }
    } else if (
      other.data.id === OID.Criminal &&
      me.team != this.stage.team &&
      !this.world.alive_players_count_by_team.get(me.team) &&
      this.is_in_reach(other)
    ) {
      this.chasings.check(other);
    } else {
      this.avoidings.del(other);
      this.chasings.del(other);
      this.weapons.del(other);
      this.defends.del(other);
    }
  }

  /**
   * 预判敌人位置(有点粗暴)
   * @deprecated
   */
  guess_entity_pos(entity: Entity) {
    const { x: px, z: pz, y: py } = entity;
    const { vx, vy, vz } = entity;
    let x = 0;
    let z = 0;
    let y = 0;
    switch (entity.state) {
      case StateEnum.Jump:
        x = rf(px + 2 * vx);
        z = rf(pz + 1 * vz);
        y = rf(py + 2 * vy);
        break;
      case StateEnum.Running:
        x = rf(px + 2 * vx);
        z = rf(pz + 1 * vz);
        y = rf(py + 2 * vy);
        break;
      case StateEnum.Dash:
        x = rf(px + 3 * vx);
        z = rf(pz + 1 * vz);
        y = rf(py + 1 * vy)
        break;
      default:
        x = rf(px + vx);
        z = rf(pz + vz);
        y = rf(py + vy)
        break;
    }
    return { x: px, z: pz, next_x: x, next_z: z, next_y: y };
  }

  /**
   * 获取随机值, 范围: 0~10000
   *
   * 设计上，此值应该越小越容易触发动作，
   * 但具体还是需要看使用地方的代码是怎么写的
   *
   * usage:
   *
   * if this.desire() < this.jump_desire:
   *    jump!
   */
  desire(mark: string) {
    this.lfw.mt.mark = mark
    return this.lfw.mt.range(0, D.MAX_AI_DESIRE)
  }

  action_desire(mark: string): number {
    let ret = this.desire(mark); // 默认action设置的desire是crazy的好了。
    for (let i = DIFFICULTY_MAX - this.difficulty; i > 0; --i) {
      this.lfw.mt.mark = mark;
      ret += this.lfw.mt.range(0, ret);
    }
    return ret;
  }

  check_bot(): void {
    const { id: oid } = this.entity.data
    const { bot, bot_id = oid } = this.entity.data.base;
    if (bot && bot === this.bot) return
    if (bot && bot !== this.bot) {
      this._datasets = BotDataSet.resolve(bot.dataset, bot.difficulties);
      this.bot = bot;
      this.bot_id = void 0;
      return;
    }
    if (this.bot_id === bot_id) return
    this.bot_id = bot_id;
    if (!bot_id) {
      this._datasets = BotDataSet.resolve();
      return this.bot = void 0;
    }
    this.bot = this.lfw.datas.find_bot(bot_id)
    this._datasets = BotDataSet.resolve(
      this.bot?.dataset,
      this.bot?.difficulties,
    );
  }

  override update() {
    if (this.disabled) return this.result.clear();
    if (this._should_skip_easy_update()) {
      const ret = super.update();
      this.clear_single_clicks();
      return ret;
    }
    if (this.lfw.mt.debugging)
      this._case(`bot_update_${this.me.id}_${this.me.name}`)
    this.check_bot();
    if (this.jump_hold > 0) {
      /* 倒地时不按键：起跳保持直接作废 */
      if (this.entity.state === StateEnum.Lying) this.jump_hold = 0;
      else if (--this.jump_hold > 0) this.key_down(GK.j);
      else this.key_up(GK.j);
    }
    if (this.watching?.mounted == 0)
      this.watching = null;

    if (this.entity.hp > 0) {
      if (!this.following?.mounted || this.following.hp <= 0)
        this.following = null;
      this.chasings.filter(this.should_chase);
      this.chasings.sort()
      this.weapons.filter(this.should_pick_weapon);
      this.weapons.sort()
      this.update_hp_drinks();
      this.update_mp_drinks();
      this.avoidings.filter(this.should_avoid);
      this.avoidings.sort()
      this.defends.filter(this.should_defend);
      this.defends.sort()
    } else {
      this.following = null;
      this.chasings.clear()
      this.weapons.clear()
      this.hp_drinks.clear()
      this.mp_drinks.clear()
      this.avoidings.clear()
      this.defends.clear()
    }
    this.bot_frame = void 0;
    if (!this._handle_drop_drink())
      this.fsm.update(1)

    if (this.lfw.mt.debugging && this.queue.length)
      this._case(`bot_keys`, this.queue.join(';'))
    const ret = super.update();
    this.clear_single_clicks();
    if (this.lfw.mt.debugging) {
      const a = this.avoidings.targets;
      const c = this.chasings.targets;
      const d = this.defends.targets;
      const msg = '' +
        + `${a.length ? `a=[${a.map(v => v.id).join()}] ` : ''}`
        + `${c.length ? `c=[${c.map(v => v.id).join()}] ` : ''}`
        + `${d.length ? `d=[${d.map(v => v.id).join()}] ` : ''}`
      if (msg) this._case(`bot_target`, msg.trim())
      if (this.stuck_time) this._case(`bot_stuck`, this.stuck_time)
      if (ret.result?.frame) this._case(`bot_nf`, ret.result?.frame.id)
      this._case(`bot_update_end_${this.me.id}_${this.me.name}`)
    }
    if (this.bot_frame) {
      const nf = this.me.get_next_frame({ id: this.bot_frame });
      if (nf) ret.fire2(nf, this.time, '', 'bot')
    }
    return ret;
  }

  update_hp_drinks(): void {
    this.hp_drinks.clear();
    const me = this.entity;
    const healable = (e: Entity) =>
      !!e.drink && !e.bearer && !e.drink.hp_h_empty && this.should_pick_drink(e);
    const left = this.lfw.drinks.left_near(me, healable);
    const right = this.lfw.drinks.right_near(me, healable);
    if (left) this.hp_drinks.check(left);
    if (right) this.hp_drinks.check(right);
    this.hp_drinks.sort();
  }

  update_mp_drinks(): void {
    this.mp_drinks.clear();
    const me = this.entity;
    const mp_healable = (e: Entity) =>
      !!e.drink
      && !e.bearer
      && !e.drink.mp_h_empty
      && (e.drink.hp_h_empty && !((e.drink.hp_h_value ?? 0) > 0))
      && this.should_pick_drink(e);
    const left = this.lfw.drinks.left_near(me, mp_healable);
    const right = this.lfw.drinks.right_near(me, mp_healable);
    if (left) this.mp_drinks.check(left);
    if (right) this.mp_drinks.check(right);
    this.mp_drinks.sort();
  }

  should_pick_drink(e: Entity): boolean {
    if (this.difficulty <= Difficulty.Normal) return false;
    const drink = e.drink;
    if (!drink || e.bearer) return false;
    if (this.has_front_enemy(e)) return false;
    const { me } = this;
    const heals_hp = !drink.hp_h_empty || (drink.hp_h_value ?? 0) > 0;
    if (heals_hp) {
      if (me.hp <= 0 || me.hp >= me.hp_max) return false;

      // 章结束
      if (this.stage.is_chapter_finish) return false;

      // 有存活人类队友
      if (this.world.alive_players_count_by_team.get(me.team)) {

        const xx = this.following?.x ?? this.goingto_x;

        // 喝附近的
        return abs(xx - e.x) <= 150;
      }

      // 无存活人类队友, 结束了
      if (this.stage.is_stage_finish && this.stage.id != D.VOID_STAGE.id) {
        return true;
      }
    } else if (me.mp_max - me.mp < 300) {
      return false;
    }

    const counts = this.world.fighter_counts;
    if (!counts) return true;
    const team = me.team;
    const section = counts.section_at(e.x);
    const dir = e.x >= me.x ? 1 : -1;
    const prev_section = section - dir;
    const threat_at = (s: number) =>
      counts.threat(s * counts.section, team);
    const drink_threat = threat_at(section);
    // 排除自己后，饮料区段与来路区段两区间的优势；均势及以上才捡
    const near_advantage = counts.advantage2(e.x, team, me.x, me.x);
    return near_advantage >= 0
      && drink_threat <= threat_at(counts.section_at(me.x))
      && drink_threat <= threat_at(prev_section) &&
      round(me.hp) < round(4 * me.hp_max / 5);
  }

  has_front_enemy(drink: Entity): boolean {
    const en = this.chasings.get();
    if (!en) return false;
    const me = this.entity;
    const drink_dx = drink.x - me.x;
    if (!drink_dx) return false;
    const enemy_dx = en.x - me.x;
    if (enemy_dx * drink_dx <= 0) return false;
    if (abs(enemy_dx) > 300) return false;
    const { w_atk_min_z, w_atk_max_z } = this.dataset;
    return between(round(en.z - me.z), w_atk_min_z, w_atk_max_z);
  }

  can_drink(): boolean {
    return can_drink_entity(this.entity);
  }

  is_drink_full(): boolean {
    return is_drink_full_for(this.entity);
  }

  should_drop_drink(): boolean {
    return should_drop_drink_for(this.entity);
  }

  can_drop_key(): boolean {
    return can_drop_key_for(this.entity);
  }

  private _handle_drop_drink(): boolean {
    const me = this.entity;
    if (me.holding?.base_type !== WT.Drink) return false;
    if (this.fsm.state?.key === BSE.Drinking) return false;
    if (!this.should_drop_drink()) return false;
    this.keys_up(AGK);
    if (this.can_drop_key()) this.click(GK.s);
    else if (me.state === StateEnum.Drink) this.click(GK.d);
    return true;
  }

  /** Easy 难度每三帧只响应两帧；dummy 是脚本控制，不参与节流 */
  private _should_skip_easy_update(): boolean {
    return this.difficulty === Difficulty.Easy && this.time % 3 === 0;
  }

  /**
   * 清掉没凑成双击的落单按键
   *
   * Bot 动作、走位时会连续"按一下"方向键，这些单击如果跨帧累计，
   * 就会被当成玩家那样的双击(奔跑/翻滚)。真正要双击的地方用 db_hit/dbl_click，
   * 同一帧内就完成了判定，不需要跨帧累计。
   */
  private clear_single_clicks(): void {
    for (const k of AGK)
      if (this.dbc[k].time < 0) this.dbc[k].reset();
  }

  lock_when_stand_and_rest() {
    if (
      this.entity.state === StateEnum.Standing &&
      this.entity.resting <= 0
    ) {
      this.entity.set_position(
        this.world.bg.width / 2,
        null,
        (this.world.bg.near + this.world.far) / 2
      )
      return true;
    }
    return false;
  }

  _bot_actions: IBotAction[] = [];
  private _ray_cache = new WeakMap<IBotRay[], { difficulty: Difficulty; pass: boolean }>();
  _bot_single_keys: LGK[] = [];
  _bot_double_keys: LGK[] = [];
  _bot_seen_keys = new Set<LGK>();
  collect_bot_actions(where: string, actions: { [x in string]?: IBotAction } | undefined | null, action_ids: string[] | undefined | null): void {
    if (!action_ids?.length) return;
    if (!actions) return;
    for (let i = 0; i < action_ids.length; i++) {
      const aid = action_ids[i];
      const act = actions[aid];
      if (act && this.is_bot_action_pass(where, act))
        this._bot_actions.push(act)
    }
  }

  handle_bot_actions(where: string): boolean {
    const me = this.entity;
    const { bot } = me.data.base
    if (!bot) return false;
    this._bot_actions.length = 0;
    this._ray_cache = new WeakMap();
    this.collect_bot_actions(where, bot.actions, bot.frames?.[me.frame.id])
    this.collect_bot_actions(where, bot.actions, bot.states?.[me.state])
    if (!this._bot_actions.length) return false
    const wait = this._bot_actions.find((a) => a.wait);
    let action: IBotAction | undefined;
    if (wait) {
      action = wait;
    } else {
      me.lfw.mt.mark = where
      action = me.lfw.mt.pick(this._bot_actions)
    }
    if (!action) return false;

    const { frame, keys } = action;
    if (frame) {
      this.bot_frame = frame
      return true;
    }
    if (!keys?.length) {
      return true;
    }
    const { facing } = this.entity

    this._bot_single_keys.length = 0;
    this._bot_double_keys.length = 0;
    this._bot_seen_keys.clear();
    /*
      动作键是"按一下"：重复写的键(如 Davis 的 ["F","F"])是在明确要双击(起跑)，
      直接走 db_hit；其它键单击。Bot 的单击不会跨帧累计成双击，见 BotController.update。
    */
    for (let i = 0; i < keys.length; i++) {
      let k = keys[i];
      if (k === 'F') k = facing > 0 ? GK.R : GK.L;
      if (k === 'B') k = facing > 0 ? GK.L : GK.R;
      if (this._bot_seen_keys.has(k)) {
        this._bot_double_keys.push(k);
      } else {
        this._bot_seen_keys.add(k);
        this._bot_single_keys.push(k);
      }
    }
    this.keys_up(keys);
    if (this._bot_double_keys.length) this.dbhs(this._bot_double_keys).ends(this._bot_double_keys);
    if (this._bot_single_keys.length) this.starts(this._bot_single_keys).ends(this._bot_single_keys);
    return true
  }

  eray_target(target: BRT): Entity | undefined {
    switch (target) {
      case BRT.Avoiding:
        return this.avoidings.get();
      case BRT.Defend:
        return this.defends.get();
      case BRT.Pickup:
        return this.weapons.get();
      case BRT.Chasing: {
        const ret = this.chasings.get() ?? this.watching ?? undefined;
        if (!is_fighter(ret)) return;
        return ret;
      }
    }
  }

  erays_pass(erays: IBotRay[] | undefined): boolean {
    if (!erays?.length) return true;
    const cached = this._ray_cache.get(erays);
    if (cached?.difficulty === this.difficulty) return cached.pass;
    let pass = false;
    for (let i = 0; i < erays.length; i++) {
      const eray = erays[i];
      if (this.difficulty < (eray.difficulty ?? Difficulty.Easy)) continue;
      const other = this.eray_target(eray.target || 0);
      let hit = !!eray.reverse;
      if (other) {
        const target_flag = other.get_flag(this.entity);
        const hit_flag = eray.hit_flag ?? HitFlag.EnemyFighter;
        if ((target_flag & hit_flag) === target_flag)
          hit = is_ray_hit(this.entity, other, eray);
      }
      if (!hit) continue;
      pass = true;
      break;
    }
    this._ray_cache.set(erays, { difficulty: this.difficulty, pass });
    return pass;
  }

  /** 当前帧是否已由 bot data 配置了动作 */
  has_frame_actions(): boolean {
    return !!this.bot?.frames?.[this.entity.frame.id]?.length;
  }

  is_bot_action_pass(where: string, action: IBotAction): boolean {
    if (
      (action.min_difficulty !== void 0 && this.difficulty < action.min_difficulty) ||
      (action.max_difficulty !== void 0 && this.difficulty > action.max_difficulty)
    ) return false;
    if (action.wait) return true;
    const { desire: fixed_desire, desires, gain, span, keys, frame } = action;
    if (!keys?.length && !frame) return false;
    const action_desire = this.action_desire(`act#${where}#${action.action_id}`);
    let desire = fixed_desire ?? 0;
    if (desires?.length) {
      const index = Math.min(
        Math.max(this.difficulty - 1, 0),
        desires.length - 1,
      );
      desire = desires[index] ?? desire;
    }
    if (gain) {
      const advantage = span === "front" || span === "f1" ? this.f1
        : span === "f2" ? this.f2
          : span === "f3" ? this.f3
            : span === 1 ? this.advantage1
              : span === 2 ? this.advantage2
                : this.advantage;
      desire = clamp(desire + advantage * gain, 0, D.MAX_AI_DESIRE);
    }
    if (!desire || action_desire > desire) return false;
    const { bot_state } = this;
    if (action.status?.some(v => v === bot_state) === false)
      return false;
    if (!this.erays_pass(action.eray))
      return false;
    const { judger } = action;
    if (!judger) return true
    return judger.run(this)
  }

  /* “指令”系列感觉实现得不太对 -Gim */
  follow(e: Entity): void {
    this.following = e;
    this.goingto_x = UNSET_NUMBER;
    this.goingto_y = UNSET_NUMBER;
    this.goingto_z = UNSET_NUMBER;
    this.behavior = BotBehavior.Move;
  }
  move(): void {
    this.behavior = BotBehavior.Move;
    this.goingto_x = UNSET_NUMBER;
    this.goingto_y = UNSET_NUMBER;
    this.goingto_z = UNSET_NUMBER;
    this.following = null;
  }
  stay(): void {
    this.behavior = BotBehavior.Stay;
    const { x, y, z } = this.entity;
    this.goingto_x = round(x);
    this.goingto_y = round(y);
    this.goingto_z = round(z);
    this.following = null;
  }
  come(x: number, y: number, z: number): void {
    this.goingto_x = round(x);
    this.goingto_y = round(y);
    this.goingto_z = round(z);
    this.following = null
  }
  _case(mark: string, ...args: any[]): void {
    this.lfw.mt.mark = mark
    this.lfw.mt.case(...args)
  }
  _false(mark: string, ...args: any[]): false {
    this.lfw.mt.mark = mark
    this.lfw.mt.case(`ret=false`, ...args)
    return false;
  }
  _true(mark: string, ...args: any[]): true {
    this.lfw.mt.mark = mark
    this.lfw.mt.case(`ret=true`, ...args)
    return true;
  }
  override lookup(me: number, entities: Entity[]): void {
    if (this.disabled) return;
    const self = this.entity;
    let i1 = me - 1;
    let i2 = me + 1;
    const len = entities.length;
    const self_min_x = self.aabb_min_x;
    const self_max_x = self.aabb_max_x;
    let limit = max(this.chase_bound(), NEAR_SCAN_RADIUS);
    let kept_prev = this.chasings.targets.length;

    while (i1 >= 0 || i2 < len) {
      let l: Entity | undefined = entities[i1];
      let r: Entity | undefined = entities[i2];
      if (l && self_min_x - l.aabb_max_x > limit) l = void 0;
      if (r && r.aabb_min_x - self_max_x > limit) r = void 0;
      if (!l && !r) break;
      const e = closer_one(self, l, r);
      if (!e) break;
      if (!e.ghosted) {
        this.check(e);
        const kept = this.chasings.targets.length;
        if (kept !== kept_prev) {
          kept_prev = kept;
          const live = this.chase_bound();
          if (live < limit) limit = max(live, NEAR_SCAN_RADIUS);
        }
      }
      if (l === e) --i1;
      if (r === e) ++i2;
    }
  }

  private chase_bound(): number {
    const { chasings } = this;
    if (chasings.targets.length < chasings.max) return Infinity;
    let m = -1;
    for (const t of chasings.targets) {
      const d = manhattan_xz(this.entity, t);
      if (d > m) m = d;
    }
    return m;
  }


  override wanted(victim: Entity): boolean {
    return (
      victim === this.weapons.get() ||
      victim === this.hp_drinks.get() ||
      victim === this.mp_drinks.get()
    );
  }

  override write(w: ByteWriter): void {
    super.write(w);
    this.fsm.write(w);
    w.str(this.behavior);
    w.f64(this.goingto_x);
    w.f64(this.goingto_y);
    w.f64(this.goingto_z);
    w.u32(this.following?.id ?? 0);
    w.u32(this.watching?.id ?? 0);
    w.bool(this.en_out_of_range);
    w.f64(this.idle_min_x);
    w.f64(this.idle_max_x);
    w.f64(this.idle_min_z);
    w.f64(this.idle_max_z);
    w.f64(this.stuck_time);
    w.f64(this.stuck_side);
    w.f64(this.climb_cd);
    w.f64(this.jump_hold);
    w.u32(this.unreachable?.id ?? 0);
    w.f64(this.unreachable_until);
    w.f64(this.last_x);
    w.f64(this.last_z);
    this.chasings.write(w);
    this.avoidings.write(w);
    this.defends.write(w);
    this.weapons.write(w);
    if (this.bot_frame === void 0) w.u8(0);
    else { w.u8(1); w.str(this.bot_frame); }
  }

  override read(r: ByteReader): void {
    super.read(r);
    this._ray_cache = new WeakMap();
    this.fsm.read(r);
    this.behavior = r.str() as BotBehavior;
    this.goingto_x = r.f64();
    this.goingto_y = r.f64();
    this.goingto_z = r.f64();
    const following_id = r.u32();
    this.following = following_id ? (this.world.find_entity(following_id) ?? null) : null;
    const watching_id = r.u32();
    this.watching = watching_id ? (this.world.find_entity(watching_id) ?? null) : null;
    this.en_out_of_range = r.bool();
    this.idle_min_x = r.f64();
    this.idle_max_x = r.f64();
    this.idle_min_z = r.f64();
    this.idle_max_z = r.f64();
    this.stuck_time = r.f64();
    this.stuck_side = r.f64() < 0 ? -1 : 1;
    this.climb_cd = r.f64();
    this.jump_hold = r.f64();
    const unreachable_id = r.u32();
    this.unreachable = unreachable_id ? (this.world.find_entity(unreachable_id) ?? null) : null;
    this.unreachable_until = r.f64();
    this.last_x = r.f64();
    this.last_z = r.f64();
    this.chasings.read(r);
    this.avoidings.read(r);
    this.defends.read(r);
    this.weapons.read(r);
    this.bot_id = void 0;
    this.bot = void 0;
    this.check_bot();
    this.bot_frame = r.u8() ? r.str() : void 0;
  }

}
