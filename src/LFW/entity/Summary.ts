import { Callbacks } from "../base/Callbacks";
import type { ByteWriter } from "../utils/ByteWriter";
import type { ByteReader } from "../utils/ByteReader";
export interface ISummaryCallbacks {
  on_damage_sum_changed?(value: number, prev: number, target: Summary): void
  on_kill_sum_changed?(value: number, prev: number, target: Summary): void
  on_picking_sum_changed?(value: number, prev: number, target: Summary): void
  on_mp_usage_changed?(value: number, prev: number, target: Summary): void
  on_hp_lost_changed?(value: number, prev: number, target: Summary): void
}

export interface ISummarySnapshot {
  id: string | number;
  damage_sum: number;
  kill_sum: number;
  picking_sum: number;
  hp_lost: number;
  mp_usage: number;
}

export class Summary {
  readonly callbacks = new Callbacks<ISummaryCallbacks>()
  /**
   * 伤害总数
   *
   * @protected
   * @type {number}
   */
  protected _damage_sum: number = 0;

  /**
   * 拾取物件总数
   *
   * @protected
   * @type {number}
   */
  protected _picking_sum: number = 0;

  /**
   * 击杀总数
   *
   * @protected
   * @type {number}
   */
  protected _kill_sum: number = 0;

  protected _id: string | number = '';

  protected _hp_lost: number = 0;
  protected _mp_usage: number = 0;

  get id() { return this._id; }

  /**
   * 拾取物件总数
   *
   * @protected
   * @type {number}
   */
  get picking_sum() {
    return this._picking_sum;
  }
  set picking_sum(v: number) {
    const o = this._picking_sum;
    if (o == v) return;
    this._picking_sum = v;
    this.callbacks.call("on_picking_sum_changed", v, o, this);
    return;
  }

  /**
   * 伤害总数
   *
   * @protected
   * @type {number}
   */
  get damage_sum() {
    return this._damage_sum;
  }

  set damage_sum(v: number) {
    const o = this._damage_sum;
    if (o == v) return;
    this._damage_sum = v;
    this.callbacks.call("on_damage_sum_changed", v, o, this);
    return;
  }

  /**
   * 击杀总数
   *
   * @readonly
   * @type {number}
   */
  get kill_sum() {
    return this._kill_sum;
  }
  set kill_sum(v: number) {
    const o = this._kill_sum;
    if (o == v) return;
    this._kill_sum = v;
    this.callbacks.call("on_kill_sum_changed", v, o, this);
    return;
  }

  get hp_lost() {
    return this._hp_lost;
  }
  set hp_lost(v: number) {
    const o = this._hp_lost;
    if (o == v) return;
    this._hp_lost = v;
    this.callbacks.call("on_hp_lost_changed", v, o, this);
    return;
  }

  get mp_usage() {
    return this._mp_usage;
  }
  set mp_usage(v: number) {
    const o = this._mp_usage;
    if (o == v) return;
    this._mp_usage = v;
    this.callbacks.call("on_mp_usage_changed", v, o, this);
    return;
  }

  public constructor(id: string | number) {
    this.reset(id);
  }
  public reset(id: string | number): void {
    this._id = id;
    this._damage_sum = 0;
    this._kill_sum = 0;
    this._picking_sum = 0;
    this._hp_lost = 0;
    this._mp_usage = 0;
  }
  public release(): void {
    this.callbacks.clear();
    this.reset('');
  }
  write(w: ByteWriter): void {
    if (typeof this._id === "number") {
      w.u8(1);
      w.f64(this._id);
    } else {
      w.u8(2);
      w.str(this._id);
    }
    w.f64(this._damage_sum);
    w.f64(this._kill_sum);
    w.f64(this._picking_sum);
    w.f64(this._hp_lost);
    w.f64(this._mp_usage);
  }

  read(r: ByteReader): void {
    const tag = r.u8();
    this._id = tag === 1 ? r.f64() : tag === 2 ? r.str() : "";
    this._damage_sum = r.f64();
    this._kill_sum = r.f64();
    this._picking_sum = r.f64();
    this._hp_lost = r.f64();
    this._mp_usage = r.f64();
  }

  copy_from(other: Summary): void {
    this._id = other._id;
    this._damage_sum = other._damage_sum;
    this._kill_sum = other._kill_sum;
    this._picking_sum = other._picking_sum;
    this._hp_lost = other._hp_lost;
    this._mp_usage = other._mp_usage;
  }
  public to_snapshot(): ISummarySnapshot {
    return {
      id: this._id,
      damage_sum: this._damage_sum,
      kill_sum: this._kill_sum,
      picking_sum: this._picking_sum,
      hp_lost: this._hp_lost,
      mp_usage: this._mp_usage,
    };
  }
  public read_snapshot(s: ISummarySnapshot): void {
    this._id = s.id;
    this._damage_sum = s.damage_sum;
    this._kill_sum = s.kill_sum;
    this._picking_sum = s.picking_sum;
    this._hp_lost = s.hp_lost;
    this._mp_usage = s.mp_usage;
  }
}
