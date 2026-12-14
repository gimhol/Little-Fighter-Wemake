import type { IHitKeyMap, LGK, TNextFrame } from "../defines";
import { AGK, CONFLICTS_KEY_MAP, GK, GKLabels, StateEnum as SE } from "../defines";
import type { Entity } from "../entity/Entity";
import { is_bot_ctrl, is_human_ctrl } from "../entity/type_check";
import type { LFW } from "../LFW";
import type { PlayerInfo } from "../PlayerInfo";
import { Times } from "../utils/Times";
import type { World } from "../World";
import { DoubleClickGroup as DoubleClickGroup } from "./DoubleClickGroup";
import { KeyStatusGroup } from "./KeyStatusGroup";
import { ControllerResult } from "./ControllerResult";
import type { IDoubleClickData } from "./IDoubleClickData";
import type { IControllerSnapshot, TControllerKind } from "./IControllerSnapshot";
import type { KeyStatus } from "./KeyStatus";
import { SeqKeys } from "./SeqKeys";
enum Status {
  UP = 0,
  DOWN = 1,
  HOLD = 2,
}

/**
 * 双击时，两次点击是否满足状态要求
 *
 * - 倒地（翻滚起身）：两次点击都必须是倒地
 * - 其它（双击奔跑）：
 *   - 两次点击都发生在站立/行走；或
 *   - 首次点击不在站立/行走，但两次朝向一致
 */
function is_dbl_state_ok(
  current: number | undefined,
  d0: IDoubleClickData,
  d1: IDoubleClickData
): boolean {
  // TODO: 如何数据驱动控制双击是否起效？
  switch (current) {
    case SE.Lying: // 倒地双击左右进入滚动
      return d0.fstate === SE.Lying && d1.fstate === SE.Lying;
    default: { // 奔跑的判定
      const d0_run = d0.fstate === SE.Standing || d0.fstate === SE.Walking;
      const d1_run = d1.fstate === SE.Standing || d1.fstate === SE.Walking;
      if (d0_run && d1_run) return true;

      // 避免滚动无缝衔接奔跑
      if (d0.fstate === SE.Rowing) return false;

      // 首次点击不在站立/行走时，两次朝向一致也可
      return !d0_run && d0.facing === d1.facing;
    }
  }
}

/**
 * @link https://www.processon.com/view/link/6765125f16640e2a68b21418?cid=6764eb96c3e02b46ac818e40
 */
export class BaseController {
  static readonly TAG: string = 'BaseController';
  readonly __is_base_ctrl__ = true;
  readonly keys = new KeyStatusGroup(this);
  readonly dbc = new DoubleClickGroup(this);
  private readonly _time = new Times(10, Number.MAX_SAFE_INTEGER);

  player_id: string;
  player: PlayerInfo | undefined;
  entity: Entity;

  /**
   * 禁用后视为"没有输入、也不做事"：
   * - update 直接空转（不推进 _time、不处理队列、不做按键判定）
   * - 所有按键写入被忽略（queue 不会增长）
   * - 所有按键读取返回无输入的值（LR/UD/jd 为 0，is_end 为 true，其余为 false）
   *
   * 用于 unimportant 的纯表现实体（烟雾、冰屑、拖尾等），
   * 它们不吃任何输入，没必要每帧跑一遍 BaseController.update。
   */
  disabled: boolean = false;

  private _key_list: string = '';
  private _readable_key_list: string = '';

  protected seqKeyMap = new Map<string, SeqKeys<{ etc: string }>>([
    ['djdj', new SeqKeys([GK.d, GK.j, GK.d, GK.j].join(''), { etc: "0" })],
    ['dddd', new SeqKeys([GK.d, GK.d, GK.d, GK.d].join(''), { etc: "2" })],
    ['dada', new SeqKeys([GK.d, GK.a, GK.d, GK.a].join(''), { etc: "4" })],
    ['djjj', new SeqKeys([GK.d, GK.j, GK.j, GK.j].join(''), { etc: "8" })],
  ])

  protected readonly result = new ControllerResult(this);
  readonly queue: (readonly [Status, LGK, number])[] = []

