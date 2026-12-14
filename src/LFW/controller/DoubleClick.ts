import type { IDoubleClickSnapshot } from "./IDoubleClickSnapshot";

export class DoubleClick<D> {
  data1: D | undefined = void 0;
  data2: D | undefined = void 0;
  time: number = 0;
  used: number = 0;
  fired: number = 0;
  name: string;
  constructor(name: string) {
    this.name = name;
  }
  press(time: number, data: D, interval: number) {
    if (this.time + time <= interval) {
      //  双击判定：间隔时间内再次按下
      this.time = time;
      this.data2 = data;
      this.fired = 1;
    } else {
      // 双击判定：首次按下
      this.time = -time;
      this.data1 = data;
      this.data2 = void 0;
    }
  }
  step() {
    this.time = -this.time;
    this.data1 = this.data2;
    this.data2 = void 0;
    this.fired = 0;
  }
  reset() {
    this.time = 0;
    this.data1 = void 0;
    this.data2 = void 0;
    this.fired = 0;
    this.used = 0;
  }
  to_snapshot(): IDoubleClickSnapshot<D> {
    return {
      data1: this.data1,
      data2: this.data2,
      time: this.time,
      used: this.used,
      fired: this.fired,
      name: this.name,
    };
  }

  from_snapshot(s: IDoubleClickSnapshot<D>) {
    this.data1 = s.data1;
    this.data2 = s.data2;
    this.time = s.time;
    this.used = s.used;
    this.fired = s.fired;
    this.name = s.name;
  }
  static readonly BUFFER_BYTES = 16;
  write(view: DataView, offset: number = 0): number {
    view.setFloat64(offset, this.time, true);
    view.setUint32(offset + 8, (this.used ? 1 : 0) | (this.fired ? 2 : 0), true);
    view.setUint32(offset + 12, 0, true);
    return DoubleClick.BUFFER_BYTES;
  }
  read(view: DataView, offset: number = 0): number {
    this.time = view.getFloat64(offset, true);
    const bits = view.getUint32(offset + 8, true);
    this.used = bits & 1;
    this.fired = (bits >>> 1) & 1;
    return DoubleClick.BUFFER_BYTES;
  }
}
