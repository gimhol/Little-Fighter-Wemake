import { KeyStatus } from "../LFW/controller/KeyStatus";
import { GK } from "../LFW/defines";
import type { World } from "../LFW/World";
import { ByteWriter } from "../LFW/utils/ByteWriter";
import { ByteReader } from "../LFW/utils/ByteReader";

function make_status() {
  const ctrl = { time: 10, world: {} as World };
  return { ctrl, key: new KeyStatus(ctrl, GK.L) };
}

describe("按键力度", () => {
  test("默认没有力度，按下时记录，更新时覆盖", () => {
    const { ctrl, key } = make_status();
    expect(key.force).toBe(0);

    key.hit(10, 0.5);
    expect(key.force).toBe(0.5);

    key.set_force(0.25);
    expect(key.force).toBe(0.25);

    key.set_force(2);
    expect(key.force).toBe(1);

    key.set_force(-1);
    expect(key.force).toBe(0);

    ctrl.time = 11;
    key.end();
    expect(key.force).toBe(0);
  });

  test("字节快照保留力度", () => {
    const { key } = make_status();
    key.hit(10, 0.7);
    const view = new DataView(new ArrayBuffer(32));
    const w = new ByteWriter(view);
    key.write(w);

    const { key: restored } = make_status();
    restored.read(new ByteReader(view));
    expect(restored.force).toBe(0.7);
  });
});
