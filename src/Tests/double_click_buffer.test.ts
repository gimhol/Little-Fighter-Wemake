import { DoubleClick } from "@/LFW/controller/DoubleClick";
import { DoubleClickGroup } from "@/LFW/controller/DoubleClickGroup";
import type { BaseController } from "@/LFW/controller/BaseController";
import type { IDoubleClickData } from "@/LFW/controller/IDoubleClickData";

type D = IDoubleClickData;

function make(name: string): DoubleClick<D> {
  return new DoubleClick<D>(name);
}

function make_group(): DoubleClickGroup {
  return new DoubleClickGroup({} as BaseController);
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
    expect(a.write(view, 0)).toBe(DoubleClick.BUFFER_BYTES);

    const b = make("d");
    b.time = 999;
    b.used = 0;
    b.fired = 0;
    expect(b.read(view, 0)).toBe(DoubleClick.BUFFER_BYTES);

    expect(b.time).toBe(-12.25);
    expect(b.used).toBe(1);
    expect(b.fired).toBe(1);
  });

  test("used / fired 各占 1 bit", () => {
    const a = make("d");
    const view = new DataView(new ArrayBuffer(DoubleClick.BUFFER_BYTES));

    a.used = 1;
    a.fired = 0;
    a.write(view, 0);
    expect(view.getUint32(8, true)).toBe(0b01);

    a.used = 0;
    a.fired = 1;
    a.write(view, 0);
    expect(view.getUint32(8, true)).toBe(0b10);

    a.used = 1;
    a.fired = 1;
    a.write(view, 0);
    expect(view.getUint32(8, true)).toBe(0b11);

    expect(view.getUint32(12, true)).toBe(0);
    expect(DoubleClick.BUFFER_BYTES).toBe(16);
  });

  test("time 的 NaN / -0 按位保真", () => {
    const a = make("d");
    a.time = -0;

    const view = new DataView(new ArrayBuffer(DoubleClick.BUFFER_BYTES));
    a.write(view, 0);

    const b = make("d");
    b.read(view, 0);
    expect(Object.is(b.time, -0)).toBe(true);

    a.time = NaN;
    a.write(view, 0);
    b.read(view, 0);
    expect(Number.isNaN(b.time)).toBe(true);
  });

  test("override write / read 追加数据", () => {
    const view = new DataView(new ArrayBuffer(64));
    const a = new WithData("d");
    a.time = 1.5;
    a.used = 1;
    a.data1 = { fstate: 42, facing: 1 };

    const written = a.write(view, 0);
    expect(written).toBe(DoubleClick.BUFFER_BYTES + 3);
    expect(view.getUint8(DoubleClick.BUFFER_BYTES)).toBe(1);
    expect(view.getUint16(DoubleClick.BUFFER_BYTES + 1, true)).toBe(42);

    const b = new WithData("d");
    b.data1 = { fstate: 1, facing: -1 };
    expect(b.read(view, 0)).toBe(written);
    expect(b.data1).toEqual({ fstate: 42, facing: 1 });
    expect(b.time).toBe(1.5);
    expect(b.used).toBe(1);
  });

  test("没有 data 时只多 1 字节", () => {
    const view = new DataView(new ArrayBuffer(64));
    const a = new WithData("d");
    a.write(view, 0);
    expect(view.getUint8(DoubleClick.BUFFER_BYTES)).toBe(0);

    const b = new WithData("d");
    b.data1 = { fstate: 7, facing: 1 };
    expect(b.read(view, 0)).toBe(DoubleClick.BUFFER_BYTES + 1);
    expect(b.data1).toBeUndefined();
  });
});

describe("DoubleClickGroup: 字节快照", () => {
  test("data 两个槽都写", () => {
    const src = make_group();
    src.L.time = 3.5;
    src.L.fired = 1;
    src.L.data1 = { fstate: 12, facing: -1 };
    src.L.data2 = { fstate: 300, facing: 1 };

    const view = new DataView(new ArrayBuffer(64));
    const n = src.L.write(view, 0);
    expect(n).toBe(DoubleClick.BUFFER_BYTES + 1 + 3 + 3);
    expect(view.getUint8(DoubleClick.BUFFER_BYTES)).toBe(0b11);

    const dst = make_group();
    expect(dst.L.read(view, 0)).toBe(n);
    expect(dst.L.data1).toEqual({ fstate: 12, facing: -1 });
    expect(dst.L.data2).toEqual({ fstate: 300, facing: 1 });
    expect(dst.L.time).toBe(3.5);
    expect(dst.L.fired).toBe(1);
  });

  test("没有 data 时只占 1 字节标志", () => {
    const src = make_group();
    const view = new DataView(new ArrayBuffer(64));
    expect(src.L.write(view, 0)).toBe(DoubleClick.BUFFER_BYTES + 1);
    expect(view.getUint8(DoubleClick.BUFFER_BYTES)).toBe(0);

    const dst = make_group();
    dst.L.data1 = { fstate: 7, facing: 1 };
    expect(dst.L.read(view, 0)).toBe(DoubleClick.BUFFER_BYTES + 1);
    expect(dst.L.data1).toBeUndefined();
    expect(dst.L.data2).toBeUndefined();
  });

  test("整组 write / read 尊重 offset", () => {
    const src = make_group();
    src.L.time = -5;
    src.L.data1 = { fstate: 1, facing: 1 };
    src.j.time = 2.5;
    src.a.fired = 1;

    const view = new DataView(new ArrayBuffer(8 + 7 * 32));
    const n = src.write(view, 8);
    expect(n).toBe(7 * DoubleClick.BUFFER_BYTES + 4 + 6 * 1);
    expect(view.getUint32(0, true)).toBe(0);
    expect(view.getUint32(4, true)).toBe(0);

    const dst = make_group();
    expect(dst.read(view, 8)).toBe(n);
    expect(dst.to_snapshot()).toEqual(src.to_snapshot());
  });

  test("7 个实例默认从 0 开始写", () => {
    const src = make_group();
    const view = new DataView(new ArrayBuffer(7 * 32));
    expect(src.write(view, 0)).toBe(7 * (DoubleClick.BUFFER_BYTES + 1));

    const dst = make_group();
    expect(dst.read(view, 0)).toBe(7 * (DoubleClick.BUFFER_BYTES + 1));
    expect(dst.to_snapshot()).toEqual(src.to_snapshot());
  });
});