  readonly ku = this.key_up.bind(this);
  readonly kd = this.key_down.bind(this);
  readonly ck = this.click.bind(this);
  world: World;
  lfw: LFW;

  get LR_factor(): number {
    const dir = this.LR;
    if (!dir) return 1;
    const force = this.keys[dir > 0 ? GK.R : GK.L].force;
    return force > 0 ? force : 1;
  }

  get UD_factor(): number {
    const dir = this.UD;
    if (!dir) return 1;
    const force = this.keys[dir > 0 ? GK.D : GK.U].force;
    return force > 0 ? force : 1;
  }

  get time() {
    return this._time.value;
  }
  get LR(): 0 | 1 | -1 {
    if (this.disabled) return 0;
    const L = !this.keys.L.is_end() || this.keys.L.is_start();
    const R = !this.keys.R.is_end() || this.keys.R.is_start();
    return L === R ? 0 : R ? 1 : -1;
  }
  get RL(): 0 | 1 | -1 { return -this.LR as 0 | 1 | -1 }

  get UD(): 0 | 1 | -1 {
    if (this.disabled) return 0;
    const U = !this.keys.U.is_end() || this.keys.U.is_start();
    const D = !this.keys.D.is_end() || this.keys.D.is_start();
    return U === D ? 0 : D ? 1 : -1;
  }
  get DU(): 0 | 1 | -1 { return -this.UD as 0 | 1 | -1 }

  get jd(): 0 | 1 | -1 {
    if (this.disabled) return 0;
    const d = !this.keys.d.is_end() || this.keys.d.is_start();
    const j = !this.keys.j.is_end() || this.keys.j.is_start();
    return d === j ? 0 : d ? -1 : 1;
  }
  get dj(): 0 | 1 | -1 { return -this.jd as 0 | 1 | -1 }

  get key_list() { return this._readable_key_list; }

  readonly ctrl_kind: TControllerKind = 'invalid'

  to_snapshot(): IControllerSnapshot {
    const seq_keys: { idx: number; hit: number }[] = [];
    for (const v of this.seqKeyMap.values()) seq_keys.push({ idx: v.idx, hit: v.hit });
    return {
      kind: this.ctrl_kind,
      player_id: this.player_id,
      disabled: this.disabled,
      time: this._time.to_snapshot(),
      key_list: this._key_list,
      readable_key_list: this._readable_key_list,
      keys: this.keys.to_snapshot(),
      double_clicks: this.dbc.to_snapshot(),
      seq_keys,
      queue: this.queue.map(([status, key, force]) => [status, key, force]),
    };
  }

  read_snapshot(s: IControllerSnapshot): this {
    this.player_id = s.player_id;
    this.player = this.lfw.players.get(s.player_id);
    this.disabled = s.disabled;
    this._time.read_snapshot(s.time);
    this._key_list = s.key_list;
    this._readable_key_list = s.readable_key_list;
    this.keys.from_snapshot(s.keys);
    this.dbc.from_snapshot(s.double_clicks);
    let i = 0;
    for (const v of this.seqKeyMap.values()) {
      const s_idx = s.seq_keys[i++];
      if (!s_idx) continue;
      v.idx = s_idx.idx;
      v.hit = s_idx.hit;
    }
    this.queue.length = 0;
    for (const q of s.queue)
      this.queue.push([q[0] as Status, q[1] as LGK, q[2]]);
    this.result.clear();
    return this;
  }

  static readonly FIXED_BYTES = 224;

