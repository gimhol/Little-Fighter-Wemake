import { DoubleClick } from "@/LFW/controller/DoubleClick";
import { DoubleClicks, _DoubleClick } from "@/LFW/controller/DoubleClicks";
import type { BaseController } from "@/LFW/controller/BaseController";
import type { IControllerDoubleClickData } from "@/LFW/controller/IControllerDoubleClickData";

type D = IControllerDoubleClickData;

function make(name: string): DoubleClick<D> {
  return new DoubleClick<D>(name);
}

interface IPayload {
  fstate: number;
  facing: number;
}

class WithData extends DoubleClick<IPayload> {
  override write(view: DataView, offset: number = 0): number {
    const base = super.write(view, offset);
    const d = this.data1;
    view.setUint8(offset + base, d ? 1 : 0);
    if (!d) return base + 1;
    view.setUint16(offset + base + 1, d.fstate, true);
    return base + 3;
  }
  override read(view: DataView, offset: number = 0): number {
    const base = super.read(view, offset);
    if (!view.getUint8(offset + base)) {
      this.data1 = void 0;
      return base + 1;
    }
    this.data1 = { fstate: view.getUint16(offset + base + 1, true), facing: 1 };
    return base + 3;
  }
}

describe("DoubleClick: 字节快照", () => {
  test("write / read 往返", () => {
    const a = make("d");
    a.time = -12.25;
    a.used = 1;
    a.fired = 1;

    const view = new DataView(new ArrayBuffer(DoubleClick.BUFFER_BYTES));
    expect(a.write(view)).toBe(DoubleClick.BUFFER_BYTES);

    const b = make("d");
    b.time = 999;
    b.used = 0;
    b.fired = 0;
    expect(b.read(view)).toBe(DoubleClick.BUFFER_BYTES);

    expect(b.time).toBe(-12.25);
    expect(b.used).toBe(1);
    expect(b.fired).toBe(1);
  });

  test("used / fired 各占 1 bit", () => {
    const a = make("d");
    const view = new DataView(new ArrayBuffer(DoubleClick.BUFFER_BYTES));

    a.used = 1;
    a.fired = 0;
    a.write(view);
    expect(view.getUint32(8, true)).toBe(0b01);

    a.used = 0;
    a.fired = 1;
    a.write(view);
    expect(view.getUint32(8, true)).toBe(0b10);

    a.used = 1;
    a.fired = 1;
    a.write(view);
    expect(view.getUint32(8, true)).toBe(0b11);

    expect(view.getUint32(12, true)).toBe(0);
    expect(DoubleClick.BUFFER_BYTES).toBe(16);
  });

  test("多个实例共用一个视图，靠 offset 首尾相接", () => {
    const count = 7;
    const buffer = new ArrayBuffer(count * DoubleClick.BUFFER_BYTES);
    const view = new DataView(buffer);

    const src: DoubleClick<D>[] = [];
    let at = 0;
    for (let i = 0; i < count; i++) {
      const d = make("x");
      d.time = -i * 1.5;
      d.used = i % 2;
      d.fired = (i >> 1) % 2;
      src.push(d);
      at += d.write(view, at);
    }
    expect(at).toBe(buffer.byteLength);

    const dst: DoubleClick<D>[] = [];
    at = 0;
    for (let i = 0; i < count; i++) {
      const d = make("x");
      at += d.read(view, at);
      dst.push(d);
    }
    expect(at).toBe(buffer.byteLength);

    expect(dst.map((d) => d.time)).toEqual(src.map((d) => d.time));
    expect(dst.map((d) => d.used)).toEqual(src.map((d) => d.used));
    expect(dst.map((d) => d.fired)).toEqual(src.map((d) => d.fired));
  });

  test("time 的 NaN / -0 按位保真", () => {
    const a = make("d");
    a.time = -0;

    const view = new DataView(new ArrayBuffer(DoubleClick.BUFFER_BYTES));
    a.write(view);

    const b = make("d");
    b.read(view);
    expect(Object.is(b.time, -0)).toBe(true);

    a.time = NaN;
    a.write(view);
    b.read(view);
    expect(Number.isNaN(b.time)).toBe(true);
  });

  test("override write / read 追加数据", () => {
    const view = new DataView(new ArrayBuffer(64));
    const a = new WithData("d");
    a.time = 1.5;
    a.used = 1;
    a.fired = 0;
    a.data1 = { fstate: 42, facing: 1 };

    const written = a.write(view);
    expect(written).toBe(DoubleClick.BUFFER_BYTES + 3);
    expect(view.getUint8(DoubleClick.BUFFER_BYTES)).toBe(1);
    expect(view.getUint16(DoubleClick.BUFFER_BYTES + 1, true)).toBe(42);

    const b = new WithData("d");
    b.data1 = { fstate: 1, facing: -1 };
    expect(b.read(view)).toBe(written);
    expect(b.data1).toEqual({ fstate: 42, facing: 1 });
    expect(b.time).toBe(1.5);
    expect(b.used).toBe(1);
  });

  test("没有 data 时只多 1 字节", () => {
    const view = new DataView(new ArrayBuffer(64));
    const a = new WithData("d");
    a.write(view);
    expect(view.getUint8(DoubleClick.BUFFER_BYTES)).toBe(0);

    const b = new WithData("d");
    b.data1 = { fstate: 7, facing: 1 };
    expect(b.read(view)).toBe(DoubleClick.BUFFER_BYTES + 1);
    expect(b.data1).toBeUndefined();
  });
});

