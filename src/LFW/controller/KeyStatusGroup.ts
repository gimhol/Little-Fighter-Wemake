import { KeyStatus } from "./KeyStatus";
import type { BaseController } from "./BaseController";
import { GK } from "../defines";
import type { ByteReader } from "../utils/ByteReader";
import type { ByteWriter } from "../utils/ByteWriter";

export class KeyStatusGroup {
  readonly owner: BaseController;
  L: KeyStatus;
  R: KeyStatus;
  U: KeyStatus;
  D: KeyStatus;
  d: KeyStatus;
  j: KeyStatus;
  a: KeyStatus;
  s: KeyStatus;
  h: KeyStatus;
  constructor(owner: BaseController) {
    this.owner = owner;
    this.L = new KeyStatus(this.owner, GK.L);
    this.R = new KeyStatus(this.owner, GK.R);
    this.U = new KeyStatus(this.owner, GK.U);
    this.D = new KeyStatus(this.owner, GK.D);
    this.d = new KeyStatus(this.owner, GK.d);
    this.j = new KeyStatus(this.owner, GK.j);
    this.a = new KeyStatus(this.owner, GK.a);
    this.s = new KeyStatus(this.owner, GK.s);
    this.h = new KeyStatus(this.owner, GK.h);
  }
  reset(): void {
    this.L.reset();
    this.R.reset();
    this.U.reset();
    this.D.reset();
    this.d.reset();
    this.j.reset();
    this.a.reset();
    this.s.reset();
    this.h.reset();
  }
  write(w: ByteWriter): void {
    this.L.write(w);
    this.R.write(w);
    this.U.write(w);
    this.D.write(w);
    this.d.write(w);
    this.j.write(w);
    this.a.write(w);
    this.s.write(w);
    this.h.write(w);
  }
  read(r: ByteReader): void {
    this.L.read(r);
    this.R.read(r);
    this.U.read(r);
    this.D.read(r);
    this.d.read(r);
    this.j.read(r);
    this.a.read(r);
    this.s.read(r);
    this.h.read(r);
  }
}
