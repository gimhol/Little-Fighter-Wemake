import { KeyStatus } from "./KeyStatus";
import type { BaseController } from "./BaseController";
import { GK } from "../defines";

export class KeyStatusGroup {
  readonly owner: BaseController;
  L: KeyStatus;
  R: KeyStatus;
  U: KeyStatus;
  D: KeyStatus;
  d: KeyStatus;
  j: KeyStatus;
  a: KeyStatus;
  constructor(owner: BaseController) {
    this.owner = owner;
    this.L = new KeyStatus(this.owner, GK.L);
    this.R = new KeyStatus(this.owner, GK.R);
    this.U = new KeyStatus(this.owner, GK.U);
    this.D = new KeyStatus(this.owner, GK.D);
    this.d = new KeyStatus(this.owner, GK.d);
    this.j = new KeyStatus(this.owner, GK.j);
    this.a = new KeyStatus(this.owner, GK.a);
  }
  reset(): void {
    this.L.reset();
    this.R.reset();
    this.U.reset();
    this.D.reset();
    this.d.reset();
    this.j.reset();
    this.a.reset();
  }
  static readonly BYTES = 176;
  write(view: DataView, offset: number): number {
    let flags = 0;
    if (this.L.used) flags |= 1 << 0;
    if (this.R.used) flags |= 1 << 1;
    if (this.U.used) flags |= 1 << 2;
    if (this.D.used) flags |= 1 << 3;
    if (this.d.used) flags |= 1 << 4;
    if (this.j.used) flags |= 1 << 5;
    if (this.a.used) flags |= 1 << 6;
    view.setUint32(offset, flags, true);
    view.setUint32(offset + 4, 0, true);
    let at = offset + 8;
    at = KeyStatusGroup._write_key(view, at, this.L);
    at = KeyStatusGroup._write_key(view, at, this.R);
    at = KeyStatusGroup._write_key(view, at, this.U);
    at = KeyStatusGroup._write_key(view, at, this.D);
    at = KeyStatusGroup._write_key(view, at, this.d);
    at = KeyStatusGroup._write_key(view, at, this.j);
    at = KeyStatusGroup._write_key(view, at, this.a);
    return at - offset;
  }
  read(view: DataView, offset: number): number {
    const flags = view.getUint32(offset, true);
    let at = offset + 8;
    at = KeyStatusGroup._read_key(view, at, flags & 1, this.L);
    at = KeyStatusGroup._read_key(view, at, (flags >> 1) & 1, this.R);
    at = KeyStatusGroup._read_key(view, at, (flags >> 2) & 1, this.U);
    at = KeyStatusGroup._read_key(view, at, (flags >> 3) & 1, this.D);
    at = KeyStatusGroup._read_key(view, at, (flags >> 4) & 1, this.d);
    at = KeyStatusGroup._read_key(view, at, (flags >> 5) & 1, this.j);
    at = KeyStatusGroup._read_key(view, at, (flags >> 6) & 1, this.a);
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
  to_snapshot(): number[][] {
    return [
      this.L.to_snapshot(),
      this.R.to_snapshot(),
      this.U.to_snapshot(),
      this.D.to_snapshot(),
      this.d.to_snapshot(),
      this.j.to_snapshot(),
      this.a.to_snapshot(),
    ];
  }
  from_snapshot(s: number[][]): void {
    this.L.from_snapshot(s[0]);
    this.R.from_snapshot(s[1]);
    this.U.from_snapshot(s[2]);
    this.D.from_snapshot(s[3]);
    this.d.from_snapshot(s[4]);
    this.j.from_snapshot(s[5]);
    this.a.from_snapshot(s[6]);
  }
}
