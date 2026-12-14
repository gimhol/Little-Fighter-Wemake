import { BaseController } from "@/LFW/controller/BaseController";
import { GK } from "@/LFW/defines";
import type { Entity } from "@/LFW/entity/Entity";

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

describe("BaseController: 字节快照", () => {
  test("write / read 往返", () => {
    const a = make_ctrl();
    a.disabled = true;
    a.keys.L.hit(5, 0.5);
    a.keys.R.use();
    a.dbc.L.press(3, { fstate: 1, facing: 1 }, 30);
    a.queue.push([1, GK.L, 0.7] as never);

    const view = new DataView(new ArrayBuffer(1024));
    const n = a.write(view, 8);
    expect(n).toBe(BaseController.FIXED_BYTES + 10 + 0 + 0 + 122);
    expect(view.getUint32(0, true)).toBe(0);
    expect(view.getUint32(4, true)).toBe(0);

    const b = make_ctrl();
    expect(b.read(view, 8)).toBe(n);
    expect(b.to_snapshot()).toEqual(a.to_snapshot());
  });

  test("默认状态往返", () => {
    const a = make_ctrl();
    const view = new DataView(new ArrayBuffer(1024));
    const n = a.write(view, 0);
    expect(n).toBe(BaseController.FIXED_BYTES + 0 + 0 + 0 + 119);

    const b = make_ctrl();
    b.disabled = true;
    b.keys.a.hit(1, 1);
    expect(b.read(view, 0)).toBe(n);
    expect(b.to_snapshot()).toEqual(a.to_snapshot());
    expect(b.disabled).toBe(false);
    expect(b.keys.a.used).toBe(0);
  });

  test("多个控制器首尾相接", () => {
    const view = new DataView(new ArrayBuffer(4096));
    const list: BaseController[] = [];
    let at = 0;
    for (let i = 0; i < 3; i++) {
      const c = make_ctrl();
      c.keys.L.hit(i + 1, 0.25 * i);
      c.queue.push([2, GK.j, i] as never);
      list.push(c);
      at += c.write(view, at);
    }
    const dst: BaseController[] = [];
    let at2 = 0;
    for (let i = 0; i < 3; i++) {
      const c = make_ctrl();
      at2 += c.read(view, at2);
      dst.push(c);
    }
    expect(at2).toBe(at);
    for (let i = 0; i < 3; i++) expect(dst[i].to_snapshot()).toEqual(list[i].to_snapshot());
  });
});
