import { KeyStatus } from "@/LFW/controller/KeyStatus";
import type { IKeyStatusCtrl } from "@/LFW/controller/KeyStatus";
import { GK } from "@/LFW/defines";
import { Keys } from "@/LFW/Keys";
import type { World } from "@/LFW/World";
import { ByteReader } from "@/LFW/utils/ByteReader";
import { ByteWriter } from "@/LFW/utils/ByteWriter";

const KEY_BYTES = 32;

function ctrl(time = 0): IKeyStatusCtrl {
  return { time, world: {} as World };
}

describe("KeyStatus: 字节快照", () => {
  test("write / read 往返", () => {
    const a = new KeyStatus(ctrl(), GK.L);
    a.hit(5, 0.5);
    a.use();

    const view = new DataView(new ArrayBuffer(KEY_BYTES));
    const w = new ByteWriter(view);
    a.write(w);
    expect(w.off).toBe(KEY_BYTES);

    const b = new KeyStatus(ctrl(), GK.L);
    const r = new ByteReader(view);
    b.read(r);
    expect(r.off).toBe(KEY_BYTES);
    expect(b.time).toBe(5);
    expect(b.u_time).toBe(0);
    expect(b.used).toBe(1);
    expect(b.force).toBe(0.5);
  });

  test("多个 KeyStatus 首尾相接", () => {
    const list = [GK.L, GK.R, GK.U, GK.D, GK.d, GK.j, GK.a].map((k, i) => {
      const s = new KeyStatus(ctrl(i), k);
      s.hit(i + 1, i / 10);
      if (i % 2) s.use();
      return s;
    });
    const view = new DataView(new ArrayBuffer(list.length * KEY_BYTES));
    const w = new ByteWriter(view);
    for (const s of list) s.write(w);
    expect(w.off).toBe(list.length * KEY_BYTES);

    const dst = list.map((s) => new KeyStatus(ctrl(), s.key));
    const r = new ByteReader(view);
    for (const s of dst) s.read(r);
    expect(r.off).toBe(list.length * KEY_BYTES);
    expect(dst.map((s) => s.time)).toEqual(list.map((s) => s.time));
    expect(dst.map((s) => s.u_time)).toEqual(list.map((s) => s.u_time));
    expect(dst.map((s) => s.used)).toEqual(list.map((s) => s.used));
    expect(dst.map((s) => s.force)).toEqual(list.map((s) => s.force));
  });

  test("Keys 往返", () => {
    const lfw = { world: { lifetime: 20 } } as never;
    const a = new Keys(lfw);
    a[GK.a].hit(5, 0.5);
    a[GK.a].use();
    a[GK.L].hit(7, 1);
    a[GK.L].end();

    const view = new DataView(new ArrayBuffer(KEY_BYTES * 7));
    const w = new ByteWriter(view);
    a.write(w);
    expect(w.off).toBe(KEY_BYTES * 7);

    const b = new Keys(lfw);
    const r = new ByteReader(view);
    b.read(r);
    expect(r.off).toBe(KEY_BYTES * 7);
    expect(b[GK.a].time).toBe(5);
    expect(b[GK.a].used).toBe(1);
    expect(b[GK.a].force).toBe(0.5);
    expect(b[GK.L].time).toBe(7);
    expect(b[GK.L].u_time).toBe(20);
  });
});
