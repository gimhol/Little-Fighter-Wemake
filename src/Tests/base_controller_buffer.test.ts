import { BaseController } from "@/LFW/controller/BaseController";
import { GK } from "@/LFW/defines";
import type { Entity } from "@/LFW/entity/Entity";
import { ByteReader } from "@/LFW/utils/ByteReader";
import { ByteWriter } from "@/LFW/utils/ByteWriter";

const FIXED_BYTES = 280;

function fake_entity(): Entity {
  const players = new Map();
  return {
    lfw: { players },
    world: { dataset: { key_hit_duration: 10, double_click_interval: 30 } },
  } as unknown as Entity;
}

function make_ctrl(): BaseController {
  return new BaseController("p1", fake_entity());
}

function bytes_of(ctrl: BaseController): Uint8Array {
  const view = new DataView(new ArrayBuffer(1024));
  const w = new ByteWriter(view);
  ctrl.write(w);
  return new Uint8Array(view.buffer, 0, w.off);
}

describe("BaseController: 字节快照", () => {
  test("write / read 往返", () => {
    const a = make_ctrl();
    a.disabled = true;
    a.keys.L.hit(5, 0.5);
    a.keys.R.use();
    a.dbc.L.press(3, { fstate: 1, facing: 1 }, 30);
    a.queue.push([1, GK.L, 0.7] as never);

    const view = new DataView(new ArrayBuffer(1024));
    const w = new ByteWriter(view, 8);
    a.write(w);
    expect(w.off).toBe(8 + FIXED_BYTES + 10 + 0 + 0 + 122);
    expect(view.getUint32(0)).toBe(0);
    expect(view.getUint32(4)).toBe(0);

    const b = make_ctrl();
    const r = new ByteReader(view, 8);
    b.read(r);
    expect(r.off).toBe(w.off);
    expect(bytes_of(b)).toEqual(bytes_of(a));
  });

  test("默认状态往返", () => {
    const a = make_ctrl();
    const view = new DataView(new ArrayBuffer(1024));
    const w = new ByteWriter(view);
    a.write(w);
    expect(w.off).toBe(FIXED_BYTES + 0 + 0 + 0 + 119);

    const b = make_ctrl();
    b.disabled = true;
    b.keys.a.hit(1, 1);
    const r = new ByteReader(view);
    b.read(r);
    expect(r.off).toBe(w.off);
    expect(bytes_of(b)).toEqual(bytes_of(a));
    expect(b.disabled).toBe(false);
    expect(b.keys.a.used).toBe(0);
  });

  test("多个控制器首尾相接", () => {
    const view = new DataView(new ArrayBuffer(4096));
    const list: BaseController[] = [];
    const w = new ByteWriter(view);
    for (let i = 0; i < 3; i++) {
      const c = make_ctrl();
      c.keys.L.hit(i + 1, 0.25 * i);
      c.queue.push([2, GK.j, i] as never);
      list.push(c);
      c.write(w);
    }
    const dst: BaseController[] = [];
    const r = new ByteReader(view);
    for (let i = 0; i < 3; i++) {
      const c = make_ctrl();
      c.read(r);
      dst.push(c);
    }
    expect(r.off).toBe(w.off);
    for (let i = 0; i < 3; i++) expect(bytes_of(dst[i])).toEqual(bytes_of(list[i]));
  });
});
