import { DoubleClick } from "@/LFW/controller/DoubleClick";
import { DoubleClickGroup } from "@/LFW/controller/DoubleClickGroup";
import type { BaseController } from "@/LFW/controller/BaseController";
import type { IDoubleClickData } from "@/LFW/controller/IDoubleClickData";
import { ByteReader } from "@/LFW/utils/ByteReader";
import { ByteWriter } from "@/LFW/utils/ByteWriter";

const DC_BYTES = 16;

type D = IDoubleClickData;

function make(name: string): DoubleClick<D> {
  return new DoubleClick<D>(name);
}

function bytes_of_group(g: DoubleClickGroup): Uint8Array {
  const view = new DataView(new ArrayBuffer(4096));
  const w = new ByteWriter(view);
  g.write(w);
  return new Uint8Array(view.buffer, 0, w.off);
}

function make_group(): DoubleClickGroup {
  return new DoubleClickGroup({} as BaseController);
}

interface IPayload {
  fstate: number;
  facing: number;
}

class WithData extends DoubleClick<IPayload> {
  override write(w: ByteWriter): void {
    super.write(w);
    const d = this.data1;
    w.u8(d ? 1 : 0);
    if (!d) return;
    w.u16(d.fstate);
  }
  override read(r: ByteReader): void {
    super.read(r);
    if (!r.u8()) {
      this.data1 = void 0;
      return;
    }
    this.data1 = { fstate: r.u16(), facing: 1 };
  }
}

describe("DoubleClick: 字节快照", () => {
  test("write / read 往返", () => {
    const a = make("d");
    a.time = -12.25;
    a.used = 1;
    a.fired = 1;

    const view = new DataView(new ArrayBuffer(DC_BYTES));
    const w = new ByteWriter(view);
    a.write(w);
    expect(w.off).toBe(DC_BYTES);

    const b = make("d");
    b.time = 999;
    b.used = 0;
    b.fired = 0;
    const r = new ByteReader(view);
    b.read(r);
    expect(r.off).toBe(DC_BYTES);

    expect(b.time).toBe(-12.25);
    expect(b.used).toBe(1);
    expect(b.fired).toBe(1);
  });

  test("used / fired 各占 1 bit", () => {
    const a = make("d");
    const view = new DataView(new ArrayBuffer(DC_BYTES));

    a.used = 1;
    a.fired = 0;
    a.write(new ByteWriter(view));
    expect(view.getUint32(8)).toBe(0b01);

    a.used = 0;
    a.fired = 1;
    a.write(new ByteWriter(view));
    expect(view.getUint32(8)).toBe(0b10);

    a.used = 1;
    a.fired = 1;
    a.write(new ByteWriter(view));
    expect(view.getUint32(8)).toBe(0b11);

    expect(view.getUint32(12)).toBe(0);
  });

  test("time 的 NaN / -0 按位保真", () => {
    const a = make("d");
    a.time = -0;

    const view = new DataView(new ArrayBuffer(DC_BYTES));
    a.write(new ByteWriter(view));

    const b = make("d");
    b.read(new ByteReader(view));
    expect(Object.is(b.time, -0)).toBe(true);

    a.time = NaN;
    a.write(new ByteWriter(view));
    b.read(new ByteReader(view));
    expect(Number.isNaN(b.time)).toBe(true);
  });

  test("override write / read 追加数据", () => {
    const view = new DataView(new ArrayBuffer(64));
    const a = new WithData("d");
    a.time = 1.5;
    a.used = 1;
    a.data1 = { fstate: 42, facing: 1 };

    const w = new ByteWriter(view);
    a.write(w);
    expect(w.off).toBe(DC_BYTES + 3);
    expect(view.getUint8(DC_BYTES)).toBe(1);
    expect(view.getUint16(DC_BYTES + 1)).toBe(42);

    const b = new WithData("d");
    b.data1 = { fstate: 1, facing: -1 };
    const r = new ByteReader(view);
    b.read(r);
    expect(r.off).toBe(w.off);
    expect(b.data1).toEqual({ fstate: 42, facing: 1 });
    expect(b.time).toBe(1.5);
    expect(b.used).toBe(1);
  });

  test("没有 data 时只多 1 字节", () => {
    const view = new DataView(new ArrayBuffer(64));
    const a = new WithData("d");
    const w = new ByteWriter(view);
    a.write(w);
    expect(w.off).toBe(DC_BYTES + 1);
    expect(view.getUint8(DC_BYTES)).toBe(0);

    const b = new WithData("d");
    b.data1 = { fstate: 7, facing: 1 };
    const r = new ByteReader(view);
    b.read(r);
    expect(r.off).toBe(DC_BYTES + 1);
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
    const w = new ByteWriter(view);
    src.L.write(w);
    expect(w.off).toBe(DC_BYTES + 1 + 3 + 3);
    expect(view.getUint8(DC_BYTES)).toBe(0b11);

    const dst = make_group();
    const r = new ByteReader(view);
    dst.L.read(r);
    expect(r.off).toBe(w.off);
    expect(dst.L.data1).toEqual({ fstate: 12, facing: -1 });
    expect(dst.L.data2).toEqual({ fstate: 300, facing: 1 });
    expect(dst.L.time).toBe(3.5);
    expect(dst.L.fired).toBe(1);
  });

  test("没有 data 时只占 1 字节标志", () => {
    const src = make_group();
    const view = new DataView(new ArrayBuffer(64));
    const w = new ByteWriter(view);
    src.L.write(w);
    expect(w.off).toBe(DC_BYTES + 1);
    expect(view.getUint8(DC_BYTES)).toBe(0);

    const dst = make_group();
    dst.L.data1 = { fstate: 7, facing: 1 };
    const r = new ByteReader(view);
    dst.L.read(r);
    expect(r.off).toBe(DC_BYTES + 1);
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
    const w = new ByteWriter(view, 8);
    src.write(w);
    expect(w.off).toBe(8 + 7 * DC_BYTES + 4 + 6 * 1);
    expect(view.getUint32(0)).toBe(0);
    expect(view.getUint32(4)).toBe(0);

    const dst = make_group();
    const r = new ByteReader(view, 8);
    dst.read(r);
    expect(r.off).toBe(w.off);
    expect(bytes_of_group(dst)).toEqual(bytes_of_group(src));
  });

  test("7 个实例默认从 0 开始写", () => {
    const src = make_group();
    const view = new DataView(new ArrayBuffer(7 * 32));
    const w = new ByteWriter(view);
    src.write(w);
    expect(w.off).toBe(7 * (DC_BYTES + 1));

    const dst = make_group();
    const r = new ByteReader(view);
    dst.read(r);
    expect(r.off).toBe(7 * (DC_BYTES + 1));
    expect(bytes_of_group(dst)).toEqual(bytes_of_group(src));
  });
});
