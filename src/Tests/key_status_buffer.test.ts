import { KeyStatus } from "@/LFW/controller/KeyStatus";
import type { IKeyStatusCtrl } from "@/LFW/controller/KeyStatus";
import { GK } from "@/LFW/defines";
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
});
