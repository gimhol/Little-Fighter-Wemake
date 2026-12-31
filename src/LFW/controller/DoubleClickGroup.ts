import type { TFace } from "../defines/defines";
import type { BaseController } from "./BaseController";
import { DoubleClick } from "./DoubleClick";
import type { IDoubleClickData } from "./IDoubleClickData";
import type { ByteReader } from "../utils/ByteReader";
import type { ByteWriter } from "../utils/ByteWriter";

const FLAG_0 = 1;
const FLAG_1 = 2;

class _DoubleClick extends DoubleClick<IDoubleClickData> {
  override write(w: ByteWriter): void {
    super.write(w);
    const d0 = this.data1;
    const d1 = this.data2;
    w.u8((d0 ? FLAG_0 : 0) | (d1 ? FLAG_1 : 0));
    if (d0) {
      w.u16(d0.fstate);
      w.i8(d0.facing);
    }
    if (d1) {
      w.u16(d1.fstate);
      w.i8(d1.facing);
    }
  }

  override read(r: ByteReader): void {
    super.read(r);
    const bits = r.u8();
    if (bits & FLAG_0) {
      this.data1 = {
        fstate: r.u16(),
        facing: r.i8() as TFace,
      };
    } else {
      this.data1 = void 0;
    }
    if (bits & FLAG_1) {
      this.data2 = {
        fstate: r.u16(),
        facing: r.i8() as TFace,
      };
    } else {
      this.data2 = void 0;
    }
  }
}

export class DoubleClickGroup {
  readonly owner: BaseController;
  L: _DoubleClick;
  R: _DoubleClick;
  U: _DoubleClick;
  D: _DoubleClick;
  d: _DoubleClick;
  j: _DoubleClick;
  a: _DoubleClick;
  s: _DoubleClick;
  h: _DoubleClick;

  constructor(owner: BaseController) {
    this.owner = owner;
    this.L = new _DoubleClick("d");
    this.R = new _DoubleClick("a");
    this.U = new _DoubleClick("j");
    this.D = new _DoubleClick("L");
    this.d = new _DoubleClick("R");
    this.j = new _DoubleClick("U");
    this.a = new _DoubleClick("D");
    this.s = new _DoubleClick("s");
    this.h = new _DoubleClick("h");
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
