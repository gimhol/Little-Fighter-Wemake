import { KeyStatus } from "./controller/KeyStatus";
import { GK } from "./defines/GameKey";
import type { LFW } from "./LFW";
import type { World } from "./World";
import type { ByteReader } from "./utils/ByteReader";
import type { ByteWriter } from "./utils/ByteWriter";

export class Keys {
  readonly lfw: LFW;
  readonly world: World;
  get time() { return this.lfw.world.lifetime; }
  readonly [GK.L] = new KeyStatus(this, GK.L);
  readonly [GK.R] = new KeyStatus(this, GK.R);
  readonly [GK.U] = new KeyStatus(this, GK.U);
  readonly [GK.D] = new KeyStatus(this, GK.D);
  readonly [GK.a] = new KeyStatus(this, GK.a);
  readonly [GK.j] = new KeyStatus(this, GK.j);
  readonly [GK.d] = new KeyStatus(this, GK.d);
  readonly [GK.s] = new KeyStatus(this, GK.s);
  readonly [GK.h] = new KeyStatus(this, GK.h);
  constructor(lfw: LFW) {
    this.lfw = lfw;
    this.world = lfw.world;
  }
  write(w: ByteWriter): void {
    this[GK.L].write(w);
    this[GK.R].write(w);
    this[GK.U].write(w);
    this[GK.D].write(w);
    this[GK.a].write(w);
    this[GK.j].write(w);
    this[GK.d].write(w);
    this[GK.s].write(w);
    this[GK.h].write(w);
  }
  read(r: ByteReader): void {
    this[GK.L].read(r);
    this[GK.R].read(r);
    this[GK.U].read(r);
    this[GK.D].read(r);
    this[GK.a].read(r);
    this[GK.j].read(r);
    this[GK.d].read(r);
    this[GK.s].read(r);
    this[GK.h].read(r);
  }
  reset(): void {
    this[GK.L].reset();
    this[GK.R].reset();
    this[GK.U].reset();
    this[GK.D].reset();
    this[GK.a].reset();
    this[GK.j].reset();
    this[GK.d].reset();
    this[GK.s].reset();
    this[GK.h].reset();
  }
  mount(): void {
    this.lfw.regist_keys(this);
  }
  unmount(): void {
    this.lfw.recycle_keys(this);
  }
}
