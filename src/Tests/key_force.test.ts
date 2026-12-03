import { KeyStatus } from "../LFW/controller/KeyStatus";
import { GK } from "../LFW/defines";
import type { World } from "../LFW/World";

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

  test("快照保留力度", () => {
    const { key } = make_status();
    key.hit(10, 0.7);
    const snapshot = key.to_snapshot();

    const { key: restored } = make_status();
    restored.from_snapshot(snapshot);
    expect(restored.force).toBe(0.7);
  });

  test("旧快照没有力度字段时按按下状态补 1", () => {
    const { key } = make_status();
    key.from_snapshot([10, 0, 0]);
    expect(key.force).toBe(1);
  });
});
