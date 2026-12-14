import type { GK } from "../defines";
import type { World } from "../World";
export interface IKeyStatusCtrl {
  readonly time: number;
  readonly world: World;
}

export class KeyStatus {
  readonly ctrl: IKeyStatusCtrl;
  /**
   * 按键按下的时间
   *
   * @private
   * @type {number}
   * @memberof KeyStatus
   */
  private _d_time: number = 0;
  private _u_time: number = 0;
  private _used: 0 | 1 = 0;
  private _force: number = 0;
  key: GK;

  to_snapshot(): number[] {
    return [
      this._d_time,
      this._u_time,
      this._used,
      this._force
    ]
  }
  from_snapshot(s: number[]): void {
    this._d_time = s[0];
    this._u_time = s[1];
    this._used = s[2] ? 1 : 0;
    this._force = s[3] ?? (this._d_time > this._u_time ? 1 : 0);
  }

  /**
   * 按键按下的时间
   *
   * @readonly
   * @type {number}
   * @memberof KeyStatus
   */
  get time(): number {
    return this._d_time;
  }
  get u_time(): number {
    return this._u_time;
  }
  /**
   * 按键是否被消耗
   *
   * @type {(0 | 1)}
   * @memberof KeyStatus
   */
  get used(): 0 | 1 {
    return this._used;
  }

  get force(): number {
    return this._force;
  }

  constructor(ctrl: IKeyStatusCtrl, key: GK) {
    this.key = key;
    this.ctrl = ctrl;
  }
  use(): number {
    this._used = 1;
    return this._d_time;
  }
  is_start(): boolean {
    const { _d_time } = this;
    return !!_d_time && _d_time === this.ctrl.time;
  }
  is_hit(): boolean {
    const { _d_time } = this;
    if (!_d_time) return false;

    /** 按键时长（单位帧） */
    const dt = this.ctrl.time - _d_time
    /** 按键时长短于一定时间内时，视为按键被按下 */
    return dt < this.ctrl.world.dataset.key_hit_duration;
  }
  is_hld(): boolean {
    const { _d_time } = this;
    return !this.is_hit() && _d_time > this._u_time;
  }
  is_end(): boolean {
    const { _d_time } = this;
    return _d_time <= this._u_time;
  }
  hit(t: number = this.ctrl.time, force: number = 1): void {
    this._d_time = t;
    this._used = 0;
    this._force = Math.min(1, Math.max(0, force));
  }
  set_force(force: number): void {
    if (this._d_time <= this._u_time) return;
    this._force = Math.min(1, Math.max(0, force));
  }
  end(): void {
    this._u_time = this.ctrl.time
    this._force = 0;
  }
  reset(): void {
    this._d_time = 0;
    this._u_time = 0;
    this._used = 0;
    this._force = 0;
  }
  write(view: DataView, offset: number): number {
    let at = offset;
    view.setFloat64(at, this._d_time, true); at += 8;
    view.setFloat64(at, this._u_time, true); at += 8;
    view.setFloat64(at, this._force, true); at += 8;
    view.setUint32(at, this._used, true); at += 4;
    view.setUint32(at, 0, true); at += 4;
    return at - offset;
  }
  read(view: DataView, offset: number): number {
    let at = offset;
    this._d_time = view.getFloat64(at, true); at += 8;
    this._u_time = view.getFloat64(at, true); at += 8;
    this._force = view.getFloat64(at, true); at += 8;
    this._used = view.getUint32(at, true) ? 1 : 0; at += 4;
    at += 4;
    return at - offset;
  }
}