describe("_DoubleClick: data 负载", () => {
  test("两个槽都写", () => {
    const view = new DataView(new ArrayBuffer(64));
    const a = new _DoubleClick("d");
    a.time = 3.5;
    a.fired = 1;
    a.data1 = { fstate: 12, facing: -1 };
    a.data2 = { fstate: 300, facing: 1 };

    const n = a.write(view);
    expect(n).toBe(DoubleClick.BUFFER_BYTES + 1 + 3 + 3);
    expect(view.getUint8(DoubleClick.BUFFER_BYTES)).toBe(0b11);

    const b = new _DoubleClick("d");
    expect(b.read(view)).toBe(n);
    expect(b.data1).toEqual({ fstate: 12, facing: -1 });
    expect(b.data2).toEqual({ fstate: 300, facing: 1 });
    expect(b.time).toBe(3.5);
    expect(b.fired).toBe(1);
  });

  test("没有 data 时只占 1 字节标志", () => {
    const view = new DataView(new ArrayBuffer(64));
    const a = new _DoubleClick("d");
    expect(a.write(view)).toBe(DoubleClick.BUFFER_BYTES + 1);
    expect(view.getUint8(DoubleClick.BUFFER_BYTES)).toBe(0);

    const b = new _DoubleClick("d");
    b.data1 = { fstate: 7, facing: 1 };
    expect(b.read(view)).toBe(DoubleClick.BUFFER_BYTES + 1);
    expect(b.data1).toBeUndefined();
    expect(b.data2).toBeUndefined();
  });

  test("DoubleClicks 的 7 个实例连续写读", () => {
    const src = new DoubleClicks({} as BaseController);
    const keys = ["L", "R", "U", "D", "d", "j", "a"] as const;
    src.L.time = -5;
    src.L.fired = 1;
    src.L.data1 = { fstate: 1, facing: 1 };
    src.j.time = 2.5;

    const view = new DataView(new ArrayBuffer(7 * 32));
    let at = 0;
    for (const k of keys) at += src[k].write(view, at);
    expect(at).toBe(7 * DoubleClick.BUFFER_BYTES + 4 + 6 * 1);

    const dst = new DoubleClicks({} as BaseController);
    at = 0;
    for (const k of keys) at += dst[k].read(view, at);
    expect(dst.to_snapshot()).toEqual(src.to_snapshot());
  });
});