  write(view: DataView, offset: number): number {
    const keys = this.keys;
    let at = offset;
    let flags = this.disabled ? 1 : 0;
    if (keys.L.used) flags |= 1 << 1;
    if (keys.R.used) flags |= 1 << 2;
    if (keys.U.used) flags |= 1 << 3;
    if (keys.D.used) flags |= 1 << 4;
    if (keys.d.used) flags |= 1 << 5;
    if (keys.j.used) flags |= 1 << 6;
    if (keys.a.used) flags |= 1 << 7;
    view.setUint32(at, flags, true); at += 4;
    view.setUint8(at, this.queue.length); at += 1;
    view.setUint8(at, Math.min(255, this._key_list.length)); at += 1;
    view.setUint8(at, Math.min(255, this._readable_key_list.length)); at += 1;
    view.setUint8(at, 0); at += 1;

    const time = this._time;
    view.setFloat64(at, time.value, true); at += 8;
    view.setFloat64(at, time.min, true); at += 8;
    view.setFloat64(at, time.max, true); at += 8;
    view.setFloat64(at, time.lifes, true); at += 8;
    view.setFloat64(at, time.remains, true); at += 8;

    at = BaseController._write_key(view, at, keys.L);
    at = BaseController._write_key(view, at, keys.R);
    at = BaseController._write_key(view, at, keys.U);
    at = BaseController._write_key(view, at, keys.D);
    at = BaseController._write_key(view, at, keys.d);
    at = BaseController._write_key(view, at, keys.j);
    at = BaseController._write_key(view, at, keys.a);

    for (const v of this.seqKeyMap.values()) {
      view.setUint8(at, v.idx); at += 1;
      view.setUint8(at, v.hit); at += 1;
    }

    for (const [status, key, force] of this.queue) {
      view.setUint8(at, status); at += 1;
      view.setUint8(at, AGK.indexOf(key as GK)); at += 1;
      view.setFloat64(at, force, true); at += 8;
    }

    at = BaseController._write_ascii(view, at, this._key_list);
    at = BaseController._write_ascii(view, at, this._readable_key_list);
    at += this.dbc.write(view, at);
    return at - offset;
  }

  read(view: DataView, offset: number): number {
    const keys = this.keys;
    let at = offset;
    const flags = view.getUint32(at, true); at += 4;
    const queue_len = view.getUint8(at); at += 1;
    const key_list_len = view.getUint8(at); at += 1;
    const readable_key_list_len = view.getUint8(at); at += 1;
    at += 1;

    this.disabled = (flags & 1) !== 0;

    this._time.read_snapshot({
      nums: [
        view.getFloat64(at, true),
        view.getFloat64(at + 8, true),
        view.getFloat64(at + 16, true),
        view.getFloat64(at + 24, true),
        view.getFloat64(at + 32, true),
      ],
    });
    at += 40;

    at = BaseController._read_key(view, at, (flags >> 1) & 1, keys.L);
    at = BaseController._read_key(view, at, (flags >> 2) & 1, keys.R);
    at = BaseController._read_key(view, at, (flags >> 3) & 1, keys.U);
    at = BaseController._read_key(view, at, (flags >> 4) & 1, keys.D);
    at = BaseController._read_key(view, at, (flags >> 5) & 1, keys.d);
    at = BaseController._read_key(view, at, (flags >> 6) & 1, keys.j);
    at = BaseController._read_key(view, at, (flags >> 7) & 1, keys.a);

    for (const v of this.seqKeyMap.values()) {
      v.idx = view.getUint8(at); at += 1;
      v.hit = view.getUint8(at); at += 1;
    }

    this.queue.length = 0;
    for (let i = 0; i < queue_len; i++) {
      const status = view.getUint8(at); at += 1;
      const key = AGK[view.getUint8(at)] as LGK; at += 1;
      const force = view.getFloat64(at, true); at += 8;
      this.queue.push([status as Status, key, force]);
    }

    this._key_list = BaseController._read_ascii(view, at, key_list_len);
    at += key_list_len;
    this._readable_key_list = BaseController._read_ascii(view, at, readable_key_list_len);
    at += readable_key_list_len;
    at += this.dbc.read(view, at);
    this.result.clear();
    return at - offset;
  }

  private static _write_key(view: DataView, at: number, key: KeyStatus): number {
    view.setFloat64(at, key.time, true);
    view.setFloat64(at + 8, key.u_time, true);
    view.setFloat64(at + 16, key.force, true);
    return at + 24;
  }

  private static _read_key(view: DataView, at: number, used: number, key: KeyStatus): number {
    key.from_snapshot([
      view.getFloat64(at, true),
      view.getFloat64(at + 8, true),
      used,
      view.getFloat64(at + 16, true),
    ]);
    return at + 24;
  }

