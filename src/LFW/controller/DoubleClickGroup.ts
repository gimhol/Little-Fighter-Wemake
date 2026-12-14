import type { TFace } from "../defines/defines";
import type { BaseController } from "./BaseController";
import { DoubleClick } from "./DoubleClick";
import type { IDoubleClickData } from "./IDoubleClickData";
import type { IDoubleClickGroupSnapshot } from "./IDoubleClickGroupSnapshot";

const FLAG_0 = 1;
const FLAG_1 = 2;
const PAYLOAD_BYTES = 3;

class _DoubleClick extends DoubleClick<IDoubleClickData> {
  static readonly DATA_BYTES = 1 + PAYLOAD_BYTES * 2;

  override write(view: DataView, offset: number = 0): number {
    const base = super.write(view, offset);
    const d0 = this.data1;
    const d1 = this.data2;
    let at = offset + base;
    view.setUint8(at++, (d0 ? FLAG_0 : 0) | (d1 ? FLAG_1 : 0));
    if (d0) {
      view.setUint16(at, d0.fstate, true);
      view.setInt8(at + 2, d0.facing);
      at += PAYLOAD_BYTES;
    }
    if (d1) {
      view.setUint16(at, d1.fstate, true);
      view.setInt8(at + 2, d1.facing);
      at += PAYLOAD_BYTES;
    }
    return at - offset;
  }

  override read(view: DataView, offset: number = 0): number {
    const base = super.read(view, offset);
    const bits = view.getUint8(offset + base);
    let at = offset + base + 1;
    if (bits & FLAG_0) {
      this.data1 = {
        fstate: view.getUint16(at, true),
        facing: view.getInt8(at + 2) as TFace,
      };
      at += PAYLOAD_BYTES;
    } else {
      this.data1 = void 0;
    }
    if (bits & FLAG_1) {
      this.data2 = {
        fstate: view.getUint16(at, true),
        facing: view.getInt8(at + 2) as TFace,
      };
      at += PAYLOAD_BYTES;
    } else {
      this.data2 = void 0;
    }
    return at - offset;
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

  constructor(owner: BaseController) {
    this.owner = owner;
    this.L = new _DoubleClick("d");
    this.R = new _DoubleClick("a");
    this.U = new _DoubleClick("j");
    this.D = new _DoubleClick("L");
    this.d = new _DoubleClick("R");
    this.j = new _DoubleClick("U");
    this.a = new _DoubleClick("D");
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

  to_snapshot(): IDoubleClickGroupSnapshot {
    return {
      L: this.L.to_snapshot(),
      R: this.R.to_snapshot(),
      U: this.U.to_snapshot(),
      D: this.D.to_snapshot(),
      d: this.d.to_snapshot(),
      j: this.j.to_snapshot(),
      a: this.a.to_snapshot(),
    };
  }

  from_snapshot(s: IDoubleClickGroupSnapshot) {
    this.L.from_snapshot(s.L);
    this.R.from_snapshot(s.R);
    this.U.from_snapshot(s.U);
    this.D.from_snapshot(s.D);
    this.d.from_snapshot(s.d);
    this.j.from_snapshot(s.j);
    this.a.from_snapshot(s.a);
  }

  write(view: DataView, offset: number): number {
    let at = offset;
    at += this.L.write(view, at);
    at += this.R.write(view, at);
    at += this.U.write(view, at);
    at += this.D.write(view, at);
    at += this.d.write(view, at);
    at += this.j.write(view, at);
    at += this.a.write(view, at);
    return at - offset;
  }

  read(view: DataView, offset: number): number {
    let at = offset;
    at += this.L.read(view, at);
    at += this.R.read(view, at);
    at += this.U.read(view, at);
    at += this.D.read(view, at);
    at += this.d.read(view, at);
    at += this.j.read(view, at);
    at += this.a.read(view, at);
    return at - offset;
  }
}