  private static _write_ascii(view: DataView, at: number, s: string): number {
    for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i));
    return at + s.length;
  }

  private static _read_ascii(view: DataView, at: number, len: number): string {
    let s = '';
    for (let i = 0; i < len; i++) s += String.fromCharCode(view.getUint8(at + i));
    return s;
  }

  constructor(player_id: string, entity: Entity) {
    this.player_id = player_id;
    const { lfw } = entity
    this.player = lfw.players.get(player_id);
    this.entity = entity;
    this.lfw = entity.lfw;
    this.world = entity.world;
  }
  reset(player_id: string, entity: Entity): void {
    this.player_id = player_id;
    const { lfw } = entity
    this.player = lfw.players.get(player_id);
    this.entity = entity;
    this.lfw = entity.lfw;
    this.world = entity.world;
    this._time.reset();
    this.disabled = false;
    this.keys.reset();
    this.dbc.reset();
    this.result.clear();
    this.queue.length = 0;
    this.reset_key_list();
    for (const v of this.seqKeyMap.values()) v.reset();
  }
  reset_key_list() {
    this._key_list = ''
    this._readable_key_list = ''
  }

  /**
   * 指定按键进入start状态（按下）
   * @param keys 指定按键
   * @returns {this}
   */
  start(...keys: LGK[]): this {
    if (this.disabled) return this;
    this.queue.push(...keys.map(k => [1, k, 1] as const))
    return this;
  }
  starts(keys: LGK[]): this {
    if (this.disabled) return this;
    this.queue.push(...keys.map(k => [1, k, 1] as const))
    return this;
  }


  start_with_force(force: number, ...keys: LGK[]): this {
    if (this.disabled) return this;
    const f = Math.min(1, Math.max(0, force));
    this.queue.push(...keys.map(k => [1, k, f] as const))
    return this;
  }

  set_force(key: LGK, force: number): this {
    if (this.disabled) return this;
    this.keys[key].set_force(force);
    return this;
  }

  /**
   * 指定按键进入hold状态
   * @param keys 指定按键
   * @returns {this}
   */
  hold(...keys: LGK[]): this {
    if (this.disabled) return this;
    this.queue.push(...keys.map(k => [2, k, 1] as const))
    return this;
  }

  /**
   * 指定按键进入end状态（松开）
   * @param keys 指定按键
   * @returns {this}
   */
  end(...keys: LGK[]): this {
    return this.ends(keys);
  }
  ends(keys: LGK[]): this {
    if (this.disabled) return this;
    this.queue.push(...keys.map(k => [0, k, 0] as const))
    return this;
  }
  /**
   * 指定按键直接进入"双击"状态(结尾不会抬起)
   * like: ⬆+⬇+⬆+⬇
   *
   * 开头先抬一次：按键已经被按住(比如正在走)时，第一个 start 会被忽略，
   * 双击就只剩一次按下，判定不出来
   * @param keys 指定按键
   * @returns {this}
   */
  dbh(...keys: LGK[]): this {
    return this.dbhs(keys);
  }
  dbhs(keys: LGK[]): this {
    this.ends(keys)
      .starts(keys)
      .ends(keys)
      .starts(keys);
    return this;
  }

  is_hold(k: string): boolean;
  is_hold(k: LGK): boolean;
  is_hold(k: LGK): boolean {
    if (this.disabled) return false;
    return !!this.keys[k]?.is_hld();
  }

  is_hit(k: string): boolean;
  is_hit(k: LGK): boolean;
  is_hit(k: LGK): boolean {
    if (this.disabled) return false;
    return !!this.keys[k]?.is_hit();
  }

  is_db_hit(k: LGK): boolean {
    if (this.disabled) return false;
    const dbc = this.dbc[k]
    const { time, data1: d0, data2: d1 } = dbc;
    const ret = time > 0 && this.time - time <= this.entity.world.dataset.key_hit_duration;
    if (!ret) return false
    const { entity } = this;

    if (!d0 || !d1) {
      dbc.step();
      return false;
    }

    if (!is_dbl_state_ok(entity.state, d0, d1)) {
      dbc.step();
      return false;
    }
    return true
  }
  is_end(k: string): boolean;
  is_end(k: LGK): boolean;
  is_end(k: LGK): boolean {
    if (this.disabled) return true;
    return !!this.keys[k]?.is_end();
  }

  is_start(k: string): boolean;
  is_start(k: LGK): boolean;
  is_start(k: LGK): boolean {
    if (this.disabled) return false;
    return !!this.keys[k]?.is_start();
  }

  click(...keys: LGK[]): this {
    return this.clicks(keys);
  }
  clicks(keys: LGK[]): this {
    for (const k of keys)
      this.start(k).end(k);
    return this;
  }
  dbl_click(...keys: LGK[]): this {
    return this.dbl_clicks(keys);
  }
  dbl_clicks(keys: LGK[]): this {
    return this.ends(keys)
      .starts(keys)
      .ends(keys)
      .starts(keys)
      .ends(keys);
  }
  /**
   * 按下按键
   *
   * 当按键已处于按下状态时，将被忽略
   */
  key_down(...keys: LGK[]): this {
    return this.keys_down(keys);
  }
  /**
   * 按下按键
   *
   * 当按键已处于按下状态时，将被忽略
   */
  keys_down(keys: LGK[]): this {
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (this.is_end(k))
        this.start(k);
    }
    return this;
  }

  /**
   * 抬起按键
   *
   * 当按键已处于抬起状态时，将被忽略dbl
   */
  key_up(...keys: LGK[]): this {
    return this.keys_up(keys);
  }

  /**
   * 抬起按键
   *
   * 当按键已处于抬起状态时，将被忽略dbl
   */
  keys_up(keys: (LGK | 'F' | 'B')[]): this {
    const { facing } = this.entity;
    for (let i = 0; i < keys.length; i++) {
      let k = keys[i];
      if (k === 'F') k = facing > 0 ? GK.R : GK.L;
      if (k === 'B') k = facing > 0 ? GK.L : GK.R;
      if (this.is_end(k)) continue;
      this.end(k);
    }
    return this;
  }

  tst(type: "hit" | "hld" | "dbl" | "kd" | 'ku', key: GK) {
    if (this.disabled) return false;
    const conflict_key = CONFLICTS_KEY_MAP[key];
    if (conflict_key && !this.is_end(conflict_key)) return false;
    if (type === "kd") return !this.is_end(key) || this.keys[key].time == this.time;
    if (type === "ku") return this.is_end(key) || this.keys[key].u_time == this.time;
    if (type === "dbl") return this.is_db_hit(key);
    if (type === "hit") return this.keys[key].is_hit() && !this.keys[key].used;
    else return this.keys[key].is_hld();
  }

  update(): ControllerResult {
    if (this.disabled) return this.result.clear();
    this._time.add()
    const me = this.entity;
    const { facing } = me;
    const F = facing === 1 ? GK.R : GK.L;
    const B = facing === 1 ? GK.L : GK.R;
    if (this.queue.length) {
      let key_downs = '';
      for (const [status, gk, force] of this.queue) {
        switch (status) {
          case Status.UP:
            if (this.is_end(gk)) break
            this.keys[gk].end();
            break;
          case Status.DOWN: {
            if (!this.is_end(gk)) break;
            key_downs += gk;
            if (gk === GK.d) {
              this._key_list = gk;
              this._readable_key_list = GKLabels[gk]
            } else if (this._key_list[0] === GK.d) {
              this._key_list += gk;
              this._readable_key_list += GKLabels[gk]
            }
            this.keys[gk].hit(this.time, force);
            const ck = CONFLICTS_KEY_MAP[gk];
            if (ck) this.dbc[ck].reset();

            const dbc = this.dbc[gk]
            if (!dbc.fired) dbc.press(this.time, {
              fstate: me.frame.state, facing: me.facing
            }, me.world.dataset.double_click_interval);

            break;
          }
          case Status.HOLD:
            this.keys[gk].hit(this.time - me.world.dataset.key_hit_duration, force);
            break;
        }
      }
      if (is_human_ctrl(this) && key_downs.length && me.hp) {
        for (const v of this.seqKeyMap.values()) {
          v.press(key_downs)
          if (!v.hit) continue;
          const { x, y, z } = me;
          this.world.etc(x, y, z, v.data.etc)
          if (v.data.etc === '0') this.world.team_come(me.team, x, y, z)
          if (v.data.etc === '2') this.world.team_stay(me.team)
          if (v.data.etc === '4') this.world.team_move(me.team)
          if (v.data.etc === '8') this.world.team_follow(me)
          v.reset()
        }
      }
      this.queue.length = 0;
    }
    const entity = this.entity;
    const frame = entity.frame;
    const { hold: hld, hit, key_down: kd, key_up: ku } = frame;

    const ret = this.result.clear();


    if (kd && !ret.time) {
      /** 相对方向的按钮判定 */
      if (kd.F && this.tst('kd', F))
        ret.fire(kd.F, this.keys[F].time, F, 'kd');
      if (kd.B && this.tst("kd", B))
        ret.fire(kd.B, this.keys[B].time, B, 'kd');
    }
    if (ku && !ret.time) {
      /** 相对方向的按钮判定 */
      if (ku.F && this.tst("ku", F))
        ret.fire(ku.F, this.keys[F].time, F, 'ku');
      if (ku.B && this.tst("ku", B))
        ret.fire(ku.B, this.keys[B].time, B, 'ku');
    }
    if (me.data.pre_hitkeys && !ret.time) {
      /** 相对方向的双击判定 */
      if (me.data.pre_hitkeys.F && this.tst("hit", F) && ret.fire(me.data.pre_hitkeys.F, this.keys[F].time, F, 'hit')) this.keys[F].use();
      if (me.data.pre_hitkeys.B && this.tst("hit", B) && ret.fire(me.data.pre_hitkeys.B, this.keys[B].time, B, 'hit')) this.keys[B].use();
    }
    if (hit && !ret.time) {
      /** 相对方向的按钮判定 */
      if (hit.F && this.tst("hit", F) && ret.fire(hit.F, this.keys[F].time, F, 'hit')) this.keys[F].use();
      if (hit.B && this.tst("hit", B) && ret.fire(hit.B, this.keys[B].time, B, 'hit')) this.keys[B].use();
    }
    if (me.data.post_hitkeys && !ret.time) {
      /** 相对方向的双击判定 */
      if (me.data.post_hitkeys.F && this.tst("hit", F) && ret.fire(me.data.post_hitkeys.F, this.keys[F].time, F, 'hit')) this.keys[F].use();
      if (me.data.post_hitkeys.B && this.tst("hit", B) && ret.fire(me.data.post_hitkeys.B, this.keys[B].time, B, 'hit')) this.keys[B].use();
    }

    if (me.data.pre_hitkeys) {
      /** 相对方向的双击判定 */
      if (me.data.pre_hitkeys.FF && this.tst("dbl", F)) ret.fire(me.data.pre_hitkeys.FF, this.dbc[F].time, F, 'dbl');
      if (me.data.pre_hitkeys.BB && this.tst("dbl", B)) ret.fire(me.data.pre_hitkeys.BB, this.dbc[B].time, B, 'dbl');
    }
    if (hit) {
      /** 相对方向的双击判定 */
      if (hit.FF && this.tst("dbl", F)) ret.fire(hit.FF, this.dbc[F].time, F, 'dbl');
      if (hit.BB && this.tst("dbl", B)) ret.fire(hit.BB, this.dbc[B].time, B, 'dbl');
    }
    if (me.data.post_hitkeys) {
      /** 相对方向的双击判定 */
      if (me.data.post_hitkeys.FF && this.tst("dbl", F)) ret.fire(me.data.post_hitkeys.FF, this.dbc[F].time, F, 'dbl');
      if (me.data.post_hitkeys.BB && this.tst("dbl", B)) ret.fire(me.data.post_hitkeys.BB, this.dbc[B].time, B, 'dbl');
    }

    /** 相对方向的按钮判定 */
    if (hld) {
      if (hld.F && this.tst("hld", F)) ret.fire(hld.F, this.keys[F].time, F, 'hld');
      if (hld.B && this.tst("hld", B)) ret.fire(hld.B, this.keys[B].time, B, 'hld');
    }

    for (const name of AGK) {
      const key = this.keys[name];
      if (this.check_key_act(kd, 'kd', key, false)) break;
      if (this.check_key_act(ku, 'ku', key, false)) break;
      if (this.check_key_act(me.data.pre_hitkeys, 'hit', key, true)) break;
      if (this.check_key_act(hit, 'hit', key, true)) break;
      if (this.check_key_act(me.data.post_hitkeys, 'hit', key, true)) break;
      if (this.check_key_act(hld, 'hld', key, false)) break;
      if (this.dbc[name].fired) this.dbc[name].fired = 0;
    }
    do {
      const m1 = me.transforms?.[0].__pre_hitkeys_map ?? me.data.__pre_hitkeys_map;
      if (m1 && this.check_hit_seqs(m1, ret))
        break;
      if (frame?.__seq_map && this.check_hit_seqs(frame.__seq_map, ret))
        break;
      const m2 = me.transforms?.[0].__post_hitkeys_map ?? me.data.__post_hitkeys_map;
      if (m2 && this.check_hit_seqs(m2, ret))
        break;
    } while (0);

    /** 这里不想支持过长的指令 */
    if (this._key_list.length >= 10) {
      this._key_list = '';
      this._readable_key_list = ''
    }
    return ret;
  }

  private check_key_act(map: IHitKeyMap | undefined, kind: 'hit' | 'ku' | 'kd' | 'hld', key: KeyStatus, use: boolean): boolean {
    if (!map) return false;
    if (this.result.time) return false;

    const name = key.key;
    /** 单击判定 */
    let act = map[name];
    if (act && this.tst(kind, name)) {
      if (this.result.fire(act, key.time, name, kind)) {
        if (use) key.use()
        return true;
      }
    }

    if (kind != 'hit') return false;

    /** 双击判定 */
    const keykey = `${name}${name}` as keyof IHitKeyMap;
    act = map[keykey];
    if (act && this.tst("dbl", name)) {
      return this.result.fire(act, this.dbc[name].time, name, 'dbl');
    }
    return false;
  }
  private check_hit_seqs(seqs: Map<string, TNextFrame>, result: ControllerResult): boolean {
    /** 同时按键 判定 */
    if (this.keys.d.is_hit()) {
      for (const [seq, nf] of seqs) {
        if (!seq || !nf) continue;
        if (!this.sametime_keys_test(seq)) continue;
        for (const k of seq) this.keys[k as GK]?.use();
        this.keys.d.use();
        if (result.fire(nf, this.time, 'd' + seq, 'seq')) {
          for (const k of seq) this.keys[k as GK]?.use();
          this.keys.d.use();
          this._key_list = '';
          this._readable_key_list = ''
          return true;
        }

      }
    }
    if (is_bot_ctrl(this)) return false;
    /** 顺序按键 判定 */
    if (this._key_list.length >= 3) {
      for (const [seq, nf] of seqs) {
        if (!seq || !nf) continue;
        if (!this.sequence_keys_test(seq)) continue;
        if (result.fire(nf, this.time, 'd' + seq, 'seq')) {
          for (const k of seq) this.keys[k as GK]?.use();
          this.keys.d.use();
          this._key_list = '';
          this._readable_key_list = ''
          return true;
        }
      }
    }
    return false;
  }

  sequence_keys_test(str: string): boolean {
    if (this._key_list[0] !== 'd') return false;
    for (let i = 0; i < str.length; i++) {
      const actual_key = this._key_list[i + 1]
      let expected_key = str[i]
      if (expected_key === 'F')
        expected_key = this.entity.facing > 0 ? GK.R : GK.L
      else if (expected_key === 'B')
        expected_key = this.entity.facing < 0 ? GK.R : GK.L
      if (expected_key !== actual_key)
        return false;
    }
    return true;
  }
  sametime_keys_test(str: string): boolean {
    for (let k of str) {
      if (k === 'F')
        k = this.entity.facing > 0 ? GK.R : GK.L
      else if (k === 'B')
        k = this.entity.facing < 0 ? GK.R : GK.L
      if (!this.is_hit(k))
        return false;
    }
    return true;
  }
}
